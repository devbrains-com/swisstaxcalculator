/**
 * AI (2) deductions. Sources: StG AI, StKB Steuern, KB AI https://www.estv2.admin.ch/stp/kb/ai-de.pdf
 * (Stand Februar 2026); verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules } from '../rules';

export const ai: CantonDeductionRules = {
  // [AI-StKB-6] Art. 6 Abs. 1 StKB: professional expenses 1'000 + 5 % of the net income, max.
  // 5'000 (HauptErw_EK); [AI-StKB-12] Art. 12: insurance 5'800 / 2'900, + 1'000 / 500 without
  // contributions to the 2nd pillar / 3a, + 600 per child; [AI-StG-35-2] Art. 35 Abs. 2: second
  // earner 500
  income: cantonIncomeRules({
    social: [
      // [AI-StG-37] Art. 37 Abs. 1 lit. a: "als Kinderabzug Fr. 6'000.– für das erste und zweite
      // und Fr. 8'000.– für jedes weitere ... Kind sowie für jedes volljährige, in der beruflichen
      // Ausbildung stehende Kind"
      childRule((_, index) => (index < 2 ? 'SozKinderAnzahl1Oder2_EK' : 'SozKinderAnzahlUeber2_EK'))
    ]
  }),
  // [AI-StG-45] Art. 45 Abs. 1: "a) für jeden Steuerpflichtigen Fr. 50'000.–; ... b) für jedes
  // minderjährige ... Kind ... zusätzlich Fr. 20'000.–"
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
