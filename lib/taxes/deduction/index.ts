import { chf, roundChfMin0, subtractMany, toAmount } from '~/lib/utils/money';
import { TaxInput, TaxGrossNetDetail } from './../typesClient.d';
import { getEmployeeContributions } from '../socialSecurity';
import { TaxDeductionResultItem } from '../types';
import { getTaxDecutionTable } from './provider';
import { createHousehold, Household } from './household';
import { federalIncomeRules } from './common';
import { getCantonDeductionRules } from './cantons';
import { DeductionAmount, DeductionContext, DeductionRule, RuleResult } from './rules';
import { TaxDeductionTableExtended } from './types';
import { netFortuneOf, rentalValueOf } from '../ownHome';
import {
  ChildAllocation,
  getChildAllocation,
  hasJointChildren,
  withoutChildren
} from '../jointChildren';

export { calculateDeductionByFormat } from './rules';

export const calculateGrossNetDetails = (taxInput: TaxInput): TaxGrossNetDetail[] => {
  return taxInput.persons.map((person) => {
    if (person.incomeType !== 'gross') {
      return {
        netIncome: person.income,
        grossIncome: person.income,
        person,
        ahvIvEo: 0,
        alv: 0,
        nbu: 0,
        pk: 0
      };
    }

    const grossIncome = chf(person.income);
    const {
      ahvIvEo: ahvIvEoDeduction,
      alv: alvDeduction,
      nbu: nbuDeduction
    } = getEmployeeContributions(person, taxInput.year);
    const pkDeduction = chf(person.pkDeduction ?? 0);

    const deducion: TaxGrossNetDetail = {
      person,
      grossIncome: person.income,
      ahvIvEo: ahvIvEoDeduction,
      alv: alvDeduction,
      nbu: nbuDeduction,
      pk: pkDeduction,
      netIncome: toAmount(
        subtractMany(grossIncome, ahvIvEoDeduction, alvDeduction, nbuDeduction, pkDeduction)
      )
    };

    return deducion;
  });
};

/**
 * Joint children of two cohabiting parents (jointChildren.ts): a rule is evaluated with the
 * children and without them, and the taxpayer gets the share of the difference the law of the
 * jurisdiction gives it.
 */
interface SharedChildren {
  /** the context of the same taxpayer without the children */
  without: Omit<DeductionContext, 'previous' | 'table'>;
  /** what the taxpayer gets for the children in the jurisdiction */
  allocation: ChildAllocation;
  /** share of the amount with the children (the rest: the amount without them) */
  weight: (ruleId: string) => number;
}

/**
 * Deductions of an unmarried person living with children (the deduction of single parents or
 * the personal deduction in its place, the wealth allowance): they follow the tariff of parents,
 * not the child deduction
 */
const statusRules = ['SozAlleinerzieher_EK', 'SozLedig_EK', 'SozLedig_VM', 'SozVermoegen_VM'];

/** Deductions for low incomes with a higher amount or limit for families */
const lowIncomeRules = ['SozBeschEK_EK', 'SozEntlastung_EK'];

/** Shares of the rules for the allocation of joint children in a jurisdiction */
const sharedChildrenWeight = (allocation: ChildAllocation) => (ruleId: string) =>
  statusRules.includes(ruleId)
    ? allocation.status
    : lowIncomeRules.includes(ruleId)
      ? allocation.lowIncome
      : ruleId === 'KKSpar_EK'
        ? allocation.insurance
        : allocation.deduction;

const resultsOf = (rule: DeductionRule, ctx: DeductionContext): RuleResult[] => {
  const output = rule.apply(ctx);
  if (!output) return [];
  return Array.isArray(output) ? output : [output];
};

/** Applies the rules in order (each rule sees the deductions calculated before) */
const applyRules = (
  rules: DeductionRule[],
  base: Omit<DeductionContext, 'previous' | 'table'>,
  table: TaxDeductionTableExtended | undefined,
  shared?: SharedChildren
): DeductionAmount[] => {
  const previous: DeductionAmount[] = [];
  const ctx: DeductionContext = { ...base, table, previous, joint: shared?.allocation };
  const ctxWithout: DeductionContext | undefined = shared && {
    ...shared.without,
    table,
    previous
  };
  for (const rule of rules) {
    const weight = shared ? shared.weight(rule.id) : 1;
    let results: RuleResult[];
    if (shared && rule.ownChildShare) {
      // the rule counts the share of the children inside its formula
      results = resultsOf(rule, { ...ctx, childShare: weight });
    } else {
      results = resultsOf(rule, ctx);
      if (ctxWithout && weight < 1) {
        // per target: the share of the amount with the children plus the rest of the amount
        // without them (a deduction per child: its share; a deduction that only changes with
        // the children, e.g. the maximum of the insurance premiums: the share of the change)
        const without = resultsOf(rule, ctxWithout);
        const targets = new Set([...results, ...without].map((r) => r.target ?? ''));
        const withChildren = results;
        results = [...targets].map((target) => {
          const a = withChildren.find((r) => (r.target ?? '') === target);
          const b = without.find((r) => (r.target ?? '') === target);
          const amount = weight * (a?.amount ?? 0) + (1 - weight) * (b?.amount ?? 0);
          return { ...(a && a.amount > 0 ? a : (b ?? a)), target, amount } as RuleResult;
        });
      }
    }
    for (const result of results) {
      // amounts in Rappen, deductions are not negative
      const amount = chf(result.amount);
      if (!(amount > 0)) continue;
      const tableId = result.tableId ?? rule.tableId ?? rule.id;
      previous.push({
        id: rule.id,
        name:
          result.name ?? rule.name ?? table?.itemsById.get(tableId)?.name.de ?? 'Unbekannter Abzug',
        target: result.target ?? '',
        amount,
        source: result.source ?? rule.source ?? 'law'
      });
    }
  }
  return previous;
};

