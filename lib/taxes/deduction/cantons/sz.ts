/**
 * SZ (19) deductions. Sources: StG SZ (SRSZ 172.200, amendment of 21.05.2025), KB SZ
 * https://www.estv2.admin.ch/stp/kb/sz-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  fixedRule,
  fortuneRules,
  hasItem,
  percentFloor,
  reineinkommen,
  tableValue
} from '../rules';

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
      0.1 * ctx.input.fortune;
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
      childRule((age) => (age < 18 ? 'SozminderjKinder_EK' : 'SozvolljKinder_EK')),
      // e) "7800 Franken zusätzlich für eine alleinerziehende Person, solange ein Kind noch nicht
      // volljährig ist" (as ESTV also cohabiting persons with children)
      fixedRule(
        'SozAlleinerzieher_EK',
        (ctx) => ctx.household.unmarriedWithChildren && ctx.household.minors > 0
      )
    ]
  }),
  // [SZ-StG-47] § 47 Abs. 1: married 250'000, others 125'000, "c) für jedes Kind, für das ein
  // Kinderabzug gemäss § 35 Abs. 1 gemacht werden kann: 30 000 Franken"
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
