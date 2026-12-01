import { greaterThan } from '~/lib/utils/money';
import {
  chf,
  roundChf,
  toAmount,
  subtractMany,
  multiplyPercent,
  multiplyFactor,
  Chf
} from '~/lib/utils/money';
import { TaxInput, TaxGrossNetDetail } from './../typesClient.d';
import { maxSalaryNbuAlv, taxDeductionsGeneral, taxDeductionsPerson } from './constants';
import {
  TaxDeductionDefinition,
  TaxDeductionDefinitionInput,
  TaxDeductionTableExtended,
  TaxDeductionTableItem
} from './types';
import { TaxDeductionResultItem, TaxType } from '../types';

/** Deductions of the earned income of a person (reduce the income of the second earner) */
const earnedIncomeDeductions = [
  'HauptErw_EK',
  'NebenErw_EK',
  'Fahrkosten_EK',
  'Custom_Meal_EK',
  'S3a_EK'
];

export const taxDeductionDefinitions: TaxDeductionDefinition[] = [
  {
    id: 'HauptErw_EK',
    name: taxDeductionsPerson.otherProfessionalExpenses.label.de,
    rule: () => true,
    input: (_, grossDeductions) =>
      grossDeductions
        .filter((grossDeduction) => grossDeduction.netIncome > 0)
        .map((grossDeduction, index) => ({
          target: `P${index + 1}`,
          amount: grossDeduction.netIncome,
          min: grossDeduction.person.deductions?.otherProfessionalExpenses
        }))
  },
  {
    id: 'Fahrkosten_EK',
    rule: (taxInput) => taxInput.persons.some((p) => (p.deductions?.travelExpenses ?? 0) > 0),
    input: (_, grossDeductions) =>
      grossDeductions
        .filter((grossDeduction) => grossDeduction.netIncome > 0)
        .map((grossDeduction, index) => ({
          target: `P${index + 1}`,
          amount: grossDeduction.person.deductions?.travelExpenses
        }))
  },
  {
    id: 'NebenErw_EK',
    rule: (taxInput) =>
      taxInput.persons.some((p) => (p.deductions?.professionalExpensesSideline ?? 0) > 0),
    input: (_, grossDeductions) =>
      grossDeductions
        .filter((gd) => (gd.person.deductions?.professionalExpensesSideline ?? 0) > 0)
        .map((grossDeduction, index) => ({
          target: `P${index + 1}`,
          amount: 0, // Einkommen Nebenerwerb kann aktuell nicht erfasst werden
          min: grossDeduction.person.deductions?.professionalExpensesSideline
        }))
  },
  {
    id: 'S3a_EK',
    // maximum of the ESTV data for persons with a pension fund (S3aMax_mitVorsorge_EK); the higher
    // maximum without a pension fund (20 % of the income) is not modeled
    tableId: 'S3aMax_mitVorsorge_EK',
    name: taxDeductionsPerson.pillar3a.label.de,
    rule: () => true,
    input: (taxInput, _) =>
      taxInput.persons.map((person, index) => ({
        target: `P${index + 1}`,
        amount: person.deductions?.pillar3a
      }))
  },
  {
    id: 'KKSparLedigMitBVGS3a_EK',
    // single and cohabiting persons (taxed individually)
    rule: (taxInput) => ['s', 'c'].includes(taxInput.relationship),
    input: (taxInput) => [
      {
        amount: taxInput.persons[0].deductions?.insurancePremiums ?? 4560
      }
    ]
  },
  {
    id: 'KKSparzVerhMitBVGS3a_EK',
    rule: (taxInput) => ['m', 'rp'].includes(taxInput.relationship),
    input: (taxInput) => [
      {
        amount: taxInput.persons.reduce(
          (sum, person) => sum + (person.deductions?.insurancePremiums ?? 4560),
          0
        )
      }
    ]
  },
  {
    id: 'KKSparProKind_EK',
    rule: (taxInput) => taxInput.children > 0,
    input: (taxInput) =>
      Array.from(Array(taxInput.children).keys()).map((_, index) => ({
        target: `K${index + 1}`,
        amount:
          taxInput.deductions?.insurancePremiumsKids !== undefined
            ? (taxInput.deductions?.insurancePremiumsKids ?? 0) / taxInput.children
            : 1400
      }))
  },
  {
    id: 'SozVerheiratet_EK',
    rule: (taxInput) => ['m', 'rp'].includes(taxInput.relationship),
    input: () => [{}]
  },
  {
    id: 'SozLedig_EK',
    rule: (taxInput) => taxInput.relationship === 's',
    input: (_, grossDeductions) => [{ amount: grossDeductions[0].netIncome }]
  },
  {
    id: 'SozAlleinerzieher_EK',
    rule: (taxInput) => taxInput.relationship === 's' && taxInput.children > 0,
    input: (_, grossDeductions) => [{ amount: grossDeductions[0].netIncome }]
  },
  {
    id: 'SozKindAlleinerzieher_EK',
    rule: (taxInput) => taxInput.relationship === 's' && taxInput.children > 0,
    input: (_, grossDeductions) => [{ amount: grossDeductions[0].netIncome }]
  },
  {
    id: 'SozKind_EK',
    rule: (taxInput) => taxInput.children > 0,
    input: (taxInput) => [{ multiplier: taxInput.children }]
  },
  {
    id: 'EigenBetr_EK',
    rule: (taxInput) => taxInput.children > 0,
    input: () => [{}]
  },
  {
    id: 'SozKind_VM',
    rule: (taxInput) => taxInput.children > 0,
    input: (taxInput) => [{ multiplier: taxInput.children }]
  },
  {
    id: 'FremdBetr_EK',
    rule: (taxInput) => taxInput.children > 0,
    input: (taxInput) =>
      Array.from(Array(taxInput.children).keys()).map((_, index) => ({
        target: `K${index + 1}`,
        amount: (taxInput.deductions?.childcareCosts ?? 0) / taxInput.children
      }))
  },
  {
    id: 'SozLedigMitOhneKinder_VM',
    rule: (taxInput) => ['s', 'c'].includes(taxInput.relationship),
    input: () => [{}]
  },
  {
    id: 'SozVerheiratet_VM',
    rule: (taxInput) => ['m', 'rp'].includes(taxInput.relationship),
    input: () => [{}]
  },
  {
    id: 'SozLedigOhneKinder_VM',
    rule: (taxInput) => ['s', 'c'].includes(taxInput.relationship) && taxInput.children === 0,
    input: () => [{}]
  },
  {
    id: 'SozAlleinerzieher_VM',
    rule: (taxInput) => ['s', 'c'].includes(taxInput.relationship) && taxInput.children > 0,
    input: () => [{}]
  },
  {
    id: 'Custom_Meal_EK',
    applyAlways: true,
    name: taxDeductionsPerson.mealCosts.label.de,
    rule: (taxInput, taxType) =>
      taxType === 'EINKOMMENSSTEUER' &&
      taxInput.persons.some((p) => p.deductions?.mealCosts !== undefined),
    input: (_, grossDeductions) =>
      grossDeductions
        .filter((grossDeduction) => grossDeduction.netIncome > 0)
        .map((grossDeduction, index) => ({
          target: `P${index + 1}`,
          amount: grossDeduction.person.deductions?.mealCosts
        }))
  },
  {
    id: 'Custom_OtherDeductions_Person_EK',
    applyAlways: true,
    name: taxDeductionsPerson.otherDeductions.label.de,
    rule: (taxInput, taxType) =>
      taxType === 'EINKOMMENSSTEUER' &&
      taxInput.persons.some((p) => p.deductions?.otherDeductions !== undefined),
    input: (taxInput, _) =>
      taxInput.persons.map((person, index) => ({
        target: `P${index + 1}`,
        amount: person.deductions?.otherDeductions
      }))
  },
  {
    id: 'Custom_OtherDeductions_General_EK',
    applyAlways: true,
    name: taxDeductionsGeneral.otherDeductions.label.de,
    rule: (taxInput, taxType) =>
      taxType === 'EINKOMMENSSTEUER' && taxInput.deductions?.otherDeductions !== undefined,
    input: (taxInput, _) => [
      {
        amount: taxInput.deductions?.otherDeductions
      }
    ]
  },
  {
    id: 'Custom_DeptInterest_EK',
    applyAlways: true,
    name: taxDeductionsGeneral.debtInterest.label.de,
    rule: (taxInput, taxType) =>
      taxType === 'EINKOMMENSSTEUER' && taxInput.deductions?.debtInterest !== undefined,
    input: (taxInput, _) => [
      {
        amount: Math.min(taxInput.deductions?.debtInterest ?? 0, 50000) // Abkürzung. Normalerweise müssten noch Zinserträge dazugerechnet werden.
      }
    ]
  },
  {
    id: 'Custom_MaintenanceCostsRealEstate_EK',
    applyAlways: true,
    name: taxDeductionsGeneral.maintenanceCostsRealEstate.label.de,
    rule: (taxInput, taxType) =>
      taxType === 'EINKOMMENSSTEUER' &&
      taxInput.deductions?.maintenanceCostsRealEstate !== undefined,
    input: (taxInput, _) => [
      {
        amount: taxInput.deductions?.maintenanceCostsRealEstate
      }
    ]
  },
  {
    id: 'ZweitVerdiener_EK',
    // calculated last: it depends on the other deductions of the spouses; only if both spouses
    // have an earned income (as the ESTV calculator); qualifying income: net
    // income less the professional expenses of the spouse with the lower net income
    rule: (taxInput) =>
      ['m', 'rp'].includes(taxInput.relationship) &&
      taxInput.persons.length === 2 &&
      taxInput.persons.every((p) => p.income > 0),
    input: (taxInput, grossDeductions, previous) => {
      const earners = grossDeductions.filter((g) => g.netIncome > 0);
      if (earners.length < 2) return [];
      // qualifying income per spouse and jurisdiction: net income less the expenses of the earned
      // income (professional expenses, travel, meals, side income) and pillar 3a
      const qualifying = (target: 'amountCanton' | 'amountBund') =>
        earners.map((earner, index) => {
          const expenses = previous
            .filter((d) => earnedIncomeDeductions.includes(d.id) && d.target === `P${index + 1}`)
            .reduce((acc, d) => acc + d[target], 0);
          return Math.max(0, earner.netIncome - expenses);
        });
      const lowerCanton = Math.min(...qualifying('amountCanton'));
      const lowerBund = Math.min(...qualifying('amountBund'));
      // BE: percentage of the earned income of both spouses (as the ESTV calculator, verified with
      // the ESTV gross income set)
      const baseCanton =
        taxInput.cantonId === 4 ? earners.reduce((acc, e) => acc + e.netIncome, 0) : lowerCanton;
      return [
        {
          amountCanton: baseCanton,
          amountBund: lowerBund,
          // the deduction can not exceed the qualifying income of the second earner
          maxCanton: lowerCanton,
          maxBund: lowerBund
        }
      ];
    }
  }
];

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

    const maxSalaryNbuAlvDinero = chf(maxSalaryNbuAlv);
    const grossIncome = chf(person.income);
    const ahvIvEoDeduction = roundChf(multiplyPercent(grossIncome, 5.3, 1));
    const alvDeduction = roundChf(
      multiplyPercent(Math.min(grossIncome, maxSalaryNbuAlvDinero), 1.1, 1)
    );
    const nbuDeduction = roundChf(
      multiplyPercent(Math.min(grossIncome, maxSalaryNbuAlvDinero), 0.4, 1)
    );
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

