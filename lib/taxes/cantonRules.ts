/**
 * Canton specific rules which are not part of the ESTV export data (tarifs, factors).
 *
 * Every rule references its legal basis by an ID of the register docs/legal-references.md
 * (e.g. [TI-LT-290]). Where the law is unambiguous, the law is applied, even if the official ESTV
 * calculator deviates (deviations: docs/legal-references.md and
 * lib/taxes/test/estvKnownDeviations.ts). Rules without a legal source found are taken from the
 * ESTV calculator (verified with data/fixtures/, lib/taxes/test/estvFixtures.test.ts).
 */
import {
  vsCommunalIndexation,
  vsCommunalIndexationFirstYear
} from './cantonData/vsCommunalIndexation';
import { TaxConfession } from './typesClient';

// Canton IDs as used by ESTV
export const CANTON = {
  BL: 5,
  GE: 8,
  GL: 9,
  GR: 10,
  JU: 11,
  LU: 12,
  NE: 13,
  NW: 14,
  SH: 17,
  SO: 18,
  SZ: 19,
  TI: 21,
  UR: 22,
  VD: 23,
  VS: 24
} as const;

/** Returns the value of the latest year <= year (values stay valid until they change) */
const byYear = <T>(values: Record<number, T>, year: number): T | undefined => {
  const years = Object.keys(values)
    .map(Number)
    .filter((y) => y <= year);
  return years.length > 0 ? values[Math.max(...years)] : undefined;
};

/* -------------------------------------------------------------------------------------------
 * Splitting / rate determining income
 * ----------------------------------------------------------------------------------------- */

/**
 * How the splitting (Teilsplitting / divisor) is applied for married people and single parents
 * (taken from the ESTV calculator, see docs/legal-references.md "Rules taken from the ESTV calculator"):
 * - 'tax': tax of (income / divisor, rounded down to 100) multiplied by the divisor (default)
 * - 'rate': the rate of (income / divisor, rounded down to 100) is applied to the full income
 * - 'exact': like 'tax', but without rounding the divided income
 */
export type SplittingMethod = 'tax' | 'rate' | 'exact';

const splittingMethods: Record<number, SplittingMethod> = {
  [CANTON.GL]: 'rate',
  [CANTON.NW]: 'rate',
  [CANTON.SH]: 'rate',
  [CANTON.SZ]: 'rate',
  [CANTON.VD]: 'rate',
  [CANTON.GR]: 'exact',
  [CANTON.SO]: 'exact'
};

export const getSplittingMethod = (cantonId: number): SplittingMethod =>
  splittingMethods[cantonId] ?? 'tax';

/**
 * [SH-StG-38] SH Art. 38 Abs. 1 lit. n StG: "Für Einkommen über Fr. 210'100.00 beträgt der
 * Steuersatz einheitlich 9.9 Prozent" (for married couples: rate determining income = income / 1.9).
 * The ESTV calculator continues the tarif table instead (< 3 CHF difference at 1.2M).
 */
export const getUniformRateAboveThreshold = (cantonId: number, taxType: string) =>
  cantonId === CANTON.SH && taxType === 'EINKOMMENSSTEUER'
    ? { threshold: 210100, percent: 9.9 }
    : undefined;

/** [VD-LI-43] VD quotient familial: the divisor of the tarif is increased by 0.5 per child */
export const getAdditionalSplittingPerChild = (cantonId: number) =>
  cantonId === CANTON.VD ? 0.5 : 0;

/**
 * [VD-LI-43] VD LI art. 43 al. 3: the reduction of the rate determining income through the 0.5
 * parts per child is limited. Above the threshold L(n) = first + step * (n - 1) the rate
 * determining income is income / base - round(L(n) * (1 / base - 1 / (base + 0.5 n))), rounded
 * down to 100. Values of the VD "Instructions générales 2025" (code 820): 212'900, 236'500,
 * 260'100, ... The 2026 instructions are not published yet, the 2025 values are used for all years.
 * (The ESTV calculator applies 200'900 + 22'300 per child.)
 */
