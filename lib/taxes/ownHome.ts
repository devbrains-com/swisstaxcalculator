/**
 * Owner-occupied home (Wohneigentum) in the system of the imputed rental value, which applies
 * until the tax year 2028: the reform accepted in the vote of 28.9.2025 (abolition of the imputed
 * rental value of homes at the place of residence) takes effect on 1.1.2029 (Federal Council
 * decision of 1.4.2026).
 *
 * - income: the imputed rental value (Eigenmietwert) [DBG-21-1b] [StHG-7-1]
 * - deductions: private debt interest up to the investment income plus 50'000 francs
 *   [DBG-33-1a] [StHG-9-2a]; maintenance costs, actual or flat [DBG-32-2] [DBG-32-4]
 *   [StHG-9-3] (deduction/common.ts)
 * - wealth: the tax value of the home, less the debts [StHG-13-1] [StHG-14-1]
 *
 * The values are entered as assessed by the canton (tax bill): the cantonal reductions of the
 * imputed rental value (e.g. 30-40 % for the home at the place of residence in NW, AI, SG, GR,
 * GL, ZG, TG, the ESTV item AbzEigenmietwert_EK) are part of the assessed value and are not
 * applied again, as in the ESTV calculator. Hardship and underuse reductions are individual
 * decisions and not modelled.
 */
import { TaxInput } from './typesClient';

/**
 * [BE-StG-66-REFORM] Homes whose deducted debt interest is the first-time buyer deduction of the
 * rules from 2029 ([DBG-33a-REFORM]): no cost of a wealth yield in Bern (a proposal of the
 * Regierungsrat). Kept by identity of the `ownHome` object, outside the input: the map of the
 * imputed rental value marks the home of its reform scenario (lib/taxes/reformMap.ts); a request
 * can not set it, and the input validation knows no field for it (a tax year before 2029 must
 * never be calculated with a rule proposed for 2029).
 *
 * The mark is not part of the JSON of an input. Where inputs are compared by their JSON
 * (calculateCompareMap), a marked and an unmarked home can only be equal with an imputed rental
 * value of 0 (the reform side has none): the yield is then 0 with or without the interest, so
 * both give the same taxes.
 *
 * Today the mark changes no result of the reform map: the limit uses `Math.max(0, wealthYield)`
 * (factor/index.ts) and the yield of the reform side is 0 or below either way. Only the engine
 * test with a home that still has an imputed rental value observes it (reformMap.test.ts).
 */
const firstBuyerInterestHomes = new WeakSet<object>();

/** Marks the home (the object itself, not its copies) and returns it */
export const markFirstBuyerInterest = <T extends object>(home: T): T => {
  firstBuyerInterestHomes.add(home);
  return home;
};

export const hasFirstBuyerInterest = (home: object | undefined) =>
  home !== undefined && firstBuyerInterestHomes.has(home);

/**
 * Age of the building without a year of construction: the assumption of the ESTV calculator (see
 * constructionYear)
 */
export const defaultBuildingAge = 15;

/** Year of completion of the building (default: the tax year less defaultBuildingAge) */
export const constructionYearOf = (input: TaxInput) =>
  input.ownHome?.constructionYear ?? input.year - defaultBuildingAge;

/** The household lives in its own home (no tenant rent deductions) */
export const isOwner = (input: TaxInput) =>
  input.ownHome !== undefined || input.housing === 'owner';

/** Imputed rental value of the jurisdiction (0 without an own home) */
export const rentalValueOf = (input: TaxInput, jurisdiction: 'canton' | 'bund') => {
  const home = input.ownHome;
  if (!home) return 0;
  return jurisdiction === 'bund' ? (home.rentalValueBund ?? home.rentalValue) : home.rentalValue;
};

/**
 * Net wealth before the wealth deductions: the other net wealth (negative if the other debts
 * exceed the other assets) plus the tax value of the home less the mortgage. All assets and debts
 * are netted first; debts exceeding the assets do not make the wealth negative.
 */
export const netFortuneOf = (input: TaxInput) => {
  const home = input.ownHome;
  if (!home) return input.fortune;
  return Math.max(0, input.fortune + (home.taxValue ?? 0) - (home.mortgage ?? 0));
};
