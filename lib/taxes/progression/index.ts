import {
  calculateTaxesByTypeFreiburg,
  calculateTaxesForTarif,
  getRateDeterminingIncome,
  getTopBracket
} from '../tarif';
import { evaluateFormula } from '../tarif/formula';
import { getTaxTarifTable, hasMunicipalTarif } from '../tarif/provider';
import {
  getAdditionalSplittingPerChild,
  getIncomeIndexation,
  isSteppedRateScale,
  isTopRateAppliedToWholeIncome,
  isTopRateThresholdInclusive
} from '../cantonRules';
import { TaxTarif, TaxTarifGroupWithFallback } from '../tarif/types';
import { TaxType } from '../types';
import { getTaxTarifGroup } from '../tarif';
import { getChildAllocation } from '../jointChildren';
import {
  ProgressionBracket,
  ProgressionResult,
  TaxInput,
  TaxProgressionResult
} from '../typesClient';
import { Chf, chf } from '~/lib/utils/money';

/**
 * Bounds of the tarif rows (canton and, if separate, municipal tarif) placed on the axis of the
 * taxable income with the transformations of the calculation (rounding, splitting, VD child cap,
 * VS indexation, FR family rate): smallest taxable income whose rate determining income reaches
 * the bound. Cached: they only depend on the tarif and the household.
 */
const taxableBounds = new Map<string, number[]>();
const getTaxableBounds = (
  cantonId: number,
  year: number,
  tarifGroup: TaxTarifGroupWithFallback,
  tarifType: TaxType,
  options: { children?: number; locationId?: number }
) => {
  // key of the values the bounds depend on: children only for additional parts per child (VD),
  // the municipality only for its indexation (VS)
  const children = getAdditionalSplittingPerChild(cantonId) > 0 ? (options.children ?? 0) : 0;
  const indexed =
    options.locationId !== undefined &&
    getIncomeIndexation(cantonId, year, options.locationId, 'KANTON') !== undefined;
  const key = `${cantonId}|${year}|${tarifGroup.join(',')}|${tarifType}|${children}|${indexed ? options.locationId : ''}`;
  let cached = taxableBounds.get(key);
  if (cached) return cached;
  if (taxableBounds.size > 10000) taxableBounds.clear();
  const targets: ('KANTON' | 'GEMEINDE')[] =
    cantonId !== 0 && hasMunicipalTarif(cantonId, year, tarifType)
      ? ['KANTON', 'GEMEINDE']
      : ['KANTON'];
  const bounds = new Set<number>([0]);
  for (const target of targets) {
    // [FR-LICD-37] the stepped scale always uses the rows of the single tarif
    const [tarif] = getTaxTarifTable(
      cantonId,
      year,
      tarifType,
      isSteppedRateScale(cantonId, tarifType) ? ['LEDIG_ALLEINE'] : tarifGroup,
      target
    );
    // Workaround for wrong tables of type Zürich (same as calculateTaxesAmount)
    const tableType =
      tarif.tableType === 'ZUERICH' && tarif.table.find((t) => t.taxes > 0)
        ? 'BUND'
        : tarif.tableType;
    const rateIncomeOf = (x: number) =>
      getRateDeterminingIncome(cantonId, year, tarifGroup, tarifType, x, { ...options, target });
    // [SH-StG-38] [SZ-StG-36] ... uniform top rate: applies above the threshold (NW, SO: from it)
    const top = isTopRateAppliedToWholeIncome(cantonId, tarifType)
      ? getTopBracket(tarif)
      : undefined;
    const strictTop = top !== undefined && !isTopRateThresholdInclusive(cantonId);
    buildProgressionBrackets(0, tarif, tableType).forEach((b) => {
      if (b.lowerBound <= 0) return;
      const strict = strictTop && b.lowerBound === top?.threshold;
      bounds.add(taxableIncomeReaching(rateIncomeOf, b.lowerBound, strict));
    });
  }
  cached = [...bounds].sort((a, b) => a - b);
  taxableBounds.set(key, cached);
  return cached;
};

/** Smallest (whole franc) taxable income whose rate determining income reaches the bound */
const taxableIncomeReaching = (
  rateIncomeOf: (x: number) => number,
  bound: number,
  /** the rate determining income must exceed the bound (uniform top rates) */
  strict = false
) => {
  const reaches = (x: number) => (strict ? rateIncomeOf(x) > bound : rateIncomeOf(x) >= bound);
  let high = Math.max(1, bound);
  while (!reaches(high) && high < 1e13) high *= 2;
  let low = 0;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (reaches(middle)) high = middle;
    else low = middle;
  }
  return high;
};

