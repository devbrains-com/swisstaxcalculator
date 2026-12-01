import { subtract } from 'dinero.js';
import {
  DineroChf,
  dineroRound,
  dineroRoundHalfEven,
  multiplyDineroPercent,
  multiplyDineroFactor,
  dineroAddMany,
  dineroChf,
  dineroMax,
  dineroToNumber
} from '~/lib/utils/dinero';
import { getTaxFactors } from './provider';
import { TaxFactors } from './types';
import { TaxConfession, TaxInput } from '../typesClient';
import {
  getAdditionalCantonFortuneTax,
  getCantonFortuneTaxRate,
  getCantonIncomeTaxRate,
  getChildTaxReduction,
  getChurchTaxBase,
  getFamilyTaxRebate,
  getLowIncomeFortuneTaxReduction,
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
  incomeBase: DineroChf;
  /** Simple tax of the municipal tarif (same as incomeBase if the canton has no own one) */
  incomeBaseCity: DineroChf;
  fortuneBase: DineroChf;
  fortuneBaseCity: DineroChf;
  taxableIncome: DineroChf;
  taxableFortune: DineroChf;
}

const subtractMin0 = (amount: DineroChf, reduction: number) =>
  dineroMax(subtract(amount, dineroChf(reduction)), dineroChf(0));

// Keeps the full precision, results are rounded to the franc at the end
const percentOf = (amount: DineroChf, percent: number) => multiplyDineroPercent(amount, percent, 6);