export const calculateDeductionByDefinition = (
  deductionDefinition: TaxDeductionDefinition,
  taxInput: TaxInput,
  taxType: TaxType,
  grossDeductions: TaxGrossNetDetail[],
  deductionTableCanton?: TaxDeductionTableExtended,
  deductionTableBund?: TaxDeductionTableExtended,
  previous: TaxDeductionResultItem[] = []
): TaxDeductionResultItem[] => {
  if (!deductionDefinition.rule(taxInput, taxType)) return [];

  const tableId = deductionDefinition.tableId ?? deductionDefinition.id;
  const deductionCanton = deductionTableCanton?.itemsById.get(tableId);
  const deductionBund = deductionTableBund?.itemsById.get(tableId);

  const deductions: TaxDeductionResultItem[] = [];

  if (deductionCanton || deductionBund || deductionDefinition.applyAlways) {
    deductionDefinition.input(taxInput, grossDeductions, previous).forEach((deductionInput) => {
      const inputCanton = deductionInput.amountCanton ?? deductionInput.amount;
      const inputBund = deductionInput.amountBund ?? deductionInput.amount;
      const amountCanton = deductionCanton
        ? calculateDeductionByFormat(deductionCanton, inputCanton)
        : chf(deductionDefinition.applyAlways ? (inputCanton ?? 0) : 0);
      const amountBund = deductionBund
        ? calculateDeductionByFormat(deductionBund, inputBund)
        : chf(deductionDefinition.applyAlways ? (inputBund ?? 0) : 0);

      const cappedCanton =
        deductionInput.maxCanton !== undefined
          ? Math.min(amountCanton, deductionInput.maxCanton)
          : amountCanton;
      const cappedBund =
        deductionInput.maxBund !== undefined
          ? Math.min(amountBund, deductionInput.maxBund)
          : amountBund;

      const deduction: TaxDeductionResultItem = {
        id: deductionDefinition.id,
        name:
          deductionDefinition.name ??
          deductionCanton?.name.de ??
          deductionBund?.name.de ??
          'Unbekannter Abzug',
        target: deductionInput.target ?? '',
        amountCanton: getAmount(cappedCanton, deductionInput),
        amountBund: getAmount(cappedBund, deductionInput)
      };

      if (
        greaterThan(deduction.amountCanton, chf(0)) ||
        greaterThan(deduction.amountBund, chf(0))
      ) {
        // console.log(deduction);
        deductions.push(deduction);
      }
    });
  }

  return deductions;
};

