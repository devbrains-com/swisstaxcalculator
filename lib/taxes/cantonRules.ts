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
  vsCommunalIndexationFirstYear,
  vsCommunalIndexationHistory,
  vsCommunalIndexationHistoryFirstYear
} from './cantonData/vsCommunalIndexation';
import { TaxConfession } from './typesClient';

// Canton IDs as used by ESTV
export const CANTON = {
  AG: 1,
  AI: 2,
  FR: 7,
  AR: 3,
  BE: 4,
  BS: 6,
  BL: 5,
  GE: 8,
  GL: 9,
  GR: 10,
  JU: 11,
  LU: 12,
  NE: 13,
  NW: 14,
  OW: 15,
  SG: 16,
  SH: 17,
  SO: 18,
  SZ: 19,
  TG: 20,
  TI: 21,
  UR: 22,
  VD: 23,
  VS: 24,
  ZG: 25,
  ZH: 26
} as const;

/** Returns the value of the latest year <= year (values stay valid until they change) */
const sortedYears = new WeakMap<object, number[]>();

export const byYear = <T>(values: Record<number, T>, year: number): T | undefined => {
  let years = sortedYears.get(values);
  if (!years) {
    years = Object.keys(values)
      .map(Number)
      .sort((a, b) => b - a);
    sortedYears.set(values, years);
  }
  const applicable = years.find((y) => y <= year);
  return applicable === undefined ? undefined : values[applicable];
};

/* -------------------------------------------------------------------------------------------
 * Splitting / rate determining income
 * ----------------------------------------------------------------------------------------- */

/**
 * How the splitting (Teilsplitting / divisor) is applied for married people and single parents
 * (verified with the ESTV calculator incl. incomes that are not multiples of 200):
 * - 'exact': tax of (taxable income / divisor) multiplied by the divisor, the divided income is
 *   not rounded again (default)
 * - 'rate': the rate of (income / divisor, rounded down to 100) is applied to the full income
 */
export type SplittingMethod = 'rate' | 'exact';

const splittingMethods: Record<number, SplittingMethod> = {
  [CANTON.GL]: 'rate',
  [CANTON.NW]: 'rate',
  [CANTON.SH]: 'rate',
  [CANTON.SZ]: 'rate',
  [CANTON.VD]: 'rate',
  [CANTON.TG]: 'rate',
  // [SG-StG-50] Art. 50 Abs. 3: rate of half the income applied to the whole income
  [CANTON.SG]: 'rate',
  // AI StG Art. 38: rate of half the income applied to the whole income (ESTV coverage cases)
  [CANTON.AI]: 'rate',
  // [NE-LCdir-40] art. 40b: "le revenu est frappé du taux correspondant au 52 % de son montant"
  [CANTON.NE]: 'rate'
};

export const getSplittingMethod = (cantonId: number): SplittingMethod =>
  splittingMethods[cantonId] ?? 'exact';

/**
 * [TG-StP-37] TG Steuerpraxis StP 37 Nr. 1 Ziff. 4.2 (official practice of the TG tax
 * administration): for married couples and single parents the rate of half the income (StG § 37
 * Abs. 2) is "in Prozent auf 4 Dezimalstellen gerundet" and applied to the taxable income.
 * https://steuerpraxis.tg.ch/steuerpraxis/2026-09/stp-37-nr-1-berechnung-einkommenssteuer
 */
export const getSplittingRateDecimals = (cantonId: number) =>
  cantonId === CANTON.TG ? 4 : undefined;

/** [TG-StP-37] the resulting simple tax is rounded to 5 Rappen (example 120'000: 5'750.05) */
export const getSplittingTaxRounding = (cantonId: number) =>
  cantonId === CANTON.TG ? 0.05 : undefined;

