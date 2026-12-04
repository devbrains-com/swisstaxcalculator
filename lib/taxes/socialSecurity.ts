import { chf, multiplyPercent, roundChf } from '~/lib/utils/money';
import { maxSalaryNbuAlv } from './deduction/constants';
import { TaxInputPerson } from './typesClient';

/**
 * [AHV-21] AHV reference age (https://www.bsv.admin.ch/de/ahv-21): men 65; women born up to
 * 1960 64, 1961 64 1/4, 1962 64 1/2, 1963 64 3/4, from 1964 65. Without `sex` the reference age of
 * men is used (callers must supply `sex: 'female'` for women born before 1964).
 */
export const getAhvReferenceAge = (person: TaxInputPerson, year: number) => {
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
export const isPastAhvReferenceAge = (person: TaxInputPerson, year: number) =>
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
 * Employee contributions to AHV/IV/EO (5.3 %), ALV (1.1 % up to the maximum salary; 2022: plus
 * 0.5 % solidarity contribution above it) and NBU (0.4 % up to the maximum salary).
 * Approximation without `payrollContributions`: one employer for the whole year, the age at the end
 * of the year decides about the reference age (whole year past it: no ALV, AHV allowance, the
 * allowance is not waived). Actual amounts can be given with `payrollContributions`.
 * exact: in Rappen (default: rounded to the franc, as the ESTV calculator)
 */
export const getEmployeeContributions = (person: TaxInputPerson, year: number, exact = false) => {
  const round = (amount: number) => (exact ? chf(amount) : roundChf(amount));
  const gross = chf(person.income);
  const insured = Math.min(gross, chf(maxSalaryNbuAlv));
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
  // [ALV] 2022: solidarity contribution 0.5 % of the salary above the maximum (abolished 2023)
  const solidarity = year === 2022 ? multiplyPercent(Math.max(0, gross - insured), 0.5, 1) : 0;
  return {
    ahvIvEo: round(multiplyPercent(ahvBase, 5.3, 1)),
    alv: pastReferenceAge ? 0 : round(multiplyPercent(insured, 1.1, 1) + solidarity),
    nbu: round(multiplyPercent(insured, 0.4, 1))
  };
};

/**
 * [BVG] Limits of the mandatory occupational pension (BVV 2 Art. 3a, Art. 5), adjusted together
 * with the AHV pensions: entry threshold, coordination deduction, upper limit of the insured
 * salary and minimal coordinated salary. Years after the last entry use the latest values.
 */
const bvgLimits: [
  fromYear: number,
  entry: number,
  coordination: number,
  upper: number,
  min: number
][] = [
  [2025, 22680, 26460, 90720, 3780],
  [2023, 22050, 25725, 88200, 3675],
  [2021, 21510, 25095, 86040, 3585],
  [2019, 21330, 24885, 85320, 3555]
];

const bvgLimitsOf = (year: number) =>
  bvgLimits.find(([fromYear]) => year >= fromYear) ?? bvgLimits[bvgLimits.length - 1];

/**
 * [BVG Art. 2, 7] Employees are insured in a pension fund with a yearly salary above the entry
 * threshold, from the year after their 17th birthday until the reference age. Below it there is
 * no pension fund (input `pensionFund: false`): no contributions, and the rules for people
 * without a pension fund apply (pillar 3a limit, insurance deduction of some cantons).
 */
export const isBvgInsured = (grossSalary: number, age: number, year: number) =>
  age >= 18 && age <= 65 && grossSalary > bvgLimitsOf(year)[1];

/** [BVG Art. 16] retirement credits in percent of the coordinated salary by age (year - birth year) */
const bvgCreditRate = (age: number) =>
  age < 25 ? 0 : age < 35 ? 7 : age < 45 ? 10 : age < 55 ? 15 : age <= 65 ? 18 : 0;

/**
 * Estimate of the employee contribution to the pension fund from the gross salary: the legal
 * minimum (BVG). Coordinated salary = salary up to the upper limit minus the coordination
 * deduction (at least the minimal coordinated salary) for salaries above the entry threshold;
 * retirement credit by age, of which the employee pays half (BVG Art. 66: the employer pays at
 * least as much as the employees). Risk and administration premiums and benefits above the
 * mandatory minimum are not included: real contributions are usually higher.
 */
export const estimateBvgEmployeeContribution = (grossSalary: number, age: number, year: number) => {
  const [, entry, coordination, upper, min] = bvgLimitsOf(year);
  if (!(grossSalary > entry)) return 0;
  const coordinated = Math.max(min, Math.min(grossSalary, upper) - coordination);
  return Math.round((coordinated * bvgCreditRate(age)) / 100 / 2);
};
