import { readFileSync, readdirSync, writeFileSync } from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import {
  EstvDetailedFixtureCase,
  EstvDetailedFixtureFile,
  detailedCaseName,
  getTaxInputForDetailedFixture
} from '../estv/detailedFixtures';
import { isKnownEstvDetailedDeviation } from './estvKnownDeviations';

// E2E test of gross incomes (social security contributions, deductions, taxable amounts and taxes)
// against the ESTV calculator. Fixtures: "yarn fixtures <year> --detailed".
const fixturesPath = path.resolve('./data/fixtures/detailed/');
const fixtureFiles = readdirSync(fixturesPath).filter((f) => f.endsWith('.json'));

export const detailedComponents = [
  'netIncome',
  'taxableIncomeCanton',
  'taxableIncomeBund',
  'taxableFortuneCanton',
  'taxesIncomeBund',
  'taxesIncomeCanton',
  'taxesIncomeCity',
  'taxesIncomeChurch',
  'taxesFortuneCanton',
  'taxesFortuneCity',
  'taxesFortuneChurch',
  'taxesPersonnel'
] as const;

interface Mismatch {
  case: string;
  component: string;
  ours: number;
  estv: number;
}

const compareCase = async (fixture: EstvDetailedFixtureCase, year: number): Promise<Mismatch[]> => {
  const name = detailedCaseName(fixture);
  let result;
  try {
    result = await calculateTaxes(getTaxInputForDetailedFixture(fixture, year));
  } catch (err) {
    return [{ case: `${name}: ${(err as Error).message}`, component: 'error', ours: 0, estv: 0 }];
  }
  const ours: Record<string, number> = {
    ...result,
    ...result.details,
    netIncome: (result.details.grossNetDetails ?? []).reduce((acc, p) => acc + p.netIncome, 0)
  } as unknown as Record<string, number>;
  const estv: Record<string, number> = {
    ...fixture.estv,
    netIncome: fixture.estv.persons.reduce((acc, p) => acc + p.net, 0)
  } as unknown as Record<string, number>;
  return detailedComponents
    .filter((c) => {
      const diff = Math.round((ours[c] - estv[c]) * 100) / 100;
      return diff !== 0 && !isKnownEstvDetailedDeviation(year, fixture, c, diff);
    })
    .map((c) => ({ case: name, component: c, ours: ours[c], estv: estv[c] }));
};

test('the gross income reference set 2026 exists', () =>
  expect(fixtureFiles).toContain('2026.json'));

for (const file of fixtureFiles) {
  const fixtures: EstvDetailedFixtureFile = JSON.parse(
    readFileSync(path.join(fixturesPath, file)).toString()
  );
  const cantons = [...new Set(fixtures.cases.map((c) => c.location.Canton))].sort();
  const report: Record<string, Mismatch[]> = {};

  describe(`ESTV gross income fixtures ${file}`, () => {
    test.each(cantons)('%s matches the ESTV calculator', async (canton) => {
      const cases = fixtures.cases.filter((c) => c.location.Canton === canton);
      const mismatches = (
        await Promise.all(cases.map((c) => compareCase(c, fixtures.year)))
      ).flat();
      report[canton] = mismatches;
      expect(mismatches).toEqual([]);
    });

    if (process.env.ESTV_REPORT) {
      test('write report', () => {
        writeFileSync(
          (process.env.ESTV_REPORT as string).replace(/\.json$/, `-detailed-${file}`),
          JSON.stringify(report, null, 1)
        );
      });
    }
  });
}
