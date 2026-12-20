import { subtract } from '../../utils/money';
import { Chf, roundChf, multiplyPercent, multiplyFactor, sum, chf } from '../../utils/money';
import { getTaxFactors } from './provider';
import { TaxFactors } from './types';
import {
  TaxBasis,
  TaxBasisChurchPerson,
  TaxBasisRule,
  TaxConfession,
  TaxInput
} from '../typesClient';
import {
  ChurchTaxBase,
  getAdditionalCantonFortuneTax,
  getCantonFortuneTaxRate,
  getCantonIncomeTaxRate,
  getChildTaxReduction,
  getFamilyTaxRebateShare,
  getChurchTaxBase,
  getFamilyTaxRebate,
  getLowIncomeFortuneTaxReduction,
  getFortuneTaxExemptionLimit,
  getFortuneTaxYieldLimit,
  getMaximumFortuneTaxBurden,
  getCombinedBurdenRelief,
  getMaximumIncomeTaxBurden,
  isSimpleIncomeTaxRoundedDownToFranc,
  getMinimumCantonIncomeTax
} from '../cantonRules';
import { getChildAllocation } from '../jointChildren';

export const getChurchIncomeFactor = (confession: TaxConfession, factors: TaxFactors) => {
  switch (confession) {
    case 'christ':
      return factors.IncomeRateChrist;
    case 'roman':
      return factors.IncomeRateRoman;
    case 'protestant':
      return factors.IncomeRateProtestant;
    default:
      return 0;
  }
};

export const getChurchFortuneFactor = (confession: TaxConfession, factors: TaxFactors) => {
  switch (confession) {
    case 'christ':
      return factors.FortuneRateChrist;
    case 'roman':
      return factors.FortuneRateRoman;
    case 'protestant':
      return factors.FortuneRateProtestant;
    default:
      return 0;
  }
};

export interface TaxesBase {
  /** Simple tax (einfache Steuer) of the cantonal tarif */
  incomeBase: Chf;
  /** Simple tax of the municipal tarif (same as incomeBase if the canton has no own one) */
  incomeBaseCity: Chf;
  fortuneBase: Chf;
  fortuneBaseCity: Chf;
  /** Taxable income (not rounded) */
  taxableIncome: Chf;
  /** Taxable fortune, rounded by the rules of the canton */
  taxableFortune: Chf;
  /** Taxable fortune, not rounded */
  taxableFortuneExact: Chf;
  /**
   * Net wealth yield (income of the wealth less maintenance and debt interest) where it is known
   * (getFortuneTaxYieldLimit), else undefined
   */
  wealthYield?: number;
  /** Net wealth before the tax-free amounts (the fortune entered, with the own home) */
  netFortune?: number;
  /** Reineinkommen: the income before the social deductions (gross / net incomes only) */
  incomeBeforeSocialDeductions?: number;
}

/**
 * Reduces the components to the whole francs of the cap if their sum is higher: proportional
 * shares rounded down, the remaining francs by the largest remainder (never above the cap)
 */
const reduceToCap = (values: Chf[], cap: number): Chf[] => {
  const total = values.reduce((acc, v) => acc + v, 0);
  if (total <= cap) return values;
  const shares = values.map((v) => (v * cap) / total);
  const allocated = shares.map(Math.floor);
  let remaining = cap - allocated.reduce((acc, v) => acc + v, 0);
  shares
    .map((share, index) => ({ index, remainder: share - Math.floor(share) }))
    .sort((a, b) => b.remainder - a.remainder)
    .forEach(({ index }) => {
      if (remaining > 0) {
        allocated[index]++;
        remaining--;
      }
    });
  return allocated.map((v) => chf(v));
};

const subtractMin0 = (amount: Chf, reduction: number) =>
  Math.max(subtract(amount, chf(reduction)), chf(0));

// Keeps the full precision, results are rounded to the franc at the end
const percentOf = (amount: Chf, percent: number) => multiplyPercent(amount, percent, 6);

/**
 * `factors`: multipliers instead of those of the municipality and year of the input (a
 * comparison of years: what the multipliers of another year alone change)
 */
