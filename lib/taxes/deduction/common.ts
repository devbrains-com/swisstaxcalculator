/**
 * Deduction rules of the federal tax and the rules shared by all cantons (earned income,
 * pillar 3a, childcare costs, entered deductions). The amounts are taken from the ESTV deduction
 * table of the jurisdiction.
 */
import { chf } from '~/lib/utils/money';
import { TaxInputError } from '../helpers';
import { getEmployeeContributions, isPillar3aAgeEligible } from '../socialSecurity';
import { TaxInputPerson } from '../typesClient';
import { taxDeductionsGeneral, taxDeductionsPerson } from './constants';
import {
  DeductionRule,
  DeductionContext,
  byFormat,
  childRule,
  childcareCostsPerChild,
  fixedRule,
  insuranceRule,
  secondEarnerRule,
  tableItem
} from './rules';

/** Persons with a net income (target: person number of the input) */
const earners = (ctx: Parameters<DeductionRule['apply']>[0]) =>
  ctx.gross
    .map((detail, index) => ({ detail, target: `P${index + 1}` }))
    .filter(({ detail }) => detail.netIncome > 0);

/** Other professional expenses (flat rate of the table), at least the entered expenses */
const professionalExpenses: DeductionRule = {
  id: 'HauptErw_EK',
  name: taxDeductionsPerson.otherProfessionalExpenses.label.de,
  apply: (ctx) => {
    if (!tableItem(ctx, 'HauptErw_EK')) return undefined;
    return earners(ctx).map(({ detail, target }) => {
      const flat = byFormat(ctx, 'HauptErw_EK', detail.netIncome);
      const entered = chf(detail.person.deductions?.otherProfessionalExpenses ?? 0);
      return {
        target,
        amount: Math.max(flat, entered),
        source: entered > flat ? ('input' as const) : ('flat' as const)
      };
    });
  }
};

/** Travel expenses up to the maximum of the table */
const travelExpenses: DeductionRule = {
  id: 'Fahrkosten_EK',
  source: 'input',
  apply: (ctx) => {
    if (!tableItem(ctx, 'Fahrkosten_EK')) return undefined;
    return earners(ctx).map(({ detail, target }) => ({
      target,
      amount: byFormat(ctx, 'Fahrkosten_EK', detail.person.deductions?.travelExpenses ?? 0)
    }));
  }
};

/** Professional expenses of a side income (the income can not be entered: flat minimum) */
const sidelineExpenses: DeductionRule = {
  id: 'NebenErw_EK',
  source: 'input',
  apply: (ctx) => {
    if (!tableItem(ctx, 'NebenErw_EK')) return undefined;
    return ctx.gross
      .map((detail, index) => ({ detail, target: `P${index + 1}` }))
      .filter(({ detail }) => (detail.person.deductions?.professionalExpensesSideline ?? 0) > 0)
      .map(({ detail, target }) => ({
        target,
        amount: Math.max(
          byFormat(ctx, 'NebenErw_EK', 0),
          chf(detail.person.deductions?.professionalExpensesSideline ?? 0)
        )
      }));
  }
};

/**
 * Deductible part of a pillar 3a contribution: up to the maximum with a pension fund, without one
 * up to 20 % of the earned income and the higher maximum (see the rule pillar3a). `limit` applies
 * a maximum of the deduction table (S3aMax_*_EK) to an amount.
 */
export const pillar3aDeduction = (
  person: TaxInputPerson,
  year: number,
  amount: number,
  netIncome: number,
  limit: (tableId: string, amount: number) => number
) => {
  const withoutPensionFund = person.pensionFund === false;
  // earned income: gross salary less the AHV/IV/EO and ALV contributions in Rappen (past the
  // reference age: AHV allowance, no ALV), net incomes: the net income
  const contributions = getEmployeeContributions(person, year, true);
  const base =
    person.incomeType === 'gross'
      ? chf(person.income) - contributions.ahvIvEo - contributions.alv
      : netIncome;
  const tableId = withoutPensionFund ? 'S3aMax_ohneVorsorge_EK' : 'S3aMax_mitVorsorge_EK';
  let deduction = limit(tableId, amount);
  if (withoutPensionFund) deduction = Math.min(deduction, chf(base * 0.2));
  return deduction;
};

/**
 * [BSV] pillar 3a (calculated for gross / net incomes only):
 * - only with earned income, until 5 years after the AHV reference age (isPillar3aAgeEligible)
 * - with a pension fund (default, `pensionFund`): S3aMax_mitVorsorge_EK
 * - without: 20 % of the earned income (gross: salary less AHV/IV/EO and ALV contributions,
 *   ESTV circular 18a; net: the net income), max. S3aMax_ohneVorsorge_EK
 * - higher amounts (e.g. catch-up payments) are not supported and rejected
 */