const getAmount = (amount: Chf, deductionInput: TaxDeductionDefinitionInput) => {
  if (deductionInput.multiplier !== undefined) {
    amount = multiplyFactor(amount, deductionInput.multiplier, 1);
  }

  if (deductionInput.min !== undefined) {
    amount = Math.max(amount, chf(deductionInput.min));
  }

  return amount;
};

/**
 * Amount of a deduction by its format. Percentages are rounded down to the franc (as the ESTV
 * calculator, verified with the ESTV gross income set, e.g. NW / AI professional expenses).
 */
export const calculateDeductionByFormat = (deduction: TaxDeductionTableItem, amount = 0) => {
  const amountDinero = chf(amount);
  switch (deduction.format) {
    case 'MAXIMUM':
      return Math.min(amountDinero, chf(deduction.maximum));
    case 'PERCENT':
      return Math.floor(multiplyPercent(amountDinero, deduction.percent, 5) + 1e-9);
    case 'PERCENT,MINIMUM,MAXIMUM':
      return Math.min(
        Math.max(
          Math.floor(multiplyPercent(amountDinero, deduction.percent, 5) + 1e-9),
          chf(deduction.minimum)
        ),
        chf(deduction.maximum)
      );
    case 'PERCENT,MAXIMUM':
      return Math.min(
        Math.floor(multiplyPercent(amountDinero, deduction.percent, 5) + 1e-9),
        chf(deduction.maximum)
      );
    case 'STANDARDIZED,PERCENT,MAXIMUM':
      // fixed amount plus a percentage of the income, limited (AR professional expenses)
      return Math.min(
        chf(deduction.amount) +
          Math.floor(multiplyPercent(amountDinero, deduction.percent, 5) + 1e-9),
        chf(deduction.maximum)
      );
    case 'STANDARDIZED':
      return chf(deduction.amount);
    default:
      return chf(0);
  }
};
