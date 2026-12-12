import { chf, multiplyPercent, roundChf } from '~/lib/utils/money';
import { maxSalaryNbuAlv } from './deduction/constants';
import { TaxInputPerson } from './typesClient';
import { getBvgLimits } from './bvgLimits';

export { getBvgLimits };

/**
 * [AHV-21] AHV reference age (https://www.bsv.admin.ch/de/ahv-21): men 65; women born up to
 * 1960 64, 1961 64 1/4, 1962 64 1/2, 1963 64 3/4, from 1964 65. Without `sex` the reference age of
 * men is used (callers must supply `sex: 'female'` for women born before 1964).
 */
export const getAhvReferenceAge = (person: Pick<TaxInputPerson, 'age' | 'sex'>, year: number) => {
  if (person.sex !== 'female') return 65;
  const birthYear = year - person.age;
  if (birthYear <= 1960) return 64;
  if (birthYear >= 1964) return 65;
  return 64 + (birthYear - 1960) / 4;
};

/**
 * Past the reference age for the whole tax year (age at the end of the year, the year of the
 * birthday counts as before): no ALV contributions, AHV allowance
 */
export const isPastAhvReferenceAge = (person: Pick<TaxInputPerson, 'age' | 'sex'>, year: number) =>
  person.age - 1 >= getAhvReferenceAge(person, year);

/**
 * [BSV] pillar 3a contributions are possible until 5 years after the reference age: in a tax year
 * in which the person was younger than reference age + 5 on at least one day
 */
export const isPillar3aAgeEligible = (person: TaxInputPerson, year: number) =>
  person.age - 1 < getAhvReferenceAge(person, year) + 5;

/** [AHV] allowance for employees past the reference age (CHF 1'400 per month) */
const ahvAllowancePastReferenceAge = 16800;

/**
 * Employee shares of the payroll contributions per year (from the year of the entry on):
 * - [AHV] AHV/IV/EO: 2010 5.05 %, 2011 5.15 % (EO 0.5 % total), 2016 5.125 % (EO 0.45 % total),
 *   2020 5.275 % (AHV +0.3 % total, STAF), 2021 5.3 % (EO 0.5 % total)
 * - [ALV] ALV up to the maximum insured salary: 2010 1.0 %, from 2011 1.1 %; maximum salary
 *   126'000, from 2016 148'200 (also the maximum of the NBU); solidarity contribution 0.5 % of the
 *   salary above the maximum 2011-2022 (2011-2013 up to 2.5 times the maximum, 315'000; abolished
 *   2023)
 * Source: BSV / SECO, "Beitragssätze" of each year (https://www.ahv-iv.ch, Merkblatt 2.01).
 */
const payrollRates: [
  fromYear: number,
  ahvIvEo: number,
  alv: number,
  maxSalary: number,
  solidarity: number,
  solidarityCap: number
][] = [
  [2023, 5.3, 1.1, maxSalaryNbuAlv, 0, 0],
  [2021, 5.3, 1.1, maxSalaryNbuAlv, 0.5, Infinity],
  [2020, 5.275, 1.1, maxSalaryNbuAlv, 0.5, Infinity],
  [2016, 5.125, 1.1, maxSalaryNbuAlv, 0.5, Infinity],
  [2014, 5.15, 1.1, 126000, 0.5, Infinity],
  [2011, 5.15, 1.1, 126000, 0.5, 315000],
  [2010, 5.05, 1.0, 126000, 0, 0]
];

const payrollRatesOf = (year: number) =>
  payrollRates.find(([fromYear]) => year >= fromYear) ?? payrollRates[payrollRates.length - 1];

/** Maximum insured salary of the ALV and NBU of a year */
export const getMaxInsuredSalary = (year: number) => payrollRatesOf(year)[3];

/**
 * Employee contributions to AHV/IV/EO, ALV (up to the maximum salary, solidarity contribution
 * above it, see payrollRates) and NBU (0.4 % up to the maximum salary).
 * Approximation without `payrollContributions`: one employer for the whole year, the age at the end
 * of the year decides about the reference age (whole year past it: no ALV, AHV allowance, the
 * allowance is not waived). Actual amounts can be given with `payrollContributions`.
 * exact: in Rappen (default: rounded to the franc, as the ESTV calculator)
 */
