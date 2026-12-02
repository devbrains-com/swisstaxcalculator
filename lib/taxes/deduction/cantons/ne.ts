/**
 * NE (13) deductions. Sources: LCdir NE (état 1.1.2026), RELCdir, KB NE
 * https://www.estv2.admin.ch/stp/kb/ne-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  lawAmount,
  reineinkommen,
  startedSteps
} from '../rules';

/**
 * [NE-LCdir-38] Art. 38 LCdir: "1Les époux vivant en ménage commun, ainsi que les contribuables
 * veufs, séparés, divorcés ou célibataires qui vivent en ménage commun avec des enfants ...
 * peuvent déduire de leur revenu net un montant de 3'800 francs. Cette déduction est diminuée de
 * 200 francs pour chaque tranche de 1'000 francs de revenu net dépassant 48'000 francs. 2Les
 * autres contribuables peuvent déduire ... 2'100 francs ... diminuée de 100 francs pour chaque
 * tranche de 1'000 francs de revenu net dépassant 26'000 francs." Law applied: persons with
 * children under al. 1, the net income after the general deductions incl. insurance premiums
 * (ESTV: persons with children under al. 2, income before the insurance deduction). Law amounts
 * (2026), steps per started 1'000 as ESTV.
 */
const lowIncomeAmounts: Record<number, { family: number[]; others: number[] }> = {
  2026: { family: [3800, 48000, 200], others: [2100, 26000, 100] }
};

const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Déduction pour revenus modestes',
  apply: (ctx) => {
    const h = ctx.household;
    const amounts = lawAmount(lowIncomeAmounts, ctx.year);
    const [amount, limit, step] = h.married || h.children > 0 ? amounts.family : amounts.others;
    return { amount: Math.max(0, amount - step * startedSteps(reineinkommen(ctx), limit, 1000)) };
  }
};

export const ne: CantonDeductionRules = {
  // [NE-RELCdir-29] art. 29 al. 3 RELCdir: professional expenses 3 %, min. 2'000, max. 4'000;
  // [NE-LCdir-36] art. 36 al. 1 let. g: insurance 4'900 / 2'500, + 25 % without contributions
  // to the 2nd pillar / 3a, + 800 per dependant; al. 2: second earner 25 % of the lower earned
  // income, max. 1'200
  income: cantonIncomeRules({
    social: [
      lowIncome,
      // [NE-LCdir-39d] art. 39d al. 1: "a) un montant de 6.200 francs pour chaque enfant âgé de 0
      // à 4 ans; b) ... 6.700 francs ... de 4 ans à 14 ans; c) ... 8.200 francs ... de plus de 14
      // ans". Law applied: under 4, 4 to 14, from 15
      childRule((age) =>
        age < 4
          ? 'SozKinderAlterUnter4_EK'
          : age <= 14
            ? 'SozKinderAlterZwischen4und13_EK'
            : 'SozKinderAlterUeber14_EK'
      )
    ]
  }),
  // no social deductions on the fortune
  fortune: []
};
