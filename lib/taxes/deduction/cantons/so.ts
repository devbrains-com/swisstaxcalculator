/**
 * SO (18) deductions. Sources: StG SO, StV13, VVStG (amounts indexed for 2026 by StV20), KB SO
 * https://www.estv2.admin.ch/stp/kb/so-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules, insuranceRule, tableValue } from '../rules';

/**
 * [SO-StG-41] § 41 Abs. 2: "a) bis zu (5'200) Franken für Steuerpflichtige, die in rechtlich und
 * tatsächlich ungetrennter Ehe leben; b) bis zu (2'600) Franken für alle andern; c) zusätzlich bis
 * zu (700) Franken für jedes Kind"; Abs. 3: without contributions to the 2nd pillar / 3a
 * "erhöhen sich die Abzüge nach Absatz 2 um die Hälfte" (also the child amount)
 */
const insurance = insuranceRule((ctx) => {
  const h = ctx.household;
  const without = h.withoutPensionContributions;
  const base = h.married
    ? tableValue(ctx, without ? 'KKSparVerhOhneBVGS3a_EK' : 'KKSparzVerhMitBVGS3a_EK')
    : tableValue(ctx, without ? 'KKSparLedigOhneBVGS3a_EK' : 'KKSparLedigMitBVGS3a_EK');
  const perChild = tableValue(
    ctx,
    without ? 'KKSparProKindOhneBVGS3a_EK' : 'KKSparProKindMitBVGS3a_EK'
  );
  return base + h.children * perChild;
});

export const so: CantonDeductionRules = {
  // [SO-StV13-6] § 6 Abs. 1 StV13: professional expenses 3 %, min. 2'000, max. 4'000;
  // [SO-StG-41] § 41 Abs. 1 lit. c: second earner 1'000 of the lower earned income
  income: cantonIncomeRules({
    insurance,
    // [SO-StG-43] § 43 Abs. 1 lit. a: "(9'300) Franken für jedes minderjährige oder in beruflicher
    // Ausbildung stehende Kind"
    social: [childRule(() => 'SozKind_EK')]
  }),
  // [SO-StG-71] § 71 Abs. 1: "a) 100'000 Franken für in ungetrennter Ehe lebende Steuerpflichtige
  // sowie für ... ledige Steuerpflichtige, die allein mit Kindern zusammenleben ...; b) 60'000 ...;
  // c) 20'000 Franken für jedes Kind". Law applied: single persons living alone with children
  // (ESTV: also cohabiting persons with children)
  fortune: fortuneRules({ singleParent: 'singleOnly', children: 'all' })
};
