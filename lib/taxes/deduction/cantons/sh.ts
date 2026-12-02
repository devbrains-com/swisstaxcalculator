/**
 * SH (17) deductions. Sources: StG SH, StV SH https://www.lexfind.ch/tolv/247338/de, KB SH
 * https://www.estv2.admin.ch/stp/kb/sh-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  fortuneRules,
  lawAmount,
  reineinkommen,
  startedSteps
} from '../rules';

/**
 * [SH-StG-37-1d] Art. 37 Abs. 1 lit. d Ziff. 2 (Fassung vom 8. November 2021, Steuerperioden 2022
 * bis 2029, Art. 240 Abs. 2): "für die übrigen Steuerpflichtigen, Fr. 7'050.00 für in ungetrennter
 * Ehe lebende Steuerpflichtige mit einem Reineinkommen bis Fr. 25'200.00, Fr. 3'525.00 für
 * Alleinstehende mit einem Reineinkommen bis Fr. 16'800.00. Für je Fr. 800.00 Reineinkommen mehr
 * beträgt der Abzug Fr. 150.00 weniger". Law applied: single parents get the amount of single
 * persons (ESTV: the amount of married persons, also for cohabiting persons with children); the
 * reduction per started 800: the official table ("Reineinkommen bis": 3'525 up to 16'800, 3'375 up
 * to 17'600; married 7'050 up to 25'200, 6'900 up to 26'000)
 * https://sh.ch/CMS/get/file/dddc2646-604d-45a1-8c76-731c3c172b74#page=4. Law amounts (not in the ESTV data), Reineinkommen before the
 * child deductions. AHV/IV pensioners (Ziff. 1) are not modelled.
 */
const lowIncomeAmounts: Record<number, { married: number[]; single: number[] }> = {
  2022: { married: [7050, 25200], single: [3525, 16800] }
};

const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Entlastungsabzug',
  apply: (ctx) => {
    const amounts = lawAmount(lowIncomeAmounts, ctx.year);
    const [amount, limit] = ctx.household.married ? amounts.married : amounts.single;
    return { amount: Math.max(0, amount - 150 * startedSteps(reineinkommen(ctx), limit, 800)) };
  }
};

export const sh: CantonDeductionRules = {
  // [SH-StV-18] Art. 28 Abs. 1 lit. c StG, § 18 StV: professional expenses 3 %, min. 2'000,
  // max. 4'000; [SH-StG-35] Art. 35 Abs. 1 lit. g: insurance 7'500 / 3'750, + 1'000 per child;
  // lit. h: second earner up to 800 of the lower earned income
  income: cantonIncomeRules({
    social: [
      lowIncome,
      // [SH-StG-37] Art. 37 Abs. 1 lit. b: "Fr. 8'400.00 für jedes minderjährige oder in der
      // beruflichen oder schulischen Ausbildung stehende Kind"
      childRule(() => 'SozKind_EK'),
      // lit. a: "Fr. 3'000.00 für jedes Kind, das am Ende der Steuerperiode das 5. Altersjahr noch
      // nicht vollendet hat"
      childRule((age) => (age < 5 ? 'SozKinderAlterUnter5_EK' : undefined), 'SozKleinkind_EK')
    ]
  }),
  // [SH-StG-48] Art. 48 Abs. 1: married 100'000, others 50'000, "c) Fr. 30'000.00 zusätzlich für
  // jedes nicht selbständig besteuerte Kind" (minors; adult children are taxed on their own)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
