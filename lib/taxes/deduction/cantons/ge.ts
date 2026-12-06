/**
 * GE (8) deductions. Sources: LIPP, RCEPF (amounts indexed for 2026), KB GE
 * https://www.estv2.admin.ch/stp/kb/ge-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  childcareCostsPerChild,
  fortuneRules,
  insuranceRule,
  lawAmount,
  tableValue
} from '../rules';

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

/**
 * [GE-LIPP-39] art. 39 LIPP, art. 13 al. 1 RCEPF: "a) 13 698 francs pour chaque charge de famille"
 * (full charge, 2026); the amount is reduced where the childcare costs are deducted for the child
 * (2026: 10'536; cantonal guidance https://www.ge.ch/imposition-famille/deductions-vos-enfants,
 * LIPP https://silgeneve.ch/legis/data/rsg_d3_08.htm). Law applied: 10'536 for a child with
 * third-party childcare costs (ESTV: always the full amount; the ESTV set has no childcare costs).
 * The reduced amount before 2026 was NOT FOUND (the full amount is used). Half charges are not
 * modelled.
 */
const reducedChildAmount: Record<number, number | undefined> = { 2022: undefined, 2026: 10536 };

const fullChildDeduction = childRule(() => 'SozKind_EK');

const childDeduction: DeductionRule = {
  id: fullChildDeduction.id,
  apply: (ctx) => {
    const results = fullChildDeduction.apply(ctx);
    const reduced = lawAmount(reducedChildAmount, ctx.year);
    if (reduced === undefined || !Array.isArray(results)) return results;
    const costs = childcareCostsPerChild(ctx);
    return results.map((r, index) =>
      costs[index] > 0 && r.amount > 0 ? { ...r, amount: Math.min(r.amount, reduced) } : r
    );
  }
};

export const ge: CantonDeductionRules = {
  // [GE-RCEPF-6] art. 29 al. 2 LIPP, art. 6 RCEPF: professional expenses 3 %, min. 641,
  // max. 1'817; [GE-LIPP-36] art. 36 LIPP, art. 10 RCEPF: second earner 1'054
  income: cantonIncomeRules({
    insurance,
    social: [childDeduction]
  }),
  // [GE-LIPP-58] art. 58 al. 1 LIPP, art. 16 RCEPF: single 87'872, married 175'743; the higher
  // amount also for unmarried persons "qui tiennent ménage indépendant avec leur(s) enfant(s)
  // mineur(s)" (let. a), i.e. alone with them: not for a cohabiting parent (ATA/560/2021), who has
  // the base of a single person plus the charges (ESTV: 175'743 for a cohabiting parent too). Per
  // charge de famille 43'936 (https://www.ge.ch/impot-source/remplir-questionnaire-fortune), half
  // of it for each parent of a joint child (art. 39 al. 1: "la déduction est répartie",
  // jointChildren.ts). With only adult children the base 87'872 plus the charges (ESTV:
  // 175'743). [DOCUMENT ONLY] the adult child's own fortune (which reduces the charge) is not
  // an input
  fortune: fortuneRules({ singleParent: 'singleWithMinors', children: 'all' })
};
