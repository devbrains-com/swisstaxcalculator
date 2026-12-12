import {
  add,
  greaterThanOrEqual,
  isZero,
  lessThanOrEqual,
  subtract,
  toDecimal,
  chf,
  multiplyPercent,
  Chf,
  multiplyFactor,
  floor100
} from '../../utils/money';
import { evaluateFormula } from './formula';
import { getTaxTarifTable } from './provider';
import {
  getAdditionalSplittingPerChild,
  getIncomeIndexation,
  getIndexedRateIncome,
  indexedRateDecimals,
  getQuotientChildCapThreshold,
  getSplittingMethod,
  getSplittingRateDecimals,
  getSplittingTaxRounding,
  isTopRateThresholdInclusive,
  getTaxableAmountRounding,
  isSteppedRateScale,
  getSteppedScaleFamilyShare,
  getMinimumSimpleIncomeTax,
  isTopRateAppliedToWholeIncome
} from '../cantonRules';
import { TaxTarif, TaxTarifGroup, TaxTarifGroupWithFallback, TaxTarifTableItem } from './types';
import { TaxType } from '../types';
import { ProgressionBracket, ProgressionResult, TaxRelationship } from '../typesClient';

export const taxTarifGroups = [
  'VERHEIRATET',
  'LEDIG_MIT_KINDER',
  'LEDIG_ALLEINE',
  'LEDIG_KONKUBINAT'
] as const;

// Shared constant groups (frozen, callers can not modify them)
const group = (...groups: TaxTarifGroupWithFallback): TaxTarifGroupWithFallback =>
  Object.freeze(groups);
const tarifGroups = {
  married: group('VERHEIRATET'),
  single: group('LEDIG_ALLEINE'),
  singleWithChildren: group('LEDIG_MIT_KINDER', 'LEDIG_ALLEINE'),
  concubinage: group('LEDIG_KONKUBINAT'),
  concubinageWithChildren: group('LEDIG_MIT_KINDER', 'LEDIG_KONKUBINAT')
};

/**
 * Tarif group of the relationship: married / registered partnership, or single / concubinage,
 * with children ("LEDIG_MIT_KINDER" with the fallback for cantons without this group)
 */
export const getTaxTarifGroup = (
  relationship: TaxRelationship,
  children: number
): TaxTarifGroupWithFallback => {
  switch (relationship) {
    case 'm':
    case 'rp':
      return tarifGroups.married;
    case 's':
      return children > 0 ? tarifGroups.singleWithChildren : tarifGroups.single;
    case 'c':
      return children > 0 ? tarifGroups.concubinageWithChildren : tarifGroups.concubinage;
    default:
      throw new Error('No tarif group found');
  }
};

export const isGroupEligableForSplitting = (group: TaxTarifGroup): boolean => {
  if (['VERHEIRATET', 'LEDIG_MIT_KINDER'].includes(group)) return true;
  return false;
};

export const calculateTaxesAmount = (amount: Chf, tarif: TaxTarif) => {
  // Workaround for wrong tables of type Zürich
  let tableType = tarif.tableType;
  if (tarif.tableType === 'ZUERICH' && tarif.table.find((t) => t.taxes > 0)) tableType = 'BUND';

  let taxes = chf(0);

  switch (tableType) {
    case 'FLATTAX':
      taxes = calculateTaxesByTypeFlattax(amount, tarif);
      break;
    case 'ZUERICH':
      taxes = calculateTaxesByTypeZurich(amount, tarif);
      break;
    case 'BUND':
      taxes = calculateTaxesByTypeBund(amount, tarif);
      break;
    case 'FREIBURG':
      taxes = calculateTaxesByTypeFreiburg(amount, tarif);
      break;
    case 'FORMEL':
      taxes = calculateTaxesByTypeFormel(amount, tarif);
      break;
    default:
      throw new Error(`Unknown table type ${tarif.tableType}`);
  }

  return taxes;
};

const calculateTaxesByTypeZurich = (amount: Chf, tarif: TaxTarif) => {
  let taxes = chf(0);
  let remainingIncome = amount;
  for (let i = 0; i < tarif.table.length; i++) {
    const tarifItem = tarif.table[i];
    const tarifAmount = chf(tarifItem.amount);
    // The last band is open (the ESTV export uses a finite width, e.g. 999'999'999)
    const isLast = i === tarif.table.length - 1;
    const usableIncome =
      !isLast && greaterThanOrEqual(remainingIncome, tarifAmount) ? tarifAmount : remainingIncome;

    // console.log(tarifItem, (taxes), tarifItem.percent, (usableIncome));

    taxes = add(taxes, multiplyPercent(usableIncome, tarifItem.percent, 5));

    remainingIncome = subtract(remainingIncome, usableIncome);

    if (isZero(remainingIncome)) {
      return taxes;
    }
  }
  return taxes;
};

