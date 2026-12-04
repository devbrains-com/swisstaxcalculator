import { chf, roundChfMin0, subtractMany, toAmount } from '~/lib/utils/money';
import { TaxInput, TaxGrossNetDetail } from './../typesClient.d';
import { getEmployeeContributions } from '../socialSecurity';
import { TaxDeductionResultItem } from '../types';
import { getTaxDecutionTable } from './provider';
import { createHousehold, Household } from './household';
import { federalIncomeRules } from './common';
import { getCantonDeductionRules } from './cantons';
import { DeductionAmount, DeductionContext, DeductionRule } from './rules';
import { TaxDeductionTableExtended } from './types';
import { netFortuneOf, rentalValueOf } from '../ownHome';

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

/** Applies the rules in order (each rule sees the deductions calculated before) */
const applyRules = (
  rules: DeductionRule[],
  base: Omit<DeductionContext, 'previous' | 'table'>,
  table: TaxDeductionTableExtended | undefined
): DeductionAmount[] => {
  const previous: DeductionAmount[] = [];
  const ctx: DeductionContext = { ...base, table, previous };
  for (const rule of rules) {
    const output = rule.apply(ctx);
    if (!output) continue;
    const results = Array.isArray(output) ? output : [output];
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
  const cantonFortune = applyRules(
    rules.fortune,
    { ...base, jurisdiction: 'canton' },
    getTaxDecutionTable(taxInput.cantonId, taxInput.year, 'VERMOEGENSSTEUER')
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
  const cantonIncome = applyRules(
    rules.income,
    { ...base, household: withRentalValue('canton'), jurisdiction: 'canton', taxableFortune },
    getTaxDecutionTable(taxInput.cantonId, taxInput.year, 'EINKOMMENSSTEUER')
  );
  const bundIncome = applyRules(
    federalIncomeRules,
    { ...base, household: withRentalValue('bund'), jurisdiction: 'bund', taxableFortune },
    getTaxDecutionTable(0, taxInput.year, 'EINKOMMENSSTEUER')
  );

  return {
    deductionsIncome: merge(cantonIncome, bundIncome),
    deductionsFortune: merge(cantonFortune, []),
    taxableFortune
  };
};