const pillar3a: DeductionRule = {
  id: 'S3a_EK',
  name: taxDeductionsPerson.pillar3a.label.de,
  source: 'input',
  apply: (ctx) =>
    ctx.input.persons.map((person, index) => {
      const amount = chf(person.deductions?.pillar3a ?? 0);
      if (amount > 0 && person.income <= 0) {
        throw new TaxInputError(
          `Pillar 3a contribution of person ${index + 1} without earned income`
        );
      }
      if (amount > 0 && !isPillar3aAgeEligible(person, ctx.year)) {
        throw new TaxInputError(
          `Pillar 3a contribution of person ${index + 1} more than 5 years after the AHV reference age`
        );
      }
      const deduction = pillar3aDeduction(
        person,
        ctx.year,
        amount,
        ctx.gross[index]?.netIncome ?? 0,
        (tableId, value) => byFormat(ctx, tableId, value)
      );
      if (amount > deduction + 1e-9) {
        throw new TaxInputError(
          `${taxDeductionsPerson.pillar3a.label.de} of person ${index + 1} ` +
            `exceeds the maximum of ${deduction} (not supported)`
        );
      }
      return { target: `P${index + 1}`, amount: deduction };
    })
};

/** Entered meal costs of the earners (applied as entered) */
const mealCosts: DeductionRule = {
  id: 'Custom_Meal_EK',
  name: taxDeductionsPerson.mealCosts.label.de,
  source: 'input',
  apply: (ctx) =>
    earners(ctx).map(({ detail, target }) => ({
      target,
      amount: chf(detail.person.deductions?.mealCosts ?? 0)
    }))
};

/** Entered other deductions of the persons */
const otherDeductionsPerson: DeductionRule = {
  id: 'Custom_OtherDeductions_Person_EK',
  name: taxDeductionsPerson.otherDeductions.label.de,
  source: 'input',
  apply: (ctx) =>
    ctx.input.persons.map((person, index) => ({
      target: `P${index + 1}`,
      amount: chf(person.deductions?.otherDeductions ?? 0)
    }))
};

/** Entered general deductions (other deductions, debt interest, maintenance of real estate) */
const generalDeductions: DeductionRule[] = [
  {
    id: 'Custom_OtherDeductions_General_EK',
    name: taxDeductionsGeneral.otherDeductions.label.de,
    source: 'input',
    apply: (ctx) => ({ amount: chf(ctx.input.deductions?.otherDeductions ?? 0) })
  },
  {
    id: 'Custom_DeptInterest_EK',
    name: taxDeductionsGeneral.debtInterest.label.de,
    source: 'input',
    // [DBG-33-1a] private debt interest up to the taxable investment income plus 50'000.
    // [DOCUMENT ONLY] the investment income is not an input: the limit is 50'000 (lower than the
    // law if there is investment income)
    apply: (ctx) => ({ amount: chf(Math.min(ctx.input.deductions?.debtInterest ?? 0, 50000)) })
  },
  {
    id: 'Custom_MaintenanceCostsRealEstate_EK',
    name: taxDeductionsGeneral.maintenanceCostsRealEstate.label.de,
    source: 'input',
    apply: (ctx) => ({ amount: chf(ctx.input.deductions?.maintenanceCostsRealEstate ?? 0) })
  }
];

/**
 * [DBG-33-3] [StHG-9-2m] third-party childcare costs "für jedes Kind, das das 14. Altersjahr noch
 * nicht vollendet hat", up to the maximum per child (table FremdBetr_EK, or the law amount of
 * maximum(ctx) where the table differs from the law); entered costs only (childcareCostsPerChild)
 */
export const childcareCostsRuleWith = (
  maximum?: (ctx: DeductionContext) => number | undefined
): DeductionRule => ({
  id: 'FremdBetr_EK',
  source: 'input',
  apply: (ctx) => {
    if (!tableItem(ctx, 'FremdBetr_EK')) return undefined;
    const costs = childcareCostsPerChild(ctx);
    const max = maximum?.(ctx);
    return costs.map((cost, index) => ({
      target: `K${index + 1}`,
      amount:
        cost > 0
          ? max !== undefined
            ? Math.min(cost, max)
            : byFormat(ctx, 'FremdBetr_EK', cost)
          : 0
    }));
  }
});

export const childcareCostsRule = childcareCostsRuleWith();

/** Deductions of the earned income (before the insurance and the second earner deduction) */
export const earnedIncomeRules: DeductionRule[] = [
  professionalExpenses,
  travelExpenses,
  sidelineExpenses,
  pillar3a,
  mealCosts
];

/** Entered deductions of the persons and the household */
export const enteredDeductionRules: DeductionRule[] = [otherDeductionsPerson, ...generalDeductions];

/**
 * Income deductions of a canton in the usual order: earned income, insurance premiums, entered
 * deductions, childcare costs, second earner deduction (needs the earned income deductions),
 * then the social deductions of the canton
 */
export const cantonIncomeRules = (
  options: {
    insurance?: DeductionRule;
    childcare?: DeductionRule;
    secondEarner?: DeductionRule;
    social?: DeductionRule[];
  } = {}
): DeductionRule[] => [
  ...earnedIncomeRules,
  options.insurance ?? insuranceRule(),
  ...enteredDeductionRules,
  options.childcare ?? childcareCostsRule,
  options.secondEarner ?? secondEarnerRule(),
  ...(options.social ?? [])
];

/**
 * Federal income deductions (DBG): insurance (art. 33 para. 1 let. g, 1bis), second earner
 * (art. 33 para. 2), childcare (art. 33 para. 3), married and child deduction (art. 35)
 */
export const federalIncomeRules: DeductionRule[] = [
  ...earnedIncomeRules,
  insuranceRule(),
  ...enteredDeductionRules,
  childcareCostsRule,
  secondEarnerRule(),
  fixedRule('SozVerheiratet_EK', (ctx) => ctx.household.married),
  childRule(() => 'SozKind_EK')
];