/** Bracket bounds are evaluated several times (upper bound = next lower bound) */
const memoizeByAmount = (taxFunction: (amount: number) => number) => {
  const cache = new Map<number, number>();
  return (amount: number) => {
    let taxes = cache.get(amount);
    if (taxes === undefined) {
      taxes = taxFunction(amount);
      cache.set(amount, taxes);
    }
    return taxes;
  };
};

/**
 * Progression of the marginal tax rates (brackets of the tarif) for charts. The tax per bracket
 * is calculated with the tax function itself, so the progression matches the calculated taxes.
 */
export const calculateProgressionForTarif = (
  cantonId: number,
  year: number,
  tarifGroup: TaxTarifGroupWithFallback,
  tarifType: TaxType,
  taxableIncome: Chf,
  options: { children?: number; locationId?: number } = {},
  /** Tax function of the brackets (default: simple tax of the tarif) */
  taxFunction?: (amount: number) => number
): ProgressionResult => {
  const sortedBounds = getTaxableBounds(cantonId, year, tarifGroup, tarifType, options);
  let brackets: ProgressionBracket[] = sortedBounds.map((lower, index) => ({
    lowerBound: lower,
    upperBound: sortedBounds[index + 1] ?? lower, // last bracket: open-ended
    percent: 0,
    amountInBracket: 0,
    taxInBracket: 0
  }));

  const scaledIncome = taxableIncome;

  // The tax per bracket is calculated with the tax function itself, so the progression always
  // matches the calculated taxes (canton rules like rate methods, indexation, top rates, minimum
  // taxes, ...): the brackets telescope, tax due at the first bound belongs to the first bracket
  const taxesOf = memoizeByAmount(
    taxFunction ??
      ((amount: number) =>
        calculateTaxesForTarif(cantonId, year, tarifGroup, tarifType, chf(amount), options))
  );
  brackets = brackets.map((bracket, index) => {
    const isOpen = bracket.upperBound <= bracket.lowerBound;
    const upper = isOpen ? bracket.lowerBound + 100000 : bracket.upperBound;
    const [taxesLower, taxesUpper] = [taxesOf(bracket.lowerBound), taxesOf(upper)];
    const userUpper = isOpen ? scaledIncome : Math.min(scaledIncome, bracket.upperBound);
    const taxesUser = scaledIncome > bracket.lowerBound ? taxesOf(userUpper) : taxesLower;
    const baseline = index === 0 ? 0 : taxesLower;
    return {
      ...bracket,
      amountInBracket: userAmountInBracket(bracket.lowerBound, bracket.upperBound, scaledIncome),
      percent: ((taxesUpper - taxesLower) / (upper - bracket.lowerBound)) * 100,
      taxInBracket: index === 0 || scaledIncome > bracket.lowerBound ? taxesUser - baseline : 0
    };
  });

  const currentBracketIndex = findCurrentBracketIndex(brackets, scaledIncome);
  const currentBracket = brackets[currentBracketIndex];
  const nextBracket = brackets[currentBracketIndex + 1];
  const previousBracket = brackets[currentBracketIndex - 1];

  const amountIntoCurrentBracket = currentBracket
    ? Math.max(0, scaledIncome - currentBracket.lowerBound)
    : 0;
  const amountToNextBracket = nextBracket
    ? Math.max(0, nextBracket.lowerBound - scaledIncome)
    : null;

  return {
    taxableIncome: scaledIncome,
    brackets,
    currentBracketIndex,
    amountIntoCurrentBracket,
    amountToNextBracket,
    nextBracketPercent: nextBracket ? nextBracket.percent : null,
    previousBracketPercent: previousBracket ? previousBracket.percent : null
  };
};

/**
 * Multiply each bracket's percent & tax by a factor. Used to convert canton "base"
 * tarif rates to effective rates by applying the Steuerfuss (canton + city + church).
 */
export const scaleProgression = (
  progression: ProgressionResult,
  factor: number
): ProgressionResult => ({
  ...progression,
  brackets: progression.brackets.map((b) => ({
    lowerBound: b.lowerBound,
    upperBound: b.upperBound,
    percent: b.percent * factor,
    amountInBracket: b.amountInBracket,
    taxInBracket: b.taxInBracket * factor
  })),
  nextBracketPercent:
    progression.nextBracketPercent !== null ? progression.nextBracketPercent * factor : null,
  previousBracketPercent:
    progression.previousBracketPercent !== null ? progression.previousBracketPercent * factor : null
});