const vdQuotientChildCaps: Record<number, { first: number; step: number }> = {
  2022: { first: 212900, step: 23600 }
};

export const getQuotientChildCapThreshold = (cantonId: number, year: number, children: number) => {
  if (cantonId !== CANTON.VD || children <= 0) return undefined;
  const cap = byYear(vdQuotientChildCaps, year);
  return cap ? cap.first + cap.step * (children - 1) : undefined;
};

/**
 * [VS-LF] VS: compensation of the cold progression by indexing the rate determining income
 * (LF VS art. 32 al. 4 / art. 178 al. 5). Cantonal indexation per year (vs.ch), communal
 * indexation per municipality: cantonData/vsCommunalIndexation.ts.
 */
const vsCantonalIndexation: Record<number, number> = {
  2022: 160,
  2023: 164,
  2024: 167,
  2025: 173
};

export const getIncomeIndexation = (
  cantonId: number,
  year: number,
  locationId: number,
  target: 'KANTON' | 'GEMEINDE'
): number | undefined => {
  if (cantonId !== CANTON.VS) return undefined;
  if (target === 'KANTON') return byYear(vsCantonalIndexation, year);
  const values = vsCommunalIndexation[locationId];
  if (!values) return undefined;
  const index = Math.min(Math.max(year - vsCommunalIndexationFirstYear, 0), values.length - 1);
  return values[index];
};

/**
 * [VS-LF] Official calculation method (vs.ch "Calcul de l'impôt cantonal / communal"): the income
 * (rounded down to 100) is divided by 1.10 per step of 10 % and by 1.0x for the remainder,
 * truncated to the franc after each step ("au franc près sans arrondir et sans décimales").
 * The rate is then rounded to 4 decimals (see indexedRateDecimals).
 * (The ESTV calculator divides exactly and does not round the rate.)
 */
export const getIndexedRateIncome = (income: number, indexationPercent: number) => {
  const above = indexationPercent - 100;
  let rateIncome = Math.floor(income);
  for (let step = 0; step < Math.floor(above / 10); step++) {
    rateIncome = Math.floor(rateIncome / 1.1 + 1e-9);
  }
  if (above % 10 > 0) rateIncome = Math.floor(rateIncome / (1 + (above % 10) / 100) + 1e-9);
  return rateIncome;
};

/** [VS-LF] The rate (percent) of the indexed calculation is rounded to 4 decimals */
export const indexedRateDecimals = 4;

/* -------------------------------------------------------------------------------------------
 * Cantonal tax rates
 * ----------------------------------------------------------------------------------------- */

// [VD-LRIPP] VD: reduction of the cantonal income tax (LRIPP 2024-2026; 2027: initiative "Baisse
// d'impôts pour tous" accepted 27.9.2026, -12% on the cantonal income and fortune tax)
const vdCantonalIncomeFactors: Record<number, number> = {
  2022: 1,
  2024: 0.965,
  2025: 0.96,
  2026: 0.95,
  2027: 0.88
};
const vdCantonalFortuneFactors: Record<number, number> = { 2022: 1, 2027: 0.88 };

// [GE-LDIRPP-1] GE: art. 2 LCACant: 47.5 cantonal centimes additionnels (ESTV factor 147.5) and
// 1 centime additionnel for the aide à domicile on income and fortune (not part of the ESTV
// factors); art. 1 LDIRPP: "L'impôt direct sur le revenu ..., à l'exception des centimes
// additionnels communaux, est diminué de 12%" (applies to the aide à domicile centime as well;
// the ESTV calculator does not reduce it).
const geIncomeTaxReduction: Record<number, number> = { 2022: 0.12 };
const geCentimeAideADomicile = 1;

