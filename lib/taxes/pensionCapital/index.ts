import { chf, floor100, floorChf, roundChf, sum } from '../../utils/money';
import { getPensionCapitalDefinition } from './provider';
import { PensionCapitalDefinition, PensionCapitalFamily, PensionCapitalLimit } from './types';
import { getConversionRate } from './conversionTable';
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
  getIndexedRateIncome,
  isTopRateThresholdInclusive
} from '../cantonRules';
import { assertTaxLocation } from '../location';
import {
  TaxConfession,
  TaxInput,
  TaxInputPerson,
  TaxRelationship,
  TaxResult
} from '../typesClient';

const BUND = 0;

type Target = 'KANTON' | 'GEMEINDE';

/** A recipient of pension capital (a person of the household) and the amount received */
export interface PensionCapitalBeneficiary {
  capital: number;
  /** Age at the end of the tax year (completed years) */
  age: number;
  sex?: TaxInputPerson['sex'];
  /** Index of the person in taxInput.persons */
  personIndex: number;
}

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

/**
 * Beneficiaries of the pension capital: the amount `capital` of each person; if no person has an
 * amount (backwards compatible input), the whole `fortune` is received by person 1. Persons
 * without a payment are omitted.
 */
export const getPensionCapitalBeneficiaries = (taxInput: TaxInput): PensionCapitalBeneficiary[] => {
  const explicit = taxInput.persons.some((person) => person.capital !== undefined);
  return taxInput.persons
    .map((person, personIndex) => ({
      capital: explicit ? (person.capital ?? 0) : personIndex === 0 ? taxInput.fortune : 0,
      age: person.age,
      sex: person.sex,
      personIndex
    }))
    .filter((beneficiary) => beneficiary.capital > 0);
};

/** true if the household gets the family treatment of the definition */
/**
 * Who pays which share of the church tax of the household: the persons in equal shares (a couple:
 * half each). Where the church tax of a family is shared with the children (BL, agreement of the
 * churches of 23 May 2000 § 1, https://www.ref-bl.ch/rechtstext/5.16) and their confessions are
 * given: spouses and the children as a group one third each, a single parent and the children half
 * each, the children's share by the number of children of each confession.
 *
 * Without `childrenConfessions` the children follow the parents (assumption, the agreement names no
 * default): those of a couple of two confessions half each, so the result is the share per person.
 */
export const getPensionCapitalChurchShares = (
  taxInput: Pick<TaxInput, 'persons' | 'childrenConfessions'>,
  definition: Pick<PensionCapitalDefinition, 'churchFamilyShares'>
): { confession: TaxConfession; share: number }[] => {
  const { persons, childrenConfessions: children } = taxInput;
  if (!definition.churchFamilyShares || !children?.length) {
    return persons.map(({ confession }) => ({ confession, share: 1 / persons.length }));
  }
  const groups = persons.length + 1;
  return [
    ...persons.map(({ confession }) => ({ confession, share: 1 / groups })),
    ...children.map((confession) => ({ confession, share: 1 / groups / children.length }))
  ];
};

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
 * [NE-LCdir-42] Taxes of a BUND table (cumulated taxes per row) with the last, partial tranche
 * rounded down to `rounding` (NE calculator: tranches rounded down to CHF 0.05). The cumulated
 * taxes of the earlier rows are those of the ESTV tarif data.
 */
const taxesWithTrancheRounding = (amount: number, table: TaxTarif, rounding: number) => {
  if (table.tableType !== 'BUND') return calculateTaxesAmount(amount, table);
  const row = [...table.table].reverse().find((r) => r.amount <= amount);
  if (!row) return 0;
  const tranche = ((amount - row.amount) * row.percent) / 100;
  return row.taxes + floorChf(tranche / rounding) * rounding;
};

const limitAmount = (limit: PensionCapitalLimit, capital: number, taxable: number) =>
  (limit.percent / 100) * (limit.of === 'capital' ? capital : taxable);

/**
 * Minimum and maximum of the household: those of familyLimits for its group of households,
 * otherwise those of the definition
 */
export const getPensionCapitalLimits = (
  definition: PensionCapitalDefinition,
  relationship: TaxRelationship,
  children: number
): Pick<PensionCapitalDefinition, 'minimum' | 'maximum'> => {
  const group = definition.familyLimits;
  if (group && isPensionCapitalFamily(group.family, relationship, children)) {
    return { minimum: group.minimum, maximum: group.maximum };
  }
  return { minimum: definition.minimum, maximum: definition.maximum };
};

const applyLimits = (
  simple: number,
  definition: PensionCapitalDefinition,
  taxInput: Pick<TaxInput, 'relationship' | 'children'>,
  capital: number,
  taxable: number
) => {
  const { minimum, maximum } = getPensionCapitalLimits(
    definition,
    taxInput.relationship,
    taxInput.children
  );
  let taxes = simple;
  if (minimum) taxes = Math.max(taxes, limitAmount(minimum, capital, taxable));
  if (maximum && !definition.maximumOnEffectiveTax)
    taxes = Math.min(taxes, limitAmount(maximum, capital, taxable));
  return definition.simpleTaxFloorChf ? floorChf(taxes) : taxes;
};