/**
 * Build a combined progression across Bund + canton(effective).
 *
 * Bund and canton use slightly different taxable incomes (different deductions).
 * We project both onto the canton-taxable-income axis: a bund bracket at
 * bund-scale [a, b] appears at canton-scale [a + offset, b + offset] where
 * offset = cantonTaxable - bundTaxable (can be negative).
 *
 * At each merged band, combinedPercent = cantonRate + bundRate (both marginal).
 */
export const combineOverallProgression = (
  bund: ProgressionResult,
  cantonIncomeEffective: ProgressionResult,
  bundTaxable: number,
  cantonTaxable: number,
  /** Overall tax of a cantonal taxable income (default: from the marginal rates of the bands) */
  overallTaxFunction?: (cantonTaxableIncome: number) => number
): ProgressionResult => {
  const offset = cantonTaxable - bundTaxable;
  const taxFunction = overallTaxFunction && memoizeByAmount(overallTaxFunction);

  // Collect all bracket-boundary thresholds on the canton-taxable axis.
  // Closed-band thresholds: both lowerBound and upperBound when upper > lower.
  // Open-top brackets (upperBound === lowerBound): contribute only their lowerBound.
  const thresholdSet = new Set<number>([0]);
  for (const b of cantonIncomeEffective.brackets) {
    if (b.lowerBound >= 0) thresholdSet.add(b.lowerBound);
    if (b.upperBound > b.lowerBound && b.upperBound >= 0) thresholdSet.add(b.upperBound);
  }
  for (const b of bund.brackets) {
    const cLow = b.lowerBound + offset;
    if (cLow >= 0) thresholdSet.add(cLow);
    if (b.upperBound > b.lowerBound) {
      const cHigh = b.upperBound + offset;
      if (cHigh >= 0) thresholdSet.add(cHigh);
    }
  }

  const sorted = [...thresholdSet].sort((a, b) => a - b);

  const raw: ProgressionBracket[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const lower = sorted[i];
    const next = sorted[i + 1];
    const isOpenTop = next === undefined;
    const upper = isOpenTop ? lower : next;
    const width = isOpenTop ? 0 : next - lower;
    if (!isOpenTop && width <= 0) continue;

    // Rate probed slightly inside the band (or just above lower for open-top)
    // to avoid exact-threshold ambiguity.
    const probe = isOpenTop ? lower + 1 : lower + width / 2;
    const cantonRate = rateAtCanton(cantonIncomeEffective.brackets, probe);
    const bundRate = rateAtCanton(bund.brackets, probe - offset);
    const combined = cantonRate + bundRate;

    const userIn = isOpenTop
      ? Math.max(0, cantonTaxable - lower)
      : Math.max(0, Math.min(next, cantonTaxable) - lower);

    if (taxFunction) {
      // tax of the band from the tax function at the bounds (telescoping, exact)
      const end = isOpenTop ? lower + 100000 : next;
      const taxesLower = taxFunction(lower);
      const userEnd = isOpenTop ? cantonTaxable : Math.min(next, cantonTaxable);
      const baseline = raw.length === 0 ? 0 : taxesLower;
      raw.push({
        lowerBound: lower,
        upperBound: upper,
        percent: ((taxFunction(end) - taxesLower) / (end - lower)) * 100,
        amountInBracket: userIn,
        taxInBracket:
          raw.length === 0 || cantonTaxable > lower
            ? taxFunction(Math.max(lower, userEnd)) - baseline
            : 0
      });
      continue;
    }

    raw.push({
      lowerBound: lower,
      upperBound: upper,
      percent: combined,
      amountInBracket: userIn,
      taxInBracket: (userIn * combined) / 100
    });
  }

  // Merge adjacent bands that share the same effective rate (bracket bounds
  // from Bund and canton often create cosmetic splits with identical rates).
  const brackets: ProgressionBracket[] = [];
  for (const band of raw) {
    const last = brackets[brackets.length - 1];
    const sameRate = last && Math.abs(last.percent - band.percent) < 1e-9;
    const lastIsOpen = last && last.upperBound === last.lowerBound;
    if (sameRate && !lastIsOpen) {
      last.upperBound = band.upperBound === band.lowerBound ? last.lowerBound : band.upperBound;
      last.amountInBracket += band.amountInBracket;
      last.taxInBracket += band.taxInBracket;
    } else {
      brackets.push({ ...band });
    }
  }

  const currentBracketIndex = findCurrentBracketIndex(brackets, cantonTaxable);
  const currentBracket = brackets[currentBracketIndex];
  const nextBracket = brackets[currentBracketIndex + 1];
  const previousBracket = brackets[currentBracketIndex - 1];

  return {
    taxableIncome: cantonTaxable,
    brackets,
    currentBracketIndex,
    amountIntoCurrentBracket: currentBracket
      ? Math.max(0, cantonTaxable - currentBracket.lowerBound)
      : 0,
    amountToNextBracket: nextBracket ? Math.max(0, nextBracket.lowerBound - cantonTaxable) : null,
    nextBracketPercent: nextBracket ? nextBracket.percent : null,
    previousBracketPercent: previousBracket ? previousBracket.percent : null
  };
};