export const calculateTaxesByTypeFreiburg = (amount: Chf, tarif: TaxTarif) => {
  let lastTarifItem: TaxTarifTableItem | undefined;

  for (let i = 0; i < tarif.table.length; i++) {
    const tarifItem = tarif.table[i];
    const tarifAmount = tarifItem.amount;
    if (greaterThanOrEqual(tarifAmount, amount)) {
      if (!lastTarifItem || lastTarifItem.amount === 0) return chf(0);

      const lastTarifAmount = chf(lastTarifItem.amount);
      const lastPercent = lastTarifItem ? lastTarifItem.percent : 0;
      const percentDiff = tarifItem.percent - lastPercent;
      const partCount = subtract(tarifAmount, lastTarifAmount);
      const partPercentage = percentDiff / partCount;
      const partDiff = subtract(amount, lastTarifAmount);
      const finalPercentage = partDiff * partPercentage + lastPercent;

      // console.log(
      //   partCount,
      //   partDiff,
      //   finalPercentage,
      //   (multiplyPercent(amount, finalPercentage, 5))
      // );

      return multiplyPercent(amount, finalPercentage, 5);
    }

    lastTarifItem = tarifItem;
  }

  // Above the last row the maximum rate applies to the whole income
  if (lastTarifItem) return multiplyPercent(amount, lastTarifItem.percent, 5);

  throw new Error(
    `No Tarif found for income ${toDecimal(amount)}, ${tarif.taxType}, ${tarif.tableType}`
  );
};

const calculateTaxesByTypeBund = (amount: Chf, tarif: TaxTarif) => {
  let lastTarif: TaxTarifTableItem | undefined;
  for (let i = 0; i < tarif.table.length; i++) {
    const tarifItem = tarif.table[i];
    const tarifAmount = chf(tarifItem.amount);
    if (lessThanOrEqual(tarifAmount, amount)) {
      lastTarif = tarifItem;
    } else {
      break;
    }
  }
  // Income below the first row of the tarif (e.g. VD starts at 100): no taxes
  if (!lastTarif) return chf(0);

  const tarifTaxes = chf(lastTarif.taxes);
  const tarifAmount = chf(lastTarif.amount);

  return add(tarifTaxes, multiplyPercent(subtract(amount, tarifAmount), lastTarif.percent, 5));
};

const calculateTaxesByTypeFlattax = (amount: Chf, tarif: TaxTarif) => {
  return multiplyPercent(amount, tarif.table[0].percent, 5);
};

const calculateTaxesByTypeFormel = (amount: Chf, tarif: TaxTarif) => {
  const wert = amount;

  // Find applicable bracket (same logic as BUND - last bracket where amount <= income)
  let lastTarif: TaxTarifTableItem | undefined;
  for (let i = 0; i < tarif.table.length; i++) {
    const tarifItem = tarif.table[i];
    if (tarifItem.amount <= wert) {
      lastTarif = tarifItem;
    } else {
      break;
    }
  }

  if (!lastTarif) {
    throw new Error(`No Tarif found for income ${wert}, ${tarif.taxType}, ${tarif.tableType}`);
  }

  if (!lastTarif.formula || lastTarif.formula.trim() === '') {
    return chf(0);
  }

  const result = evaluateFormula(lastTarif.formula, wert);
  if (!Number.isFinite(result)) {
    return chf(0);
  }
  return chf(Math.max(0, result));
};

