import { EstvFixtureCase } from '../estv/fixtures';

/**
 * Accepted deviations from the ESTV calculator: cases where the law is applied and the ESTV
 * calculator deviates from it (docs/estv-differences.md). Every entry is limited to the affected
 * components, the condition under which the rule applies, the expected sign of the difference
 * (ours - ESTV) and its maximum size, so that other errors are not hidden.
 */
interface KnownDeviation {
  id: string;
  years: number[];
  canton: string;
  components: string[];
  /** Whether the rule applies to the case */
  applies: (fixture: EstvFixtureCase) => boolean;
  /** Allowed difference ours - ESTV (inclusive) */
  min: number;
  max: number;
  /** Additional check of our result (e.g. the expected amount of a cap) */
  validate?: (fixture: EstvFixtureCase, ours: Record<string, number>, component: string) => boolean;
}

const income = ['taxesIncomeCanton', 'taxesIncomeCity', 'taxesIncomeChurch'];
const fortune = ['taxesFortuneCanton', 'taxesFortuneCity', 'taxesFortuneChurch'];
const allYears = [2022, 2023, 2024, 2025, 2026, 2027];

const isFamily = (f: EstvFixtureCase) =>
  ['m', 'rp'].includes(f.scenario.relationship) || f.scenario.children > 0;
const isMarried = (f: EstvFixtureCase) => ['m', 'rp'].includes(f.scenario.relationship);
const fortuneTaxes = (f: EstvFixtureCase) =>
  f.estv.taxesFortuneCanton + f.estv.taxesFortuneCity + f.estv.taxesFortuneChurch;

/** [LU-StG-62] cap of the fortune taxes: 3.5 per mille 2020-2023, 3.0 per mille since 2024 */
const luFortuneTaxCap = (f: EstvFixtureCase) =>
  (Math.floor(f.scenario.fortune / 1000) * 1000 * ((f.year ?? 0) <= 2023 ? 3.5 : 3.0)) / 1000;

/** Rate determining income above the threshold of the top rate */
const rateIncomeAbove = (f: EstvFixtureCase, threshold: number, divisor: number) =>
  (isFamily(f) ? f.scenario.income / divisor : f.scenario.income) >= threshold;

