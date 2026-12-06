/**
 * ZG (25) deductions. Sources: StG ZG (BGS 632.1, amounts indexed by § 45, Steuerverwaltung Zug
 * 2026), Wegleitung 2025, KB ZG https://www.estv2.admin.ch/stp/kb/zg-de.pdf (Stand Februar 2026);
 * verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules, childcareCostsRuleWith } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  byFormat,
  childRule,
  fixedRule,
  fortuneRules,
  ownChildcareRule,
  previousAmount,
  reineinkommen,
  tableValue
} from '../rules';
import { isOwner } from '../../ownHome';
import { byYear } from '../../cantonRules';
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
 * [ZG-StG-33-5] Income limit of the rent share a) and (until 2011) of the childcare deductions:
 * the law states 70'000, indexed (§ 45). 2010-2011: 76'000 (ESTV Steuermäppchen 2010, ZG
 * Kinderbetreuungskosten "Reineinkommen ... 76 000 Fr."
 * https://www.estv.admin.ch/dam/de/sd-web/jBr-2beBDsih/steuermaeppchen-2010-teil1-de.pdf#page=10;
 * Bericht und Antrag 2012: "(teuerungsbereinigten) Reineinkommen bis Fr. 76'000.–"
 * https://cdn.zg.ch/dam/jcr%3Ad12d0460-5d8b-43d4-8cac-66da7ff59f68/2012_Bericht-und-Antrag.pdf#page=12;
 * ESTV calculator 2010: share up to 75'981, not from 76'067). 2012-2020: 76'400 (ESTV calculator,
 * Baar, single: share up to 76'326 / 76'388 (2020), not from 76'412 / 76'475; the maximum of the
 * share rose from 7'800 to 7'900 by the same indexation; Formular SV 2019 p. 4 and Wegleitung
 * 2020 p. 43, code 407: "bei einem Reineinkommen bis zu CHF 76 400").
 */
const indexedIncomeLimit = (year: number) => (year <= 2011 ? 76000 : 76400);

/**
 * [ZG-StG-33-5] Indexed income limits of the lump sums b) (law: 180'000 / 90'000): [with a
 * personal deduction Ziff. 1 lit. a (4'000), others (2'000)]. 2012: 180'000 / 90'000 (ESTV
 * calculator); 2013-2019: 180'400 / 90'200 (Formular SV 2019 p. 4
 * https://cdn.zg.ch/dam/jcr%3A552180f6-5015-4a7e-b746-ae61a9aaf2d8/Formular_SV_19.pdf#page=4 ,
 * ESTV calculator 2013-2019); 2020: 181'000 / 90'500 (Wegleitung 2020 p. 43, code 407
 * https://cdn.zg.ch/dam/jcr%3A4dada578-598f-4c04-aef7-24c8619224e6/Steuererklaerung%20%E2%80%93%20Wegleitung%202020.pdf#page=43 ,
 * ESTV calculator 2020). ESTV, Baar: the lump sum up to exactly the limit, not 1 CHF above it.
 */
const lumpSumLimits: Record<number, [number, number]> = {
  2012: [180000, 90000],
  2013: [180400, 90200],
  2020: [181000, 90500]
};

/**
 * [ZG-StG-33-5] § 33 Abs. 1 Ziff. 5 until 2020 (Steuergesetzrevision accepted on 7.3.2021, "Geltendes
 * Recht" in the Antrag des Regierungsrats of 5.5.2020, Vorlage 3091.2
 * https://kr-geschaefte.zug.ch/dokumente/8727/3091-2-16308_Steuergesetz.pdf): "a) 20 Prozent der
 * Wohnungsmiete (exkl. Nebenkosten), höchstens jedoch (7'900) Franken im Jahr, bei einem
 * Reineinkommen bis zu 70'000 Franken [indexed: indexedIncomeLimit]; b) (4'000) Franken für
 * steuerpflichtige Personen, denen ein persönlicher Abzug nach Ziff. 1 Bst. a zusteht [married
 * persons, persons living with children], bei einem Reineinkommen bis zu 180'000 Franken; (2'000)
 * Franken [the others] ... bis zu 90'000 Franken", the higher of a) and b) (ESTV items
 * MaxAbzMiete_EK, AbzMietePauschal*_EK; the lump sums b) exist from 2012, their amounts unchanged
 * until 2020, their limits indexed: lumpSumLimits); verified with the ESTV gross income sets
 * 2010-2020.
 */
