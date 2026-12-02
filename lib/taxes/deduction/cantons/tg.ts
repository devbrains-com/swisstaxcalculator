/**
 * TG (20) deductions. Sources: StG TG, BKV TG, KB TG https://www.estv2.admin.ch/stp/kb/tg-de.pdf
 * (Stand Februar 2026); verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules } from '../rules';

export const tg: CantonDeductionRules = {
  // [TG-BKV-4a] § 4a Abs. 1 BKV: professional expenses 3 %, min. 2'000, max. 4'000;
  // [TG-StG-34] § 34 Abs. 1 Ziff. 9: insurance 7'000 / 3'500, + 1'000 per child; no second
  // earner deduction
  income: cantonIncomeRules({
    social: [
      // [TG-StG-36] § 36 Abs. 2 Ziff. 1: "für nicht selbständig besteuerte, für in Ausbildung
      // stehende oder erwerbsunfähige Kinder": "a. je Kind Fr. 7'400 b. der Abzug erhöht sich für
      // jedes in Ausbildung stehende Kind nach Vollendung des 16. Altersjahres auf Fr. 8'500 c. und
      // nach Vollendung des 20. Altersjahres bis höchstens zum vollendeten 26. Altersjahr auf
      // Fr. 10'600" https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1. Law applied: the
      // higher amounts only for children in education (childrenInEducation; default: minors not,
      // adults yes) from 16 (ESTV: from 18); from 26 the base amount (lit. a has no age limit)
      childRule((age, index, ctx) =>
        age < 16 || !ctx.household.childrenInEducation[index] || age >= 26
          ? 'SozminderjKinder_EK'
          : age < 20
            ? 'SozKinderAlter18oder19_EK'
            : 'SozKinderAlterUeber19_EK'
      )
    ]
  }),
  // [TG-StG-53] § 53 Abs. 1: married 200'000, others 100'000, "3. für jedes nicht selbständig
  // besteuerte Kind zusätzlich Fr. 100'000" (minors)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
