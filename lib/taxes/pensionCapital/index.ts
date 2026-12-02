import { chf, floor100, roundChf, sum } from '~/lib/utils/money';
import { getPensionCapitalDefinition } from './provider';
import { PensionCapitalDefinition, PensionCapitalFamily, PensionCapitalLimit } from './types';
import { preloadTaxData } from '../data/preload';
import { requireCalculationType, validateTaxInput } from '../helpers';
import { getChurchIncomeFactor } from '../factor';
import { getTaxFactors } from '../factor/provider';
import {
  calculateTaxesAmount,
  calculateTaxesForTarif,
  getTaxTarifGroup,
  getTopBracket
} from '../tarif';
import { getTaxTarifTable } from '../tarif/provider';
import { TaxTarif } from '../tarif/types';
import {
  byYear,
  getCantonIncomeTaxRate,
  getIncomeIndexation,
  isTopRateThresholdInclusive
} from '../cantonRules';
import { assertTaxLocation } from '../location';
import { TaxInput, TaxRelationship, TaxResult } from '../typesClient';

const BUND = 0;

type Target = 'KANTON' | 'GEMEINDE';

/** Pension capital taxes, loads the required data first */
export const calculatePensionCapitalTaxes = async (taxInput: TaxInput): Promise<TaxResult> => {
  requireCalculationType(taxInput, 'capital');
  await preloadTaxData(taxInput);
  return calculatePensionCapitalTaxesSync(taxInput);
};

/** Pension capital taxes, synchronous (the data must be loaded with preloadTaxData) */
export const calculatePensionCapitalTaxesSync = (taxInput: TaxInput): TaxResult => {
  requireCalculationType(taxInput, 'capital');
  validateTaxInput(taxInput);
  return calculatePensionCapital(taxInput);
};

/** true if the household gets the family treatment of the definition */
export const isPensionCapitalFamily = (
  family: PensionCapitalFamily | undefined,
  relationship: TaxRelationship,
  children: number
) => {
  if (!family) return false;
  if (relationship === 'm' || relationship === 'rp') return true;
  if (family === 'married' || children <= 0) return false;
  return family === 'marriedOrChildren' || relationship === 's';
};

/** Taxes of the amount by brackets [width, percent] of the law */
const taxesOfBrackets = (brackets: [number, number][], amount: number) => {
  let taxes = 0;
  let rest = amount;
  for (const [width, percent] of brackets) {
    const part = Math.min(rest, width);
    taxes += (part * percent) / 100;
    rest -= part;
    if (rest <= 0) break;
  }
  return taxes;
};

/**
 * [VS-LF] Rate determining amount de-indexed by the indexation of the canton / municipality
 * (divided by 1.10 per step of 10 % and by 1.0x for the remainder). ESTV divides exactly; the
 * official truncating method of the ordinary tax (getIndexedRateIncome) is documented for the
 * ordinary income tax only and is not applied to the pension capital (as ESTV).
 */
const deindex = (amount: number, indexationPercent: number) => {
  const above = indexationPercent - 100;
  return amount / (1.1 ** Math.floor(above / 10) * (1 + (above % 10) / 100));
};

const limitAmount = (limit: PensionCapitalLimit, capital: number, taxable: number) =>
  (limit.percent / 100) * (limit.of === 'capital' ? capital : taxable);

const applyLimits = (
  simple: number,
  definition: PensionCapitalDefinition,
  capital: number,
  taxable: number
) => {
  let taxes = simple;
  if (definition.minimum)
    taxes = Math.max(taxes, limitAmount(definition.minimum, capital, taxable));
  if (definition.maximum)
    taxes = Math.min(taxes, limitAmount(definition.maximum, capital, taxable));
  return taxes;
};

/**
 * Simple tax (einfache Steuer) of the pension capital by the definition, of the cantonal tarif or
 * of the municipal tarif (target GEMEINDE), not rounded
 */
