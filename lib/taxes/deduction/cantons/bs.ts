/**
 * BS (6) deductions. Sources: StG BS (amounts indexed from 2025, Anhang 1 StG), KB BS
 * https://www.estv2.admin.ch/stp/kb/bs-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  fixedRule,
  flatInsuranceRule,
  fortuneRules
} from '../rules';

/**
 * [BS-StG-35] § 35 Abs. 1 lit. c-e (not cumulative, Abs. 2): "c) 19'500 Franken für alle
 * steuerpflichtigen Personen, denen kein Abzug nach lit. d oder e zusteht; d) 38'000 Franken für
 * in rechtlich und tatsächlich ungetrennter Ehe lebende Ehegatten; e) 32'600 Franken für
 * Alleinstehende mit eigenem Haushalt, sofern sie allein mit ... Kindern in häuslicher Gemeinschaft
 * leben"; § 42 StV: "... und nicht im Konkubinat ... lebt"
 */
const personal: DeductionRule[] = [
  fixedRule('SozVerheiratet_EK', (ctx) => ctx.household.married),
  fixedRule('SozAlleinerzieher_EK', (ctx) => ctx.household.singleParent),
  fixedRule('SozLedig_EK', (ctx) => !ctx.household.married && !ctx.household.singleParent)
];

export const bs: CantonDeductionRules = {
  // [BS-StG-27] § 27 Abs. 2: flat professional expenses 4'200; Abs. 2: second earner 1'100
  income: cantonIncomeRules({
    // [BS-StG-32] § 32 Abs. 1 lit. g: insurance premiums and savings interest "im Pauschalbetrag"
    // of 8'400 / 4'200 (indexed annex, no child supplement)
    // https://www.gesetzessammlung.bs.ch/api/de/versions/6834/pdf_file. Law applied: the flat
    // amount independent of the premiums paid (ESTV: the premiums up to the amount). Applied to
    // all years with the ESTV amounts of the year (the wording of the 2022 version was not
    // verified)
    insurance: flatInsuranceRule(),
    social: [
      // [BS-StG-35] § 35 Abs. 1 lit. a: "9'000 Franken für jedes minderjährige, erwerbsunfähige
      // oder in der beruflichen oder schulischen Ausbildung stehende Kind"
      childRule(() => 'SozKind_EK'),
      ...personal
    ]
  }),
  // [BS-StG-49] § 49 Abs. 1: "a) 150'000 Franken für ... Ehegatten sowie für Alleinstehende im
  // Sinne von § 35 Abs. 1 lit. e; b) 75'000 ... c) 15 000 Franken für jedes minderjährige Kind"
  fortune: fortuneRules({ singleParent: 'singleOnly', children: 'minors' })
};