export const calculateTaxesForTarif = (
  cantonId: number,
  year: number,
  tarifGroup: TaxTarifGroupWithFallback,
  tarifType: TaxType,
  taxableIncome: Chf,
  options: {
    children?: number;
    target?: 'KANTON' | 'GEMEINDE';
    locationId?: number;
    /** Taxable income without the social deductions (known for gross / net incomes) */
    incomeBeforeSocialDeductions?: number;
  } = {}
) => {
  const [tarifIncome, tarifGroupUsed] = getTaxTarifTable(
    cantonId,
    year,
    tarifType,
    tarifGroup,
    options.target
  );

  // FORMEL uses continuous formulas that expect the exact taxable income;
  // other types use discrete brackets where rounding to 100 is required.
  const roundForCalc = (amount: Chf) =>
    tarifIncome.tableType === 'FORMEL' ? amount : floor100(amount);

  // Taxable amount rounded down by the rules of the canton (FORMEL: exact amount)
  const rounding =
    tarifIncome.tableType === 'FORMEL'
      ? 1
      : tarifType === 'EINKOMMENSSTEUER' || tarifType === 'VERMOEGENSSTEUER'
        ? getTaxableAmountRounding(cantonId, tarifType)
        : 100;
  taxableIncome = chf(Math.floor(taxableIncome / rounding) * rounding);

  // Rate of the rate determining income applied to the taxable income
  // ([TG-StP-37] rate in percent rounded to the given decimals)
  const rateDecimals = getSplittingRateDecimals(cantonId);
  const taxesByRate = (rateIncome: Chf) => {
    if (isZero(rateIncome) || isZero(taxableIncome)) return chf(0);
    const taxesOfRateIncome = calculateTaxesAmount(rateIncome, tarifIncome);
    let ratePercent = (taxesOfRateIncome / rateIncome) * 100;
    if (rateDecimals !== undefined) {
      ratePercent = Math.round(ratePercent * 10 ** rateDecimals) / 10 ** rateDecimals;
    }
    const taxes = (ratePercent * taxableIncome) / 100;
    // [TG-StP-37] rounding of the resulting tax (5 Rappen)
    const taxRounding = getSplittingTaxRounding(cantonId);
    return chf(
      taxRounding ? Math.round(Math.round(taxes * 1e6) / 1e6 / taxRounding) * taxRounding : taxes
    );
  };

  // [FR-LICD-37] stepped rate scale (rate of the single tarif, 50 % rate for families)
  if (isSteppedRateScale(cantonId, tarifType)) {
    const [singleTarif] = getTaxTarifTable(cantonId, year, tarifType, ['LEDIG_ALLEINE']);
    const income = taxableIncome;
    const ratePercent = getSteppedScaleRate(
      singleTarif,
      income,
      isGroupEligableForSplitting(tarifGroupUsed) ? getSteppedScaleFamilyShare(year) : undefined
    );
    const taxes = (income * ratePercent) / 100;
    // FR barème 2014-2022: minimum tax below the tax threshold (as the ESTV calculator)
    const minimum = getMinimumSimpleIncomeTax(cantonId, year);
    if (
      minimum &&
      ratePercent === 0 &&
      (options.incomeBeforeSocialDeductions ?? Infinity) >= minimum.threshold
    ) {
      return chf(Math.max(taxes, minimum.amount));
    }
    return chf(taxes);
  }

  // [VS-LF] indexed rate determining income (compensation of the cold progression), official
  // method: truncated rate determining income, rate rounded to 4 decimals
  const indexation =
    tarifType === 'EINKOMMENSSTEUER' && options.locationId !== undefined
      ? getIncomeIndexation(cantonId, year, options.locationId, options.target ?? 'KANTON')
      : undefined;
  if (indexation !== undefined) {
    const income = taxableIncome;
    const rateIncome = getIndexedRateIncome(income, indexation);
    if (rateIncome <= 0) return chf(0);
    const ratePercent = (calculateTaxesAmount(chf(rateIncome), tarifIncome) / rateIncome) * 100;
    const factor = 10 ** indexedRateDecimals;
    return chf((income * Math.round(ratePercent * factor)) / factor / 100);
  }

  // [SH-StG-38] [SG-StG-50] [NW-StG-40] [AR-StG-39] [SZ-StG-36] the top rate applies to the whole
  // income above the last bracket of the tarif
  const topBracket = isTopRateAppliedToWholeIncome(cantonId, tarifType)
    ? getTopBracket(tarifIncome)
    : undefined;
  const inclusive = isTopRateThresholdInclusive(cantonId);
  const taxesByUniformRate = (rateIncome: Chf) => {
    if (!topBracket) return undefined;
    const value = rateIncome;
    const above = inclusive ? value >= topBracket.threshold : value > topBracket.threshold;
    return above ? multiplyPercent(taxableIncome, topBracket.percent, 5) : undefined;
  };

  const children = options.children ?? 0;
  const splitting = getEffectiveSplitting(cantonId, tarifIncome, tarifGroupUsed, children);
  if (splitting <= 0) {
    return taxesByUniformRate(taxableIncome) ?? calculateTaxesAmount(taxableIncome, tarifIncome);
  }

  // Calculated with plain numbers: factors like 1 / 1.9 are not exact with a fixed precision
  const dividedIncome = taxableIncome / splitting;
  const multiplyBySplitting = (taxes: Chf) => chf(taxes * splitting);

  switch (getSplittingMethod(cantonId)) {
    case 'exact': {
      // FORMEL tarifs (BL): the divided income is rounded to the franc (as the ESTV calculator,
      // verified with odd incomes; no legal source found)
      const exactIncome =
        tarifIncome.tableType === 'FORMEL' ? chf(Math.round(dividedIncome)) : dividedIncome;
      return (
        taxesByUniformRate(exactIncome) ??
        multiplyBySplitting(calculateTaxesAmount(exactIncome, tarifIncome))
      );
    }
    case 'rate': {
      let rateIncome = roundForCalc(dividedIncome);

      // [VD-LI-43] limited effect of the parts for children
      const childCapThreshold =
        tarifType === 'EINKOMMENSSTEUER'
          ? getQuotientChildCapThreshold(cantonId, year, children)
          : undefined;
      const income = taxableIncome;
      if (childCapThreshold !== undefined && income > childCapThreshold) {
        const base = splitting - getAdditionalSplittingPerChild(cantonId) * children;
        rateIncome = roundForCalc(
          chf(income / base - Math.round(childCapThreshold * (1 / base - 1 / splitting)))
        );
      }

      return taxesByUniformRate(rateIncome) ?? taxesByRate(rateIncome);
    }
  }
};