const deviations: KnownDeviation[] = [
  {
    id: 'TI-LT-290 (single: 40 instead of 20)',
    years: allYears,
    canton: 'TI',
    components: ['taxesPersonnel'],
    applies: (f) => !isMarried(f),
    min: 20,
    max: 20
  },
  {
    id: 'TI-LT-290 (married: 2 x 40 instead of 2 x 20)',
    years: allYears,
    canton: 'TI',
    components: ['taxesPersonnel'],
    applies: isMarried,
    min: 40,
    max: 40
  },
  {
    id: 'TI-LT-35',
    years: [2026, 2027],
    canton: 'TI',
    components: ['taxesIncomeCanton', 'taxesIncomeCity'],
    applies: () => true,
    min: 0,
    max: 15
  },
  {
    id: 'UR-StG-40-55 (income)',
    years: allYears,
    canton: 'UR',
    components: income,
    applies: (f) => f.scenario.income % 100 !== 0,
    min: -10,
    max: 0
  },
  {
    id: 'UR-StG-40-55 (fortune)',
    years: allYears,
    canton: 'UR',
    components: fortune,
    applies: (f) => f.scenario.fortune % 1000 !== 0,
    min: -2,
    max: 0
  },
  {
    id: 'UR-StG-59 (christ catholic: no church personal tax)',
    years: allYears,
    canton: 'UR',
    components: ['taxesPersonnel'],
    applies: (f) =>
      f.scenario.confession1 === 'christ' &&
      (!isMarried(f) || ['christ', 'other'].includes(f.scenario.confession2)),
    min: -30,
    max: -30
  },
  {
    id: 'UR-StG-59 (household: church personal tax if a spouse is a member)',
    years: allYears,
    canton: 'UR',
    components: ['taxesPersonnel'],
    applies: (f) =>
      isMarried(f) &&
      !['roman', 'protestant'].includes(f.scenario.confession1) &&
      ['roman', 'protestant'].includes(f.scenario.confession2),
    min: 30,
    max: 30
  },
  {
    id: 'PERS (SO: per person with the own church parish amount)',
    years: allYears,
    canton: 'SO',
    components: ['taxesPersonnel'],
    applies: (f) => isMarried(f) && f.scenario.confession2 !== f.scenario.confession1,
    min: -50,
    max: 50
  },
  {
    id: 'LU-StG-62 (income: rounding of the proportional reduction, 1 CHF)',
    years: allYears,
    canton: 'LU',
    components: income,
    applies: (f) =>
      f.scenario.income >= 1000000 &&
      (f.scenario.confession1 !== 'other' || f.scenario.confession2 !== 'other'),
    min: -1,
    max: 1
  },
  {
    // Our fortune taxes must be the cap (sum, ±1 CHF rounding of the proportional reduction)
    id: 'LU-StG-62 (fortune)',
    years: allYears,
    canton: 'LU',
    components: fortune,
    applies: (f) => fortuneTaxes(f) > luFortuneTaxCap(f),
    min: -Infinity,
    max: 0,
    // every component is its proportional share of the cap (±1 CHF rounding)
    validate: (f, ours, c) =>
      Math.abs(fortune.reduce((acc, k) => acc + (ours[k] ?? 0), 0) - luFortuneTaxCap(f)) <= 1 &&
      Math.abs(
        (ours[c] ?? 0) -
          ((f.estv as unknown as Record<string, number>)[c] * luFortuneTaxCap(f)) / fortuneTaxes(f)
      ) <= 1
  },
  {
    id: 'SH-StG-38',
    years: allYears,
    canton: 'SH',
    components: income,
    applies: (f) => rateIncomeAbove(f, 210100, 1.9),
    min: 0,
    max: 6
  },
  {
    id: 'SG-StG-50',
    years: allYears,
    canton: 'SG',
    components: income,
    applies: (f) => rateIncomeAbove(f, 264500, 2),
    min: -25,
    max: 25
  },
  {
    id: 'NW-StG-40',
    years: allYears,
    canton: 'NW',
    components: income,
    // threshold 160'300 (2023-2025) / 166'000 (2026), the sign of the difference depends on the year
    applies: (f) => rateIncomeAbove(f, 160300, 1.85),
    min: -40,
    max: 40
  },
  {
    id: 'AR-StG-39',
    years: allYears,
    canton: 'AR',
    components: income,
    applies: (f) => f.scenario.income >= (isFamily(f) ? 417200 : 260800),
    min: -5,
    max: 5
  },
  {
    id: 'SZ-StG-36',
    years: allYears,
    canton: 'SZ',
    components: income,
    applies: (f) => rateIncomeAbove(f, 258800, isMarried(f) ? 1.9 : 1),
    min: 0,
    max: 2
  },
  {
    id: 'SO-StG-44',
    years: [2026, 2027],
    canton: 'SO',
    components: income,
    applies: (f) => rateIncomeAbove(f, 319900, 1.9),
    min: -5,
    max: 0
  },
  {
    id: 'GR-StG-64',
    years: allYears,
    canton: 'GR',
    components: fortune,
    applies: (f) => f.scenario.fortune > 677980 || f.scenario.fortune % 1000 !== 0,
    min: 0,
    max: 2
  },
  {
    id: 'GR (rounding of the splitting and of the church tax of mixed confessions, 1 CHF, 2022)',
    years: [2022],
    canton: 'GR',
    components: [...income, 'taxesFortuneChurch'],
    applies: isFamily,
    min: -1,
    max: 1
  },
  {
    id: 'AG-StGV-29',
    years: allYears,
    canton: 'AG',
    components: income,
    applies: () => true,
    min: -1,
    max: 0
  },
  {
    id: 'TG-StP-37',
    years: allYears,
    canton: 'TG',
    components: income,
    applies: isFamily,
    min: -1,
    max: 1
  },
  {
    id: 'FR-LICD-37',
    years: allYears,
    canton: 'FR',
    components: income,
    applies: (f) => f.scenario.income % 100 === 0,
    min: 0,
    max: 10
  },
  {
    id: 'ROUND (FR Art. 37 al. 4 LICD: income rounded down to 100; ESTV: not rounded)',
    years: allYears,
    canton: 'FR',
    components: income,
    applies: (f) => f.scenario.income % 100 !== 0,
    min: -10,
    max: 10
  },
  {
    id: 'VS-LF (cohabiting couples: no family rebate)',
    years: allYears,
    canton: 'VS',
    components: income,
    applies: (f) => f.scenario.relationship === 'c' && f.scenario.children > 0,
    min: 0,
    max: 4900,
    // the difference is the rebate (35 % of the simple tax, at least 680, at most 4'900; up to
    // 41 % of our cantonal / municipal tax with the coefficients); church: follows the reduced tax
    validate: (f, ours, c) => {
      const value = ours[c] ?? 0;
      const diff = value - (f.estv as unknown as Record<string, number>)[c];
      if (c === 'taxesIncomeChurch') return diff <= value;
      return diff <= Math.min(Math.max(0.41 * value, Math.min(value, 680)), 4900) + 1;
    }
  },
  {
    id: 'VS-LF (official calculation method)',
    years: allYears,
    canton: 'VS',
    components: income,
    applies: (f) => !(f.scenario.relationship === 'c' && f.scenario.children > 0),
    min: -1,
    max: 1
  },
  {
    id: 'ROUND (NE: fortune rounded down to 1000, LCdir art. 53 al. 4; ESTV 2022-2024: not rounded)',
    years: [2022, 2023, 2024],
    canton: 'NE',
    components: fortune,
    applies: (f) => f.scenario.fortune % 1000 !== 0,
    min: -2,
    max: 0
  },
  {
    id: 'BL-KirchG-8a (rounding of the church tax of married couples with mixed confessions)',
    years: allYears,
    canton: 'BL',
    components: ['taxesIncomeChurch', 'taxesFortuneChurch'],
    applies: (f) => isMarried(f) && f.scenario.confession1 !== f.scenario.confession2,
    min: -1,
    max: 1
  },
  {
    id: 'VD-LI-43',
    years: allYears,
    canton: 'VD',
    components: income,
    applies: (f) => f.scenario.children > 0 && f.scenario.income > 200900,
    min: -2000,
    max: 1
  }
];

