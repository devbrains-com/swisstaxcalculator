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
 * Components with differences per canton (docs/estv-differences.md, "Gross incomes"); all other
 * components must be equal to ESTV and can not be pinned. Taxable amounts: the law applied
 * against ESTV by the deduction rules (lib/taxes/deduction/cantons/<canton>.ts) and the ESTV rent
 * assumption (ZG, VD). Taxes without a difference of the taxable amounts: tarif residuals.
 */
const documented: Record<string, string[]> = {
  // tarif residuals of 1 CHF
  AG: ['taxesIncomeCanton', 'taxesIncomeCity'],
  // [AR-StG-35] [AR-StG-51] insurance and fortune deduction for all 4 children (ESTV: 3);
  // [AR-StG-38] child deduction from the age of 15 (ESTV: over 15)
  AR: [
    'taxableFortuneCanton',
    'taxableIncomeCanton',
    'taxesFortuneCanton',
    'taxesFortuneCity',
    'taxesIncomeCanton',
    'taxesIncomeCity'
  ],
  BL: ['taxesIncomeChurch'],
  BS: ['taxesFortuneCanton', 'taxesFortuneCity'],
  // [FR-LICD-36-2] low income deduction after the child deductions (ESTV: before);
  // [FR-OPAMA-1] insurance: statutory flat amounts 4'810 / 9'620 / 1'140 per minor (ESTV: assumed
  // premiums 4'560 / 1'200 up to the flat amounts)
  FR: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [GL-StG-45] fortune deduction of single parents not for cohabiting persons
  GL: ['taxableFortuneCanton', 'taxesFortuneCanton', 'taxesFortuneChurch', 'taxesFortuneCity'],
  // [JU-LI-34] no deduction for single persons without children (ESTV: 1'800)
  JU: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  LU: ['taxesFortuneCanton', 'taxesFortuneChurch', 'taxesFortuneCity'],
  // [NE-LCdir-38] low income deduction: persons with children under al. 1, net income after the
  // insurance premiums
  NE: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  NW: ['taxesIncomeCanton', 'taxesIncomeCity'],
  // [SG-StG-48] children of 5 and 6 are of school age (StB 48 Nr. 1)
  SG: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  // [SH-StG-37-1d] low income deduction of single persons for single parents and cohabiting
  // persons with children (ESTV: amount of married persons)
  SH: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [SO-StG-71] fortune deduction of single parents not for cohabiting persons
  SO: ['taxableFortuneCanton', 'taxesFortuneCanton', 'taxesFortuneChurch', 'taxesFortuneCity'],
  // tarif residual of 1 CHF
  TG: ['taxesIncomeCanton'],
  TI: ['taxesIncomeCanton', 'taxesIncomeCity', 'taxesPersonnel'],
  UR: [
    'taxesFortuneCanton',
    'taxesFortuneCity',
    'taxesIncomeCanton',
    'taxesIncomeChurch',
    'taxesIncomeCity'
  ],
  // [VD-LI-42] low income deduction after the rent deduction, no single parent amount (+3'200)
  // for cohabiting persons; ESTV rent assumption (residuals up to 4 CHF)
  VD: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeCity'],
  // [VS-LF-59] cohabiting parent 45'000 (ESTV 90'000); [VS-LF-31] child of 6: 8'940 (SCC guide
  // "De 6 ans à 16 ans"; ESTV 7'860)
  VS: [
    'taxableFortuneCanton',
    'taxableIncomeCanton',
    'taxesFortuneCanton',
    'taxesFortuneChurch',
    'taxesFortuneCity',
    'taxesIncomeCanton',
    'taxesIncomeChurch',
    'taxesIncomeCity'
  ],
  // ESTV rent assumption: rent deduction 2 CHF lower than ESTV in 4 cases
  ZG: ['taxableIncomeCanton']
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