/**
 * Rate determining annual benefit: the taxable capital x factor, or the sum of the annuities of
 * the beneficiaries by the federal conversion table ([TI-CIRC-3-2009] "rispettivi coefficienti e
 * cumulare le rendite vitalizie"); rounded down to 100 unless annuityRounding is 'none'
 */
const annualBenefit = (
  definition: PensionCapitalDefinition,
  beneficiaries: PensionCapitalBeneficiary[],
  taxable: number
) => {
  let annual: number;
  if (definition.annuityFactor === 'conversionTable') {
    annual = sum(
      0,
      ...beneficiaries.map((beneficiary) => {
        const base = definition.capitalRounding
          ? floor100(beneficiary.capital)
          : beneficiary.capital;
        const annuity = (base * getConversionRate(beneficiary.age, beneficiary.sex)) / 1000;
        return definition.annuityPerBeneficiaryFloorChf ? floorChf(annuity) : annuity;
      })
    );
  } else {
    annual = taxable * (definition.annuityFactor as number);
  }
  return definition.annuityRounding === 'none' ? annual : floor100(annual);
};

/** Simple tax of a group of beneficiaries with the capital and the taxable capital */
interface PensionCapitalSimpleTax {
  simple: number;
  /** Capital as paid (sum of the group) */
  capital: number;
  /** Taxable capital (net, rounded if capitalRounding is set) */
  taxable: number;
}

const simpleTaxOf = (
  taxInput: TaxInput,
  cantonId: number,
  definition: PensionCapitalDefinition,
  beneficiaries: PensionCapitalBeneficiary[],
  target: Target
): PensionCapitalSimpleTax => {
  const { year, relationship, children } = taxInput;
  const capital = sum(0, ...beneficiaries.map((b) => b.capital));
  const none = { simple: 0, capital, taxable: 0 };
  if (!(capital > 0)) return none;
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
    return {
      simple: applyLimits(taxes * fraction, definition, taxInput, capital, capital),
      capital,
      taxable: capital
    };
  }

  const family = isPensionCapitalFamily(definition.family, relationship, children);
  const net = Math.max(capital - (family ? (definition.familyDeduction ?? 0) : 0), 0);
  if (definition.exemptBelow !== undefined && net < definition.exemptBelow) return none;
  const taxable = definition.capitalRounding ? floor100(net) : net;
  if (taxable <= 0) return none;

  // Tarif: brackets of the law or the table of the family / single group of the ESTV data
  const brackets = Array.isArray(definition.tarif)
    ? family && definition.familyTarif
      ? definition.familyTarif
      : definition.tarif
    : undefined;
  let table: TaxTarif | undefined;
  if (!Array.isArray(definition.tarif)) {
    const group =
      family || definition.familyTableForAll
        ? ['VERHEIRATET' as const]
        : ['LEDIG_ALLEINE' as const];
    [table] = getTaxTarifTable(cantonId, year, definition.tarif, group, target);
  }
  const taxesOf = (amount: number) => {
    if (brackets) return taxesOfBrackets(brackets, amount);
    if (definition.trancheRounding)
      return taxesWithTrancheRounding(amount, table as TaxTarif, definition.trancheRounding);
    return calculateTaxesAmount(amount, table as TaxTarif);
  };

  let simple: number;
  if (definition.bracketShares) {
    // first part of the taxable capital with one share of the tarif, the rest with another
    const { thresholds, below, above } = definition.bracketShares;
    const first = Math.min(taxable, byYear(thresholds, year) ?? Infinity);
    const taxesFirst = taxesOf(first);
    simple = below * taxesFirst + above * (taxesOf(taxable) - taxesFirst);
  } else {
    // rate determining amount: annual benefit, family divisor / share, indexation
    let rateAmount =
      definition.annuityFactor !== undefined
        ? annualBenefit(definition, beneficiaries, taxable)
        : taxable;
    const splitting = definition.familySplitting;
    if (family && splitting) {
      const divided =
        'divisor' in splitting ? rateAmount / splitting.divisor : rateAmount * splitting.share;
      rateAmount = splitting.round100 ? floor100(divided) : divided;
    }
    if (definition.indexed) {
      // [VS-LF] official SCC method: de-indexed by steps of 10 %, truncated after each division
      const indexation = getIncomeIndexation(cantonId, year, taxInput.locationId, target);
      if (indexation !== undefined) rateAmount = getIndexedRateIncome(rateAmount, indexation);
    }

    if (rateAmount <= 0) {
      simple = 0;
    } else {
      // top rate on the whole amount above the last bracket
      const top = definition.topRateOnWholeAmount && table ? getTopBracket(table) : undefined;
      const inclusive = isTopRateThresholdInclusive(cantonId);
      const rounding = definition.rateDecimals;
      if (top && (inclusive ? rateAmount >= top.threshold : rateAmount > top.threshold)) {
        simple = (taxable * top.percent) / 100;
      } else if (rateAmount === taxable && !rounding) {
        simple = taxesOf(taxable);
      } else {
        let ratePercent = (taxesOf(rateAmount) / rateAmount) * 100;
        if (rounding) {
          ratePercent =
            rounding.mode === 'truncate'
              ? floorChf(ratePercent, rounding.decimals)
              : roundChf(ratePercent, rounding.decimals);
        }
        simple = (ratePercent / 100) * taxable;
      }
    }
  }

  return {
    simple: applyLimits(simple * fraction, definition, taxInput, capital, taxable),
    capital,
    taxable
  };
};

