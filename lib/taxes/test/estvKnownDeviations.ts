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

/**
 * Gross incomes: differences to the ESTV calculator (API_calculateDetailedTaxes), mainly canton
 * specific deductions of the ESTV data that are not mapped yet (docs/estv-differences.md, "Gross
 * incomes"). Pinned to the measured range of the 2026 set per canton and component.
 * [canton, component, min, max] of ours - ESTV
 */
const detailedNotAligned: [string, string, number, number][] = [
  ['AG', 'taxableIncomeCanton', 3000, 18600],
  ['AG', 'taxesIncomeCanton', -1, 1543],
  ['AG', 'taxesIncomeCity', -1, 1438],
  ['AI', 'taxableIncomeCanton', 2388, 19830],
  ['AI', 'taxesIncomeCanton', 162, 1627],
  ['AI', 'taxesIncomeCity', 94, 949],
  ['AI', 'taxesIncomeChurch', 39, 45],
  ['AR', 'taxableIncomeCanton', 2400, 19020],
  ['AR', 'taxesIncomeCanton', 143, 1690],
  ['AR', 'taxesIncomeCity', 178, 2100],
  ['AR', 'taxesIncomeChurch', 30, 42],
  ['BE', 'taxableIncomeCanton', 2400, 7646],
  ['BE', 'taxesIncomeCanton', 271, 972],
  ['BE', 'taxesIncomeCity', 159, 572],
  ['BE', 'taxesIncomeChurch', 23, 50],
  ['BL', 'taxesIncomeChurch', 1, 1],
  ['BS', 'taxableIncomeCanton', -13063, 19500],
  ['BS', 'taxesIncomeCanton', -1365, 2047],
  ['BS', 'taxesIncomeCity', -1365, 2047],
  ['BS', 'taxableFortuneCanton', -75000, -75000],
  ['BS', 'taxesFortuneCanton', -51, -51],
  ['BS', 'taxesFortuneCity', -51, -51],
  ['FR', 'taxableIncomeCanton', 4560, 25720],
  ['FR', 'taxesIncomeCanton', 602, 3011],
  ['FR', 'taxesIncomeCity', 408, 2038],
  ['FR', 'taxesIncomeChurch', 54, 119],
  ['FR', 'taxableFortuneCanton', 5000, 5000],
  ['FR', 'taxesFortuneCanton', 13, 13],
  ['FR', 'taxesFortuneCity', 8, 8],
  ['FR', 'taxesFortuneChurch', 3, 3],
  ['GE', 'taxableIncomeCanton', 4560, 11520],
  ['GE', 'taxesIncomeCanton', 145, 1795],
  ['GE', 'taxesIncomeCity', 55, 687],
  ['GE', 'taxesIncomeChurch', 97, 207],
  ['GL', 'taxableIncomeCanton', -400, -400],
  ['GL', 'taxesIncomeCanton', -30, -30],
  ['GL', 'taxesIncomeCity', -31, -31],
  ['GR', 'taxableIncomeCanton', 9940, 27480],
  ['GR', 'taxesIncomeCanton', 552, 2475],
  ['GR', 'taxesIncomeCity', 419, 1884],
  ['JU', 'taxableIncomeCanton', 4100, 28440],
  ['JU', 'taxesIncomeCanton', 368, 3723],
  ['JU', 'taxesIncomeCity', 258, 2613],
  ['JU', 'taxesIncomeChurch', 46, 153],
  ['LU', 'taxableIncomeCanton', 2000, 4445],
  ['LU', 'taxesIncomeCanton', 131, 294],
  ['LU', 'taxesIncomeCity', 207, 466],
  ['LU', 'taxesFortuneCanton', -9, -2],
  ['LU', 'taxesFortuneCity', -15, -3],
  ['LU', 'taxesFortuneChurch', -3, -1],
  ['NE', 'taxableIncomeCanton', 2100, 14600],
  ['NE', 'taxesIncomeCanton', 299, 2249],
  ['NE', 'taxesIncomeCity', 164, 1234],
  ['NW', 'taxableIncomeCanton', 1388, 9065],
  ['NW', 'taxesIncomeCanton', 101, 694],
  ['NW', 'taxesIncomeCity', 70, 476],
  ['NW', 'taxesIncomeChurch', 38, 59],
  ['OW', 'taxableIncomeCanton', 10000, 15700],
  ['OW', 'taxesIncomeCanton', 585, 919],
  ['OW', 'taxesIncomeCity', 873, 1371],
  ['OW', 'taxesIncomeChurch', 122, 153],
  ['SG', 'taxableIncomeCanton', 2400, 26400],
  ['SG', 'taxesIncomeCanton', 151, 2218],
  ['SG', 'taxesIncomeCity', 166, 2429],
  ['SG', 'taxesIncomeChurch', 36, 53],
  ['SH', 'taxableIncomeCanton', 1200, 2850],
  ['SH', 'taxesIncomeCanton', 58, 107],
  ['SH', 'taxesIncomeCity', 86, 162],
  ['SO', 'taxableIncomeCanton', 700, 1400],
  ['SO', 'taxesIncomeCanton', 47, 146],
  ['SO', 'taxesIncomeCity', 51, 157],
  ['SZ', 'taxableIncomeCanton', 5554, 33800],
  ['SZ', 'taxesIncomeCanton', 160, 1264],
  ['SZ', 'taxesIncomeCity', 247, 1953],
  ['SZ', 'taxesIncomeChurch', 67, 67],
  ['TG', 'taxableIncomeCanton', 7400, 14800],
  ['TG', 'taxesIncomeCanton', 1, 1129],
  ['TG', 'taxesIncomeCity', 747, 1813],
  ['TI', 'taxesIncomeCanton', 4, 13],
  ['TI', 'taxesIncomeCity', 3, 13],
  ['TI', 'taxesPersonnel', 20, 40],
  ['UR', 'taxesIncomeCanton', -1090, 1083],
  ['UR', 'taxesIncomeCity', -1036, 1029],
  ['UR', 'taxesIncomeChurch', -1, -1],
  ['UR', 'taxableIncomeCanton', -15300, 15300],
  ['UR', 'taxesFortuneCanton', -1, -1],
  ['VD', 'taxableIncomeCanton', 4560, 23323],
  ['VD', 'taxesIncomeCanton', 678, 2652],
  ['VD', 'taxesIncomeCity', 304, 1189],
  ['VS', 'taxableIncomeCanton', 7860, 21010],
  ['VS', 'taxesIncomeCanton', 500, 1775],
  ['VS', 'taxesIncomeCity', -1, 1381],
  ['ZG', 'taxableIncomeCanton', 2082, 45799],
  ['ZG', 'taxesIncomeCanton', 41, 1302],
  ['ZG', 'taxesIncomeCity', 25, 793],
  ['ZG', 'taxesIncomeChurch', 20, 52]
];

export const isKnownEstvDetailedDeviation = (
  year: number,
  fixture: { location: { Canton: string } },
  component: string,
  diff: number
) =>
  year === 2026 &&
  detailedNotAligned.some(
    ([canton, c, min, max]) =>
      canton === fixture.location.Canton && c === component && diff >= min && diff <= max
  );
