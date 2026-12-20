import { getTaxTarifTable } from '../tarif/provider';
import { getRateDeterminingIncome, getTaxTarifGroup, getTopBracket } from '../tarif';
import { getQuotientChildCapThreshold } from '../cantonRules';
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
// all tax years with ESTV reference data (data/fixtures/<year>-coverage.json)
const allYears = Array.from({ length: 2027 - 2010 + 1 }, (_, i) => 2010 + i);

const isFamily = (f: EstvFixtureCase) =>
  ['m', 'rp'].includes(f.scenario.relationship) || f.scenario.children > 0;
const isMarried = (f: EstvFixtureCase) => ['m', 'rp'].includes(f.scenario.relationship);
const fortuneTaxes = (f: EstvFixtureCase) =>
  f.estv.taxesFortuneCanton + f.estv.taxesFortuneCity + f.estv.taxesFortuneChurch;

/**
 * [LU-StG-62] cap of the fortune taxes: 3.5 per mille 2020-2023, else 3.0 per mille of the taxable
 * fortune; 2010: 3.3 per mille of a net wealth above 200'000 (the fortune entered)
 */
const luFortuneTaxCap = (f: EstvFixtureCase) => {
  const year = f.year ?? 0;
  if (year <= 2010)
    return f.scenario.fortune > 200000 ? (f.scenario.fortune * 3.3) / 1000 : Infinity;
  return (
    (Math.floor(f.scenario.fortune / 1000) * 1000 * (year >= 2020 && year <= 2023 ? 3.5 : 3.0)) /
    1000
  );
};

/** Start of the top bracket of the income tarif (the data of the year is loaded by the test) */
const topRateThreshold = (cantonId: number, year: number, f: EstvFixtureCase) => {
  const group = getTaxTarifGroup(f.scenario.relationship, f.scenario.children);
  const [tarif] = getTaxTarifTable(cantonId, year, 'EINKOMMENSSTEUER', group);
  return getTopBracket(tarif)?.threshold ?? Infinity;
};

/** Rate determining income above the threshold of the top rate */
const rateIncomeAbove = (f: EstvFixtureCase, threshold: number, divisor: number) =>
  (isFamily(f) ? f.scenario.income / divisor : f.scenario.income) >= threshold;

