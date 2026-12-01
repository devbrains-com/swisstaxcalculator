import { readFileSync, readdirSync, writeFileSync } from 'fs';
import path from 'path';
import { afterAll, describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import {
  EstvCapitalFixtureCase,
  EstvCapitalFixtureFile,
  capitalCaseName,
  estvCapitalComponents,
  getCapitalTaxesFromResult,
  getTaxInputForCapitalFixture
} from '../estv/capitalFixtures';
import { capitalUnsupported } from './estvKnownDeviations';
import { Deltas, deltaOf, isDeltasUpdate, loadDeltas, pinnedDelta, saveDeltas } from './estvDeltas';
import { getEstvCapitalJobs } from '../estv/generateFixtures';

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

const compareCase = async (
  fixture: EstvCapitalFixtureCase,
  year: number,
  deltas: Deltas,
  newDeltas: Deltas
): Promise<Mismatch[]> => {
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
  const nonMembers =
    fixture.scenario.confession1 === 'other' && fixture.scenario.confession2 === 'other';
  return estvCapitalComponents
    .filter((c) => {
      const diff = deltaOf(ours[c], estv[c]);
      // households without church members owe no church tax: no difference accepted
      const allowed = !(nonMembers && c.includes('Church'));
      if (isDeltasUpdate) {
        if (diff !== 0 && allowed) (newDeltas[name] ??= {})[c] = diff;
        return diff !== 0 && !allowed;
      }
      return diff !== pinnedDelta(deltas, name, c) || (diff !== 0 && !allowed);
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
  const deltas = loadDeltas('capital', file);
  const newDeltas: Deltas = {};
  if (isDeltasUpdate) afterAll(() => saveDeltas('capital', file, newDeltas));

  describe(`ESTV capital fixtures ${file}`, () => {
    test('contains all cases of the set', () => {
      const expected = getEstvCapitalJobs(fixtures.year).map(capitalCaseName).sort();
      expect(fixtures.cases.map(capitalCaseName).sort()).toEqual(expected);
    });

    test.each(cantons)('%s matches the ESTV calculator', async (canton) => {
      const cases = fixtures.cases.filter((c) => c.location.Canton === canton);
      const mismatches = (
        await Promise.all(cases.map((c) => compareCase(c, fixtures.year, deltas, newDeltas)))
      ).flat();
      report[canton] = mismatches;
      const unsupported = capitalUnsupported.find(
        (u) => u.canton === canton && u.years.includes(fixtures.year)
      );
      if (unsupported) {
        // documented as not supported: every case fails with the documented error
        expect(mismatches.map((m) => m.case.split(': ')[1])).toEqual(
          cases.map(() => unsupported.error)
        );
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
