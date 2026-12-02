/**
 * SG (16) deductions. Sources: StG SG (sGS 811.1), StV SG, Steuerbuch StB 48 Nr. 1, KB SG
 * https://www.estv2.admin.ch/stp/kb/sg-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules } from '../rules';

export const sg: CantonDeductionRules = {
  // [SG-StV-21] Art. 21 Abs. 1 StV: professional expenses 700 + 10 % of the net income, max.
  // 2'400; [SG-StG-45] Art. 45 Abs. 1 lit. g: insurance 6'800 / 3'400, + 1'100 / 500 without
  // contributions to the 2nd pillar / 3a, + 1'100 per child; Abs. 2: second earner 500
  income: cantonIncomeRules({
    social: [
      // [SG-StG-48] Art. 48 Abs. 1 lit. a: "Ziff. 1 Fr. 7600.– für jedes ... Kind, das noch nicht
      // schulpflichtig ist; Ziff. 2 Fr. 10 800.– für jedes ... Kind, das in der schulischen oder
      // beruflichen Ausbildung steht"; StB 48 Nr. 1 Ziff. 2.1.2: "Danach wird ein Kind am 1. August
      // nach Vollendung des 4. Altersjahres, d.h. mit Eintritt in den Kindergarten schulpflichtig"
      // https://www.sg.ch/content/dam/sgch/steuern-finanzen/steuern/steuerbuch/art-29-52-stg/048_1.pdf
      // Law applied: the entered school stage (kindergarten or school: school age); [approximation,
      // DOCUMENT ONLY] without it school age from 5 at the end of the year (a child aged 4 is of
      // school age if born before 1 August: treated as not school age); ESTV: under 7
      childRule((age, index, ctx) => {
        const stage = ctx.household.childrenSchoolStage[index];
        const schoolAge = stage ? stage !== 'preschool' : age >= 5;
        return schoolAge ? 'SozKinderAlterUeber6_EK' : 'SozKinderAlterUnter7_EK';
      })
    ]
  }),
  // [SG-StG-64] Art. 64 Abs. 1: "a) für jeden Steuerpflichtigen Fr. 75 000.–; b) für jedes
  // minderjährige ... Kind ... zusätzlich Fr. 20 000.–"
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
