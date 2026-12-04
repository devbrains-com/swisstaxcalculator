import { subtract } from '~/lib/utils/money';
import { Chf, roundChf, multiplyPercent, multiplyFactor, sum, chf } from '~/lib/utils/money';
import { getTaxFactors } from './provider';
import { TaxFactors } from './types';
import { TaxBasis, TaxConfession, TaxInput } from '../typesClient';
import {
  getAdditionalCantonFortuneTax,
  getCantonFortuneTaxRate,
  getCantonIncomeTaxRate,
  getChildTaxReduction,
  getChurchTaxBase,
  getFamilyTaxRebate,
  getLowIncomeFortuneTaxReduction,
  getFortuneTaxYieldLimit,
  getMaximumFortuneTaxBurden,
  getMaximumIncomeTaxBurden,
  isFamilyTaxRebateEligible,
  isSimpleIncomeTaxRoundedDownToFranc,
  getMinimumCantonIncomeTax
} from '../cantonRules';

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

export const calculateTaxesCantonAndCity = (taxInput: TaxInput, base: TaxesBase) => {
  const { cantonId, year, children } = taxInput;
  const factor = getTaxFactors(taxInput);
  const childReduction = getChildTaxReduction(cantonId);
  const isFamily = ['m', 'rp'].includes(taxInput.relationship) || children > 0;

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
  if (familyRebate && isFamilyTaxRebateEligible(taxInput.relationship, children)) {
    const applyRebate = (tax: Chf) => {
      const amount = tax;
      const rebate = Math.min(
        Math.max((amount * familyRebate.percent) / 100, familyRebate.min),
        familyRebate.max
      );
      return chf(Math.max(amount - rebate, 0), 6);
    };
    incomeCanton = applyRebate(incomeCanton);
    incomeCity = applyRebate(incomeCity);
  }

  if (childReduction?.target === 'canton' && children > 0) {
    incomeCanton = subtractMin0(incomeCanton, childReduction.amount * children);
  }
  incomeCanton = Math.max(incomeCanton, chf(getMinimumCantonIncomeTax(cantonId)));

  let taxesIncomeCanton = roundChf(incomeCanton);
  let taxesIncomeCity = roundChf(incomeCity);

  // Fortune taxes
  // [BS-StG-51] reduction of the fortune tax for low incomes
  const fortuneFactor =
    1 -
    getLowIncomeFortuneTaxReduction(cantonId, base.taxableIncome, base.taxableFortune, isFamily);
  let taxesFortuneCanton = roundChf(
    sum(
      percentOf(base.fortuneBase, rateFortuneCanton * fortuneFactor),
      chf(getAdditionalCantonFortuneTax(cantonId, year, base.taxableFortune))
    )
  );
  let taxesFortuneCity = roundChf(
    percentOf(base.fortuneBaseCity, factor.FortuneRateCity * fortuneFactor)
  );

  // Church taxes per person (the church rate of each person applies to its share)
  const churchTaxes = (type: 'income' | 'fortune') =>
    roundChf(
      sum(
        chf(0),
        ...taxInput.persons.map((person) => {
          if (person.confession === 'other') return chf(0);
          const rate =
            type === 'income'
              ? getChurchIncomeFactor(person.confession, factor)
              : getChurchFortuneFactor(person.confession, factor);
          if (rate === 0) return chf(0);

          const churchBase = getChurchTaxBase(cantonId, person.confession);
          let amount: Chf;
          switch (churchBase.type) {
            case 'cantonTax':
              amount = type === 'income' ? taxesIncomeCanton : taxesFortuneCanton;
              break;
            case 'cityTax':
              amount =
                type === 'income'
                  ? incomeCity
                  : percentOf(base.fortuneBaseCity, factor.FortuneRateCity);
              break;
            case 'taxable': {
              // [UR-StG-40-55] UR: rounded amounts; BL: exact amounts (no rounding rule)
              const round = (amount: Chf, rounding: number) =>
                churchBase.roundTaxableAmounts
                  ? chf(Math.floor(amount / rounding) * rounding)
                  : amount;
              amount =
                type === 'income'
                  ? multiplyFactor(round(base.taxableIncome, 100), churchBase.incomeFactor, 6)
                  : multiplyFactor(
                      subtractMin0(
                        round(base.taxableFortuneExact, 1000),
                        (churchBase.fortuneReductionPerChild ?? 0) * children
                      ),
                      churchBase.fortuneFactor,
                      6
                    );
              break;
            }
            default:
              amount = type === 'income' ? incomeBaseCity : base.fortuneBaseCity;
          }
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

  // [LU-StG-62] [VD-LICom-8] maximum burden of the income taxes
  const maximumBurden = getMaximumIncomeTaxBurden(cantonId, isFamily);
  if (maximumBurden) {
    const taxableIncome = Math.floor(base.taxableIncome / 100) * 100;
    const cap = (taxableIncome * maximumBurden.percent) / 100;
    if (maximumBurden.includesChurch) {
      [taxesIncomeCanton, taxesIncomeCity, taxesIncomeChurch] = applyCap(
        [taxesIncomeCanton, taxesIncomeCity, taxesIncomeChurch],
        cap
      );
    } else {
      [taxesIncomeCanton, taxesIncomeCity] = applyCap([taxesIncomeCanton, taxesIncomeCity], cap);
    }
  }

  // [LU-StG-62] maximum burden of the fortune taxes: whole francs that never exceed the cap
  // (proportional shares rounded down, remaining francs by the largest remainder)
  const maximumFortuneBurden = getMaximumFortuneTaxBurden(cantonId, year);
  if (maximumFortuneBurden) {
    const cap = Math.floor((base.taxableFortune * maximumFortuneBurden.perMille) / 1000);
    [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch] = reduceToCap(
      [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch],
      cap
    );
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
    [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch] = reduceToCap(
      [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch],
      cap
    );
  }

  // what the taxes were calculated from (display only): the simple tax and the multipliers
  const members = taxInput.persons.filter((person) => person.confession !== 'other');
  const churchRate = (type: 'income' | 'fortune') =>
    members.reduce(
      (acc, person) =>
        acc +
        (type === 'income'
          ? getChurchIncomeFactor(person.confession, factor)
          : getChurchFortuneFactor(person.confession, factor)) /
          taxInput.persons.length,
      0
    );
  const churchBases = new Set(
    members.map(
      (person) =>
        getChurchTaxBase(cantonId, person.confession as Exclude<TaxConfession, 'other'>).type
    )
  );
  const basis: TaxBasis = {
    simpleIncomeCanton: incomeBase,
    simpleIncomeCity: incomeBaseCity,
    simpleFortuneCanton: base.fortuneBase,
    simpleFortuneCity: base.fortuneBaseCity,
    rateIncomeCanton,
    rateIncomeCity: factor.IncomeRateCity,
    rateFortuneCanton,
    rateFortuneCity: factor.FortuneRateCity,
    rateIncomeChurch: churchRate('income'),
    rateFortuneChurch: churchRate('fortune'),
    churchBase: churchBases.size === 1 ? [...churchBases][0] : undefined,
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