export const getEmployeeContributions = (person: TaxInputPerson, year: number, exact = false) => {
  const round = (amount: number) => (exact ? chf(amount) : roundChf(amount));
  const [, ahvRate, alvRate, maxSalary, solidarityRate, solidarityCap] = payrollRatesOf(year);
  const gross = chf(person.income);
  const insured = Math.min(gross, chf(maxSalary));
  const actual = person.payrollContributions;
  if (actual) {
    return {
      ahvIvEo: round(actual.ahvIvEo),
      alv: round(actual.alv),
      nbu: round(actual.nbu ?? multiplyPercent(insured, 0.4, 1))
    };
  }
  const pastReferenceAge = isPastAhvReferenceAge(person, year);
  const ahvBase = pastReferenceAge ? Math.max(0, gross - ahvAllowancePastReferenceAge) : gross;
  const solidarity =
    solidarityRate > 0
      ? multiplyPercent(Math.max(0, Math.min(gross, solidarityCap) - insured), solidarityRate, 1)
      : 0;
  return {
    ahvIvEo: round(multiplyPercent(ahvBase, ahvRate, 3)),
    alv: pastReferenceAge ? 0 : round(multiplyPercent(insured, alvRate, 3) + solidarity),
    nbu: round(multiplyPercent(insured, 0.4, 1))
  };
};

/**
 * [BVG Art. 7, 13] Age in which an employee is insured by default: from the year after the 17th
 * birthday until the AHV reference age (the year in which it is reached counts as insured, see
 * isPastAhvReferenceAge; without `sex` the reference age of men). Continued insurance after the
 * reference age (BVG Art. 33b, up to 70 if the regulations allow it) is not assumed: it is the
 * exception, and an entered contribution records it.
 */
export const isBvgInsuredAge = (age: number, year: number, sex?: TaxInputPerson['sex']) =>
  age >= 18 && !isPastAhvReferenceAge({ age, sex }, year);

/**
 * [BVG Art. 2, 7] Employees are insured in a pension fund with a yearly salary above the entry
 * threshold, in the insured age (isBvgInsuredAge). Otherwise there is no pension fund (input
 * `pensionFund: false`): no contributions, and the rules for people without a pension fund apply
 * (pillar 3a limit, insurance deduction of some cantons).
 */
export const isBvgInsured = (
  grossSalary: number,
  age: number,
  year: number,
  sex?: TaxInputPerson['sex']
) => isBvgInsuredAge(age, year, sex) && grossSalary > getBvgLimits(year).entry;

/** [BVG Art. 16] retirement credits in percent of the coordinated salary by age (year - birth year) */
const bvgCreditRate = (age: number) =>
  age < 25 ? 0 : age < 35 ? 7 : age < 45 ? 10 : age < 55 ? 15 : 18;

/**
 * Credit on the salary above the upper limit of the BVG (extra-mandatory part) in percent,
 * independent of the age, half paid by the employee (3.5 %): the convention of the ESTV calculator
 */
const extraMandatoryCreditRate = 7;

/** [BVG Art. 79c] the insurable salary is limited to ten times the upper limit */
const maxInsurableFactor = 10;

/**
 * Estimate of the employee contribution to the pension fund from the gross salary, following the
 * ESTV calculator (API_calculateDetailedTaxes, reference data/fixtures/bvg/estv.json: 2010-2027,
 * ages 17-70, salaries 20'000-1'000'000; docs/estv-differences.md "Pension fund estimate"):
 * - mandatory part (BVG): coordinated salary = salary up to the upper limit minus the coordination
 *   deduction, at least the minimal coordinated salary, for salaries above the entry threshold;
 *   retirement credit by age (7 / 10 / 15 / 18 %), of which the employee pays half (BVG Art. 66)
 * - extra-mandatory part: 3.5 % of the salary above the upper limit, at any age (many pension
 *   funds insure the salary above the BVG maximum)
 * rounded to the franc. Differences to ESTV: no contribution outside the insured age
 * (isBvgInsuredAge: 18 to the reference age, ESTV calculates at any age), the salary above ten times the upper limit is not insured
 * (BVG Art. 79c, ESTV has no limit), and the official limits of 2012 and 2027 (ESTV: 2013 and
 * 2026). Risk and administration premiums and other plans are not
 * included: real contributions differ, the actual amount can be given as input (pkDeduction).
 */
export const estimateBvgEmployeeContribution = (
  grossSalary: number,
  age: number,
  year: number,
  sex?: TaxInputPerson['sex']
) => {
  const { entry, coordination, upper, min } = getBvgLimits(year);
  if (!(grossSalary > entry) || !isBvgInsuredAge(age, year, sex)) return 0;
  const coordinated = Math.max(min, Math.min(grossSalary, upper) - coordination);
  const aboveUpper = Math.max(0, Math.min(grossSalary, upper * maxInsurableFactor) - upper);
  // half of the credits, in one division (no binary fractions before rounding half up)
  return Math.round(
    (coordinated * bvgCreditRate(age) + aboveUpper * extraMandatoryCreditRate) / 200
  );
};
