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
  AG: ['taxesIncomeCanton', 'taxesIncomeCity', 'taxesIncomeChurch'],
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
  // tarif residuals of 1 CHF
  BL: ['taxesIncomeCanton', 'taxesIncomeChurch'],
  BS: ['taxesFortuneCanton', 'taxesFortuneCity'],
  // [FR-LICD-36-2] low income deduction after the child deductions (ESTV: before);
  // [FR-OPAMA-1] insurance: statutory flat amounts 4'810 / 9'620 / 1'140 per minor (ESTV: assumed
  // premiums 4'560 / 1'200 up to the flat amounts)
  FR: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [GE-LIPP-58] no double wealth allowance for a cohabiting parent; [GE-LCP-377] no personal
  // tax without wealth and with an income up to 3'400 / 5'000
  GE: [
    'taxableFortuneCanton',
    'taxesFortuneCanton',
    'taxesFortuneChurch',
    'taxesFortuneCity',
    'taxesPersonnel'
  ],
  // [GL-StG-45] fortune deduction of single parents not for cohabiting persons
  GL: ['taxableFortuneCanton', 'taxesFortuneCanton', 'taxesFortuneChurch', 'taxesFortuneCity'],
  // [JU-LI-34] no deduction for single persons without children (ESTV: 1'800)
  JU: ['taxableIncomeCanton', 'taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  LU: ['taxesFortuneCanton', 'taxesFortuneChurch', 'taxesFortuneCity'],
  // tarif residuals of 1 CHF (2016-2021)
  GR: ['taxesFortuneCity', 'taxesIncomeChurch', 'taxesIncomeCity'],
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
  // tarif residual of 1 CHF; simple income taxes under 30 CHF: ESTV 0 (2021-2026, e.g. single
  // 13'150: 0, 13'200: 35; no legal source found, docs/estv-differences.md)
  TG: ['taxesIncomeCanton', 'taxesIncomeCity'],
  TI: ['taxesIncomeCanton', 'taxesIncomeCity', 'taxesPersonnel'],
  // [UR-StG-40-55] rounded church tax bases (1 CHF residuals)
  UR: [
    'taxesFortuneCanton',
    'taxesFortuneChurch',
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

const taxable = [
  'taxableIncomeCanton',
  'taxesIncomeCanton',
  'taxesIncomeChurch',
  'taxesIncomeCity'
];

/** Components with differences of some years only (law applied, older ESTV years) */
const documentedYears: { canton: string; years: [number, number]; components: string[] }[] = [
  // [LU-StG-42] child of 6: amount of children over 6 (law: "das sechste Altersjahr noch nicht
  // vollendet"; ESTV: under 7), until 2024 (one amount from 2025)
  { canton: 'LU', years: [2010, 2024], components: taxable },
  // [TG-StG-36] children of 16 and 17: the higher amount only in education (default: minors not;
  // ESTV until 2017: from 16)
  { canton: 'TG', years: [2010, 2017], components: taxable },
  // [SZ-StG-35] single parents: ESTV 2010-2025 deducts only "Abzug Alleinstehende mit Kindern"
  // 6'300 (2014, 2015: probed), without the single deduction of 3'200 and without the increase for
  // employed single parents (up to 3'200, 2015-2025)
  { canton: 'SZ', years: [2010, 2025], components: taxable }
];

const isDocumented = (canton: string, year: number, component: string) =>
  (documented[canton] ?? []).includes(component) ||
  documentedYears.some(
    (d) =>
      d.canton === canton &&
      year >= d.years[0] &&
      year <= d.years[1] &&
      d.components.includes(component)
  );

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
        !(nonMembers && c.includes('Church')) && isDocumented(fixture.location.Canton, year, c);
      return !check.accept(key, c, deltaOf(ours[c], estv[c]), allowed);
    })
    .map((c) => ({ case: name, component: c, ours: ours[c], estv: estv[c] }));
};

// 2026 and the older years 2010-2021 (verified when they were added, docs/tax-years.md)
test.each([...Array.from({ length: 2021 - 2010 + 1 }, (_, i) => 2010 + i), 2026])(
  'the gross income reference set %i exists',
  (year) => expect(fixtureFiles).toContain(`${year}.json`)
);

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
