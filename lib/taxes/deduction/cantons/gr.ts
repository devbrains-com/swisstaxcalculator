/**
 * GR (10) deductions. Sources: StG GR (amounts indexed), KB GR
 * https://www.estv2.admin.ch/stp/kb/gr-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules } from '../rules';

export const gr: CantonDeductionRules = {
  // [GR-StG-31] Art. 31 Abs. 1 lit. c: professional expenses 10 %, min. 1'400, max. 3'300;
  // [GR-StG-36] Art. 36 Abs. 1 lit. h: insurance 9'200 / 4'600, + 2'400 / 1'200 without
  // contributions to the 2nd pillar / 3a, + 1'000 per child; [GR-StG-38] Art. 38 Abs. 1 lit. b:
  // second earner 2'200
  income: cantonIncomeRules({
    social: [
      // [GR-StG-38] Art. 38 Abs. 1 lit. d: "1. (9900) Franken für jedes Kind im Vorschulalter ...;
      // 2. (13 700) Franken für ältere minderjährige Kinder sowie Kinder in schulischer oder
      // beruflicher Ausbildung"; practice 038-01: "Kinder im Vorschulalter (inkl. Kindergarten)"
      // https://www.gr.ch/DE/institutionen/verwaltung/dfg/stv/dokumentation/praxis/PraxisEinkommenVermgen/038-01.pdf
      // Law applied: the entered school stage (preschool or kindergarten: preschool amount);
      // [approximation, DOCUMENT ONLY] without it under 7 at the end of the year (a child of 6
      // can already be in primary school)
      childRule((age, index, ctx) => {
        const stage = ctx.household.childrenSchoolStage[index];
        const preschool = stage ? stage !== 'school' : age < 7;
        return preschool ? 'SozKinderAlterUnter7_EK' : 'SozKinderAlterUeber6_EK';
      })
    ]
  }),
  // [GR-StG-63] Art. 63 Abs. 1: married 138'000, others 69'000, "b) für jedes Kind, für das ein
  // Kinderabzug beansprucht wird: (28 000.–)"
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
