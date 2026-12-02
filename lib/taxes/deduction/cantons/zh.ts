/**
 * ZH (26) deductions. Sources: StG ZH, VPBU, KB ZH https://www.estv2.admin.ch/stp/kb/zh-de.pdf
 * (Stand Februar 2026); verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule } from '../rules';

export const zh: CantonDeductionRules = {
  // [ZH-VPBU-I-3] professional expenses 3 %, min. 2'000, max. 4'000; [ZH-StG-31] § 31 Abs. 1
  // lit. g: "bis zum Gesamtbetrag von Fr. 5800 für in ungetrennter Ehe lebende Steuerpflichtige
  // und von Fr. 2900 für die übrigen Steuerpflichtigen. Für Steuerpflichtige ohne Beiträge gemäss
  // lit. d und e erhöhen sich diese Abzüge um die Hälfte. Zudem erhöhen sich diese Abzüge um
  // Fr. 1300 für jedes Kind"; Abs. 2: second earner 6'200
  income: cantonIncomeRules({
    // [ZH-StG-34] § 34 Abs. 1 lit. a: "für minderjährige Kinder ... sowie für volljährige Kinder,
    // die in der beruflichen Erstausbildung stehen ... je Fr. 9400.–"
    social: [childRule(() => 'SozKind_EK')]
  }),
  // no social deductions on the fortune (exemption in the tarif, § 47)
  fortune: []
};
