import { readFileSync, readdirSync, writeFileSync } from 'fs';
import path from 'path';
import { afterAll, describe, expect, test } from 'vitest';
import { createDeltaCheck } from './estvDeltas';
import { calculateTaxesIncomeAndFortune } from '../income';
import {
  EstvFixtureCase,
  EstvFixtureFile,
  estvFixtureComponents,
  estvCaseKey,
  fixtureCaseName,
  getTaxInputForFixture,
  getTaxesFromResult
} from '../estv/fixtures';
import { isKnownEstvDeviation } from './estvKnownDeviations';
import { estvFixtureFileName, getEstvFixtureJobs } from '../estv/generateFixtures';
import { getChildTaxCredit } from '../cantonRules';

// E2E test against reference results of the official ESTV calculator.
// Fixtures are generated with "yarn fixtures <year>" (see lib/taxes/estv/generateFixtures.ts).
const fixturesPath = path.resolve('./data/fixtures/');
const fixtureFiles = readdirSync(fixturesPath).filter((f) => f.endsWith('.json'));

interface Mismatch {
  case: string;
  component: string;
  ours: number;
  estv: number;
}

const compareCase = async (
  fixture: EstvFixtureCase,
  year: number,
  check: ReturnType<typeof createDeltaCheck>
): Promise<Mismatch[]> => {
  const name = fixtureCaseName(fixture);
  const key = estvCaseKey(year, fixture);
  let ours;
  try {
    ours = getTaxesFromResult(
      await calculateTaxesIncomeAndFortune(getTaxInputForFixture(fixture, year))
    );
  } catch (err) {
    return [{ case: `${name}: ${(err as Error).message}`, component: 'error', ours: 0, estv: 0 }];
  }
  // ESTV reports the tax credit (TaxCredit, negative) without limiting it to the tax amount;
  // non-refundable credits (TG) are limited to the cantonal, municipal and church taxes
  const e = fixture.estv;
  const credit = getChildTaxCredit(fixture.location.CantonID, year);
  const cantonalTaxes =
    e.taxesIncomeCanton +
    e.taxesIncomeCity +
    e.taxesIncomeChurch +
    e.taxesFortuneCanton +
    e.taxesFortuneCity +
    e.taxesFortuneChurch;
  const estvCredit = -(e.taxCredit ?? 0);
  const expected: Record<string, number> = {
    ...e,
    taxesCredit: credit?.refundable ? estvCredit : Math.min(estvCredit, cantonalTaxes)
  };
  const diffOf = (component: string) =>
    ((ours as unknown as Record<string, number | undefined>)[component] ?? 0) - expected[component];
  // A difference must be explained by a documented rule and be the pinned difference of the case
  const isExplained = (component: string) =>
    diffOf(component) === 0 ||
    isKnownEstvDeviation(
      year,
      fixture,
      component,
      diffOf(component),
      ours as unknown as Record<string, number>
    );
  const isAccepted = (component: string) =>
    check.accept(key, component, diffOf(component), isExplained(component));

  // The total is accepted if all components are accepted and it is their sum
  const components = estvFixtureComponents.filter((c) => c !== 'taxesTotal' && c !== 'taxesCredit');
  const totalAccepted =
    components.every(isAccepted) &&
    diffOf('taxesTotal') === components.reduce((acc, c) => acc + diffOf(c), 0);

  return estvFixtureComponents
    .filter((component) => (component === 'taxesTotal' ? !totalAccepted : !isAccepted(component)))
    .map((component) => ({
      case: name,
      component,
      ours: (ours as unknown as Record<string, number | undefined>)[component] ?? 0,
      estv: expected[component]
    }));
};

// The generated reference sets that must exist (a deleted file must not remove its tests)
// coverage set of every released tax year (2010-2021: docs/tax-years.md)
const verifiedYears = Array.from({ length: 2026 - 2010 + 1 }, (_, i) => 2010 + i);
const expectedFixtureFiles = [
  ...verifiedYears.map((year) => `${year}-coverage.json`),
  '2026.json',
  '2026-targeted.json'
];
test.each(expectedFixtureFiles)('fixture file %s exists', (file) =>
  expect(fixtureFiles).toContain(file)
);

