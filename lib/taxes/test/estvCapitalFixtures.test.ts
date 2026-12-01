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
import { createDeltaCheck, deltaOf } from './estvDeltas';
import { estvCaseKey } from '../estv/fixtures';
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
  error?: string;
}

/** Cantons documented as equal to ESTV (docs/estv-differences.md): no difference can be pinned */
const alignedCantons = ['AG', 'AI', 'AR', 'BE', 'NE', 'OW', 'TG', 'TI'];

type DeltaCheck = ReturnType<typeof createDeltaCheck>;

const compareCase = async (
  fixture: EstvCapitalFixtureCase,
  year: number,
  check: DeltaCheck
): Promise<Mismatch[]> => {
  const name = capitalCaseName(fixture);
  const key = estvCaseKey(year, fixture);
  let ours: Record<string, number>;
  try {
    ours = getCapitalTaxesFromResult(
      await calculateTaxes(getTaxInputForCapitalFixture(fixture, year))
    ) as unknown as Record<string, number>;
  } catch (err) {
    return [{ case: name, component: 'error', ours: 0, estv: 0, error: (err as Error).message }];
  }
  const estv = fixture.estv as unknown as Record<string, number>;
  const nonMembers =
    fixture.scenario.confession1 === 'other' && fixture.scenario.confession2 === 'other';
  return estvCapitalComponents
    .filter((c) => {
      // households without church members owe no church tax; aligned cantons stay equal
      const allowed =
        !(nonMembers && c.includes('Church')) && !alignedCantons.includes(fixture.location.Canton);
      return !check.accept(key, c, deltaOf(ours[c], estv[c]), allowed);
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
  const check = createDeltaCheck('capital', file, cantons);
  afterAll(() => check.save());

  describe(`ESTV capital fixtures ${file}`, () => {
    test('contains all cases of the set', () => {
      const key = (c: Parameters<typeof estvCaseKey>[1]) => estvCaseKey(fixtures.year, c);
      const expected = getEstvCapitalJobs(fixtures.year).map(key).sort();
      expect(fixtures.cases.map(key).sort()).toEqual(expected);
    });

    test.each(cantons)('%s matches the ESTV calculator', async (canton) => {
      const cases = fixtures.cases.filter((c) => c.location.Canton === canton);
      const mismatches = (
        await Promise.all(cases.map((c) => compareCase(c, fixtures.year, check)))
      ).flat();
      report[canton] = mismatches;
      const unsupported = capitalUnsupported.find(
        (u) => u.canton === canton && u.years.includes(fixtures.year)
      );
      if (unsupported) {
        // documented as not supported: every case fails with exactly the documented error
        const ok =
          mismatches.length === cases.length &&
          mismatches.every((m) => m.error === unsupported.error);
        check.groupDone(canton, ok);
        expect(mismatches.map((m) => m.error)).toEqual(cases.map(() => unsupported.error));
        return;
      }
      check.groupDone(canton, mismatches.length === 0);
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
