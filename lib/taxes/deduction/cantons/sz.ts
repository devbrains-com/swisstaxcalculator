/**
 * SZ (19) deductions. Sources: StG SZ (SRSZ 172.200, amendment of 21.05.2025), KB SZ
 * https://www.estv2.admin.ch/stp/kb/sz-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { isDependentChild } from '../household';
import { netFortuneOf } from '../../ownHome';
import {
  CantonDeductionRules,
  DeductionContext,
  DeductionRule,
  childRule,
  fixedRule,
  fortuneRules,
  hasItem,
  lawAmount,
  percentFloor,
  previousAmount,
  reineinkommen,
  tableValue
} from '../rules';

/**
 * [SZ-StG-35] § 35 Abs. 1 lit. d: adult children "bis zur Vollendung des 28. Altersjahres, das in
 * Aus- oder Weiterbildung steht" https://www.sz.ch/public/upload/assets/29694/172_200.pdf. Law
 * applied: no child deduction from the age of 28 at the end of the year
 */
const hasChildDeduction = (ctx: DeductionContext, index: number) =>
  isDependentChild(ctx.household, index) && ctx.household.childrenAges[index] < 28;

/**
 * [SZ-StG-35] § 35 Abs. 1 lit. e Satz 2 / 3 (version until 2025): the single parent deduction
 * "wird für Kinder unter 14 Jahren bei Erwerbstätigkeit der alleinerziehenden Person erhöht um"
 * the net wage less professional expenses, "höchstens CHF 3200. Kinderdrittbetreuungskosten gemäss
 * § 33 Abs. 3 Bst. e StG werden an diese Erhöhung angerechnet" (Merkblatt Kinderdrittbetreuung und
 * erwerbstätige Alleinerziehende, N 4, 44-45 and Anhang 2: 3'200 for 2015-2024, valid until
 * 31.12.2025, age at the end of the period
 * https://www.sz.ch/public/upload/assets/65226/Merkblatt_Abzug_fuer_Kinderdrittbetreuung_und_erwerbstaetige_Alleinerziehende.pdf);
 * the 2026 law has no increase. Example N 45: earned income 50'000, childcare 2'000: 1'200.
 */
const employedSingleParentMaximum: Record<number, number> = { 2015: 3200, 2026: 0 };

const earnedIncomeExpenses = ['HauptErw_EK', 'NebenErw_EK', 'Fahrkosten_EK', 'Custom_Meal_EK'];

const singleParent: DeductionRule = {
  id: 'SozAlleinerzieher_EK',
  apply: (ctx) => {
    const h = ctx.household;
    // the single parent receiving the child deduction ([assumption] the entered children are the
    // children of the taxpayer's child deduction; cohabitation alone neither awards nor excludes)
    if (h.married || h.minors === 0) return undefined;
    let amount = tableValue(ctx, 'SozAlleinerzieher_EK');
    const maximum = lawAmount(employedSingleParentMaximum, ctx.year);
    if (maximum > 0 && h.childrenAges.some((age) => age < 14)) {
      let earned = ctx.gross[0]?.netIncome ?? 0;
      for (const id of earnedIncomeExpenses) earned -= previousAmount(ctx, id);
      const increase = Math.min(maximum, Math.max(0, earned)) - previousAmount(ctx, 'FremdBetr_EK');
      amount += Math.max(0, increase);
    }
    return { amount };
  }
};

/**
 * [SZ-StG-35-1a] § 35 Abs. 1a: "Alle Steuerpflichtigen haben Anspruch auf einen Entlastungsabzug
 * vom Reineinkommen. Er beträgt 30 Prozent der massgebenden Bemessungsgrundlage...: a) ...
 * Differenz zwischen 70 000 Franken und dem Reineinkommen; b) ... 35 000 Franken ...; c) für jedes
 * Kind ... erhöht sie sich um 25 000 Franken; d) für alle Steuerpflichtigen vermindert sie sich um
 * 10 Prozent des Reinvermögens." Limits: ESTV items Entl*Schwellwert_EK; 30 % and 10 %: law.
 * Reineinkommen before the social deductions, Reinvermögen: the fortune entered.
 */
const relief: DeductionRule = {
  id: 'SozEntlastung_EK',
  name: 'Entlastungsabzug',
  apply: (ctx) => {
    if (!hasItem(ctx, 'EntlKindSchwellwert_EK')) return undefined;
    const h = ctx.household;
    const base =
      tableValue(
        ctx,
        h.married ? 'EntlVerheirateteSchwellwert_EK' : 'EntlAlleinstehendeSchwellwert_EK'
      ) +
      h.children * tableValue(ctx, 'EntlKindSchwellwert_EK') -
      reineinkommen(ctx) -
      0.1 * netFortuneOf(ctx.input);
    return { amount: percentFloor(Math.max(0, base), 30) };
  }
};

export const sz: CantonDeductionRules = {
  // [SZ-StG-28] § 28 Abs. 2: professional expenses 20 % of the net wage, max. 6'900;
  // [SZ-StG-33] § 33 Abs. 1 lit. g: insurance 8'400 / 4'200, + 50 % without contributions to the
  // 2nd pillar / 3a, + 500 per child; Abs. 2: second earner 2'100
  income: cantonIncomeRules({
    social: [
      relief,
      // [SZ-StG-35] § 35 Abs. 1: "a) 8400 Franken bei den in ungetrennter Ehe lebenden Ehepaaren;
      // b) 4200 Franken bei den übrigen Steuerpflichtigen"
      fixedRule('SozVerheiratet_EK', (ctx) => ctx.household.married),
      fixedRule('SozLedig_EK', (ctx) => !ctx.household.married),
      // c) 10'000 per minor child; d) "12 000 Franken für jedes volljährige Kind bis zur
      // Vollendung des 28. Altersjahres, das in Aus- oder Weiterbildung steht"
      childRule((age, index, ctx) =>
        !hasChildDeduction(ctx, index)
          ? undefined
          : age < 18
            ? 'SozminderjKinder_EK'
            : 'SozvolljKinder_EK'
      ),
      // e) "7800 Franken zusätzlich für eine alleinerziehende Person, solange ein Kind noch nicht
      // volljährig ist"; assigned to the parent "welcher auch den Kinderabzug erhält" (Wegleitung
      // 2025 § 6.1 https://www.sz.ch/public/upload/assets/84900/Wegleitung_zur_Steuererklaerung_2025.pdf)
      singleParent
    ]
  }),
  // [SZ-StG-47] § 47 Abs. 1: married 250'000, others 125'000, "c) für jedes Kind, für das ein
  // Kinderabzug gemäss § 35 Abs. 1 gemacht werden kann: 30 000 Franken"
  fortune: fortuneRules({
    singleParent: 'withChildren',
    children: (ctx) => ctx.household.childrenAges.filter((_, i) => hasChildDeduction(ctx, i)).length
  })
};