for (const file of fixtureFiles) {
  const fixtures: EstvFixtureFile = JSON.parse(
    readFileSync(path.join(fixturesPath, file)).toString()
  );
  const cantons = [...new Set(fixtures.cases.map((c) => c.location.Canton))].sort();
  const report: Record<string, Mismatch[]> = {};
  const check = createDeltaCheck('simple', file, cantons);
  afterAll(() => check.save());

  describe(`ESTV fixtures ${file}`, () => {
    // Generated sets must contain every case of the set (an incomplete file must not pass);
    // other sets: their expected number of distinct cases
    const set = (['full', 'coverage'] as const).find(
      (set) => estvFixtureFileName(fixtures.year, set) === file
    );
    test('contains all cases of the set', () => {
      const key = (c: Parameters<typeof estvCaseKey>[1]) => estvCaseKey(fixtures.year, c);
      const actual = fixtures.cases.map(key).sort();
      if (set) {
        const expected = getEstvFixtureJobs(fixtures.year, set).map(key).sort();
        check.inventory(JSON.stringify(actual) === JSON.stringify(expected));
        expect(actual).toEqual(expected);
      } else {
        // hand-curated sets: the cases of the checked-in manifest (data/fixtures/manifests/)
        const manifestPath = path.join(fixturesPath, 'manifests', file);
        // the manifest is required and must list cases
        const expected: string[] = JSON.parse(readFileSync(manifestPath).toString());
        expect(expected.length).toBeGreaterThan(0);
        check.inventory(JSON.stringify(actual) === JSON.stringify(expected));
        expect(actual).toEqual(expected);
      }
    });

    test.each(cantons)('%s matches the ESTV calculator', async (canton) => {
      const cases = fixtures.cases.filter((c) => c.location.Canton === canton);
      const mismatches = (
        await Promise.all(cases.map((c) => compareCase(c, c.year ?? fixtures.year, check)))
      ).flat();
      report[canton] = mismatches;
      check.groupDone(canton, mismatches.length === 0);
      expect(mismatches).toEqual([]);
    });

    // Set ESTV_REPORT=<file> to write all mismatches as JSON (useful when fixing deviations)
    if (process.env.ESTV_REPORT) {
      test('write report', () => {
        writeFileSync(
          (process.env.ESTV_REPORT as string).replace(/\.json$/, `-${file}`),
          JSON.stringify(report, null, 1)
        );
      });
    }
  });
}

// Reference cases checked by users with the official ESTV calculator (total taxes)
describe('ESTV reported reference cases', () => {
  test.each([
    {
      name: 'Bern',
      bfsId: 351,
      cantonId: 4,
      relationship: 'm',
      income: 120000,
      fortune: 500000,
      total: 26241
    },
    {
      name: 'Bern',
      bfsId: 351,
      cantonId: 4,
      relationship: 's',
      income: 80000,
      fortune: 200000,
      total: 17228
    },
    {
      name: 'Luzern',
      bfsId: 1061,
      cantonId: 12,
      relationship: 's',
      income: 80000,
      fortune: 200000,
      total: 11024
    },
    {
      name: 'Luzern',
      bfsId: 1061,
      cantonId: 12,
      relationship: 'm',
      income: 120000,
      fortune: 500000,
      total: 16587
    }
  ] as const)(
    '$name 2026, $relationship, $income / $fortune -> $total',
    async ({ bfsId, cantonId, relationship, income, fortune, total }) => {
      const person = { age: 40, confession: 'other' as const, incomeType: 'taxable' as const };
      const result = await calculateTaxesIncomeAndFortune({
        calculationType: 'incomeAndWealth',
        relationship,
        locationId: bfsId,
        cantonId,
        year: 2026,
        children: 0,
        fortune,
        persons:
          relationship === 'm'
            ? [
                { ...person, income },
                { ...person, income: 0 }
              ]
            : [{ ...person, income }]
      });
      expect(result.taxesTotal).toEqual(total);
    }
  );
});