const deviations: KnownDeviation[] = [
  {
    // 40 per person from 2016 (until 2015 20, as ESTV)
    id: 'TI-LT-290 (single: 40 instead of 20)',
    years: allYears.filter((year) => year >= 2016),
    canton: 'TI',
    components: ['taxesPersonnel'],
    applies: (f) => !isMarried(f),
    min: 20,
    max: 20
  },
  {
    id: 'TI-LT-290 (married: 2 x 40 instead of 2 x 20)',
    years: allYears.filter((year) => year >= 2016),
    canton: 'TI',
    components: ['taxesPersonnel'],
    applies: isMarried,
    min: 40,
    max: 40
  },
  {
    // the ESTV export has the municipal multiplier of Hundwil 2013 as 43 instead of 430
    // (taxFactorCorrections in factor/provider.ts): our municipal tax is ten times the ESTV one
    id: 'AR-HUNDWIL-2013',
    years: [2013],
    canton: 'AR',
    components: ['taxesIncomeCity'],
    applies: (f) => f.location.BfsID === 3002,
    min: 0,
    max: Infinity,
    // the ESTV amount is rounded to the franc: ten times it is within CHF 5 of ours
    validate: (f, ours, component) => Math.abs(ours[component] - 10 * f.estv.taxesIncomeCity) <= 5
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
    // ESTV 2013 Zullwil (BfsID 2622): single 40 (church members 50), married 2 x 30 plus 10 per
    // church member; the export of the probe (MarriedRoman 80) is read as one amount per household
    id: 'PERS (SO 2013 Zullwil: married couples 2 x 30)',
    years: [2013],
    canton: 'SO',
    components: ['taxesPersonnel'],
    applies: (f) => f.location.BfsID === 2622 && isMarried(f),
    min: -30,
    max: -20
  },
  {
    // ESTV 2010: the church fortune tax is 4/3 of the cantonal simple fortune tax times the church
    // rate (church income tax and cantonal fortune tax as here); 2011: as here
    id: 'ESTV 2010 UR (church fortune tax 4/3)',
    years: [2010],
    canton: 'UR',
    components: ['taxesFortuneChurch'],
    applies: () => true,
    min: -Infinity,
    max: 0,
    validate: (f, ours) =>
      Math.abs((ours.taxesFortuneChurch * 4) / 3 - f.estv.taxesFortuneChurch) <= 3
  },
  {
    // ESTV 2010: the 23 % limit of the income taxes on the unrounded taxable income (312'345:
    // 71'839), ours on the income rounded down to 100 (71'829, shared proportionally)
    id: 'LU 2010 (limit of the income taxes on the unrounded income)',
    years: [2010],
    canton: 'LU',
    components: income,
    applies: (f) => f.scenario.income % 100 !== 0,
    min: -6,
    max: 0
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
    // ESTV applies the cap too (2020-2021: sum 1 CHF below it): our sum is the cap
    id: 'LU-StG-62 (fortune: rounding of the proportional reduction, 1 CHF)',
    years: allYears,
    canton: 'LU',
    components: fortune,
    applies: (f) =>
      fortuneTaxes(f) >= luFortuneTaxCap(f) - 1 && fortuneTaxes(f) <= luFortuneTaxCap(f),
    min: -1,
    max: 1,
    validate: (f, ours) =>
      Math.abs(fortune.reduce((acc, k) => acc + (ours[k] ?? 0), 0) - luFortuneTaxCap(f)) <= 1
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
    // threshold of the top rate of the tarif of the year (e.g. 166'000 in 2026)
    applies: (f) => {
      const year = f.year ?? 2026;
      const group = getTaxTarifGroup(f.scenario.relationship, f.scenario.children);
      const rateIncome = getRateDeterminingIncome(
        14,
        year,
        group,
        'EINKOMMENSSTEUER',
        f.scenario.income,
        {
          children: f.scenario.children
        }
      );
      return rateIncome >= topRateThreshold(14, year, f);
    },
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
    // until 2014 the tarif ends with 3.9 % before the 3.65 % on the whole income (canton and
    // municipalities): ESTV continues the tarif, ours applies 3.65 % to the whole income (ESTV 2014,
    // single, 1'250'000: 54'736, ours 54'750)
    id: 'SZ-StG-36 (until 2014)',
    years: allYears.filter((year) => year <= 2014),
    canton: 'SZ',
    components: income,
    // (the threshold 225'800 in 2014; up to about 26 CHF per 100 % of the tax rate)
    applies: (f) => f.scenario.income > 200000,
    min: 0,
    max: 60
  },
  {
    // ESTV until 2014: the rate determining income of households with the divisor 1.9 is not
    // rounded down to 100 (ESTV 2014, married, 47'350: 1'226, ours with 24'800: 1'224); from 2015
    // ESTV rounds as here
    id: 'SZ (rate determining income not rounded, until 2014)',
    years: allYears.filter((year) => year <= 2014),
    canton: 'SZ',
    components: income,
    applies: isFamily,
    min: -8,
    max: 0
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
    id: 'GR (rounding of the splitting and of the church tax, 1 CHF, until 2022)',
    years: allYears.filter((year) => year <= 2022),
    canton: 'GR',
    components: [...income, 'taxesFortuneChurch'],
    applies: (f) => isFamily(f) || (f.year ?? 0) < 2022,
    min: -1,
    max: 1
  },
  {
    // ESTV 2015, Vaz/Obervaz, fortune 250'000: municipal fortune tax 1 CHF lower
    id: 'GR (rounding of the municipal fortune tax, 1 CHF, until 2015)',
    years: allYears.filter((year) => year <= 2015),
    canton: 'GR',
    components: ['taxesFortuneCity'],
    applies: () => true,
    min: 0,
    max: 1
  },
  {
    id: 'SZ (rounding of the municipal tax of low incomes, 1 CHF, until 2019)',
    years: allYears.filter((year) => year <= 2019),
    canton: 'SZ',
    components: ['taxesIncomeCity'],
    applies: (f) => f.scenario.income < 20000,
    min: -1,
    max: 0
  },
  {
    // ESTV 2019 Riehen (BfsID 2703): the municipal rates implied by ESTV vary with the amount
    // (fortune 42.95-47.11 %, income 40 % up to 200'000 and less above); 2018 and 2020 constant as
    // the published rates (income 40 %, fortune 47 % / 46 %). Ours: the published rates.
    id: 'ESTV 2019 Riehen (inconsistent municipal rates)',
    years: [2019],
    canton: 'BS',
    components: ['taxesIncomeCity', 'taxesFortuneCity'],
    applies: (f) => f.location.BfsID === 2703,
    min: -100,
    max: 2000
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
    id: 'ROUND (FR: fortune rounded down to 1000; ESTV until 2020: not rounded)',
    years: allYears.filter((year) => year <= 2020),
    canton: 'FR',
    components: fortune,
    applies: (f) => f.scenario.fortune % 1000 !== 0,
    min: -2,
    max: 0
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
      if (c === 'taxesIncomeChurch') {
        // VS: the church tax follows the municipal tax, at most the share of its rebate
        const estv = f.estv as unknown as Record<string, number>;
        const cityOurs = ours.taxesIncomeCity ?? 0;
        const rebateShare = cityOurs > 0 ? (cityOurs - estv.taxesIncomeCity) / cityOurs : 0;
        // rounding tolerance only if there is a rebate
        return diff === 0 || (rebateShare > 0 && diff >= 0 && diff <= value * rebateShare + 1);
      }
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
    id: 'ROUND (NE: fortune rounded down to 1000, LCdir art. 53 al. 4; ESTV until 2024: not rounded)',
    years: allYears.filter((year) => year <= 2024),
    canton: 'NE',
    components: fortune,
    applies: (f) => f.scenario.fortune % 1000 !== 0,
    min: -2,
    max: 0
  },
  {
    id: 'NE (rounding of the municipal and church fortune tax, 1 CHF, until 2020)',
    years: allYears.filter((year) => year <= 2020),
    canton: 'NE',
    components: ['taxesFortuneCity', 'taxesFortuneChurch'],
    applies: () => true,
    min: -1,
    max: 0
  },
  {
    // ESTV 2016: single parent with 3 children, 1'250'000 (top rate): church income tax 1 CHF higher
    id: 'NE (rounding of the church income tax at the top rate, 1 CHF, until 2016)',
    years: allYears.filter((year) => year <= 2016),
    canton: 'NE',
    components: ['taxesIncomeChurch'],
    applies: (f) => f.scenario.income >= 1000000,
    min: -1,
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
    // above the lower of both child cap thresholds (ours per year, ESTV 200'900 + 22'300 per child)
    applies: (f) => {
      const children = f.scenario.children;
      if (children <= 0) return false;
      const ours = getQuotientChildCapThreshold(23, f.year ?? 2026, children) ?? Infinity;
      const estv = 200900 + 22300 * (children - 1);
      return f.scenario.income > Math.min(ours, estv);
    },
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
export const isChurchOfNonMembers = (f: EstvFixtureCase, component: string) =>
  component.includes('Church') &&
  f.scenario.confession1 === 'other' &&
  (!isMarried(f) || f.scenario.confession2 === 'other');

/** Pension capital: cantons not supported (every case fails with the documented error) */
export const capitalUnsupported: { canton: string; years: number[]; error: string }[] = [
  // [BL-StG-36] 2010-2013: rate of the annual benefit; the conversion table (BL KM 356 of 2002 or
  // the federal table of 2006) and its rounding were not found
  ...[2010, 2011, 2012, 2013].map((year) => ({
    canton: 'BL',
    years: [year],
    error: `Pension capital taxes are not available for the tax year ${year} in canton 5 (supported from 2014)`
  }))
];