/** Effective cantonal income tax rate in percent of the simple tax */
export const getCantonIncomeTaxRate = (cantonId: number, year: number, rateCanton: number) => {
  switch (cantonId) {
    case CANTON.VD:
      return rateCanton * (byYear(vdCantonalIncomeFactors, year) ?? 1);
    case CANTON.GE:
      return (
        (rateCanton + geCentimeAideADomicile) * (1 - (byYear(geIncomeTaxReduction, year) ?? 0))
      );
    default:
      return rateCanton;
  }
};

/** Effective cantonal fortune tax rate in percent of the simple tax */
export const getCantonFortuneTaxRate = (cantonId: number, year: number, rateCanton: number) => {
  switch (cantonId) {
    case CANTON.VD:
      return rateCanton * (byYear(vdCantonalFortuneFactors, year) ?? 1);
    case CANTON.GE:
      return rateCanton + geCentimeAideADomicile;
    default:
      return rateCanton;
  }
};

/**
 * [GE-LIPP-59] GE art. 59 al. 2 LIPP "impôt supplémentaire sur la fortune" (no centimes additionnels),
 * indexed yearly (RCEPF): [lower bound, per mille rate, cumulated tax at the lower bound].
 * 2024 and 2026: official RCEPF tables; 2022, 2023, 2025: derived from the legal rates and the
 * indexed bounds of the fortune tarif (same method reproduces the official 2024/2026 tables).
 * 2027 uses the 2026 table until the 2027 regulation is published.
 */
const geSupplementaryFortuneTax: Record<number, [number, number, number][]> = {
  2022: [
    [0, 0.0, 0.0],
    [112354, 0.1125, 0.0],
    [224707, 0.1375, 12.65],
    [337061, 0.3, 28.1],
    [449415, 0.325, 61.8],
    [674123, 0.525, 134.85],
    [898830, 0.5625, 252.8],
    [1123537, 0.8, 379.2],
    [1348245, 0.85, 558.95],
    [1685306, 1.125, 845.45],
    [3370612, 1.35, 2741.4]
  ],
  2023: [
    [0, 0.0, 0.0],
    [114621, 0.1125, 0.0],
    [229240, 0.1375, 12.9],
    [343861, 0.3, 28.65],
    [458481, 0.325, 63.05],
    [687722, 0.525, 137.55],
    [916962, 0.5625, 257.9],
    [1146202, 0.8, 386.85],
    [1375443, 0.85, 570.25],
    [1719304, 1.125, 862.55],
    [3438608, 1.35, 2796.75]
  ],
  2024: [
    [0, 0.0, 0.0],
    [117319, 0.1125, 0.0],
    [234637, 0.1375, 13.2],
    [351956, 0.3, 29.35],
    [469273, 0.325, 64.55],
    [703911, 0.525, 140.8],
    [938548, 0.5625, 264.0],
    [1173185, 0.8, 396.0],
    [1407821, 0.85, 583.7],
    [1759777, 1.125, 882.85],
    [3519554, 1.35, 2862.6]
  ],
  2025: [
    [0, 0.0, 0.0],
    [118398, 0.0956, 0.0],
    [236795, 0.1169, 11.3],
    [355193, 0.255, 25.15],
    [473591, 0.2763, 55.35],
    [710387, 0.4463, 120.8],
    [947182, 0.4781, 226.5],
    [1183977, 0.68, 339.7],
    [1420773, 0.7225, 500.7],
    [1775966, 0.9563, 757.35],
    [3551932, 1.1475, 2455.7]
  ],
  2026: [
    [0, 0.0, 0.0],
    [118722, 0.0956, 0.0],
    [237443, 0.1169, 11.35],
    [356165, 0.255, 25.25],
    [474886, 0.2763, 55.5],
    [712330, 0.4463, 121.1],
    [949772, 0.4781, 227.05],
    [1187215, 0.68, 340.55],
    [1424658, 0.7225, 502.0],
    [1780823, 0.9563, 759.35],
    [3561646, 1.1475, 2462.35]
  ]
};