/**
 * [FR-LICD-37] Rate (percent) of the stepped scale for the income rounded down to 100: within a
 * band [b, next b) the rate is r(b) + floor((x - b) / 100) * step, step = linear increase per
 * 100 CHF rounded up to 4 decimals. Families: rate of the family share (50 %, 2010: 56 %) of the
 * income, at least the minimal rate.
 */
const getSteppedScaleRate = (singleTarif: TaxTarif, amount: number, familyShare?: number) => {
  // Bands start at the first row with a rate (rows with equal rates at the start are merged)
  const bands: { amount: number; percent: number }[] = [];
  for (const row of singleTarif.table.filter((r) => r.percent > 0)) {
    const last = bands[bands.length - 1];
    if (last && bands.length === 1 && last.percent === row.percent) bands[0] = row;
    else bands.push(row);
  }
  if (bands.length === 0) return 0;

  const rateOf = (value: number) => {
    const x = Math.floor(value / 100) * 100;
    if (x < bands[0].amount) return 0;
    for (let i = 0; i < bands.length - 1; i++) {
      const band = bands[i];
      const next = bands[i + 1];
      if (x < next.amount) {
        const linearStep = (next.percent - band.percent) / ((next.amount - band.amount) / 100);
        const step = Math.ceil(Math.round(linearStep * 1e8) / 1e4) / 1e4;
        const rate = band.percent + Math.floor((x - band.amount) / 100) * step;
        return Math.round(rate * 1e4) / 1e4;
      }
    }
    return bands[bands.length - 1].percent;
  };

  if (familyShare === undefined) return rateOf(amount);
  const x = Math.floor(amount / 100) * 100;
  const shared = steppedScaleShare(x, familyShare);
  if (x >= bands[0].amount && shared < bands[0].amount) return bands[0].percent;
  return rateOf(shared);
};

/** Family share of the income rounded down to 100 (without floating point residues) */
const steppedScaleShare = (x: number, familyShare: number) =>
  Math.floor(Math.round(x * familyShare * 100) / 100 / 100) * 100;

/**
 * Start and rate of the open top bracket of a tarif: BUND tables: first row of the trailing rows
 * with the top rate; ZUERICH tables: sum of all bands before the open top band.
 */
const topBrackets = new WeakMap<TaxTarif, { threshold: number; percent: number } | undefined>();

export const getTopBracket = (tarif: TaxTarif) => {
  if (topBrackets.has(tarif)) return topBrackets.get(tarif);
  const topBracket = computeTopBracket(tarif);
  topBrackets.set(tarif, topBracket);
  return topBracket;
};