export const calculatePensionCapitalSimpleTax = (
  taxInput: TaxInput,
  cantonId: number,
  definition: PensionCapitalDefinition,
  target: Target = 'KANTON'
): number => {
  const { year, relationship, children } = taxInput;
  const capital = taxInput.fortune;
  if (!(capital > 0)) return 0;
  const fraction = definition.fraction ?? 1;

  if (definition.tarif === 'ORDINARY') {
    // the ordinary income tax with all rules of the ordinary tarif
    const tarifGroup = getTaxTarifGroup(relationship, children);
    const taxes = calculateTaxesForTarif(
      cantonId,
      year,
      tarifGroup,
      'EINKOMMENSSTEUER',
      chf(capital)
    );
    return applyLimits(taxes * fraction, definition, capital, capital);
  }

  const family = isPensionCapitalFamily(definition.family, relationship, children);
  const net = Math.max(capital - (family ? (definition.familyDeduction ?? 0) : 0), 0);
  if (definition.exemptBelow !== undefined && net < definition.exemptBelow) return 0;
  const taxable = definition.capitalRounding ? floor100(net) : net;
  if (taxable <= 0) return 0;

  // Tarif: brackets of the law or the table of the family / single group of the ESTV data
  const brackets = Array.isArray(definition.tarif) ? definition.tarif : undefined;
  let table: TaxTarif | undefined;
  if (!Array.isArray(definition.tarif)) {
    const group =
      family || definition.familyTableForAll
        ? ['VERHEIRATET' as const]
        : ['LEDIG_ALLEINE' as const];
    [table] = getTaxTarifTable(cantonId, year, definition.tarif, group, target);
  }
  const taxesOf = (amount: number) =>
    brackets ? taxesOfBrackets(brackets, amount) : calculateTaxesAmount(amount, table as TaxTarif);

  let simple: number;
  if (definition.bracketShares) {
    // first part of the taxable capital with one share of the tarif, the rest with another
    const { thresholds, below, above } = definition.bracketShares;
    const first = Math.min(taxable, byYear(thresholds, year) ?? Infinity);
    const taxesFirst = taxesOf(first);
    simple = below * taxesFirst + above * (taxesOf(taxable) - taxesFirst);
  } else {
    // rate determining amount: annual benefit, family divisor / share, indexation
    let rateAmount = definition.annuityFactor
      ? floor100(taxable * definition.annuityFactor)
      : taxable;
    const splitting = definition.familySplitting;
    if (family && splitting) {
      const divided =
        'divisor' in splitting ? rateAmount / splitting.divisor : rateAmount * splitting.share;
      rateAmount = splitting.round100 ? floor100(divided) : divided;
    }
    if (definition.indexed) {
      const indexation = getIncomeIndexation(cantonId, year, taxInput.locationId, target);
      if (indexation !== undefined) rateAmount = deindex(rateAmount, indexation);
    }

    if (rateAmount <= 0) {
      simple = 0;
    } else {
      // top rate on the whole amount above the last bracket
      const top = definition.topRateOnWholeAmount && table ? getTopBracket(table) : undefined;
      const inclusive = isTopRateThresholdInclusive(cantonId);
      if (top && (inclusive ? rateAmount >= top.threshold : rateAmount > top.threshold)) {
        simple = (taxable * top.percent) / 100;
      } else if (rateAmount === taxable) {
        simple = taxesOf(taxable);
      } else {
        simple = (taxesOf(rateAmount) / rateAmount) * taxable;
      }
    }
  }

  return applyLimits(simple * fraction, definition, capital, taxable);
};

/** Pension capital taxes of a validated input (data loaded) */
export const calculatePensionCapital = (taxInput: TaxInput): TaxResult => {
  assertTaxLocation(taxInput);
  const { cantonId, year } = taxInput;
  const capital = taxInput.fortune;
  const definition = getPensionCapitalDefinition(cantonId, year);

  const taxesIncomeBund = roundChf(
    calculatePensionCapitalSimpleTax(taxInput, BUND, getPensionCapitalDefinition(BUND, year))
  );

  const simpleCanton = calculatePensionCapitalSimpleTax(taxInput, cantonId, definition);
  const simpleCity = definition.municipalTarif
    ? calculatePensionCapitalSimpleTax(taxInput, cantonId, definition, 'GEMEINDE')
    : simpleCanton;

  const factors = getTaxFactors(taxInput);
  const cantonRate =
    (definition.cantonTaxRate === 'ordinary'
      ? getCantonIncomeTaxRate(cantonId, year, factors.IncomeRateCanton)
      : typeof definition.cantonTaxRate === 'number'
        ? definition.cantonTaxRate
        : factors.IncomeRateCanton) * (definition.cantonTaxReduction ?? 1);
  let canton = (simpleCanton * cantonRate) / 100;
  let city = (simpleCity * factors.IncomeRateCity) / 100;

  const reduction = definition.familyTaxReduction;
  if (
    reduction &&
    isPensionCapitalFamily(definition.family, taxInput.relationship, taxInput.children)
  ) {
    const reduce = (taxes: number) =>
      taxes - Math.min((taxes * reduction.percent) / 100, reduction.max);
    canton = reduce(canton);
    city = reduce(city);
  }

  // Church taxes: base x church rate of each person (married couples: half per person)
  const church = sum(
    0,
    ...taxInput.persons.map((person) => {
      if (person.confession === 'other') return 0;
      const rate = getChurchIncomeFactor(person.confession, factors);
      if (!rate) return 0;
      const base = definition.churchByConfession?.[person.confession] ??
        definition.church ?? { type: 'simple' };
      let amount: number;
      switch (base.type) {
        case 'cantonTax':
          amount = canton;
          break;
        case 'cityTax':
          amount = city;
          break;
        case 'capital':
          amount = (capital * base.percent) / 100;
          break;
        case 'none':
          amount = 0;
          break;
        default:
          amount = simpleCity;
      }
      return (amount * rate) / 100 / taxInput.persons.length;
    })
  );

  const taxesIncomeCanton = roundChf(canton);
  const taxesIncomeCity = roundChf(city);
  const taxesIncomeChurch = roundChf(church);
  const taxesTotal = sum(taxesIncomeBund, taxesIncomeCanton, taxesIncomeCity, taxesIncomeChurch);

  return {
    input: taxInput,
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton: 0,
    taxesFortuneCity: 0,
    taxesFortuneChurch: 0,
    taxesIncomeBund,
    taxesPersonnel: 0,
    taxesTotal,
    taxesCredit: 0,
    taxesTotalNet: taxesTotal,
    details: {
      netIncomeBund: capital,
      netIncomeCanton: capital,
      deductionsIncome: [],
      deductionsFortune: [],
      taxableFortuneCanton: 0,
      taxableIncomeCanton: capital,
      taxableIncomeBund: capital
    }
  };
};