const rentUntil2020: DeductionRule['apply'] = (ctx) => {
  const h = ctx.household;
  // the Reineinkommen before the social deductions of § 33: the own childcare (§ 33 Abs. 2,
  // calculated before) does not reduce it (Wegleitung 2020 p. 43, code 407: "Vom Reineinkommen
  // (Code 299)"; ESTV 2020, Baar, single parent with a child of 8: no rent deduction above 181'000)
  const income = reineinkommen(ctx) + previousAmount(ctx, 'EigenBetr_EK');
  const share =
    income <= indexedIncomeLimit(ctx.year)
      ? byFormat(ctx, 'MaxAbzMiete_EK', Math.floor(0.2 * rentExpenses(ctx) + 1e-9))
      : 0;
  const withPersonalA = h.married || h.unmarriedWithChildren;
  const [familyLimit, otherLimit] = byYear(lumpSumLimits, ctx.year) ?? lumpSumLimits[2012];
  const lumpSum =
    income <= (withPersonalA ? familyLimit : otherLimit)
      ? tableValue(
          ctx,
          withPersonalA ? 'AbzMietePauschalVerheiratet_EK' : 'AbzMietePauschalLedig_EK'
        )
      : 0;
  const amount = Math.max(share, lumpSum);
  return amount > 0 ? { amount, source: rentSource(ctx) } : undefined;
};

/**
 * Childcare until 2011 (§ 33 Abs. 2 old version, ESTV Steuermäppchen 2010, see
 * indexedIncomeLimit): "Abziehbar für jedes Kind unter 16 Jahren für effektiv anfallende
 * Betreuungskosten durch Dritte, höchstens 3 300 Fr., sofern das Reineinkommen ... 76 000 Fr.
 * nicht übersteigt. Für jedes eigenbetreute Kind unter 16 Jahren, sofern das Reineinkommen ...
 * 76 000 Fr. nicht übersteigt, können 3 300 Fr. abgezogen werden. Eine Kumulation der beiden
 * Abzüge ist nicht möglich." From 2012: own care per child under 15 without income limit
 * (§ 33 Abs. 2), third-party costs under 14 (StHG Art. 9 Abs. 2 lit. m).
 */
const childcareAgeUntil2011 = 16;
const isUntil2011AboveLimit = (ctx: Parameters<DeductionRule['apply']>[0]) =>
  ctx.year <= 2011 && reineinkommen(ctx) > indexedIncomeLimit(ctx.year);

const ownChildcareUntil2011 = ownChildcareRule(childcareAgeUntil2011, childcareAgeUntil2011);
const ownChildcareFrom2012 = ownChildcareRule(15);
const ownChildcare: DeductionRule = {
  ...ownChildcareFrom2012,
  apply: (ctx) => {
    if (ctx.year > 2011) return ownChildcareFrom2012.apply(ctx);
    return isUntil2011AboveLimit(ctx) ? undefined : ownChildcareUntil2011.apply(ctx);
  }
};

const childcareCosts = childcareCostsRuleWith(undefined, (ctx) =>
  ctx.year <= 2011 ? childcareAgeUntil2011 : undefined
);
const thirdPartyChildcare: DeductionRule = {
  ...childcareCosts,
  apply: (ctx) => (isUntil2011AboveLimit(ctx) ? undefined : childcareCosts.apply(ctx))
};

export const zg: CantonDeductionRules = {
  // professional expenses 3 %, min. 2'000, max. 4'000 (Wegleitung 2025); [ZG-StG-30] § 30 lit. g:
  // insurance 9'200 / 4'600, + 50 % without contributions to the 2nd pillar / 3a, + 1'600 per
  // child; lit. h: second earner up to (4'600) of the lower earned income
  income: cantonIncomeRules({
    childcare: thirdPartyChildcare,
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
      // (12 200) Franken für die eigene Betreuung" (until 2011: under 16, income limit)
      ownChildcare,
      rent
    ]
  }),
  // [ZG-StG-44] § 44 Abs. 1: married (408'000), others (204'000), per minor child (102'000)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
