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
 * Employee contributions to AHV/IV/EO (5.3 %), ALV (1.1 % up to the maximum salary) and NBU
 * (0.4 %); past the reference age without ALV and with the AHV allowance. exact: in Rappen
 * (default: rounded to the franc, as the ESTV calculator)
 */
export const getEmployeeContributions = (person: TaxInputPerson, year: number, exact = false) => {
  const round = (amount: number) => (exact ? chf(amount) : roundChf(amount));
  const gross = chf(person.income);
  const insured = Math.min(gross, chf(maxSalaryNbuAlv));
  const pastReferenceAge = isPastAhvReferenceAge(person, year);
  const ahvBase = pastReferenceAge ? Math.max(0, gross - ahvAllowancePastReferenceAge) : gross;
  return {
    ahvIvEo: round(multiplyPercent(ahvBase, 5.3, 1)),
    alv: pastReferenceAge ? 0 : round(multiplyPercent(insured, 1.1, 1)),
    nbu: round(multiplyPercent(insured, 0.4, 1))
  };
};