/** Additional cantonal fortune tax which is not based on the simple tax */
export const getAdditionalCantonFortuneTax = (cantonId: number, year: number, fortune: number) => {
  if (cantonId !== CANTON.GE || fortune <= 0) return 0;
  const table = byYear(geSupplementaryFortuneTax, year);
  if (!table) return 0;
  const [lower, perMille, cumulated] = [...table].reverse().find(([l]) => fortune > l) ?? [0, 0, 0];
  return cumulated + ((fortune - lower) * perMille) / 1000;
};

/* -------------------------------------------------------------------------------------------
 * Reductions of the tax amount
 * ----------------------------------------------------------------------------------------- */

/**
 * Reduction of the tax amount per child
 * - target 'simple': reduces the simple tax, base of canton, municipal and roman catholic church
 *   tax ([BL-StG-34] § 34 Abs. 4 StG: 750 per child)
 * - target 'canton': reduces only the cantonal income tax ([NE-LCdir-40] art. 40c: 200 per child;
 *   [VS-LF] art. 31a LF: 300 per child, after the family rebate)
 */
const childTaxReductions: Record<number, { target: 'simple' | 'canton'; amount: number }> = {
  [CANTON.BL]: { target: 'simple', amount: 750 },
  [CANTON.NE]: { target: 'canton', amount: 200 },
  [CANTON.VS]: { target: 'canton', amount: 300 }
};

export const getChildTaxReduction = (cantonId: number) => childTaxReductions[cantonId];

/**
 * [VS-LF] VS family rebate (art. 32 al. 3 lit. a / art. 178 al. 3 lit. a LF): the cantonal and the
 * municipal income tax (after the coefficient) of married couples and taxpayers with children
 * are reduced by 35%, with a minimum and maximum amount indexed yearly (art. 236 LF).
 */
const vsFamilyRebates: Record<number, { percent: number; min: number; max: number }> = {
  2022: { percent: 35, min: 650, max: 4680 },
  2023: { percent: 35, min: 670, max: 4790 },
  2024: { percent: 35, min: 680, max: 4870 },
  2025: { percent: 35, min: 680, max: 4900 },
  2027: { percent: 35, min: 690, max: 4970 }
};

export const getFamilyTaxRebate = (cantonId: number, year: number) =>
  cantonId === CANTON.VS ? byYear(vsFamilyRebates, year) : undefined;

/**
 * [VS-LF] art. 32 al. 3 lit. c LF: "Les déductions prévues aux lettres a et b ne sont pas accordées
 * aux personnes vivant en union libre" (the ESTV calculator grants them to cohabiting couples with
 * children).
 */
export const isFamilyTaxRebateEligible = (relationship: string, children: number) =>
  relationship === 'm' || relationship === 'rp' || (relationship === 's' && children > 0);

/** [VS-LF] art. 32 al. 6 LF: minimum cantonal income tax of 10 CHF */
export const getMinimumCantonIncomeTax = (cantonId: number) => (cantonId === CANTON.VS ? 10 : 0);

/**
 * Maximum burden of the income taxes in percent of the taxable income. The components are
 * reduced proportionally (rounded to the franc before and after, as ESTV does).
 * - [LU-StG-62] § 62 Abs. 1 StG: canton + municipality + church max. 22.8% (single tarif) / 22.4%
 *   (married or with children).
 * - [VD-LICom-8] art. 8 al. 1 LICom: canton + municipality max. 30%.
 */
export const getMaximumIncomeTaxBurden = (cantonId: number, isFamily: boolean) => {
  if (cantonId === CANTON.LU) return { percent: isFamily ? 22.4 : 22.8, includesChurch: true };
  if (cantonId === CANTON.VD) return { percent: 30, includesChurch: false };
  return undefined;
};

/**
 * [LU-StG-62] § 62 Abs. 2 StG: the fortune taxes of canton, municipality and church may not exceed
 * 3.0 per mille of the taxable fortune (§ 259c: 3.5 per mille in 2020-2023). The components are
 * reduced proportionally. (Not applied by the ESTV calculator.)
 */
