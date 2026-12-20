/**
 * LU (12) deductions. Sources: StG LU (SRL 620) https://srl.lu.ch/app/de/texts_of_law/620, KB LU
 * https://www.estv2.admin.ch/stp/kb/lu-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules, childcareCostsRuleWith } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  fortuneRules,
  hasItem,
  lawAmount,
  ownChildcareRule,
  percentFloor,
  reineinkommen,
  tableItem,
  tableValue
} from '../rules';

/**
 * [LU-StG-42-1e] § 42 Abs. 1 lit. e / f: "14 Prozent der Differenz zwischen 50 400 Franken und dem
 * Reineinkommen bei Personen, die zum Einkommenssteuertarif nach § 57 Absatz 1 besteuert werden" /
 * 80 700 Franken (§ 57 Abs. 2: married persons and persons with children). ESTV items
 * SozBeschEK_EK, Entl*Schwellwert_EK (from 2025)
 */
const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  apply: (ctx) => {
    const item = tableItem(ctx, 'SozBeschEK_EK');
    if (!item) return undefined;
    const h = ctx.household;
    const limit = tableValue(
      ctx,
      h.married || h.children > 0
        ? 'EntlVerheirateteSchwellwert_EK'
        : 'EntlAlleinstehendeSchwellwert_EK'
    );
    return { amount: percentFloor(Math.max(0, limit - reineinkommen(ctx)), item.percent) };
  }
};

/**
 * [LU-StG-40] third-party childcare costs per child under 14: statutory maximum 20'200 (KB LU
 * https://www.estv2.admin.ch/stp/kb/lu-de.pdf, law audit 2026; the ESTV item FremdBetr_EK of 2026
 * has 18'200). Law applied from 2026; before 2026 the ESTV item of the year (an earlier statutory
 * amount was not verified). 2027: "die nachgewiesenen Kosten bis 20 300 Franken" (StG version in force
 * from 1.1.2027, https://srl.lu.ch/api/de/versions/4960/pdf_file_with_annexes; indexation K 2026 3127)
 */
const childcareMaximum: Record<number, number | undefined> = {
  2022: undefined,
  2026: 20200,
  2027: 20300
};

export const lu: CantonDeductionRules = {
  // [LU-StV-11] § 33 Abs. 2 StG, § 11 StV: professional expenses 3 %, min. 2'000, max. 4'000;
  // [LU-StG-40] § 40 Abs. 1 lit. g: insurance 5'200 / 2'600, + 1'500 / 700 without
  // contributions to the 2nd pillar / 3a, + 700 per child; Abs. 2, § 13 Abs. 3 StV: second earner
  // 5'000, at most the lower earned income
  income: cantonIncomeRules({
    childcare: childcareCostsRuleWith((ctx) => lawAmount(childcareMaximum, ctx.year)),
    social: [
      // [LU-StG-42] § 42 Abs. 1 lit. a: "für jedes minderjährige oder in Ausbildung stehende Kind
      // ... 1. 8 100 Franken". Until 2024 two amounts by age (ESTV items under 7 / over 6): the
      // lower one while the child "das sechste Altersjahr noch nicht vollendet" (LU 2022-2024
      // https://srl.lu.ch/api/de/versions/3866/pdf_file). Law applied: under 6 (ESTV: under 7)
      childRule((age, _, ctx) =>
        hasItem(ctx, 'SozKind_EK')
          ? 'SozKind_EK'
          : age < 6
            ? 'SozKinderAlterUnter7_EK'
            : 'SozKinderAlterUeber6_EK'
      ),
      // calculated with the Reineinkommen before the own childcare deduction
      lowIncome,
      // [LU-StG-42] § 42 Abs. 1 lit. b: "für jedes im eigenen Haushalt lebende Kind, welches das
      // 14. Altersjahr noch nicht vollendet hat, 2000 Franken für die eigene Betreuung"
      ownChildcareRule(14)
    ]
  }),
  // [LU-StG-52] § 52 Abs. 1: married 125'000, others 62'500, "c. für jedes im Sinn von § 42
  // Absatz 1a abzugsberechtigte Kind 12 500 Franken"
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
