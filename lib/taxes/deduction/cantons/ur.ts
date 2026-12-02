/**
 * UR (22) deductions. Sources: StG UR (RB 3.2211, 2026), RRB über die Bemessung der Berufskosten
 * (1.10.2024), KB UR https://www.estv2.admin.ch/stp/kb/ur-de.pdf (Stand Februar 2026); verified
 * with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  childRule,
  fixedRule,
  fortuneRules,
  lawAmount,
  secondEarnerRule
} from '../rules';

/** [UR-StG-38-2] threshold of the second earner deduction (law amount, 2026) */
const secondEarnerThreshold: Record<number, number> = { 2026: 15300 };

export const ur: CantonDeductionRules = {
  // [UR-RRB-Berufskosten-3] professional expenses 3 %, min. 2'000, max. 4'000 (the 10 % for
  // part-time work with a net wage under 20'000 is not applied, as ESTV); [UR-StG-38] Art. 38
  // Abs. 1 lit. g: insurance 3'700 / 1'800, + 50 % without contributions to the 2nd pillar / 3a,
  // + 700 per child
  income: cantonIncomeRules({
    // [UR-StG-38-2] Art. 38 Abs. 2: "Ehegatten ... können vom 15'300 Franken übersteigenden Teil
    // des niedrigeren Erwerbseinkommens höchstens 3'700 Franken abziehen"
    secondEarner: secondEarnerRule({
      threshold: (ctx) => lawAmount(secondEarnerThreshold, ctx.year)
    }),
    social: [
      // [UR-StG-41] Art. 41 Abs. 1 lit. a: "8'500 Franken für jedes minderjährige oder in der
      // beruflichen oder schulischen Ausbildung stehende Kind" (the ESTV item SozvolljKinder_EK
      // has no legal basis and is not applied, as ESTV)
      childRule(() => 'SozKind_EK'),
      // lit. e-g: "e) 26'900 Franken für Ehepaare...; f) 21'200 Franken für ... ledige Personen,
      // die alleine mit ... Kindern ... zusammenleben...; g) 15'300 Franken für die übrigen
      // steuerpflichtigen Personen"
      fixedRule('SozVerheiratet_EK', (ctx) => ctx.household.married),
      fixedRule('SozAlleinerzieher_EK', (ctx) => ctx.household.singleParent),
      fixedRule('SozLedig_EK', (ctx) => !ctx.household.married && !ctx.household.singleParent)
    ]
  }),
  // [UR-StG-56] Art. 56 Abs. 1: married 211'700, others 105'800, "c) 31'800 Franken für jedes nicht
  // selbstständig besteuerte Kind" (minors)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
