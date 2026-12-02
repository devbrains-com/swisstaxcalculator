/**
 * GE (8) deductions. Sources: LIPP, RCEPF (amounts indexed for 2026), KB GE
 * https://www.estv2.admin.ch/stp/kb/ge-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules, insuranceRule, tableValue } from '../rules';

/** Age class of the health insurance premiums (KVG: children up to 18, young adults 19-25) */
const premiumClass = (age: number) =>
  age <= 18
    ? 'KKDurchschnittsprämieMindjhrg_EK'
    : age <= 25
      ? 'KKDurchschnittsprämieJungErw_EK'
      : 'KKDurchschnittsprämieErw_EK';

/**
 * [GE-LIPP-32] Art. 32 let. a LIPP: health and accident premiums "à concurrence d'un montant
 * équivalant ... au double de la prime moyenne cantonale ... par classe d'âge des assurés" (ESTV
 * items KKDurchschnittsprämie*: the double average premium). Life insurance and savings interest
 * (art. 31 let. d LIPP, PrivVersSpar*) can not be entered separately (not applied, as ESTV).
 */
const insurance = insuranceRule((ctx) => {
  let maximum = 0;
  for (const person of ctx.input.persons.slice(0, ctx.household.adults)) {
    maximum += tableValue(ctx, premiumClass(person.age));
  }
  for (const age of ctx.household.childrenAges) maximum += tableValue(ctx, premiumClass(age));
  return maximum;
});

export const ge: CantonDeductionRules = {
  // [GE-RCEPF-6] art. 29 al. 2 LIPP, art. 6 RCEPF: professional expenses 3 %, min. 641,
  // max. 1'817; [GE-LIPP-36] art. 36 LIPP, art. 10 RCEPF: second earner 1'054
  income: cantonIncomeRules({
    insurance,
    // [GE-LIPP-39] art. 39 LIPP, art. 13 al. 1 RCEPF: "a) 13 698 francs pour chaque charge de
    // famille" (full charge; reduced charges are not modelled)
    social: [childRule(() => 'SozKind_EK')]
  }),
  // [GE-LIPP-58] art. 58 LIPP, art. 16 RCEPF: single 87'872, married / with children 175'743
  // (ESTV: also cohabiting persons with children), per charge de famille 43'936
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