/** Merges the deductions of the canton and the federal tax by id and target */
const merge = (canton: DeductionAmount[], bund: DeductionAmount[]): TaxDeductionResultItem[] => {
  const items: TaxDeductionResultItem[] = [];
  const byKey = new Map<string, TaxDeductionResultItem>();
  for (const d of canton) {
    const item: TaxDeductionResultItem = {
      id: d.id,
      name: d.name,
      target: d.target,
      amountCanton: d.amount,
      amountBund: 0,
      source: d.source
    };
    items.push(item);
    byKey.set(`${d.id}|${d.target}`, item);
  }
  for (const d of bund) {
    const item = byKey.get(`${d.id}|${d.target}`);
    if (item) {
      item.amountBund = d.amount;
      item.sourceBund = d.source;
    } else {
      items.push({
        id: d.id,
        name: d.name,
        target: d.target,
        amountCanton: 0,
        amountBund: d.amount,
        sourceBund: d.source
      });
    }
  }
  return items;
};

/**
 * Income and fortune deductions of an input with gross / net incomes: the federal rules
 * (common.ts) and the rules of the canton (cantons/<canton>.ts) with the ESTV deduction tables
 * of the tax year (data loaded with preloadTaxData)
 */
export const calculateDeductions = (
  taxInput: TaxInput,
  grossNetDetails: TaxGrossNetDetail[],
  household: Household = createHousehold(taxInput, grossNetDetails)
) => {
  const rules = getCantonDeductionRules(taxInput.cantonId);
  const base = {
    input: taxInput,
    year: taxInput.year,
    household,
    gross: grossNetDetails,
    taxableFortune: 0
  };
  // joint children of cohabiting parents: every rule with and without the children
  const joint = hasJointChildren(taxInput);
  const inputWithout = joint ? withoutChildren(taxInput) : taxInput;
  const householdWithout = joint ? createHousehold(inputWithout, grossNetDetails) : household;
  const sharedIn = (
    jurisdiction: 'canton' | 'bund',
    context: Omit<DeductionContext, 'previous' | 'table'>
  ): SharedChildren | undefined => {
    if (!joint) return undefined;
    const allocation = getChildAllocation(taxInput, jurisdiction);
    return {
      without: {
        ...context,
        input: inputWithout,
        household: { ...householdWithout, netIncome: context.household.netIncome }
      },
      allocation,
      weight: sharedChildrenWeight(allocation)
    };
  };

  const fortuneContext = { ...base, jurisdiction: 'canton' as const };
  const cantonFortune = applyRules(
    rules.fortune,
    fortuneContext,
    getTaxDecutionTable(taxInput.cantonId, taxInput.year, 'VERMOEGENSSTEUER'),
    sharedIn('canton', fortuneContext)
  );
  let fortuneDeductions = 0;
  for (const d of cantonFortune) fortuneDeductions += d.amount;
  const taxableFortune = roundChfMin0(chf(netFortuneOf(taxInput)) - fortuneDeductions);

  // the imputed rental value of the own home is income of the household: part of the net income
  // the income dependent deductions are calculated from (Reineinkommen), per jurisdiction
  const withRentalValue = (jurisdiction: 'canton' | 'bund'): Household => {
    const rentalValue = rentalValueOf(taxInput, jurisdiction);
    return rentalValue > 0
      ? { ...household, netIncome: household.netIncome + chf(rentalValue) }
      : household;
  };
  const cantonContext = {
    ...base,
    household: withRentalValue('canton'),
    jurisdiction: 'canton' as const,
    taxableFortune
  };
  const cantonIncome = applyRules(
    rules.income,
    cantonContext,
    getTaxDecutionTable(taxInput.cantonId, taxInput.year, 'EINKOMMENSSTEUER'),
    sharedIn('canton', cantonContext)
  );
  const bundContext = {
    ...base,
    household: withRentalValue('bund'),
    jurisdiction: 'bund' as const,
    taxableFortune
  };
  const bundIncome = applyRules(
    federalIncomeRules,
    bundContext,
    getTaxDecutionTable(0, taxInput.year, 'EINKOMMENSSTEUER'),
    sharedIn('bund', bundContext)
  );

  return {
    deductionsIncome: merge(cantonIncome, bundIncome),
    deductionsFortune: merge(cantonFortune, []),
    taxableFortune
  };
};
