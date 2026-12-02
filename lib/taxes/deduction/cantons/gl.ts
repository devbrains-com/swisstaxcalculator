/**
 * GL (9) deductions. Sources: StG GL, BKV, KB GL https://www.estv2.admin.ch/stp/kb/gl-de.pdf
 * (Stand Februar 2026); verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules } from '../rules';

export const gl: CantonDeductionRules = {
  // [GL-BKV-A1] professional expenses 3 %, min. 2'000, max. 4'000; [GL-StG-31] Art. 31 Abs. 1
  // Ziff. 7: insurance 6'200 / 3'100, + 50 % without contributions to the 2nd pillar / 3a,
  // + 1'000 per child; Abs. 2: second earner 10 % of the lower earned income, min. 3'600,
  // max. 10'300
  income: cantonIncomeRules({
    // [GL-StG-33] Art. 33 Abs. 1 Ziff. 1: "a. für minderjährige Kinder ... sowie für volljährige
    // Kinder, die in der schulischen oder beruflichen Ausbildung stehen ..., je 7200 Franken"
    social: [childRule(() => 'SozKind_EK')]
  }),
  // [GL-StG-45] Art. 45 Abs. 1: "1. 77 400 Franken für alleinstehende Steuerpflichtige; 2. 154 700
  // Franken für gemeinsam steuerpflichtige Ehegatten sowie ... ledige Steuerpflichtige, die allein
  // mit Kindern ... zusammenleben"; Ziff. 3: "25 800 Franken für jedes minderjährige ... Kind".
  // Law applied: single persons living alone with children (ESTV: also cohabiting persons)
  fortune: fortuneRules({ singleParent: 'singleOnly', children: 'minors' })
};
