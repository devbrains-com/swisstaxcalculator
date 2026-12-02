/**
 * Deduction rules: types, helpers and factories of the rules shared by the federal tax and the
 * cantons. The amounts are taken from the ESTV deduction tables of the tax year
 * (data/parsed/<year>/deductions/<cantonId>.json); amounts which are not part of these tables are
 * taken from the law (lawAmount, with the legal reference at the rule).
 *
 * Legal references: [XX-Law-Article] as in lib/taxes/cantonRules.ts. Assumptions of the ESTV
 * calculator without a legal basis are marked [ESTV-assumption] and only used as defaults of
 * amounts the user did not enter.
 */
import { chf, multiplyPercent } from '~/lib/utils/money';
import { byYear } from '../cantonRules';
import { TaxGrossNetDetail, TaxInput } from '../typesClient';
import { taxDeductionsPerson } from './constants';
import { Household } from './household';
import { TaxDeductionTableExtended, TaxDeductionTableItem } from './types';

export type Jurisdiction = 'canton' | 'bund';

/** A calculated deduction of one jurisdiction */
export interface DeductionAmount {
  id: string;
  name: string;
  target: string;
  amount: number;
}

export interface DeductionContext {
  input: TaxInput;
  year: number;
  jurisdiction: Jurisdiction;
  household: Household;
  gross: TaxGrossNetDetail[];
  /** ESTV deduction table of the jurisdiction and tax type */
  table?: TaxDeductionTableExtended;
  /** Deductions of this jurisdiction and tax type calculated before (rules apply in order) */
  previous: DeductionAmount[];
  /** Taxable fortune of the canton (income rules, e.g. BE low income deduction) */
  taxableFortune: number;
}

export interface RuleResult {
  target?: string;
  amount: number;
  /** Display name (default: name of the rule or of its table item) */
  name?: string;
  /** Table item for the display name */
  tableId?: string;
}

export interface DeductionRule {
  /** Id of the resulting deduction (also the table item if no tableId is given) */
  id: string;
  /** Display name (default: name of the table item) */
  name?: string;
  tableId?: string;
  apply: (ctx: DeductionContext) => RuleResult[] | RuleResult | undefined;
}

/** Rules of a canton by tax type */
export interface CantonDeductionRules {
  income: DeductionRule[];
  fortune: DeductionRule[];
}

/* -------------------------------------------------------------------------------------------
 * Helpers
 * ----------------------------------------------------------------------------------------- */

export const tableItem = (ctx: DeductionContext, id: string) => ctx.table?.itemsById.get(id);

export const hasItem = (ctx: DeductionContext, id: string) => ctx.table?.itemsById.has(id) ?? false;

/** Value of an item: the amount (STANDARDIZED) or the maximum (MAXIMUM); 0 if missing */
export const itemValue = (item: TaxDeductionTableItem | undefined) => {
  if (!item) return 0;
  return item.format === 'STANDARDIZED' ? item.amount : item.maximum || item.amount;
};

export const tableValue = (ctx: DeductionContext, id: string) => itemValue(tableItem(ctx, id));

/** Value of a law amount by year: the latest year <= year, else the earliest year known */
export const lawAmount = <T>(values: Record<number, T>, year: number): T => {
  const value = byYear(values, year);
  if (value !== undefined) return value;
  const first = Math.min(...Object.keys(values).map(Number));
  return values[first];
};

/** Number of started steps of an amount above a limit (e.g. "per started 1'000 francs") */
export const startedSteps = (amount: number, limit: number, step: number) =>
  amount > limit ? Math.ceil((amount - limit) / step - 1e-9) : 0;

/** Number of full steps of an amount above a limit (e.g. "per 2'000 francs more") */
export const fullSteps = (amount: number, limit: number, step: number) =>
  amount > limit ? Math.floor((amount - limit) / step + 1e-9) : 0;