/**
 * Simple tax (einfache Steuer) of the pension capital by the definition, of the cantonal tarif or
 * of the municipal tarif (target GEMEINDE), not rounded (unless the definition rounds it); all
 * beneficiaries of the household together (default: getPensionCapitalBeneficiaries)
 */
export const calculatePensionCapitalSimpleTax = (
  taxInput: TaxInput,
  cantonId: number,
  definition: PensionCapitalDefinition,
  target: Target = 'KANTON',
  beneficiaries: PensionCapitalBeneficiary[] = getPensionCapitalBeneficiaries(taxInput)
): number => simpleTaxOf(taxInput, cantonId, definition, beneficiaries, target).simple;

/** Pension capital taxes of a validated input (data loaded) */
export const calculatePensionCapital = (taxInput: TaxInput): TaxResult => {
  assertTaxLocation(taxInput);
  const { cantonId, year } = taxInput;
  const capital = taxInput.fortune;
  const beneficiaries = getPensionCapitalBeneficiaries(taxInput);
  const definition = getPensionCapitalDefinition(cantonId, year);

  // [FED-DBG-38] the payments of the spouses are added up
  const taxesIncomeBund = roundChf(
    calculatePensionCapitalSimpleTax(
      taxInput,
      BUND,
      getPensionCapitalDefinition(BUND, year),
      'KANTON',
      beneficiaries
    )
  );

  const factors = getTaxFactors(taxInput);
  const cantonRate =
    (definition.cantonTaxRate === 'ordinary'
      ? getCantonIncomeTaxRate(cantonId, year, factors.IncomeRateCanton)
      : typeof definition.cantonTaxRate === 'number'
        ? definition.cantonTaxRate
        : factors.IncomeRateCanton) * (definition.cantonTaxReduction ?? 1);
  const family = isPensionCapitalFamily(
    definition.family,
    taxInput.relationship,
    taxInput.children
  );

  // [BS-StG-39] [BL-StG-36] payments of the spouses taxed separately, otherwise added up
  const groups = definition.separateBeneficiaries
    ? beneficiaries.map((beneficiary) => [beneficiary])
    : [beneficiaries];

  const churchShares = getPensionCapitalChurchShares(taxInput, definition);

  const groupTaxes = (group: PensionCapitalBeneficiary[]) => {
    const simpleCanton = simpleTaxOf(taxInput, cantonId, definition, group, 'KANTON');
    const simpleCity = definition.municipalTarif
      ? simpleTaxOf(taxInput, cantonId, definition, group, 'GEMEINDE')
      : simpleCanton;

    let canton = (simpleCanton.simple * cantonRate) / 100;
    let city = (simpleCity.simple * factors.IncomeRateCity) / 100;

    // [VS-LF-33b] maximum of the effective tax (after the municipal coefficient)
    const { maximum } = getPensionCapitalLimits(
      definition,
      taxInput.relationship,
      taxInput.children
    );
    if (maximum && definition.maximumOnEffectiveTax) {
      canton = Math.min(canton, limitAmount(maximum, simpleCanton.capital, simpleCanton.taxable));
      city = Math.min(city, limitAmount(maximum, simpleCity.capital, simpleCity.taxable));
    }

    const reduction = definition.familyTaxReduction;
    if (reduction && family) {
      const reduce = (taxes: number) =>
        taxes - Math.min((taxes * reduction.percent) / 100, reduction.max);
      canton = reduce(canton);
      city = reduce(city);
    }

    // Church taxes: base x church rate of each member of the household, by its share. Also where
    // the payments of the spouses are taxed separately (BS, BL): the separation is one of the
    // capital tarif, the church tax of a couple is shared whoever receives the payment
    const church = sum(
      0,
      ...churchShares.map(({ confession, share }) => {
        if (confession === 'other') return 0;
        const rate = getChurchIncomeFactor(confession, factors);
        if (!rate) return 0;
        const base = definition.churchByConfession?.[confession] ??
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
            amount = (simpleCanton.taxable * base.percent) / 100;
            break;
          case 'none':
            amount = 0;
            break;
          default:
            amount = simpleCity.simple;
        }
        return (amount * rate * share) / 100;
      })
    );
    return { canton, city, church };
  };

  const taxes = groups.map(groupTaxes);
  // Convention: the components are rounded to whole francs (the official payable amounts are
  // rounded to CHF 0.05 in ZH, VS, NE; the output of this calculator is in francs)
  const taxesIncomeCanton = roundChf(sum(0, ...taxes.map((t) => t.canton)));
  const taxesIncomeCity = roundChf(sum(0, ...taxes.map((t) => t.city)));
  const taxesIncomeChurch = roundChf(sum(0, ...taxes.map((t) => t.church)));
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
