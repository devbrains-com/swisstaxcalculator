/**
 * NW (14) deductions. Sources: StG NW (NG 521.1, 2026), StV NW, KB NW
 * https://www.estv2.admin.ch/stp/kb/nw-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules, ownChildcareRule } from '../rules';

export const nw: CantonDeductionRules = {
  // [NW-StV-A1-8] § 19 StV, Anhang § A1-8: professional expenses 5 % of the net wage, max. 7'000;
  // [NW-StG-35] Art. 35 Ziff. 7: insurance as the DBG (3'700 / 1'800), + 50 % without
  // contributions to the 2nd pillar / 3a, + 700 per child; [NW-StG-36] Art. 36: second earner
  // 1'200, at most the income after its costs
  income: cantonIncomeRules({
    social: [
      // [NW-StG-39] Art. 39 Abs. 1 Ziff. 1: "Fr. 6'400.– für jedes minderjährige oder in der
      // beruflichen oder schulischen Ausbildung stehende Kind"
      childRule(() => 'SozKind_EK'),
      // Ziff. 3: "Fr. 3'200.– für jedes am Ende der Steuerperiode weniger als 14 Jahre alte Kind".
      // OPEN 2027: the revision accepted on 14.6.2026 merges it into a child deduction of 13'200
      // (Abstimmungsbotschaft https://www.nw.ch/_doc/448822; applied from 2027 by the budget report
      // https://www.nw.ch/_doc/461941); the formal entry into force was not found and ESTV has no
      // NW deductions for 2027 (gross incomes rejected). End this rule with the 2027 import.
      ownChildcareRule(14)
    ]
  }),
  // [NW-StG-53] Art. 53 Abs. 1: married 70'000, others 35'000, "3. Fr. 15'000.– für jedes nicht
  // selbstständig besteuerte Kind, das unter der elterlichen Sorge oder Obhut ... steht" (minors)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
