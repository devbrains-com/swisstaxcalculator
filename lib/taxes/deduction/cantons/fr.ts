/**
 * FR (7) deductions. Sources: LICD FR https://bdlf.fr.ch, OPAMA, OFP, KB FR
 * https://www.estv2.admin.ch/stp/kb/fr-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { isDependentChild } from '../household';
import { netFortuneOf } from '../../ownHome';
import {
  CantonDeductionRules,
  DeductionRule,
  byFormat,
  flatInsuranceRule,
  incomeAfterDeductions,
  lawAmount,
  reineinkommen,
  startedSteps,
  tableItem,
  tableValue
} from '../rules';

/**
 * [FR-OPAMA-1] Art. 34 al. 1 let. g LICD: the health and accident premiums are deducted
 * "forfaitairement", after deduction of the premium subsidies; art. 1 al. 1 OPAMA / instructions
 * code 4.110 https://www.fr.ch/document/57721: "a) adultes : Fr. 4 810.- (époux 9 620.-) b) jeunes
 * adultes en formation à charge (de 18 ans révolus à 25 ans) : Fr. 4 210.- c) enfants à charge
 * (jusqu'à 18 ans révolus) : Fr. 1 140.-". Law applied: the flat amounts of the household less the
 * entered premium subsidies (deductions.premiumSubsidies), independent of the premiums paid
 * (ESTV: the premiums, by default 4'560 per adult, up to the flat amounts). Adult children not in
 * education: none; [convention] dependent adult children over 25 in education: 4'210 (no other
 * category). Life insurance and savings interest (PrivVers*, Sparzinsen*) can not be entered
 * separately and are not applied (as ESTV).
 */
const insurance = flatInsuranceRule((ctx) => {
  const h = ctx.household;
  let amount = tableValue(ctx, h.married ? 'KKVerheiratet_EK' : 'KKLedig_EK');
  h.childrenAges.forEach((age, index) => {
    if (!isDependentChild(h, index)) return;
    amount += tableValue(ctx, age < 18 ? 'KKProMinderjKind_EK' : 'KKProVolljKind_EK');
  });
  return amount - (ctx.input.deductions?.premiumSubsidies ?? 0);
});

/**
 * [FR-LICD-36-1] Art. 36 al. 1 let. a LICD: 8'600 per child (9'600 from the 3rd child), reduced by
 * 100 per started 1'000 of net income above 62'700 plus 10'100 per further child, at least 7'100
 * (8'100). Amounts: ESTV items SozKinderAnzahl* (minimum / maximum); income limit: law, dated by
 * the legislation: 2022 62'000 + 10'000 (LICD 2022 https://bdlf.fr.ch/api/fr/versions/7058/pdf_file),
 * 2026 62'700 + 10'100, 2027 66'000 + 10'600 (ordinance 2027 https://www.fr.ch/de/document/593036).
 * 2023-2025: the version in force was NOT FOUND (the 2022 values are continued)
 */
const childIncomeLimit: Record<number, { base: number; perChild: number }> = {
  2022: { base: 62000, perChild: 10000 },
  2026: { base: 62700, perChild: 10100 },
  2027: { base: 66000, perChild: 10600 }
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
      if (!isDependentChild(ctx.household, index)) return { target: `K${index + 1}`, amount: 0 };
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
 * child deductions of al. 1 (ESTV: before). Law amounts: 2022 4'000 / 20'000 and 5'000 /
 * 24'000 (LICD 2022), 2026 as above, 2027 4'300 / 21'400 and 5'400 / 25'600 (ordinance 2027);
 * 2023-2025: NOT FOUND (2022 values continued)
 */
const lowIncomeAmounts: Record<number, { single: number[]; family: number[] }> = {
  2022: { single: [4000, 20000], family: [5000, 24000] },
  2026: { single: [4100, 20300], family: [5100, 24300] },
  2027: { single: [4300, 21400], family: [5400, 25600] }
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
 * 75'000, reduced by 10'000 per 25'000. Law amounts (2026), not in the ESTV data. 2027 (LICD
 * revision adopted by the Grand Conseil on 7.10.2026, draft https://www.fr.ch/de/document/593036
 * p. 3; final ROF text not found): family 110'600 up to 131'600, reduced by 21'100 per 36'900;
 * others 57'800 up to 79'000, reduced by 10'500 per 26'300. 2021-2025: the 2026 values (ESTV gross income set 2021).
 * 2010-2020: family 70'000 up to 125'000, others 35'000 up to 75'000, same reduction steps (no
 * legal text found: derived from the ESTV calculator 2010-2020, net fortunes 50'000 to 250'000)
 */
const fortuneAmounts: Record<number, { single: number[]; family: number[] }> = {
  2010: { single: [35000, 75000, 10000, 25000], family: [70000, 125000, 20000, 35000] },
  2021: { single: [55000, 75000, 10000, 25000], family: [105000, 125000, 20000, 35000] },
  2026: { single: [55000, 75000, 10000, 25000], family: [105000, 125000, 20000, 35000] },
  2027: { single: [57800, 79000, 10500, 26300], family: [110600, 131600, 21100, 36900] }
};

export const frFortuneRule: DeductionRule = {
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
      amount: Math.max(0, amount - reduction * startedSteps(netFortuneOf(ctx.input), limit, step))
    };
  }
};

export const fr: CantonDeductionRules = {
  // [FR-OFP-6] art. 6 OFP: professional expenses 3 %, min. 2'000, max. 4'000; [FR-LICD-34-2]
  // art. 34 al. 2 LICD: second earner 500
  income: cantonIncomeRules({ insurance, social: [childDeduction, lowIncome] }),
  fortune: [frFortuneRule]
};
