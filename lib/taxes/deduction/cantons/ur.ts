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

/**
 * [UR-StG-38-2] threshold of the second earner deduction (law amounts): 2022 14'500 with the
 * maximum 3'500 (instructions 2022 https://ur-support.etax.ch/dateien/3ed4d56c-be09-4dd1-bc5d-b7f2b1927e33),
 * later rule 15'300 / 3'700 (https://rechtsbuch.ur.ch/api/de/versions/1087/pdf_file, applied from
 * 2025). 2023 and 2024: NOT FOUND (the 2022 threshold is continued; the maximum is the ESTV item of
 * the year: 3'700 in 2023, 3'600 in 2024)
 */
const secondEarnerThreshold: Record<number, number> = { 2022: 14500, 2025: 15300 };

export const ur: CantonDeductionRules = {
  // [UR-RRB-Berufskosten-3] professional expenses 3 %, min. 2'000, max. 4'000. [DOCUMENT ONLY]
  // the 10 % for part-time work with a net wage under 20'000 (KB UR
  // https://www.estv2.admin.ch/stp/kb/ur-de.pdf) is not applied: part-time status is not an input
  // (as ESTV). Second earner: both spouses with a salary are assumed to have an earned income;
  // substantial assistance in the spouse's business is not an input. [UR-StG-38] Art. 38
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