const rateAtCanton = (brackets: ProgressionBracket[], x: number): number => {
  if (x < 0) return 0;
  for (let i = brackets.length - 1; i >= 0; i--) {
    if (x >= brackets[i].lowerBound) return brackets[i].percent;
  }
  return 0;
};

export const buildProgressionBrackets = (
  income: number,
  tarif: TaxTarif,
  effectiveTableType: TaxTarif['tableType'] = tarif.tableType
): ProgressionBracket[] => {
  switch (effectiveTableType) {
    case 'FLATTAX':
      return buildProgressionFlattax(income, tarif);
    case 'ZUERICH':
      return buildProgressionZurich(income, tarif);
    case 'BUND':
      return buildProgressionBund(income, tarif);
    case 'FREIBURG':
      return buildProgressionFreiburg(income, tarif);
    case 'FORMEL':
      return buildProgressionFormel(income, tarif);
    default:
      throw new Error(`Unknown table type ${effectiveTableType}`);
  }
};

const findCurrentBracketIndex = (brackets: ProgressionBracket[], income: number): number => {
  if (brackets.length === 0) return 0;
  for (let i = brackets.length - 1; i >= 0; i--) {
    if (income >= brackets[i].lowerBound) return i;
  }
  return 0;
};

// NOTE: bracket semantics:
//   lowerBound / upperBound — true bracket bounds from the tarif table.
//   A bracket with upperBound === lowerBound is the top, open-ended bracket.
//   amountInBracket / taxInBracket — the user's CHF/tax inside that bracket
//   (0 for brackets entirely above the user's income).

const userAmountInBracket = (lower: number, upper: number, income: number): number => {
  // Open-top bracket: upper === lower, user amount = max(0, income - lower)
  if (upper <= lower) return Math.max(0, income - lower);
  return Math.max(0, Math.min(upper, income) - lower);
};

const buildProgressionFlattax = (income: number, tarif: TaxTarif): ProgressionBracket[] => {
  const percent = tarif.table[0]?.percent ?? 0;
  // Single open-ended bracket at this rate.
  return [
    {
      lowerBound: 0,
      upperBound: 0,
      percent,
      amountInBracket: Math.max(0, income),
      taxInBracket: (Math.max(0, income) * percent) / 100
    }
  ];
};

const buildProgressionZurich = (income: number, tarif: TaxTarif): ProgressionBracket[] => {
  // Zürich-type tables express row.amount as the *width* of each band, so we accumulate. The
  // last band is open-ended.
  const brackets: ProgressionBracket[] = [];
  let lower = 0;
  for (const row of tarif.table) {
    const bandWidth = row.amount;
    if (bandWidth <= 0) continue;
    const isLast = row === tarif.table[tarif.table.length - 1];
    // the last band is open: its rate applies to all income above (as calculateTaxesAmount)
    const upper = isLast ? lower : lower + bandWidth;
    const userIn = userAmountInBracket(lower, upper, income);
    brackets.push({
      lowerBound: lower,
      upperBound: upper,
      percent: row.percent,
      amountInBracket: userIn,
      taxInBracket: (userIn * row.percent) / 100
    });
    lower = upper;
  }
  return brackets;
};

const buildProgressionBund = (income: number, tarif: TaxTarif): ProgressionBracket[] => {
  const brackets: ProgressionBracket[] = [];
  for (let i = 0; i < tarif.table.length; i++) {
    const row = tarif.table[i];
    const nextRow = tarif.table[i + 1];
    const lower = row.amount;
    const upper = nextRow ? nextRow.amount : lower; // top bracket: open-ended
    const userIn = userAmountInBracket(lower, upper, income);
    brackets.push({
      lowerBound: lower,
      upperBound: upper,
      percent: row.percent,
      amountInBracket: userIn,
      taxInBracket: (userIn * row.percent) / 100
    });
  }
  return brackets;
};

