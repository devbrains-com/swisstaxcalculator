/**
 * LU (12) deductions. Sources: StG LU (SRL 620) https://srl.lu.ch/app/de/texts_of_law/620, KB LU
 * https://www.estv2.admin.ch/stp/kb/lu-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  fortuneRules,
  hasItem,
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

export const lu: CantonDeductionRules = {
  // [LU-StV-11] § 33 Abs. 2 StG, § 11 StV: professional expenses 3 %, min. 2'000, max. 4'000;
  // [LU-StG-40] § 40 Abs. 1 lit. g: insurance 5'200 / 2'600, + 1'500 / 700 without
  // contributions to the 2nd pillar / 3a, + 700 per child; Abs. 2, § 13 Abs. 3 StV: second earner
  // 5'000, at most the lower earned income
  income: cantonIncomeRules({
    social: [
      // [LU-StG-42] § 42 Abs. 1 lit. a: "für jedes minderjährige oder in Ausbildung stehende Kind
      // ... 1. 8 100 Franken" (until 2024 ESTV items by age: under 7 / over 6)
      childRule((age, _, ctx) =>
        hasItem(ctx, 'SozKind_EK')
          ? 'SozKind_EK'
          : age < 7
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
