/**
 * BL (5) deductions. Sources: StG BL https://bl.clex.ch/app/de/texts_of_law/331, KB BL
 * https://www.estv2.admin.ch/stp/kb/bl-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, fortuneRules } from '../rules';

export const bl: CantonDeductionRules = {
  // [BL-StG-29] § 29 Abs. 1 lit. a: flat professional expenses CHF 500; lit. k: insurance 2'000 /
  // 4'000, + 450 per child; [BL-StG-8] § 8 Abs. 3: second earner: the lower earned income, max.
  // 1'000. No child deduction on the income: tax reduction per child ([BL-StG-34] cantonRules)
  income: cantonIncomeRules(),
  // [BL-StG-50] § 50 Abs. 1: "a) für in ungetrennter Ehe lebende Steuerpflichtige sowie für
  // Steuerpflichtige, welche die satzbestimmende Reduktion gemäss § 34 Abs. 2 geltend machen
  // können CHF 180'000; b) für alle anderen Steuerpflichtigen CHF 90'000" (single and cohabiting
  // persons with children)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
