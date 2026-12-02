import { TaxGrossNetDetail, TaxInput, TaxInputPerson } from '../typesClient';

/**
 * Default age of a child without childrenAges: a minor of school age (all children are treated as
 * minors in school, the age dependent deductions of school children apply). With childrenUnder18,
 * the other children are treated as adults in education.
 */
export const defaultMinorChildAge = 10;
export const defaultAdultChildAge = 19;

/** Facts of the household used by the deduction rules (calculated once per input) */
export interface Household {
  /** married or registered partnership (taxed jointly) */
  married: boolean;
  /** single person (relationship s) */
  single: boolean;
  /** cohabiting person (concubinage, relationship c), taxed individually */
  cohabiting: boolean;
  /** persons taxed jointly: 2 if married, else 1 */
  adults: number;
  children: number;
  /** age of every child at the end of the tax year (defaults: see defaultMinorChildAge) */
  childrenAges: number[];
  /** children under 18 at the end of the tax year */
  minors: number;
  /** single person (s) living with children: single parent in the sense of most cantonal laws */
  singleParent: boolean;
  /** single or cohabiting person with children (s or c) */
  unmarriedWithChildren: boolean;
  /** both spouses have an earned income */
  twoEarners: boolean;
  /** sum of the net incomes */
  netIncome: number;
  /**
   * No person pays contributions to the 2nd pillar or pillar 3a (the higher insurance
   * deductions "without contributions" apply)
   */
  withoutPensionContributions: boolean;
  /** persons (spouses) without contributions to the 2nd pillar or pillar 3a (JU) */
  personsWithoutPensionContributions: number;
}

/**
 * Contributions to the 2nd pillar or pillar 3a: pension fund contributions or pillar 3a amounts,
 * or a member of a pension fund (pensionFund, default true) with an earned income
 */
export const paysPensionContributions = (person: TaxInputPerson) =>
  (person.pkDeduction ?? 0) > 0 ||
  (person.deductions?.pillar3a ?? 0) > 0 ||
  (person.pensionFund !== false && person.income > 0);

export const getChildrenAges = (taxInput: TaxInput): number[] => {
  if (taxInput.childrenAges) return taxInput.childrenAges;
  const minors = taxInput.childrenUnder18 ?? taxInput.children;
  return Array.from({ length: taxInput.children }, (_, i) =>
    i < minors ? defaultMinorChildAge : defaultAdultChildAge
  );
};

export const createHousehold = (
  taxInput: TaxInput,
  grossNetDetails: TaxGrossNetDetail[]
): Household => {
  const married = taxInput.relationship === 'm' || taxInput.relationship === 'rp';
  const childrenAges = getChildrenAges(taxInput);
  const children = taxInput.children;
  const persons = married ? taxInput.persons : taxInput.persons.slice(0, 1);
  const without = persons.filter((p) => !paysPensionContributions(p)).length;
  let netIncome = 0;
  for (const detail of grossNetDetails) netIncome += detail.netIncome;
  return {
    married,
    single: taxInput.relationship === 's',
    cohabiting: taxInput.relationship === 'c',
    adults: married ? 2 : 1,
    children,
    childrenAges,
    minors: childrenAges.filter((age) => age < 18).length,
    singleParent: taxInput.relationship === 's' && children > 0,
    unmarriedWithChildren: !married && children > 0,
    twoEarners:
      married && taxInput.persons.length === 2 && taxInput.persons.every((p) => p.income > 0),
    netIncome,
    withoutPensionContributions: without === persons.length,
    personsWithoutPensionContributions: without
  };
};
