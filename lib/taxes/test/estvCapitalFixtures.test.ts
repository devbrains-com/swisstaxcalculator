import { readFileSync, readdirSync, writeFileSync } from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import {
  EstvCapitalFixtureCase,
  EstvCapitalFixtureFile,
  capitalCaseName,
  estvCapitalComponents,
  getCapitalTaxesFromResult,
  getTaxInputForCapitalFixture
} from '../estv/capitalFixtures';
import { capitalUnsupportedCantons, isKnownEstvCapitalDeviation } from './estvKnownDeviations';

// E2E test of the pension capital taxes against the ESTV capital payment calculator.
// Fixtures: "yarn fixtures <year> --capital" (data/fixtures/capital/<year>.json)
const fixturesPath = path.resolve('./data/fixtures/capital/');
const fixtureFiles = readdirSync(fixturesPath).filter((f) => f.endsWith('.json'));

interface Mismatch {
  case: string;
  component: string;
  ours: number;
  estv: number;
}

const compareCase = async (fixture: EstvCapitalFixtureCase, year: number): Promise<Mismatch[]> => {
  const name = capitalCaseName(fixture);
  let ours: Record<string, number>;
  try {
    ours = getCapitalTaxesFromResult(
      await calculateTaxes(getTaxInputForCapitalFixture(fixture, year))
    ) as unknown as Record<string, number>;
  } catch (err) {
    return [{ case: `${name}: ${(err as Error).message}`, component: 'error', ours: 0, estv: 0 }];
  }
  const estv = fixture.estv as unknown as Record<string, number>;
  return estvCapitalComponents
    .filter((c) => {
      const diff = ours[c] - estv[c];
      return diff !== 0 && !isKnownEstvCapitalDeviation(year, fixture, c, diff);
    })
    .map((c) => ({ case: name, component: c, ours: ours[c], estv: estv[c] }));
};

test('the capital reference set 2026 exists', () => expect(fixtureFiles).toContain('2026.json'));

for (const file of fixtureFiles) {
  const fixtures: EstvCapitalFixtureFile = JSON.parse(
    readFileSync(path.join(fixturesPath, file)).toString()
  );
  const cantons = [...new Set(fixtures.cases.map((c) => c.location.Canton))].sort();
  const report: Record<string, Mismatch[]> = {};

  describe(`ESTV capital fixtures ${file}`, () => {
    test.each(cantons)('%s matches the ESTV calculator', async (canton) => {
      const cases = fixtures.cases.filter((c) => c.location.Canton === canton);
      const mismatches = (
        await Promise.all(cases.map((c) => compareCase(c, fixtures.year)))
      ).flat();
      report[canton] = mismatches;
      if (capitalUnsupportedCantons.includes(canton)) {
        // documented as not supported: every case fails (update the docs when this changes)
        expect(mismatches.filter((m) => m.component === 'error')).toHaveLength(cases.length);
        return;
      }
      expect(mismatches).toEqual([]);
    });

    if (process.env.ESTV_REPORT) {
      test('write report', () => {
        writeFileSync(
          (process.env.ESTV_REPORT as string).replace(/\.json$/, `-capital-${file}`),
          JSON.stringify(report, null, 1)
        );
      });
    }
  });
}