/**
 * Income tarifs whose top rate applies to the WHOLE income once the (rate determining) income
 * exceeds the last bracket (the ESTV calculator continues the tarif table instead, a few CHF):
 * - [SH-StG-38] SH Art. 38 Abs. 1 lit. n: "Für Einkommen über Fr. 210'100.00 beträgt der
 *   Steuersatz einheitlich 9.9 Prozent"
 * - [SG-StG-50] SG Art. 50 Abs. 2: "beträgt die einfache Steuer für das ganze Einkommen 8,5 Prozent"
 * - [NW-StG-40] NW Art. 40 Abs. 1 Ziff. 18: "2.75 Prozent für Einkommen ab Fr. 166'000.–" (revision
 *   accepted on 14.6.2026, applied from 2027 by the budget report: "2.59 Prozent für Einkommen ab
 *   Fr. 143 000", formal entry into force not found)
 * - [AR-StG-39] AR Art. 39 Abs. 1 Ziff. 12: "2,60 Prozent des steuerbaren Einkommens"
 * - [SZ-StG-36] SZ § 36 / § 36a: "beträgt die einfache Steuer für das ganze Einkommen 3.65 / 5 Prozent"
 * The threshold (indexed yearly) and the rate are taken from the tarif of the year.
 */
const topRateOnWholeIncome = [
  CANTON.SH,
  CANTON.SG,
  CANTON.NW,
  CANTON.AR,
  CANTON.SZ,
  CANTON.SO
] as number[];

/**
 * - [SO-StG-44] SO § 44 Abs. 1: "ab 319'900 beträgt die Steuer 10,50 % des gesamten Einkommens"
 *   (the rate of income / 1.9 applies for married couples, § 44 Abs. 2)
 * - [GR-StG-64] GR Art. 64 lit. h (fortune): 1.7 per mille of the whole fortune above the last bracket
 */
export const isTopRateAppliedToWholeIncome = (cantonId: number, taxType: string) =>
  (taxType === 'EINKOMMENSSTEUER' && topRateOnWholeIncome.includes(cantonId)) ||
  (taxType === 'VERMOEGENSSTEUER' && cantonId === CANTON.GR);

/**
 * Whether the threshold of the top rate is inclusive: NW "ab Fr. 166'000", SO "ab 319'900";
 * SH, SG, AR, SZ and GR: "über".
 */
export const isTopRateThresholdInclusive = (cantonId: number) =>
  cantonId === CANTON.NW || cantonId === CANTON.SO;

/**
 * [FR-LICD-37] FR Art. 37 LICD: the rate is "fixé par classes, selon un barème détaillé": within a
 * band the rate increases per 100 CHF by a fixed step (the linear step rounded up to 4 decimals),
 * verified with all 4'091 rows of the official barème 2023. Married couples and taxpayers with
 * children (al. 3): "taux correspondant à 50 % ... Le taux minimal reste applicable".
 */
export const isSteppedRateScale = (cantonId: number, taxType: string) =>
  cantonId === CANTON.FR && taxType === 'EINKOMMENSSTEUER';

/**
 * [FR-LICD-37] FR al. 3: share of the income whose rate applies to married couples and taxpayers
 * with children: 50 %; 2010: 56 % (ESTV calculator 2010: 56 % reproduces the cantonal income tax
 * of the coverage set within 1 CHF; law version of 2010 not found)
 */
export const getSteppedScaleFamilyShare = (year: number) => (year <= 2010 ? 0.56 : 0.5);

/**
 * FR barème 2011-2022: "Dès 2014, si, par l'effet des déductions sociales, le revenu imposable est
 * inférieur au seuil d'imposition de 5'100.-, un impôt minimal de 50.- s'applique" (abolished,
 * decision of the Tribunal cantonal of 23.01.2024). For gross / net incomes it applies only if the
 * income before the social deductions reaches the threshold; for taxable incomes this is not known
 * and it is applied as the ESTV calculator (2022: below the threshold, also without income).
 */
export const getMinimumSimpleIncomeTax = (cantonId: number, year: number) =>
  cantonId === CANTON.FR && year >= 2014 && year <= 2022
    ? { amount: 50, threshold: 5100 }
    : undefined;

/**
 * [TI-LT-35] TI 2026/2027: the ESTV export shifts all income tarif thresholds by +100 CHF compared
 * to Art. 35 LT (e.g. "fino a 12'500 → 20.00"), the 2022-2025 exports are correct. Verified with the
 * official TI calculator. Correction applied to the thresholds of the tarif rows.
 */
export const getTarifThresholdCorrection = (cantonId: number, year: number, taxType: string) =>
  cantonId === CANTON.TI && taxType === 'EINKOMMENSSTEUER' && (year === 2026 || year === 2027)
    ? -100
    : 0;