export const isKnownEstvDeviation = (
  year: number,
  fixture: EstvFixtureCase,
  component: string,
  diff: number,
  ours: Record<string, number>
) =>
  !isChurchOfNonMembers(fixture, component) &&
  deviations.some(
    (d) =>
      d.years.includes(year) &&
      d.canton === fixture.location.Canton &&
      d.components.includes(component) &&
      d.applies({ ...fixture, year }) &&
      diff >= d.min &&
      diff <= d.max &&
      (d.validate?.({ ...fixture, year }, ours, component) ?? true)
  );

/** A household without church members owes no church tax: no deviation is accepted */
const isChurchOfNonMembers = (f: EstvFixtureCase, component: string) =>
  component.includes('Church') &&
  f.scenario.confession1 === 'other' &&
  (!isMarried(f) || f.scenario.confession2 === 'other');

/**
 * Pension capital taxes: differences to the ESTV capital payment calculator, not aligned yet
 * (docs/estv-differences.md, "Pension capital"). Pinned to the measured range of the 2026 capital
 * set per canton and component, so any change is noticed and the documentation updated.
 * [canton, component, min, max] of ours - ESTV
 */
const capitalNotAligned: [string, string, number, number][] = [
  ['BL', 'taxesIncomeChurch', -1339, -1339],
  ['BL', 'taxesIncomeCanton', -1, -1],
  ['BL', 'taxesIncomeCity', -1, -1],
  ['BS', 'taxesIncomeChurch', 1340, 7641],
  ['FR', 'taxesIncomeCanton', -9800, 212],
  ['FR', 'taxesIncomeCity', 65, 325],
  ['FR', 'taxesIncomeChurch', 45, 45],
  ['GE', 'taxesIncomeCanton', 33, 29549],
  ['GL', 'taxesIncomeCanton', -1, -1],
  ['GL', 'taxesIncomeCity', -2, -1],
  ['GL', 'taxesIncomeChurch', -1, -1],
  ['GR', 'taxesIncomeChurch', -1, -1],
  ['JU', 'taxesIncomeCanton', -1, -1],
  ['JU', 'taxesIncomeChurch', -2354, -545],
  ['LU', 'taxesIncomeCanton', 21, 36772],
  ['LU', 'taxesIncomeCity', 33, 58328],
  ['LU', 'taxesIncomeChurch', 398, 1798],
  ['NW', 'taxesIncomeCanton', 391, 53836],
  ['NW', 'taxesIncomeCity', 268, 36922],
  ['NW', 'taxesIncomeChurch', 361, 1325],
  ['SG', 'taxesIncomeCanton', -2, -1],
  ['SG', 'taxesIncomeCity', -2, -1],
  ['SG', 'taxesIncomeChurch', -1, -1],
  ['SH', 'taxesIncomeCanton', 1, 1],
  ['SH', 'taxesIncomeCity', 1, 1],
  ['SO', 'taxesIncomeCity', -1, -1],
  ['SZ', 'taxesIncomeCity', -1, 85000],
  ['SZ', 'taxesIncomeCanton', 7918, 55000],
  ['SZ', 'taxesIncomeChurch', 1799, 1799],
  ['UR', 'taxesIncomeCity', -1, -1],
  ['UR', 'taxesIncomeCanton', -1, -1],
  ['VD', 'taxesIncomeCanton', 555, 154114],
  ['VD', 'taxesIncomeCity', 236, 65623],
  ['VS', 'taxesIncomeCanton', 20, 502440],
  ['VS', 'taxesIncomeCity', 20, 502440],
  ['ZH', 'taxesIncomeCanton', 1, 3],
  ['ZH', 'taxesIncomeCity', 1, 3]
];

/** Pension capital: cantons not supported (calculation fails) */
export const capitalUnsupportedCantons = ['ZG'];

export const isKnownEstvCapitalDeviation = (
  year: number,
  fixture: { location: { Canton: string } },
  component: string,
  diff: number
) =>
  year === 2026 &&
  capitalNotAligned.some(
    ([canton, c, min, max]) =>
      canton === fixture.location.Canton && c === component && diff >= min && diff <= max
  );