export const calculateTaxesCantonAndCity = (
  taxInput: TaxInput,
  base: TaxesBase,
  factors?: TaxFactors
) => {
  const { cantonId, year } = taxInput;
  const factor = factors ?? getTaxFactors(taxInput);
  const childReduction = getChildTaxReduction(cantonId, year);
  // what the taxpayer gets for the children: everything, or the share of a cohabiting parent of
  // joint children (jointChildren.ts)
  const allocation = getChildAllocation(taxInput, 'canton');
  const married = ['m', 'rp'].includes(taxInput.relationship);
  // children of the tariff (BL reduction of the simple tax, church tax per child)
  const children = allocation.tariffChildren;
  // children of the amounts that follow the child deduction (NE, VS reduction per child)
  const deductionChildren = taxInput.children * allocation.deduction;
  const isFamily = married || allocation.family;

  // rules of the canton that change an amount after base x multiplier (display only)
  const rules = {
    incomeCanton: [] as TaxBasisRule[],
    incomeCity: [] as TaxBasisRule[],
    incomeChurch: [] as TaxBasisRule[],
    fortuneCanton: [] as TaxBasisRule[],
    fortuneCity: [] as TaxBasisRule[],
    fortuneChurch: [] as TaxBasisRule[]
  };

  let { incomeBase, incomeBaseCity } = base;
  const rateIncomeCanton = getCantonIncomeTaxRate(cantonId, year, factor.IncomeRateCanton);
  const rateFortuneCanton = getCantonFortuneTaxRate(cantonId, year, factor.FortuneRateCanton);
  // [AG-StGV-29] simple cantonal income tax rounded down to the franc
  if (isSimpleIncomeTaxRoundedDownToFranc(cantonId)) {
    incomeBase = chf(Math.floor(incomeBase));
    incomeBaseCity = chf(Math.floor(incomeBaseCity));
  }
  if (childReduction?.target === 'simple' && children > 0) {
    incomeBase = subtractMin0(incomeBase, childReduction.amount * children);
    incomeBaseCity = subtractMin0(incomeBaseCity, childReduction.amount * children);
  }

  // Income taxes (not rounded until all reductions are applied)
  let incomeCanton = percentOf(incomeBase, rateIncomeCanton);
  let incomeCity = percentOf(incomeBaseCity, factor.IncomeRateCity);

  const familyRebate = getFamilyTaxRebate(cantonId, year);
  const rebateShare = familyRebate ? getFamilyTaxRebateShare(taxInput) : 0;
  if (familyRebate && rebateShare > 0) {
    // the share of the rebate: its rate, minimum and maximum (art. 32 al. 3 let. a LF: "réduit
    // de moitié" for each of two parents who share the child deduction)
    const applyRebate = (tax: Chf) => {
      const amount = tax;
      const rebate = Math.min(
        Math.max(
          (amount * familyRebate.percent * rebateShare) / 100,
          familyRebate.min * rebateShare
        ),
        familyRebate.max * rebateShare
      );
      return chf(Math.max(amount - rebate, 0), 6);
    };
    if (incomeCanton > 0) rules.incomeCanton.push('familyRebate');
    if (incomeCity > 0) rules.incomeCity.push('familyRebate');
    incomeCanton = applyRebate(incomeCanton);
    incomeCity = applyRebate(incomeCity);
  }

  if (childReduction?.target === 'canton' && deductionChildren > 0) {
    if (incomeCanton > 0) rules.incomeCanton.push('childReduction');
    incomeCanton = subtractMin0(incomeCanton, childReduction.amount * deductionChildren);
  }
  const minimumCanton = chf(getMinimumCantonIncomeTax(cantonId));
  if (incomeCanton < minimumCanton) rules.incomeCanton.push('minimum');
  incomeCanton = Math.max(incomeCanton, minimumCanton);

  let taxesIncomeCanton = roundChf(incomeCanton);
  let taxesIncomeCity = roundChf(incomeCity);

  // Fortune taxes
  // [BS-StG-51] reduction of the fortune tax for low incomes
  const fortuneFactor =
    1 -
    getLowIncomeFortuneTaxReduction(
      cantonId,
      base.taxableIncome,
      base.taxableFortune,
      // [BS-StG-51] "mit Kinderabzug": also the half deduction of a cohabiting parent
      married || deductionChildren > 0
    );
  const additionalFortuneCanton = getAdditionalCantonFortuneTax(
    cantonId,
    year,
    base.taxableFortune
  );
  if (fortuneFactor !== 1 && base.fortuneBase > 0) rules.fortuneCanton.push('lowIncomeReduction');
  if (fortuneFactor !== 1 && base.fortuneBaseCity > 0) rules.fortuneCity.push('lowIncomeReduction');
  if (additionalFortuneCanton > 0) rules.fortuneCanton.push('supplement');
  let taxesFortuneCanton = roundChf(
    sum(
      percentOf(base.fortuneBase, rateFortuneCanton * fortuneFactor),
      chf(additionalFortuneCanton)
    )
  );
  let taxesFortuneCity = roundChf(
    percentOf(base.fortuneBaseCity, factor.FortuneRateCity * fortuneFactor)
  );

  // What the church rate applies to, by the rule of the canton and the confession
  const churchBaseAmount = (type: 'income' | 'fortune', churchBase: ChurchTaxBase): Chf => {
    switch (churchBase.type) {
      case 'cantonTax':
        return type === 'income' ? taxesIncomeCanton : taxesFortuneCanton;
      case 'cityTax':
        return type === 'income'
          ? incomeCity
          : percentOf(base.fortuneBaseCity, factor.FortuneRateCity);
      case 'taxable': {
        // [UR-StG-40-55] UR: rounded amounts; BL: exact amounts (no rounding rule)
        const round = (amount: Chf, rounding: number) =>
          churchBase.roundTaxableAmounts ? chf(Math.floor(amount / rounding) * rounding) : amount;
        return type === 'income'
          ? multiplyFactor(round(base.taxableIncome, 100), churchBase.incomeFactor, 6)
          : multiplyFactor(
              subtractMin0(
                round(base.taxableFortuneExact, 1000),
                (churchBase.fortuneReductionPerChild ?? 0) * children
              ),
              churchBase.fortuneFactor,
              6
            );
      }
      default:
        return type === 'income' ? incomeBaseCity : base.fortuneBaseCity;
    }
  };
  const churchRateOf = (type: 'income' | 'fortune', confession: TaxConfession) =>
    type === 'income'
      ? getChurchIncomeFactor(confession, factor)
      : getChurchFortuneFactor(confession, factor);

  // Church taxes per person (the church rate of each person applies to its share)
  const churchTaxes = (type: 'income' | 'fortune') =>
    roundChf(
      sum(
        chf(0),
        ...taxInput.persons.map((person) => {
          if (person.confession === 'other') return chf(0);
          const rate = churchRateOf(type, person.confession);
          if (rate === 0) return chf(0);
          const amount = churchBaseAmount(type, getChurchTaxBase(cantonId, person.confession));
          return percentOf(amount, rate / taxInput.persons.length);
        })
      )
    );

  let taxesIncomeChurch = churchTaxes('income');

  let taxesFortuneChurch = churchTaxes('fortune');

  // Reduces the components proportionally to the cap (rounded to the franc before and after)
  const applyCap = (components: Chf[], cap: number) => {
    const values = [...components];
    const total = values.reduce((acc, c) => acc + c, 0);
    if (total <= cap) return components;
    return values.map((c) => roundChf(chf(c - ((total - cap) * c) / total)));
  };
  /** Names the rule on every component it changed */
  const mark = (rule: TaxBasisRule, lists: TaxBasisRule[][], before: Chf[], after: Chf[]) =>
    lists.forEach((list, index) => {
      if (before[index] !== after[index]) list.push(rule);
    });

  // [LU-StG-62] [VD-LICom-8] maximum burden of the income taxes
  const maximumBurden = getMaximumIncomeTaxBurden(cantonId, isFamily, year);
  if (maximumBurden) {
    const taxableIncome = Math.floor(base.taxableIncome / 100) * 100;
    const cap = (taxableIncome * maximumBurden.percent) / 100;
    const before = [taxesIncomeCanton, taxesIncomeCity, taxesIncomeChurch];
    if (maximumBurden.includesChurch) {
      [taxesIncomeCanton, taxesIncomeCity, taxesIncomeChurch] = applyCap(before, cap);
    } else {
      [taxesIncomeCanton, taxesIncomeCity] = applyCap([taxesIncomeCanton, taxesIncomeCity], cap);
    }
    mark('maximumBurden', [rules.incomeCanton, rules.incomeCity, rules.incomeChurch], before, [
      taxesIncomeCanton,
      taxesIncomeCity,
      taxesIncomeChurch
    ]);
  }

  // [LU-StG-62] maximum burden of the fortune taxes: whole francs that never exceed the cap
  // (proportional shares rounded down, remaining francs by the largest remainder)
  const maximumFortuneBurden = getMaximumFortuneTaxBurden(cantonId, year);
  const capFortune =
    maximumFortuneBurden?.of === 'netFortune' ? (base.netFortune ?? 0) : base.taxableFortune;
  if (maximumFortuneBurden && capFortune > maximumFortuneBurden.aboveNetFortune) {
    const cap = Math.floor((capFortune * maximumFortuneBurden.perMille) / 1000);
    const before = [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch];
    [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch] = reduceToCap(before, cap);
    mark('maximumBurden', [rules.fortuneCanton, rules.fortuneCity, rules.fortuneChurch], before, [
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch
    ]);
  }

  // [LU-StG-62] 2010: relief of the combined income and fortune taxes above 30 % of the
  // Reineinkommen (where it is known)
  const relief = getCombinedBurdenRelief(cantonId, year);
  const netIncome = base.incomeBeforeSocialDeductions;
  if (relief && netIncome !== undefined) {
    const before = [
      taxesIncomeCanton,
      taxesIncomeCity,
      taxesIncomeChurch,
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch
    ];
    const total = before.reduce((acc, v) => acc + v, 0);
    const threshold = (netIncome * relief.percentOfNetIncome) / 100;
    if (total > threshold) {
      const relieved = Math.min(
        total - (total - threshold) * relief.reduction,
        (netIncome * relief.maximumPercent) / 100
      );
      const cap = Math.floor(
        Math.max(relieved, (base.taxableFortune * relief.minimumPerMille) / 1000)
      );
      const after = reduceToCap(before, cap);
      [
        taxesIncomeCanton,
        taxesIncomeCity,
        taxesIncomeChurch,
        taxesFortuneCanton,
        taxesFortuneCity,
        taxesFortuneChurch
      ] = after;
      mark(
        'maximumBurden',
        [
          rules.incomeCanton,
          rules.incomeCity,
          rules.incomeChurch,
          rules.fortuneCanton,
          rules.fortuneCity,
          rules.fortuneChurch
        ],
        before,
        after
      );
    }
  }

  // [BE-StG-65] no fortune tax below the threshold (spouses, BE from 2027); the rate determining
  // fortune of a full-year taxpayer is the taxable fortune
  const exemptBelow = getFortuneTaxExemptionLimit(cantonId, year, married);
  if (exemptBelow !== undefined && base.taxableFortune < exemptBelow) {
    const before = [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch];
    [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch] = before.map(() => chf(0));
    mark('exemption', [rules.fortuneCanton, rules.fortuneCity, rules.fortuneChurch], before, [
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch
    ]);
  }

  // [BE-StG-66] fortune taxes at most 25 % of the net wealth yield, at least 2.4 per mille of the
  // taxable fortune; only where the yield is known
  const yieldLimit = getFortuneTaxYieldLimit(cantonId);
  if (yieldLimit && base.wealthYield !== undefined) {
    const cap = Math.floor(
      Math.max(
        (Math.max(0, base.wealthYield) * yieldLimit.percentOfYield) / 100,
        (base.taxableFortune * yieldLimit.minimumPerMille) / 1000
      )
    );
    const before = [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch];
    [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch] = reduceToCap(before, cap);
    mark('yieldLimit', [rules.fortuneCanton, rules.fortuneCity, rules.fortuneChurch], before, [
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch
    ]);
  }

  // what the taxes were calculated from (display only): the base and the multiplier per level
  const churchPersons: TaxBasisChurchPerson[] = taxInput.persons.flatMap((person, index) => {
    if (person.confession === 'other') return [];
    const rule = getChurchTaxBase(cantonId, person.confession);
    const incomeRate = churchRateOf('income', person.confession);
    const fortuneRate = churchRateOf('fortune', person.confession);
    if (incomeRate === 0 && fortuneRate === 0) return [];
    return [
      {
        person: index,
        confession: person.confession,
        of: rule.type,
        share: 1 / taxInput.persons.length,
        income: { base: churchBaseAmount('income', rule), rate: incomeRate },
        fortune: { base: churchBaseAmount('fortune', rule), rate: fortuneRate }
      }
    ];
  });
  const churchPart = (type: 'income' | 'fortune') => {
    const members = churchPersons.filter((entry) => entry[type].rate > 0);
    const list = type === 'income' ? rules.incomeChurch : rules.fortuneChurch;
    // one formula only if every member is taxed on the same base
    if (!members.length || new Set(members.map((entry) => entry.of)).size > 1)
      return { of: undefined, part: { base: 0, rate: 0, rules: list } };
    return {
      of: members[0].of,
      part: {
        base: members[0][type].base,
        rate: members.reduce((acc, entry) => acc + entry[type].rate * entry.share, 0),
        rules: list
      }
    };
  };
  const churchIncome = churchPart('income');
  const churchFortune = churchPart('fortune');
  const basis: TaxBasis = {
    canton: {
      income: { base: incomeBase, rate: rateIncomeCanton, rules: rules.incomeCanton },
      fortune: { base: base.fortuneBase, rate: rateFortuneCanton, rules: rules.fortuneCanton }
    },
    city: {
      income: { base: incomeBaseCity, rate: factor.IncomeRateCity, rules: rules.incomeCity },
      fortune: {
        base: base.fortuneBaseCity,
        rate: factor.FortuneRateCity,
        rules: rules.fortuneCity
      }
    },
    church: {
      income: churchIncome.part,
      fortune: churchFortune.part,
      of: churchIncome.of ?? churchFortune.of,
      persons: churchPersons
    },
    published: { canton: factor.IncomeRateCanton, city: factor.IncomeRateCity }
  };

  return {
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch,
    basis
  };
};