/** Percentage rounded down to the franc (as the ESTV calculator) */
export const percentFloor = (amount: number, percent: number) =>
  Math.floor((amount * percent) / 100 + 1e-9);

export const isSocial = (id: string) => id.startsWith('Soz');

/**
 * Net income less the deductions calculated before except the social deductions (ids "Soz..."):
 * the "Reineinkommen" of most cantonal laws when the social deductions are calculated
 */
export const reineinkommen = (ctx: DeductionContext) => {
  let amount = ctx.household.netIncome;
  for (const d of ctx.previous) if (!isSocial(d.id)) amount -= d.amount;
  return amount;
};

/** Net income less all deductions calculated before (also the social deductions) */
export const incomeAfterDeductions = (ctx: DeductionContext) => {
  let amount = ctx.household.netIncome;
  for (const d of ctx.previous) amount -= d.amount;
  return amount;
};

export const previousAmount = (ctx: DeductionContext, id: string) => {
  let amount = 0;
  for (const d of ctx.previous) if (d.id === id) amount += d.amount;
  return amount;
};

/** A rule granting the table value of an item if the condition is met */
export const fixedRule = (
  id: string,
  condition: (ctx: DeductionContext) => boolean,
  options: { tableId?: string; name?: string } = {}
): DeductionRule => ({
  id,
  name: options.name,
  tableId: options.tableId,
  apply: (ctx) => (condition(ctx) ? { amount: tableValue(ctx, options.tableId ?? id) } : undefined)
});

/* -------------------------------------------------------------------------------------------
 * Insurance premiums and savings interest
 * ----------------------------------------------------------------------------------------- */

/**
 * [ESTV-assumption] premiums of the ESTV calculator (no legal basis, inferred from the ESTV
 * gross income reference set 2026): 4'560 per adult (also adult children), 1'200 per minor
 * child. Used if the user does not enter the premiums.
 */
export const estvAssumedPremiumAdult = 4560;
export const estvAssumedPremiumMinorChild = 1200;

/** Premiums per adult (persons taxed jointly) and per child (user input or ESTV assumption) */
export const insurancePremiums = (ctx: DeductionContext) => {
  const { input, household } = ctx;
  const adults = input.persons
    .slice(0, household.adults)
    .map((p) => p.deductions?.insurancePremiums ?? estvAssumedPremiumAdult);
  const kidsTotal = input.deductions?.insurancePremiumsKids;
  const children = household.childrenAges.map((age) =>
    kidsTotal !== undefined
      ? kidsTotal / household.children
      : age < 18
        ? estvAssumedPremiumMinorChild
        : estvAssumedPremiumAdult
  );
  let total = 0;
  for (const p of adults) total += p;
  for (const p of children) total += p;
  return { adults, children, total };
};

/**
 * Insurance deduction: the premiums up to the total of the maximum amounts (married / others,
 * higher without contributions to the 2nd pillar or pillar 3a, plus an amount per child).
 * The maximum is one total amount of the household in all laws (e.g. [ZH-StG-31] "bis zum
 * Gesamtbetrag"), so unused amounts of the adults can be used for the children.
 */
export const insuranceRule = (
  maximum: (ctx: DeductionContext) => number = defaultInsuranceMaximum
): DeductionRule => ({
  id: 'KKSpar_EK',
  name: taxDeductionsPerson.insurancePremiums.label.de,
  apply: (ctx) => ({ amount: Math.min(insurancePremiums(ctx).total, maximum(ctx)) })
});

/** Item of the variant without contributions to the 2nd pillar / 3a if there is one */
const withOrWithout = (ctx: DeductionContext, withId: string, withoutId: string) =>
  ctx.household.withoutPensionContributions && hasItem(ctx, withoutId)
    ? tableValue(ctx, withoutId)
    : tableValue(ctx, withId);