const computeTopBracket = (tarif: TaxTarif) => {
  const rows = tarif.table;
  const last = rows[rows.length - 1];
  if (!last) return undefined;
  const isBund =
    tarif.tableType === 'BUND' || (tarif.tableType === 'ZUERICH' && rows.some((r) => r.taxes > 0));
  if (isBund) {
    let index = rows.length - 1;
    while (index > 0 && rows[index - 1].percent === last.percent) index--;
    return { threshold: rows[index].amount, percent: last.percent };
  }
  if (tarif.tableType === 'ZUERICH') {
    const threshold = rows.slice(0, -1).reduce((acc, r) => acc + r.amount, 0);
    return { threshold, percent: last.percent };
  }
  return undefined;
};

/** Splitting divisor of the tarif for the tax payer (0 if no splitting is applied) */
/**
 * Income that determines the row of the tarif for a taxable income, with the transformations of
 * calculateTaxesForTarif (FR family rate, VS indexation, splitting, VD child cap). Non-decreasing
 * in the taxable income; used to place the tarif bounds on the axis of the taxable income.
 */
export const getRateDeterminingIncome = (
  cantonId: number,
  year: number,
  tarifGroup: TaxTarifGroupWithFallback,
  tarifType: TaxType,
  taxableIncome: number,
  options: { children?: number; target?: 'KANTON' | 'GEMEINDE'; locationId?: number } = {}
) => {
  const [tarif, tarifGroupUsed] = getTaxTarifTable(
    cantonId,
    year,
    tarifType,
    tarifGroup,
    options.target
  );
  const isFormula = tarif.tableType === 'FORMEL';
  // taxable amount rounded as in calculateTaxesForTarif
  const rounding = isFormula
    ? 1
    : tarifType === 'EINKOMMENSSTEUER' || tarifType === 'VERMOEGENSSTEUER'
      ? getTaxableAmountRounding(cantonId, tarifType)
      : 100;
  const income = Math.floor(taxableIncome / rounding) * rounding;
  const roundForCalc = (amount: number) => (isFormula ? amount : floor100(amount));

  if (isSteppedRateScale(cantonId, tarifType)) {
    // [FR-LICD-37] rate of the single tarif; families: rate of the family share of the income
    // (rounded down to 100), at least the minimal rate from the first band (getSteppedScaleRate)
    const x = Math.floor(income / 100) * 100;
    if (!isGroupEligableForSplitting(tarifGroupUsed)) return x;
    const [singleTarif] = getTaxTarifTable(cantonId, year, tarifType, ['LEDIG_ALLEINE']);
    const firstBand = singleTarif.table.find((r) => r.percent > 0)?.amount ?? 0;
    const shared = steppedScaleShare(x, getSteppedScaleFamilyShare(year));
    return x >= firstBand ? Math.max(firstBand, shared) : shared;
  }
  const indexation =
    tarifType === 'EINKOMMENSSTEUER' && options.locationId !== undefined
      ? getIncomeIndexation(cantonId, year, options.locationId, options.target ?? 'KANTON')
      : undefined;
  if (indexation !== undefined) return getIndexedRateIncome(income, indexation);
  const children = options.children ?? 0;
  const splitting = getEffectiveSplitting(cantonId, tarif, tarifGroupUsed, children);
  if (splitting <= 0) return income;
  const divided = income / splitting;
  if (getSplittingMethod(cantonId) === 'exact') return isFormula ? Math.round(divided) : divided;
  const cap =
    tarifType === 'EINKOMMENSSTEUER'
      ? getQuotientChildCapThreshold(cantonId, year, children)
      : undefined;
  if (cap !== undefined && income > cap) {
    const base = splitting - getAdditionalSplittingPerChild(cantonId) * children;
    return roundForCalc(income / base - Math.round(cap * (1 / base - 1 / splitting)));
  }
  return roundForCalc(divided);
};

/** Divisor of the income (splitting incl. additional parts per child, VD), 0 without splitting */
export const getEffectiveSplitting = (
  cantonId: number,
  tarif: TaxTarif,
  tarifGroupUsed: TaxTarifGroup,
  children = 0
) => {
  if (!(tarif.splitting > 0 && isGroupEligableForSplitting(tarifGroupUsed))) return 0;
  if (tarif.taxType !== 'EINKOMMENSSTEUER') return tarif.splitting;
  return tarif.splitting + getAdditionalSplittingPerChild(cantonId) * children;
};