export const calculateTaxesCantonAndCity = async (taxInput: TaxInput, base: TaxesBase) => {
  const { cantonId, year, children } = taxInput;
  const factor = await getTaxFactors(taxInput);
  const childReduction = getChildTaxReduction(cantonId);
  const isFamily = ['m', 'rp'].includes(taxInput.relationship) || children > 0;

  let { incomeBase, incomeBaseCity } = base;
  // [AG-StGV-29] simple cantonal income tax rounded down to the franc
  if (isSimpleIncomeTaxRoundedDownToFranc(cantonId)) {
    incomeBase = dineroChf(Math.floor(dineroToNumber(incomeBase)));
    incomeBaseCity = dineroChf(Math.floor(dineroToNumber(incomeBaseCity)));
  }
  if (childReduction?.target === 'simple' && children > 0) {
    incomeBase = subtractMin0(incomeBase, childReduction.amount * children);
    incomeBaseCity = subtractMin0(incomeBaseCity, childReduction.amount * children);
  }

  // Income taxes (not rounded until all reductions are applied)
  let incomeCanton = percentOf(
    incomeBase,
    getCantonIncomeTaxRate(cantonId, year, factor.IncomeRateCanton)
  );
  let incomeCity = percentOf(incomeBaseCity, factor.IncomeRateCity);

  const familyRebate = getFamilyTaxRebate(cantonId, year);
  if (familyRebate && isFamilyTaxRebateEligible(taxInput.relationship, children)) {
    const applyRebate = (tax: DineroChf) => {
      const amount = dineroToNumber(tax);
      const rebate = Math.min(
        Math.max((amount * familyRebate.percent) / 100, familyRebate.min),
        familyRebate.max
      );
      return dineroChf(Math.max(amount - rebate, 0), 6);
    };
    incomeCanton = applyRebate(incomeCanton);
    incomeCity = applyRebate(incomeCity);
  }

  if (childReduction?.target === 'canton' && children > 0) {
    incomeCanton = subtractMin0(incomeCanton, childReduction.amount * children);
  }
  incomeCanton = dineroMax(incomeCanton, dineroChf(getMinimumCantonIncomeTax(cantonId)));

  let taxesIncomeCanton = dineroRound(incomeCanton);
  let taxesIncomeCity = dineroRound(incomeCity);

  // Fortune taxes
  // [BS-StG-51] reduction of the fortune tax for low incomes
  const fortuneFactor =
    1 -
    getLowIncomeFortuneTaxReduction(
      cantonId,
      dineroToNumber(base.taxableIncome),
      dineroToNumber(base.taxableFortune),
      isFamily
    );
  let taxesFortuneCanton = dineroRound(
    dineroAddMany(
      percentOf(
        base.fortuneBase,
        getCantonFortuneTaxRate(cantonId, year, factor.FortuneRateCanton) * fortuneFactor
      ),
      dineroChf(getAdditionalCantonFortuneTax(cantonId, year, dineroToNumber(base.taxableFortune)))
    )
  );
  let taxesFortuneCity = dineroRound(
    percentOf(base.fortuneBaseCity, factor.FortuneRateCity * fortuneFactor)
  );

  // Church taxes per person (the church rate of each person applies to its share)
  const churchTaxes = (type: 'income' | 'fortune') =>
    dineroRound(
      dineroAddMany(
        dineroChf(0),
        ...taxInput.persons.map((person) => {
          if (person.confession === 'other') return dineroChf(0);
          const rate =
            type === 'income'
              ? getChurchIncomeFactor(person.confession, factor)
              : getChurchFortuneFactor(person.confession, factor);
          if (rate === 0) return dineroChf(0);

          const churchBase = getChurchTaxBase(cantonId, person.confession);
          let amount: DineroChf;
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
            case 'taxable':
              amount =
                type === 'income'
                  ? multiplyDineroFactor(base.taxableIncome, churchBase.incomeFactor, 6)
                  : multiplyDineroFactor(
                      subtractMin0(
                        base.taxableFortune,
                        (churchBase.fortuneReductionPerChild ?? 0) * children
                      ),
                      churchBase.fortuneFactor,
                      6
                    );
              break;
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
  const applyCap = (components: DineroChf[], cap: number) => {
    const values = components.map(dineroToNumber);
    const total = values.reduce((acc, c) => acc + c, 0);
    if (total <= cap) return components;
    return values.map((c) => dineroRound(dineroChf(c - ((total - cap) * c) / total)));
  };

  // [LU-StG-62] [VD-LICom-8] maximum burden of the income taxes
  const maximumBurden = getMaximumIncomeTaxBurden(cantonId, isFamily);
  if (maximumBurden) {
    const taxableIncome = Math.floor(dineroToNumber(base.taxableIncome) / 100) * 100;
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
    const cap = Math.floor(
      (dineroToNumber(base.taxableFortune) * maximumFortuneBurden.perMille) / 1000
    );
    const values = [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch].map(dineroToNumber);
    const total = values.reduce((acc, v) => acc + v, 0);
    if (total > cap) {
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
      [taxesFortuneCanton, taxesFortuneCity, taxesFortuneChurch] = allocated.map((v) =>
        dineroChf(v)
      );
    }
  }

  return {
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch
  };
};

/** Plain calculation by the factors, used for the pension capital taxes */
export const calculateTaxesCantonAndCityByFactors = async (
  taxInput: TaxInput,
  taxesIncomeBase: DineroChf,
  taxesIncomeBaseChurch: DineroChf,
  taxesFortuneBase: DineroChf
) => {
  const factor = await getTaxFactors(taxInput);

  const taxesIncomeCanton = dineroRoundHalfEven(
    multiplyDineroPercent(taxesIncomeBase, factor.IncomeRateCanton, 5)
  );
  const taxesIncomeCity = dineroRoundHalfEven(
    multiplyDineroPercent(taxesIncomeBase, factor.IncomeRateCity, 5)
  );

  const taxesIncomeChurch = dineroRoundHalfEven(
    dineroAddMany(
      ...taxInput.persons.map((person) =>
        multiplyDineroPercent(
          taxesIncomeBaseChurch,
          getChurchIncomeFactor(person.confession, factor) / taxInput.persons.length,
          2
        )
      )
    )
  );
  const taxesFortuneCanton = dineroRoundHalfEven(
    multiplyDineroPercent(taxesFortuneBase, factor.FortuneRateCanton, 5)
  );
  const taxesFortuneCity = dineroRoundHalfEven(
    multiplyDineroPercent(taxesFortuneBase, factor.FortuneRateCity, 5)
  );
  const taxesFortuneChurch = dineroRoundHalfEven(
    dineroAddMany(
      ...taxInput.persons.map((person) =>
        multiplyDineroPercent(
          taxesFortuneBase,
          getChurchFortuneFactor(person.confession, factor) / taxInput.persons.length,
          5
        )
      )
    )
  );
  return {
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch
  };
};