/** [VD-LI-43] VD quotient familial: the divisor of the tarif is increased by 0.5 per child */
export const getAdditionalSplittingPerChild = (cantonId: number) =>
  cantonId === CANTON.VD ? 0.5 : 0;

/**
 * [VD-LI-43] VD LI art. 43 al. 3: the reduction of the rate determining income through the 0.5
 * parts per child is limited. Above the threshold L(n) = first + step * (n - 1) the rate
 * determining income is income / base - round(L(n) * (1 / base - 1 / (base + 0.5 n))), rounded
 * down to 100. Values of the VD "Instructions générales" (code 820) of each year:
 * 2021 and 2022: 201'100 / 22'300, 2023: 206'600 / 22'900, 2024: 210'100 / 23'300, 2025: 212'900 / 23'600
 * (https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_<year>.pdf).
 * 2026 / 2027: instructions not published yet, provisionally the 2025 values.
 * (The ESTV calculator applies 200'900 + 22'300 per child in 2025 and 2026.)
 */
const vdQuotientChildCaps: Record<number, { first: number; step: number }> = {
  2010: { first: 200900, step: 22300 },
  2021: { first: 201100, step: 22300 },
  2023: { first: 206600, step: 22900 },
  2024: { first: 210100, step: 23300 },
  2025: { first: 212900, step: 23600 }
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
  // vs.ch "Déductions forfaitaires" 2018-2022: "Barème de l'impôt cantonal ... indexation de 160 %".
  // 2010-2016: ESTV calculator (Sion, taxable income 20'000-300'000) gives the same canton tax as 2017.
  2010: 160,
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
  if (year < vsCommunalIndexationFirstYear) {
    const history = vsCommunalIndexationHistory[locationId];
    return history?.[year - vsCommunalIndexationHistoryFirstYear] ?? undefined;
  }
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
// factors); art. 1 LDIRPP: reduction of 12% of the income tax. The cantonal tax administration
// calculates 1.475 x 0.88 + 0.01 = 1.308 x simple tax (PL 12247-A, annexe 2,
// https://ge.ch/grandconseil/data/texte/PL12247A.pdf), as the ESTV calculator.
// LDIRPP art. 1 (in force since 2001): the reduction applies to all tax years of the data (2010-)
const geIncomeTaxReduction: Record<number, number> = { 2010: 0.12 };
const geCentimeAideADomicile = 1;

/** Effective cantonal income tax rate in percent of the simple tax */
export const getCantonIncomeTaxRate = (cantonId: number, year: number, rateCanton: number) => {
  switch (cantonId) {
    case CANTON.VD:
      return rateCanton * (byYear(vdCantonalIncomeFactors, year) ?? 1);
    case CANTON.GE:
      return rateCanton * (1 - (byYear(geIncomeTaxReduction, year) ?? 0)) + geCentimeAideADomicile;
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
 * 2024 and 2026: official RCEPF tables; 2010-2023, 2025: derived from the legal rates and the
 * indexed bounds of the fortune tarif (same method reproduces the official 2024/2026 tables).
 * 2027 uses the 2026 table until the 2027 regulation is published.
 */
const geSupplementaryRatesUntil2024 = [
  0.1125, 0.1375, 0.3, 0.325, 0.525, 0.5625, 0.8, 0.85, 1.125, 1.35
];

/**
 * Lower bounds of the brackets 2010-2021: the bounds of the GE fortune tarif of the year (ESTV
 * export) minus 1, the last one doubled (as in the official tables 2024 and 2026)
 */
const geSupplementaryBounds: Record<number, number[]> = {
  2010: [111275, 222549, 333824, 445097, 667647, 890196, 1112745, 1335293, 1669117, 3338234],
  2011: [111922, 223844, 335766, 447688, 671533, 895376, 1119220, 1343064, 1678830, 3357660],
  2012: [112462, 224923, 337385, 449846, 674770, 899694, 1124617, 1349540, 1686925, 3373850],
  2013: [111921, 223843, 335765, 447687, 671532, 895375, 1119219, 1343063, 1678829, 3357658],
  2014: [112030, 224060, 336090, 448119, 672180, 896240, 1120300, 1344359, 1680449, 3360898],
  2015: [112138, 224276, 336414, 448551, 672828, 897103, 1121379, 1345654, 1682068, 3364136],
  2016: [111383, 222765, 334147, 445529, 668295, 891059, 1113824, 1336588, 1670736, 3341472],
  2017: [110843, 221685, 332528, 443371, 665057, 886742, 1108427, 1330113, 1662641, 3325282],
  2018: [111167, 222333, 333500, 444666, 667000, 889332, 1111665, 1333998, 1667498, 3334996],
  2019: [112462, 224923, 337385, 449846, 674770, 899694, 1124617, 1349540, 1686925, 3373850],
  2020: [113326, 226650, 339976, 453300, 679951, 906601, 1133251, 1359901, 1699877, 3399754],
  2021: [112678, 225355, 338033, 450710, 676066, 901420, 1126775, 1352130, 1690163, 3380326]
};

/** Table from the bounds and rates: the cumulated tax at each bound rounded to 5 Rappen */
const deriveGeSupplementaryTable = (bounds: number[], rates: number[]) => {
  const rows: [number, number, number][] = [[0, 0, 0]];
  let cumulated = 0;
  bounds.forEach((bound, i) => {
    if (i > 0) {
      cumulated = Math.round(((bound - bounds[i - 1]) * rates[i - 1]) / 50 + cumulated * 20) / 20;
    }
    rows.push([bound, rates[i], cumulated]);
  });
  return rows;
};

const geSupplementaryFortuneTax: Record<number, [number, number, number][]> = {
  ...Object.fromEntries(
    Object.entries(geSupplementaryBounds).map(([year, bounds]) => [
      year,
      deriveGeSupplementaryTable(bounds, geSupplementaryRatesUntil2024)
    ])
  ),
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

/**
 * First year of a reduction. [NE-LCdir-40] NE: the ESTV calculator grants it from 2014 (coverage
 * sets 2010 and 2013: cantonal income tax 200 per child higher; 2014-2021 with the reduction; law
 * history not verified)
 */
const childTaxReductionFirstYears: Record<number, number> = { [CANTON.NE]: 2014 };

export const getChildTaxReduction = (cantonId: number, year: number) =>
  year >= (childTaxReductionFirstYears[cantonId] ?? 0) ? childTaxReductions[cantonId] : undefined;

/**
 * [VS-LF] VS family rebate (art. 32 al. 3 lit. a / art. 178 al. 3 lit. a LF): the cantonal and the
 * municipal income tax (after the coefficient) of married couples and taxpayers with children
 * are reduced by 35%, with a minimum and maximum amount indexed yearly (art. 236 LF).
 */
const vsFamilyRebates: Record<number, { percent: number; min: number; max: number }> = {
  // vs.ch "Déductions forfaitaires" 2018 (columns 2017 and 2018) to 2022: 650 / 4'680.
  // 2010-2016: ESTV calculator (Sion, married with and without children) gives the same amounts as 2017.
  2010: { percent: 35, min: 650, max: 4680 },
  2023: { percent: 35, min: 670, max: 4790 },
  2024: { percent: 35, min: 680, max: 4870 },
  2025: { percent: 35, min: 680, max: 4900 },
  2027: { percent: 35, min: 690, max: 4970 }
};

export const getFamilyTaxRebate = (cantonId: number, year: number) =>
  cantonId === CANTON.VS ? byYear(vsFamilyRebates, year) : undefined;

/**
 * [VS-LF] Share of the family rebate of a taxpayer (art. 32 al. 3 LF):
 * - married couples, and unmarried persons living alone with their children: the whole rebate
 *   (let. a, b);
 * - let. c: "Les déductions prévues aux lettres a et b ne sont pas accordées aux personnes
 *   vivant en union libre": none for a cohabiting person (the ESTV calculator grants it to
 *   cohabiting persons with children);
 * - but two cohabiting parents of joint children with joint custody and no maintenance payments
 *   each get the rebate "réduit de moitié" (let. a, last sentence, with half of the minimum and
 *   the maximum; guide 2025: 340 / 2'450) like the halves of the child deduction and of the
 *   CHF 300 per child: SCC "Tabelle explicative" of 25.3.2024, case 14.8 "Abattement / Fr. 300 /
 *   enfant: 1/2 | 1/2" (jointChildren.ts).
 */
export const getFamilyTaxRebateShare = (taxInput: {
  relationship: string;
  children: number;
  jointChildren?: unknown;
}) => {
  const { relationship, children } = taxInput;
  if (relationship === 'm' || relationship === 'rp') return 1;
  if (children <= 0) return 0;
  if (relationship === 's') return 1;
  return relationship === 'c' && taxInput.jointChildren !== undefined ? 0.5 : 0;
};

/** [VS-LF] art. 32 al. 6 LF: minimum cantonal income tax of 10 CHF */
export const getMinimumCantonIncomeTax = (cantonId: number) => (cantonId === CANTON.VS ? 10 : 0);

/**
 * Maximum burden of the income taxes in percent of the taxable income. The components are
 * reduced proportionally (rounded to the franc before and after, as ESTV does).
 * - [LU-StG-62] § 62 Abs. 1 StG: canton + municipality + church max. 22.8% (single tarif) / 22.4%
 *   (married or with children).
 *   2010: 23% for all households (ESTV calculator, coverage set 2010: 287'500 of 1'250'000 for
 *   single, married and cohabiting persons; law version of 2010 not verified).
 * - [VD-LICom-8] art. 8 al. 1 LICom: canton + municipality max. 30%.
 */
export const getMaximumIncomeTaxBurden = (cantonId: number, isFamily: boolean, year: number) => {
  if (cantonId === CANTON.LU)
    return { percent: year <= 2010 ? 23 : isFamily ? 22.4 : 22.8, includesChurch: true };
  if (cantonId === CANTON.VD) return { percent: 30, includesChurch: false };
  return undefined;
};

/**
 * [LU-StG-62] § 62 Abs. 2 StG: the fortune taxes of canton, municipality and church may not exceed
 * 3.0 per mille of the taxable fortune (§ 259c: 3.5 per mille in 2020-2023). The components are
 * reduced proportionally. (Not applied by the ESTV calculator 2022-2026; applied with 3.0 per mille
 * by the ESTV calculator before 2020, ESTV coverage sets 2010-2019.)
 * Version of 2010 (§ 62 Abs. 1, Stand 1.1.2010, https://srl.lu.ch/api/de/versions/626/pdf_file#page=27):
 * "diejenige durch die Vermögenssteuer bei einem Reinvermögen von über 200000 Franken 3,3 Promille
 * dieses Vermögens nicht übersteigen" (3.0 per mille of the taxable fortune from 2011, G 2009 321,
 * https://srl.lu.ch/api/de/versions/329/pdf_file#page=28). The ESTV calculator 2010 applies the
 * 3.3 per mille as well (Hasle LU 2010, CHF 1 Mio gross, taxable 950'000: 3'064, not capped;
 * 2011: 2'850 = 3.0 per mille). Net wealth: the fortune entered (with the own home).
 */
const luFortuneTaxCaps: Record<number, number> = { 2011: 3.0, 2020: 3.5, 2024: 3.0 };

export const getMaximumFortuneTaxBurden = (
  cantonId: number,
  year: number
):
  | {
      perMille: number;
      includesChurch: boolean;
      of: 'taxableFortune' | 'netFortune';
      aboveNetFortune: number;
    }
  | undefined => {
  if (cantonId !== CANTON.LU) return undefined;
  if (year <= 2010)
    return { perMille: 3.3, includesChurch: true, of: 'netFortune', aboveNetFortune: 200000 };
  const perMille = byYear(luFortuneTaxCaps, year);
  return perMille !== undefined
    ? { perMille, includesChurch: true, of: 'taxableFortune', aboveNetFortune: 0 }
    : undefined;
};

/**
 * [LU-StG-62] § 62 Abs. 2 StG, version of 2010 (Stand 1.1.2010, see getMaximumFortuneTaxBurden):
 * "Übersteigt ... der Gesamtbetrag der Einkommens- und der Vermögenssteuer des Staates, der
 * Einwohner- und Kirchgemeinde, berechnet auf dem gesamten steuerbaren Einkommen und Vermögen, 30
 * Prozent des gesamten Reineinkommens, wird die Mehrbelastung um die Hälfte ... herabgesetzt. Die
 * Gesamtbelastung durch die Staats-, Gemeinde- und Kirchensteuern darf 45 Prozent des
 * Reineinkommens nicht übersteigen, muss aber mindestens 4,5 Promille des steuerbaren Vermögens
 * betragen." Applied where the Reineinkommen is known (gross / net incomes: the income before the
 * social deductions); the six components are reduced proportionally. Repealed from 2011.
 */
export const getCombinedBurdenRelief = (cantonId: number, year: number) =>
  cantonId === CANTON.LU && year <= 2010
    ? { percentOfNetIncome: 30, reduction: 0.5, maximumPercent: 45, minimumPerMille: 4.5 }
    : undefined;

/**
 * [BE-StG-66] Art. 66 StG BE (Vermögenssteuerbremse): the fortune taxes of canton, municipality
 * and church are reduced to 25 % of the net wealth yield, but not below 2.4 per mille of the
 * taxable fortune (the reduction never raises the taxes). The net wealth yield: the income of the
 * movable and immovable wealth (the imputed rental value too) less the maintenance costs and the
 * debt interest. Source: https://www.sv.fin.be.ch/de/start/themen/steuern-berechnen/privatperson/vermoegenssteuerbremse.html
 * Applied only where the yield is known (calculateIncomeAndFortune: the own home is the only
 * wealth). The ESTV calculator applies it with the yield of its budget.
 */
export const getFortuneTaxYieldLimit = (cantonId: number) =>
  cantonId === CANTON.BE ? { percentOfYield: 25, minimumPerMille: 2.4 } : undefined;

/**
 * [VD-LI-58] Art. 58 LI VD: "La fortune nette n'est pas imposable lorsque son montant n'atteint pas
 * 50'000 francs; ce montant est doublé pour les époux vivant en ménage commun" (tableau des
 * déductions 2026: 60'000, 120'000 "pour les couples / partenaires enregistrés"). The fortune tarif
 * of the children does not apply to single parents: the table of the single persons (the ESTV
 * export of 2027 puts single parents into the table of the spouses; 2010-2026: same result).
 */
export const isFortuneTarifWithoutChildren = (cantonId: number) => cantonId === CANTON.VD;

/**
 * [BE-StG-65] Art. 65 Abs. 3 StG BE (version in force from 1.1.2027, BAG 26-055,
 * https://www.belex.sites.be.ch/api/de/versions/3502/pdf_file): "Die Vermögenssteuer wird nicht
 * erhoben a bei selbstständig veranlagten natürlichen Personen, wenn das satzbestimmende Vermögen
 * kleiner ist als 100'000 Franken, b bei rechtlich und tatsächlich ungetrennter Ehe, ... kleiner
 * ist als 200'000 Franken". The 100'000 of lit. a (and until 2026 for everybody) is part of the
 * ESTV fortune tarif (no tax below, the tarif from the first franc above); the threshold of the
 * spouses from 2027 is applied here (married persons and registered partners).
 */
export const getFortuneTaxExemptionLimit = (cantonId: number, year: number, married: boolean) =>
  cantonId === CANTON.BE && year >= 2027 && married ? 200000 : undefined;

/**
 * [TI-LT-290] TI Legge tributaria Art. 290: "L'imposta personale ammonta a 40 franchi l'anno.
 * I coniugi devono ciascuno l'intera imposta personale." Until 2015: 20 franchi, due from the
 * age of 20 (Direttive ai municipi 2013/1, 4.3: "ammonta a 20.- franchi all'anno ... hanno
 * compiuto il 20.mo anno di età" https://m4.ti.ch/fileadmin/DFE/DC/DOC-DIRMUNICIPI/dirmu_2013_01.pdf#page=13);
 * from 2016: 40 franchi from the age of 18 (Direttive 2017/1, 4.3: "40.- franchi all'anno (a
 * partire dal 01.01.2016) ... il 18.mo anno di età"
 * https://m4.ti.ch/fileadmin/DFE/DC/DOC-DIRMUNICIPI/dirmu_2017_01.pdf#page=13; the age limit
 * of 2014-2015 is not documented in a published circular, assumed to change with the amount).
 * The ESTV calculator shows 20 per person in all years. Statutory amounts override the personal
 * taxes probed from ESTV.
 */
export const getStatutoryPersonalTax = (cantonId: number, year: number) => {
  if (cantonId !== CANTON.TI) return undefined;
  return year <= 2015
    ? { amount: 20, perPerson: true, minimumAge: 20 }
    : { amount: 40, perPerson: true, minimumAge: 18 };
};

/**
 * The tax years the rules for joint children of cohabiting parents (jointChildren.ts) were read
 * and verified for. Here, in a module the validation can import without a cycle.
 */
export const jointChildrenYears: readonly number[] = [2026];

/**
 * [GE-LCP-377] GE LCP (D 3 05) art. 377 let. c: "Sont exemptés du paiement de la taxe
 * personnelle: … le contribuable sans fortune auquel s'applique le barème de l'article 41,
 * alinéa 1, de la loi sur l'imposition des personnes physiques … et dont le revenu ne dépasse pas
 * 3 400 francs, et celui auquel s'appliquent les dispositions de l'article 41, alinéas 2 ou 3
 * [splitting] … et dont le revenu ne dépasse pas 5 000 francs, ainsi que celui auquel s'applique
 * l'article 41, alinéa 4, de la loi précitée et dont le revenu ne dépasse pas 4 500 francs"
 * (https://silgeneve.ch/legis/data/rsg_d3_05.htm).
 * - The income: the yearly income before deductions, not the taxable income. The canton: "vous
 *   n'avez aucune fortune (pas de compte bancaire créditeur, pas de véhicule personnel, etc.) et
 *   vos revenus annuels ne dépassent pas: 3'400 francs pour une personne seule; 5'000 francs pour
 *   un couple marié; 4'500 francs par contribuable en cas de splitting partiel"
 *   (https://www.ge.ch/taxe-personnelle/qui-est-soumis-taxe-personnelle, state 21.4.2026); the
 *   report on the law of 27.9.2009 (PL 10199-A p. 230: the gross income subject to the tax;
 *   https://ge.ch/grandconseil/data/texte/PL10199A.pdf, cited second-hand: the PDF was not
 *   opened). Known for gross salaries only: an entered net or taxable income does not show the
 *   income before deductions, the tax is charged then (as the ESTV calculator, which charges it
 *   to everyone).
 * - Years (history table of the RSG): let. c in this form from 1.1.2010 (law of 27.9.2009, L
 *   10199: 3'400 / 5'000), the 4'500 of art. 41 al. 4 (partial splitting of a parent who shares
 *   the custody with a parent living apart) added from 1.1.2024 (law of 1.9.2023, L 13254). The
 *   engine has no input for art. 41 al. 4: such a parent is entered as a single parent (5'000).
 * - The other exemptions (social assistance, unemployed persons) are not inputs.
 */
export const isPersonalTaxExempt = (
  cantonId: number,
  assessed: { income: number | undefined; wealth: boolean; splitting: boolean }
) =>
  cantonId === CANTON.GE &&
  !assessed.wealth &&
  assessed.income !== undefined &&
  assessed.income <= (assessed.splitting ? 5000 : 3400);

/**
 * The personal tax is due by adults only (TI Art. 290 cpv. 1 from 2016: "hanno compiuto il 18.mo
 * anno di età", until 2015: the 20th year, see getStatutoryPersonalTax; LU § 230 Abs. 2, ESTV
 * brochure "volljährig").
 */
export const personalTaxMinimumAge = 18;

/**
 * [UR-StG-59] UR: the church personal tax is due by members of a recognised church; Kantonsverfassung
 * UR Art. 7 recognises the roman catholic and the evangelical reformed church only.
 */
export const getPersonalTaxChurches = (cantonId: number): TaxConfession[] | undefined =>
  cantonId === CANTON.UR ? ['roman', 'protestant'] : undefined;

/**
 * Household personal tax: the church part is due if a spouse is a member ([UR-StG-59]: members of
 * a recognised church). Other cantons (GE, NE: church contributions without legal source) follow
 * the ESTV calculator, which takes the confession of the first person.
 */
export const isPersonalTaxChurchPartForAnySpouse = (cantonId: number) => cantonId === CANTON.UR;

/**
 * Tax credits per child, deducted from the total tax amount and shown separately:
 * - [SH-StG-192a] SH Art. 192a StG: 320 CHF per minor child or child in education (since 2020),
 *   granted in full even if the tax is lower ("auch dann ungekürzt gewährt, wenn der
 *   Steuerbetrag ... weniger als 320 Franken beträgt", Bericht und Antrag zur Teilrevision StG)
 * - [TG-StG-188a] TG § 188a Abs. 2-3 StG, § 203a StG, StV § 46c: 100 CHF per MINOR child
 *   (since 2020), no payout of a remaining credit, "Sie sind separat auszuweisen"
 * (The ESTV calculator reports them as TaxCredit, without deducting them from TotalTax.)
 */
const childTaxCredits: Record<
  number,
  { amounts: Record<number, number>; minorsOnly: boolean; refundable: boolean }
> = {
  [CANTON.SH]: { amounts: { 2020: 320 }, minorsOnly: false, refundable: true },
  [CANTON.TG]: { amounts: { 2020: 100 }, minorsOnly: true, refundable: false }
};

export const getChildTaxCredit = (cantonId: number, year: number) => {
  const credit = childTaxCredits[cantonId];
  if (!credit) return undefined;
  const amount = byYear(credit.amounts, year);
  return amount
    ? { amount, minorsOnly: credit.minorsOnly, refundable: credit.refundable }
    : undefined;
};

/**
 * [BS-StG-51] BS § 51 Abs. 1 StG: for taxable incomes up to 14'000 CHF (20'000 CHF for married
 * couples or with a deduction for children) the fortune tax is reduced by 75% (fortune up to
 * 100'000), 50% (up to 200'000), 25% (up to 400'000).
 */
export const getLowIncomeFortuneTaxReduction = (
  cantonId: number,
  taxableIncome: number,
  taxableFortune: number,
  isFamily: boolean
) => {
  if (cantonId !== CANTON.BS || taxableIncome > (isFamily ? 20000 : 14000)) return 0;
  if (taxableFortune <= 100000) return 0.75;
  if (taxableFortune <= 200000) return 0.5;
  if (taxableFortune <= 400000) return 0.25;
  return 0;
};

/**
 * [AG-StGV-29] AG StGV § 29 Abs. 1: "Bei der Einkommenssteuer sind die Beträge der einfachen
 * Kantonssteuer auf den nächsten Franken abzurunden."
 */
export const isSimpleIncomeTaxRoundedDownToFranc = (cantonId: number) => cantonId === CANTON.AG;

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
      /** Taxable income / fortune rounded down to 100 / 1'000 before applying the factors */
      roundTaxableAmounts?: boolean;
    };

export const getChurchTaxBase = (
  cantonId: number,
  confession: Exclude<TaxConfession, 'other'>
): ChurchTaxBase => {
  if (cantonId === CANTON.JU) return { type: 'cantonTax' };
  if (cantonId === CANTON.VS) return { type: 'cityTax' };
  if (cantonId === CANTON.UR)
    return {
      type: 'taxable',
      incomeFactor: 0.01,
      fortuneFactor: 0.0003,
      roundTaxableAmounts: true
    };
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
 * - no rounding of the income in SO, GR, GE and of the fortune in SO, GR, GE: the laws contain no
 *   rounding rule (ESTV does not round SO, GR income, SO, GE fortune; the official GR calculator
 *   does not round the fortune either, ESTV does).
 * The rate determining income of the splitting methods is always rounded down to 100.
 */
const incomeNotRounded = [CANTON.SO, CANTON.GR, CANTON.GE] as number[];
const fortuneNotRounded = [CANTON.SO, CANTON.GR, CANTON.GE] as number[];

export const getTaxableAmountRounding = (
  cantonId: number,
  taxType: 'EINKOMMENSSTEUER' | 'VERMOEGENSSTEUER'
) => {
  if (taxType === 'EINKOMMENSSTEUER') return incomeNotRounded.includes(cantonId) ? 1 : 100;
  return fortuneNotRounded.includes(cantonId) ? 1 : 1000;
};
