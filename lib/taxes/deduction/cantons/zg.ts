/**
 * ZG (25) deductions. Sources: StG ZG (BGS 632.1, amounts indexed by § 45, Steuerverwaltung Zug
 * 2026), Wegleitung 2025, KB ZG https://www.estv2.admin.ch/stp/kb/zg-de.pdf (Stand Februar 2026);
 * verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  byFormat,
  childRule,
  fixedRule,
  fortuneRules,
  ownChildcareRule,
  reineinkommen,
  tableValue
} from '../rules';
import { isOwner } from '../../ownHome';
import { rentExpenses, rentSource } from './vd';

/**
 * [ZG-StG-33-5] § 33 Abs. 1 Ziff. 5 a: "30 Prozent der Wohnungsmiete (exkl. Nebenkosten),
 * höchstens jedoch (10 800) Franken im Jahr" (MaxAbzMiete_EK; KB ZG
 * https://www.estv2.admin.ch/stp/kb/zg-de.pdf): tenants of the primary home only, none for an
 * owner (housing 'owner' or ownHome). The rent is the entered rent, else the [estimate, DOCUMENT ONLY] of 25 %
 * of the net salaries (residuals of 2 CHF in the ESTV set). Percentage truncated to the franc
 * ([convention], see percentFloor)
 */
const rent: DeductionRule = {
  id: 'AbzMiete_EK',
  name: 'Mietzinsabzug',
  apply: (ctx) => {
    if (isOwner(ctx.input)) return undefined;
    if (ctx.year <= 2020) return rentUntil2020(ctx);
    return {
      amount: byFormat(ctx, 'MaxAbzMiete_EK', Math.floor(0.3 * rentExpenses(ctx) + 1e-9)),
      source: rentSource(ctx)
    };
  }
};

/**
 * [ZG-StG-33-5] § 33 Abs. 1 Ziff. 5 until 2020 (Steuergesetzrevision accepted on 7.3.2021, "Geltendes
 * Recht" in the Antrag des Regierungsrats of 5.5.2020, Vorlage 3091.2
 * https://kr-geschaefte.zug.ch/dokumente/8727/3091-2-16308_Steuergesetz.pdf): "a) 20 Prozent der
 * Wohnungsmiete (exkl. Nebenkosten), höchstens jedoch (7'900) Franken im Jahr, bei einem
 * Reineinkommen bis zu 70'000 Franken; b) (4'000) Franken für steuerpflichtige Personen, denen ein
 * persönlicher Abzug nach Ziff. 1 Bst. a zusteht [married persons, persons living with children],
 * bei einem Reineinkommen bis zu 180'000 Franken; (2'000) Franken [the others] ... bis zu 90'000
 * Franken", the higher of a) and b) (ESTV items MaxAbzMiete_EK, AbzMietePauschal*_EK; the lump sums
 * b) exist from 2012). The income limits are applied as in the law (not indexed); verified with the
 * ESTV gross income sets 2010-2020.
 */
const rentUntil2020: DeductionRule['apply'] = (ctx) => {
  const h = ctx.household;
  const income = reineinkommen(ctx);
  const share =
    income <= 70000
      ? byFormat(ctx, 'MaxAbzMiete_EK', Math.floor(0.2 * rentExpenses(ctx) + 1e-9))
      : 0;
  const withPersonalA = h.married || h.unmarriedWithChildren;
  const lumpSum =
    income <= (withPersonalA ? 180000 : 90000)
      ? tableValue(
          ctx,
          withPersonalA ? 'AbzMietePauschalVerheiratet_EK' : 'AbzMietePauschalLedig_EK'
        )
      : 0;
  const amount = Math.max(share, lumpSum);
  return amount > 0 ? { amount, source: rentSource(ctx) } : undefined;
};

/**
 * Own childcare until 2011: only up to a Reineinkommen of 70'000 (the limit of the rent share).
 * Probed with the ESTV calculator 2011 (Baar, single and married, 1 child of 5): EigenBetr_EK
 * (3'300) and the rent share up to a net salary of 80'830, neither from 89'815 (law text of
 * 2010-2011 not found); from 2012 without an income limit
 */
const ownChildcareWithoutLimit = ownChildcareRule(15);
const ownChildcare: DeductionRule = {
  ...ownChildcareWithoutLimit,
  apply: (ctx) =>
    ctx.year < 2012 && reineinkommen(ctx) > 70000
      ? undefined
      : ownChildcareWithoutLimit.apply(ctx)
};

export const zg: CantonDeductionRules = {
  // professional expenses 3 %, min. 2'000, max. 4'000 (Wegleitung 2025); [ZG-StG-30] § 30 lit. g:
  // insurance 9'200 / 4'600, + 50 % without contributions to the 2nd pillar / 3a, + 1'600 per
  // child; lit. h: second earner up to (4'600) of the lower earned income
  income: cantonIncomeRules({
    social: [
      // [ZG-StG-33] § 33 Abs. 1 Ziff. 1: (24'000) for married persons and persons living with
      // children (no "allein": also cohabiting persons), (12'000) for the others
      fixedRule('SozVerheiratet_EK', (ctx) => ctx.household.married),
      fixedRule('SozAlleinerzieher_EK', (ctx) => ctx.household.unmarriedWithChildren),
      fixedRule('SozLedig_EK', (ctx) => !ctx.household.married && ctx.household.children === 0),
      // Ziff. 2: (12 600) per child, "Dieser Abzug erhöht sich ab der Steuerperiode, in der das
      // Kind das 15. Altersjahr vollendet" (24'800 from 15)
      childRule((age) => (age < 15 ? 'SozKinderAlterUnter15_EK' : 'SozKinderAlterUeber14_EK')),
      // § 33 Abs. 2: "Für jedes am Ende der Steuerperiode weniger als 15 Jahre alte Kind ...
      // (12 200) Franken für die eigene Betreuung"
      ownChildcare,
      rent
    ]
  }),
  // [ZG-StG-44] § 44 Abs. 1: married (408'000), others (204'000), per minor child (102'000)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