/** Maximum of the ESTV items KKSpar*: married / others, with / without, per child */
export const defaultInsuranceMaximum = (ctx: DeductionContext) => {
  const base = ctx.household.married
    ? withOrWithout(ctx, 'KKSparzVerhMitBVGS3a_EK', 'KKSparVerhOhneBVGS3a_EK')
    : withOrWithout(ctx, 'KKSparLedigMitBVGS3a_EK', 'KKSparLedigOhneBVGS3a_EK');
  return base + ctx.household.children * tableValue(ctx, 'KKSparProKind_EK');
};

/* -------------------------------------------------------------------------------------------
 * Second earner deduction
 * ----------------------------------------------------------------------------------------- */

/** Deductions of the earned income of a person (they reduce the income of the second earner) */
const earnedIncomeDeductions = [
  'HauptErw_EK',
  'NebenErw_EK',
  'Fahrkosten_EK',
  'Custom_Meal_EK',
  'S3a_EK'
];

/** Earned income of both spouses: net income less the expenses of the earned income and 3a */
export const qualifyingEarnedIncomes = (ctx: DeductionContext) =>
  ctx.gross
    .map((detail, index) => ({ detail, person: `P${index + 1}` }))
    .filter(({ detail }) => detail.netIncome > 0)
    .map(({ detail, person }) => {
      let expenses = 0;
      for (const d of ctx.previous) {
        if (d.target === person && earnedIncomeDeductions.includes(d.id)) expenses += d.amount;
      }
      return { net: detail.netIncome, qualifying: Math.max(0, detail.netIncome - expenses) };
    });

/**
 * Second earner deduction of the ESTV item ZweitVerdiener_EK (fixed amount, or a percentage with
 * minimum / maximum) of the lower earned income, not more than the lower earned income. Only if
 * both spouses have an earned income (as the ESTV calculator). Must follow the earned income
 * deductions.
 * - base 'sum': percentage of the earned income of both spouses ([BE-StG-38])
 * - threshold: only the part of the lower earned income above the threshold ([UR-StG-38])
 */
export const secondEarnerRule = (
  options: { base?: 'lower' | 'sum'; threshold?: (ctx: DeductionContext) => number } = {}
): DeductionRule => ({
  id: 'ZweitVerdiener_EK',
  apply: (ctx) => {
    if (!ctx.household.twoEarners) return undefined;
    const item = tableItem(ctx, 'ZweitVerdiener_EK');
    if (!item) return undefined;
    const incomes = qualifyingEarnedIncomes(ctx);
    if (incomes.length < 2) return undefined;
    const lower = Math.max(
      0,
      Math.min(...incomes.map((i) => i.qualifying)) - (options.threshold?.(ctx) ?? 0)
    );
    const base = options.base === 'sum' ? incomes.reduce((acc, i) => acc + i.net, 0) : lower;
    return { amount: Math.min(calculateDeductionByFormat(item, base), lower) };
  }
});

/* -------------------------------------------------------------------------------------------
 * Children
 * ----------------------------------------------------------------------------------------- */

/**
 * Child deduction per child (target K1, K2, ...): the table value of the item returned by
 * itemOf for the age and position of the child
 */
export const childRule = (
  itemOf: (age: number, index: number, ctx: DeductionContext) => string | undefined,
  id = 'SozKind_EK'
): DeductionRule => ({
  id,
  apply: (ctx) =>
    ctx.household.childrenAges.map((age, index) => {
      const tableId = itemOf(age, index, ctx);
      return {
        target: `K${index + 1}`,
        tableId,
        amount: tableId ? tableValue(ctx, tableId) : 0
      };
    })
});

/**
 * Deduction for the own care of children under maxAge (EigenBetr_EK, per child); replaced by the
 * deduction of the third-party childcare costs if childcare costs are entered
 */
