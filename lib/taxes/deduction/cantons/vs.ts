/**
 * VS (24) deductions. Sources: LF VS, Déductions forfaitaires 2026, KB VS
 * https://www.estv2.admin.ch/stp/kb/vs-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  fortuneRules,
  lawAmount,
  ownChildcareRule,
  previousAmount,
  reineinkommen,
  startedSteps,
  tableValue
} from '../rules';
import { getAhvReferenceAge } from '../../socialSecurity';

/**
 * [VS-LF-32-3] Art. 32 al. 3 let. b / c LF: single persons without children "une déduction sur le
 * revenu net imposable de (21'250) francs ... se réduit de (2'125) francs par tranches de (1'580)
 * francs ... La déduction tombe dès que le revenu net imposable dépasse (35'470) francs; c) ...
 * pas accordées aux personnes vivant en union libre". Indexed amounts (base / decrement / tranche
 * width / final threshold, versioned together) of the SCC annual schedules "Déductions
 * forfaitaires" https://www.vs.ch/web/scc/formulaires-declaration-d-impots-personnes-physiques
 * (law audit 2026), not in the ESTV data
 */
const lowIncomeAmounts: Record<number, number[]> = {
  2022: [20000, 2000, 1500, 33500],
  2023: [20750, 2075, 1550, 34700],
  2024: [21100, 2110, 1570, 35230],
  2025: [21250, 2125, 1580, 35470],
  2027: [21500, 2150, 1600, 35900]
};

const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Déduction pour personnes seules',
  apply: (ctx) => {
    const h = ctx.household;
    if (!h.single || h.children > 0) return undefined;
    const [amount, reduction, step, limit] = lawAmount(lowIncomeAmounts, ctx.year);
    const income = reineinkommen(ctx);
    if (income > limit) return undefined;
    return { amount: Math.max(0, amount - reduction * startedSteps(income, amount, step)) };
  }
};

/**
 * [VS-LF-32-3d] Art. 32 al. 3 let. d LF (in force since 2026, RO/AGS 2024-152): "pour les rentiers
 * AVS vivant seuls qui n'ont pas droit à la déduction prévue à la lettre a et dont la fortune nette
 * imposable est inférieure à 100'000 francs, il sera déduit du revenu net imposable 3'000 francs
 * jusqu'à concurrence d'un revenu net imposable de 30'000 francs, 2'000 francs jusqu'à concurrence
 * d'un revenu net imposable de 40'000 francs et 1'000 francs jusqu'à concurrence d'un revenu net
 * imposable de 50'000 francs. Le revenu net imposable au sens de cette disposition est le revenu
 * après prise en compte de la déduction prévue à la lettre b." Indexed amounts of the SCC
 * "Déductions forfaitaires" 2026 / 2027 ([income limit, deduction] per step). Not in the ESTV data.
 * Law applied: a single person without children (no family rebate, not cohabiting) who has reached
 * the AHV reference age at the end of the year counts as an AVS pensioner (an early AVS pension is
 * not an input); the taxable fortune of the canton is the "fortune nette imposable".
 */
const pensionerAmounts: Record<number, [number, number][]> = {
  2010: [],
  2026: [
    [30000, 3000],
    [40000, 2000],
    [50000, 1000]
  ],
  2027: [
    [30440, 3040],
    [40590, 2020],
    [50730, 1010]
  ]
};

export const vsPensionerRule: DeductionRule = {
  id: 'SozRentnerAHV_EK',
  name: 'Déduction rentiers AVS vivant seuls',
  apply: (ctx) => {
    const h = ctx.household;
    const person = ctx.input.persons[0];
    if (!h.single || h.children > 0 || !person) return undefined;
    if (person.age < getAhvReferenceAge(person, ctx.year)) return undefined;
    if (ctx.taxableFortune >= 100000) return undefined;
    const income = reineinkommen(ctx) - previousAmount(ctx, lowIncome.id);
    const step = lawAmount(pensionerAmounts, ctx.year).find(([limit]) => income <= limit);
    return step ? { amount: step[1] } : undefined;
  }
};

export const vs: CantonDeductionRules = {
  // professional expenses 3 %, min. 2'000, max. 4'000; [VS-LF-29] art. 29 al. 1 let. g:
  // insurance 7'600 / 3'800, + 1'130 per child; al. 2: second earner up to 7'000 of the lower
  // earned income
  income: cantonIncomeRules({
    social: [
      // [VS-LF-29] art. 29 al. 1 let. l: own childcare (3'130, indexed) per child under 14, not
      // cumulative with the third-party childcare costs (a general deduction)
      ownChildcareRule(14),
      lowIncome,
      vsPensionerRule,
      // [VS-LF-31] art. 31 al. 1 let. b (amounts of the Déductions forfaitaires 2026): "jusqu'à 6
      // ans 7'860 · 6 ans jusqu'à 16 ans 8'940 · dès 16 ans 11'930 · déduction suppl. dès 3
      // enfants 1'240". SCC guide (child deduction, status at the end of the year): "De 6 ans à
      // 16 ans", "Dès l'âge de 16 ans" https://www.vs.ch/documents/d/scc/guide-2025_f_final#page=33
      // Law applied: under 6, 6 to 15, from 16 at the end of the year (ESTV: up to 6, 7 to 16,
      // from 17). Income and fortune conditions of supported adult children (SCC directive 7.09)
      // are not modelled.
      childRule((age) =>
        age < 6
          ? 'SozKinderAlterUnter7_EK'
          : age < 16
            ? 'SozKinderAlterZwischen7und16_EK'
            : age < 18
              ? 'SozKinderAltervon17Jahren_EK'
              : 'SozvolljKinder_EK'
      ),
      {
        id: 'SozZusKinderabzugAbAnzahl3_EK',
        apply: (ctx) => ({
          amount:
            Math.max(0, ctx.household.children - 2) *
            tableValue(ctx, 'SozZusKinderabzugAbAnzahl3_EK')
        })
      }
    ]
  }),
  // [VS-LF-59] art. 59 LF: "Célibataires, veufs ou divorcés sans enfants 45'000 · Couples,
  // veufs/veuves/divorcés avec enfants 90'000"; al. 1 let. abis (from 2025): for persons living in
  // a consensual union with children the global amount of 90'000 "est partagée par moitié entre
  // elles" https://lex.vs.ch/api/fr/versions/3446/pdf_file. Law applied: 45'000 for a cohabiting
  // parent from 2025 (ESTV: 90'000)
  fortune: fortuneRules({
    singleParent: 'withChildren',
    children: 'all',
    parentAmount: (ctx, amount) =>
      ctx.household.cohabiting && ctx.year >= 2025 ? amount / 2 : amount
  })
};