const buildProgressionFreiburg = (income: number, tarif: TaxTarif): ProgressionBracket[] => {
  // Freiburg-type tarifs apply an interpolated rate to the whole income: one bracket per tarif
  // row with the average marginal rate within the row (tax at the bounds)
  const taxesOf = (amount: number) => calculateTaxesByTypeFreiburg(chf(amount), tarif);
  return tarif.table.map((row, i) => {
    const nextRow = tarif.table[i + 1];
    const lower = row.amount;
    const upper = nextRow ? nextRow.amount : lower;
    const userIn = userAmountInBracket(lower, upper, income);
    const width = upper > lower ? upper - lower : 100000;
    const percent = ((taxesOf(lower + width) - taxesOf(lower)) / width) * 100;
    return {
      lowerBound: lower,
      upperBound: upper,
      percent,
      amountInBracket: userIn,
      taxInBracket: userIn > 0 ? taxesOf(lower + userIn) - taxesOf(lower) : 0
    };
  });
};

const buildProgressionFormel = (income: number, tarif: TaxTarif): ProgressionBracket[] => {
  const brackets: ProgressionBracket[] = [];
  for (let i = 0; i < tarif.table.length; i++) {
    const row = tarif.table[i];
    const nextRow = tarif.table[i + 1];
    const lower = row.amount;
    const upper = nextRow ? nextRow.amount : lower; // top bracket: open-ended

    const userIn = userAmountInBracket(lower, upper, income);

    // Tax-in-bracket via formula at the bounds of the user's slice.
    let taxInBand = 0;
    let percent = row.percent;
    if (userIn > 0 && row.formula && row.formula.trim() !== '') {
      const userUpper = upper > lower ? Math.min(upper, income) : income;
      const fLower = evaluateFormula(row.formula, lower);
      const fUpper = evaluateFormula(row.formula, userUpper);
      taxInBand = Math.max(
        0,
        (Number.isFinite(fUpper) ? fUpper : 0) - (Number.isFinite(fLower) ? fLower : 0)
      );
      if (taxInBand > 0 && userIn > 0) percent = (taxInBand / userIn) * 100;
    }

    brackets.push({
      lowerBound: lower,
      upperBound: upper,
      percent,
      amountInBracket: userIn,
      taxInBracket: taxInBand
    });
  }
  return brackets;
};

/** Progression of the federal and cantonal taxes of the input (for charts) */
export const calculateTaxProgression = (
  taxInput: TaxInput,
  taxableIncomeBund: Chf,
  taxableIncomeCanton: Chf,
  taxableFortuneCanton: Chf,
  /**
   * Effective cantonal taxes (canton, municipality, church) of a taxable income / fortune,
   * calculated like the taxes of the result (municipal tarifs, reductions, caps)
   */
  effectiveTaxes: {
    bund: (taxableIncome: number) => number;
    income: (taxableIncome: number) => number;
    fortune: (taxableFortune: number) => number;
  }
): TaxProgressionResult => {
  // the tariff of parents per jurisdiction (joint children of cohabiting parents, GE)
  const tarifGroupOf = (jurisdiction: 'bund' | 'canton') =>
    getTaxTarifGroup(
      taxInput.relationship,
      getChildAllocation(taxInput, jurisdiction).family ? 1 : 0
    );
  const tarifGroup = tarifGroupOf('canton');
  const options = {
    children: getChildAllocation(taxInput, 'canton').tariffChildren,
    locationId: taxInput.locationId
  };

  const bund = calculateProgressionForTarif(
    0,
    taxInput.year,
    tarifGroupOf('bund'),
    'EINKOMMENSSTEUER',
    taxableIncomeBund,
    {},
    effectiveTaxes.bund
  );
  const cantonIncome = calculateProgressionForTarif(
    taxInput.cantonId,
    taxInput.year,
    tarifGroup,
    'EINKOMMENSSTEUER',
    taxableIncomeCanton,
    options,
    effectiveTaxes.income
  );
  const cantonFortune = calculateProgressionForTarif(
    taxInput.cantonId,
    taxInput.year,
    tarifGroup,
    'VERMOEGENSSTEUER',
    taxableFortuneCanton,
    options,
    effectiveTaxes.fortune
  );
  // Overall tax on the axis of the cantonal taxable income: the federal taxable income differs by
  // the difference of the deductions (offset)
  const offset = taxableIncomeCanton - taxableIncomeBund;
  const overall = combineOverallProgression(
    bund,
    cantonIncome,
    taxableIncomeBund,
    taxableIncomeCanton,
    (x) => effectiveTaxes.income(x) + effectiveTaxes.bund(Math.max(0, x - offset))
  );

  return { bund, cantonIncome, cantonFortune, overall };
};
