/**
 * FR (7) deductions. Sources: LICD FR https://bdlf.fr.ch, OPAMA, OFP, KB FR
 * https://www.estv2.admin.ch/stp/kb/fr-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  byFormat,
  incomeAfterDeductions,
  insuranceRule,
  lawAmount,
  reineinkommen,
  startedSteps,
  tableItem,
  tableValue
} from '../rules';

/**
 * [FR-OPAMA-1] Art. 34 al. 1 let. g LICD, art. 1 al. 1 OPAMA: health and accident premiums up to
 * the flat amounts "a) adultes : Fr. 4 810.- b) jeunes adultes en formation à charge (de 18 ans
 * révolus à 25 ans) : Fr. 4 210.- c) enfants à charge (jusqu'à 18 ans révolus) : Fr. 1 140.-"
 * (the sum is the maximum, as ESTV). Life insurance and savings interest (PrivVers*, Sparzinsen*)
 * can not be entered separately and are not applied (as ESTV).
 */
const insurance = insuranceRule((ctx) => {
  let maximum = tableValue(ctx, ctx.household.married ? 'KKVerheiratet_EK' : 'KKLedig_EK');
  for (const age of ctx.household.childrenAges) {
    maximum += tableValue(ctx, age < 18 ? 'KKProMinderjKind_EK' : 'KKProVolljKind_EK');
  }
  return maximum;
});

/**
 * [FR-LICD-36-1] Art. 36 al. 1 let. a LICD: 8'600 per child (9'600 from the 3rd child), reduced by
 * 100 per started 1'000 of net income above 62'700 plus 10'100 per further child, at least 7'100
 * (8'100). Amounts: ESTV items SozKinderAnzahl* (minimum / maximum); income limit: law (2026)
 */
const childIncomeLimit: Record<number, { base: number; perChild: number }> = {
  2026: { base: 62700, perChild: 10100 }
};

const childDeduction: DeductionRule = {
  id: 'SozKind_EK',
  name: 'Kinderabzug',
  apply: (ctx) => {
    const n = ctx.household.children;
    if (n === 0) return undefined;
    const limit = lawAmount(childIncomeLimit, ctx.year);
    const reduction =
      100 * startedSteps(reineinkommen(ctx), limit.base + limit.perChild * (n - 1), 1000);
    return ctx.household.childrenAges.map((_, index) => {
      const tableId = index < 2 ? 'SozKinderAnzahl1Oder2_EK' : 'SozKinderAnzahlUeber2_EK';
      const maximum = tableItem(ctx, tableId)?.maximum ?? 0;
      return {
        target: `K${index + 1}`,
        tableId,
        amount: byFormat(ctx, tableId, maximum - reduction)
      };
    });
  }
};

/**
 * [FR-LICD-36-2] Art. 36 al. 2 let. a/b LICD: 4'100 for taxpayers without dependants "dont le
 * revenu, après déduction des montants selon l'alinéa 1 ci-dessus, n'excède pas 20'300 francs. La
 * déduction est réduite de 200 francs pour chaque tranche de 1000 francs de revenu en plus";
 * with dependants (married or children) 5'100 up to 24'300. Law applied: the income after the
 * child deductions of al. 1 (ESTV: before). Law amounts (2026)
 */
const lowIncomeAmounts: Record<number, { single: number[]; family: number[] }> = {
  2026: { single: [4100, 20300], family: [5100, 24300] }
};

const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Déduction pour revenus modestes',
  apply: (ctx) => {
    const h = ctx.household;
    const amounts = lawAmount(lowIncomeAmounts, ctx.year);
    const [amount, limit] = h.married || h.children > 0 ? amounts.family : amounts.single;
    return {
      amount: Math.max(0, amount - 200 * startedSteps(incomeAfterDeductions(ctx), limit, 1000))
    };
  }
};

/**
 * [FR-LICD-61] Art. 61 al. 1 / 2 LICD: married persons and persons with children "il est déduit
 * 105 000 francs lorsque la fortune nette n'excède pas 125 000 francs. Cette déduction est réduite
 * de 20 000 francs pour chaque tranche de 35 000 francs" of fortune above; others 55'000 up to
 * 75'000, reduced by 10'000 per 25'000. Law amounts (2026), not in the ESTV data
 */
const fortuneAmounts: Record<number, { single: number[]; family: number[] }> = {
  2026: { single: [55000, 75000, 10000, 25000], family: [105000, 125000, 20000, 35000] }
};

const fortune: DeductionRule = {
  id: 'SozVermoegen_VM',
  apply: (ctx) => {
    const h = ctx.household;
    const family = h.married || h.children > 0;
    const [amount, limit, reduction, step] = lawAmount(fortuneAmounts, ctx.year)[
      family ? 'family' : 'single'
    ];
    return {
      name: h.married
        ? 'Verheiratetenabzug'
        : family
          ? 'Abzug für Alleinerzieher'
          : 'Abzug für Alleinstehende',
      amount: Math.max(0, amount - reduction * startedSteps(ctx.input.fortune, limit, step))
    };
  }
};

export const fr: CantonDeductionRules = {
  // [FR-OFP-6] art. 6 OFP: professional expenses 3 %, min. 2'000, max. 4'000; [FR-LICD-34-2]
  // art. 34 al. 2 LICD: second earner 500
  income: cantonIncomeRules({ insurance, social: [childDeduction, lowIncome] }),
  fortune: [fortune]
};
