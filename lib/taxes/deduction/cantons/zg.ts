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
  ownChildcareRule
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
  apply: (ctx) =>
    isOwner(ctx.input)
      ? undefined
      : {
          amount: byFormat(ctx, 'MaxAbzMiete_EK', Math.floor(0.3 * rentExpenses(ctx) + 1e-9)),
          source: rentSource(ctx)
        }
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
      ownChildcareRule(15),
      rent
    ]
  }),
  // [ZG-StG-44] § 44 Abs. 1: married (408'000), others (204'000), per minor child (102'000)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