const luFortuneTaxCaps: Record<number, number> = { 2020: 3.5, 2024: 3.0 };

export const getMaximumFortuneTaxBurden = (cantonId: number, year: number) => {
  if (cantonId !== CANTON.LU) return undefined;
  const perMille = byYear(luFortuneTaxCaps, year);
  return perMille !== undefined ? { perMille, includesChurch: true } : undefined;
};

/**
 * [TI-LT-290] TI Legge tributaria Art. 290: "L'imposta personale ammonta a 40 franchi l'anno.
 * I coniugi devono ciascuno l'intera imposta personale." (The ESTV calculator shows 20 per person
 * in most municipalities.) Statutory amounts override the personal taxes probed from ESTV.
 */
export const getStatutoryPersonalTax = (cantonId: number) =>
  cantonId === CANTON.TI ? { amount: 40, perPerson: true } : undefined;

/* -------------------------------------------------------------------------------------------
 * Church taxes
 * ----------------------------------------------------------------------------------------- */

/**
 * Base of the church tax, the church tax is the base multiplied by the church rate (percent)
 * - 'simple': simple tax (default)
 * - 'cantonTax': cantonal tax ([JU-LREE-17] "en pour cent des impôts de l'Etat")
 * - 'cityTax': municipal tax ([VS-LF] LREE VS art. 14 al. 2, after the family rebate)
 * - 'taxable': taxable income resp. fortune multiplied by the given factors:
 *   [UR-StG-42-57] 1% of the income, 0.3 per mille of the fortune;
 *   [BL-KirchG-8a] reformed, christ catholic: percent of the income and per mille of the fortune.
 *   The reduction of the fortune by 7'500 per child is taken from the ESTV calculator (no legal
 *   source found).
 */
export type ChurchTaxBase =
  | { type: 'simple' }
  | { type: 'cantonTax' }
  | { type: 'cityTax' }
  | {
      type: 'taxable';
      incomeFactor: number;
      fortuneFactor: number;
      fortuneReductionPerChild?: number;
    };

export const getChurchTaxBase = (
  cantonId: number,
  confession: Exclude<TaxConfession, 'other'>
): ChurchTaxBase => {
  if (cantonId === CANTON.JU) return { type: 'cantonTax' };
  if (cantonId === CANTON.VS) return { type: 'cityTax' };
  if (cantonId === CANTON.UR) return { type: 'taxable', incomeFactor: 0.01, fortuneFactor: 0.0003 };
  if (cantonId === CANTON.BL && confession !== 'roman')
    return { type: 'taxable', incomeFactor: 1, fortuneFactor: 0.1, fortuneReductionPerChild: 7500 };
  return { type: 'simple' };
};

/* -------------------------------------------------------------------------------------------
 * Rounding
 * ----------------------------------------------------------------------------------------- */

/**
 * [ROUND] Rounding (down) of the taxable amounts before applying the tarif:
 * - income: 100 ([UR-StG-40-55] UR Art. 40, LU § 57 Abs. 3, SH Art. 38 Abs. 4, ...)
 * - fortune: 1'000 ([UR-StG-40-55] UR Art. 55, LU § 60 Abs. 2, SH Art. 49, VS art. 179, ...)
 * - no rounding of the income in SO, GR, GE and of the fortune in SO, GE: no legal source found,
 *   taken from the ESTV calculator (verified with non-round amounts for all cantons).
 * The rate determining income of the splitting methods is always rounded down to 100.
 */
const incomeNotRounded = [CANTON.SO, CANTON.GR, CANTON.GE] as number[];
const fortuneNotRounded = [CANTON.SO, CANTON.GE] as number[];

export const getTaxableAmountRounding = (
  cantonId: number,
  taxType: 'EINKOMMENSSTEUER' | 'VERMOEGENSSTEUER'
) => {
  if (taxType === 'EINKOMMENSSTEUER') return incomeNotRounded.includes(cantonId) ? 1 : 100;
  return fortuneNotRounded.includes(cantonId) ? 1 : 1000;
};
