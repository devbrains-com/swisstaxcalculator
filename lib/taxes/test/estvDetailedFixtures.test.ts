import { readFileSync, readdirSync, writeFileSync } from 'fs';
import path from 'path';
import { afterAll, describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import {
  EstvDetailedFixtureCase,
  EstvDetailedFixtureFile,
  detailedCaseName,
  getTaxInputForDetailedFixture
} from '../estv/detailedFixtures';
import { createDeltaCheck, deltaOf } from './estvDeltas';
import { estvCaseKey } from '../estv/fixtures';
import { getEstvDetailedJobs } from '../estv/generateFixtures';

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

/**
 * Components with differences per canton as documented in docs/estv-differences.md ("Gross
 * incomes"); all other components (net income, federal taxable income and tax, GL, ZH) must be
 * equal to ESTV and can not be pinned
 */
const documented: Record<string, string[]> = {
  AG: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  AI: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  AR: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  BE: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  BL: ['taxesIncomeChurch'],
  BS: [
    'taxableFortuneCanton',
    'taxableIncomeCanton',
    'taxesFortuneCanton',
    'taxesFortuneCity',
    'taxesIncomeCanton',
    'taxesIncomeCity'
  ],
  FR: [
    'taxableFortuneCanton',
    'taxableIncomeCanton',
    'taxesFortuneCanton',
    'taxesFortuneChurch',
    'taxesFortuneCity',
    'taxesIncomeCanton',
    'taxesIncomeChurch',
    'taxesIncomeCity'
  ],
  GE: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  GR: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  JU: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  LU: [
    'taxableIncomeCanton',
    'taxesFortuneCanton',
    'taxesFortuneChurch',
    'taxesFortuneCity',
    'taxesIncomeCanton',
    'taxesIncomeCity'
  ],
  NE: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  NW: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  OW: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  SG: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  SH: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  SO: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  SZ: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  TG: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  TI: ['taxesIncomeCanton', 'taxesIncomeCity', 'taxesPersonnel'],
  UR: [
    'taxableIncomeCanton',
    'taxesFortuneCanton',
    'taxesIncomeCanton',
    'taxesIncomeChurch',
    'taxesIncomeCity'
  ],
  VD: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  VS: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  ZG: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity']
};

type DeltaCheck = ReturnType<typeof createDeltaCheck>;

const compareCase = async (
  fixture: EstvDetailedFixtureCase,
  year: number,
  check: DeltaCheck
): Promise<Mismatch[]> => {
  const name = detailedCaseName(fixture);
  const key = estvCaseKey(year, fixture);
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
  const nonMembers =
    fixture.scenario.confession1 === 'other' && fixture.scenario.confession2 === 'other';
  return detailedComponents
    .filter((c) => {
      const allowed =
        !(nonMembers && c.includes('Church')) &&
        (documented[fixture.location.Canton] ?? []).includes(c);
      return !check.accept(key, c, deltaOf(ours[c], estv[c]), allowed);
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
  const check = createDeltaCheck('detailed', file, cantons);
  afterAll(() => check.save());

  describe(`ESTV gross income fixtures ${file}`, () => {
    test('contains all cases of the set', () => {
      const key = (c: Parameters<typeof estvCaseKey>[1]) => estvCaseKey(fixtures.year, c);
      const expected = getEstvDetailedJobs(fixtures.year).map(key).sort();
      const actual = fixtures.cases.map(key).sort();
      check.inventory(JSON.stringify(actual) === JSON.stringify(expected));
      expect(actual).toEqual(expected);
    });

    test.each(cantons)('%s matches the ESTV calculator', async (canton) => {
      const cases = fixtures.cases.filter((c) => c.location.Canton === canton);
      const mismatches = (
        await Promise.all(cases.map((c) => compareCase(c, fixtures.year, check)))
      ).flat();
      report[canton] = mismatches;
      check.groupDone(canton, mismatches.length === 0);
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