export const ownChildcareRule = (maxAge: number): DeductionRule => ({
  id: 'EigenBetr_EK',
  apply: (ctx) => {
    if ((ctx.input.deductions?.childcareCosts ?? 0) > 0) return undefined;
    return ctx.household.childrenAges.map((age, index) => ({
      target: `K${index + 1}`,
      amount: age < maxAge ? tableValue(ctx, 'EigenBetr_EK') : 0
    }));
  }
});

/* -------------------------------------------------------------------------------------------
 * Fortune
 * ----------------------------------------------------------------------------------------- */

/**
 * Social deductions on the fortune of the ESTV items:
 * - married: SozVerheiratet_VM
 * - others: SozLedigMitOhneKinder_VM, or SozLedigOhneKinder_VM / SozAlleinerzieher_VM (persons
 *   with children: singleParent 'withChildren' also cohabiting persons, 'singleOnly' only single
 *   persons living alone with children)
 * - per child: SozKind_VM for all children or minors only
 */
export const fortuneRules = (options: {
  singleParent: 'withChildren' | 'singleOnly';
  children: 'all' | 'minors';
}): DeductionRule[] => [
  fixedRule('SozVerheiratet_VM', (ctx) => ctx.household.married),
  {
    id: 'SozLedig_VM',
    apply: (ctx) => {
      const h = ctx.household;
      if (h.married) return undefined;
      if (hasItem(ctx, 'SozLedigMitOhneKinder_VM')) {
        return {
          tableId: 'SozLedigMitOhneKinder_VM',
          amount: tableValue(ctx, 'SozLedigMitOhneKinder_VM')
        };
      }
      const parent =
        options.singleParent === 'withChildren' ? h.unmarriedWithChildren : h.singleParent;
      const tableId = parent ? 'SozAlleinerzieher_VM' : 'SozLedigOhneKinder_VM';
      return { tableId, amount: tableValue(ctx, tableId) };
    }
  },
  {
    id: 'SozKind_VM',
    apply: (ctx) => ({
      amount:
        tableValue(ctx, 'SozKind_VM') *
        (options.children === 'all' ? ctx.household.children : ctx.household.minors)
    })
  }
];

/* -------------------------------------------------------------------------------------------
 * Formats of the ESTV table items
 * ----------------------------------------------------------------------------------------- */

const percentOf = (amount: number, percent: number) =>
  Math.floor(multiplyPercent(amount, percent, 5) + 1e-9);

/**
 * Amount of a deduction by its format. Percentages are rounded down to the franc (as the ESTV
 * calculator, verified with the ESTV gross income set, e.g. NW / AI professional expenses).
 */
export const calculateDeductionByFormat = (deduction: TaxDeductionTableItem, amount = 0) => {
  const value = chf(amount);
  switch (deduction.format) {
    case 'MAXIMUM':
      return Math.min(value, chf(deduction.maximum));
    case 'PERCENT':
      return percentOf(value, deduction.percent);
    case 'PERCENT,MINIMUM,MAXIMUM':
      return Math.min(
        Math.max(percentOf(value, deduction.percent), chf(deduction.minimum)),
        chf(deduction.maximum)
      );
    case 'PERCENT,MAXIMUM':
      return Math.min(percentOf(value, deduction.percent), chf(deduction.maximum));
    case 'STANDARDIZED,PERCENT,MAXIMUM':
      // fixed amount plus a percentage of the income, limited (AR professional expenses)
      return Math.min(
        chf(deduction.amount) + percentOf(value, deduction.percent),
        chf(deduction.maximum)
      );
    case 'STANDARDIZED':
      return chf(deduction.amount);
    case 'MINIMUM,MAXIMUM':
      // amount between a minimum and a maximum (FR child deduction, reduced by the income)
      return Math.min(Math.max(value, chf(deduction.minimum)), chf(deduction.maximum));
    default:
      return 0;
  }
};

export const byFormat = (ctx: DeductionContext, id: string, amount = 0) => {
  const item = tableItem(ctx, id);
  return item ? calculateDeductionByFormat(item, amount) : 0;
};
