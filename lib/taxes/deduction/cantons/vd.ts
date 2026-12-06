/**
 * VD (23) deductions. Sources: LI VD, Tableau des principales déductions 2026, KB VD
 * https://www.estv2.admin.ch/stp/kb/vd-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childCount,
  fullSteps,
  insuranceRule,
  lawAmount,
  previousAmount,
  reineinkommen,
  startedSteps,
  tableValue
} from '../rules';

/**
 * [VD-LI-37] Art. 37 al. 1 let. g LI: insurance premiums up to (5'000) francs for single persons,
 * (9'900) for married persons, "augmentée de 1'300 francs pour chaque enfant" (KKPrivVers*).
 * Savings interest (Sparzinsen*) can not be entered separately (not applied, as ESTV).
 */
const insurance = insuranceRule(
  (ctx) =>
    tableValue(ctx, ctx.household.married ? 'KKPrivVersVerheiratet_EK' : 'KKPrivVersLedig_EK') +
    ctx.household.children * tableValue(ctx, 'KKPrivVersProKind_EK')
);

/**
 * [Estimate, DOCUMENT ONLY] rent if no rent is entered (no legal basis): 25 % of the net salaries,
 * the repository's best fit of the ESTV gross income set 2026 (ESTV's own model is unknown, the
 * residuals show it is not reproduced exactly). Resolved by the input rentExpenses (VD: net rent
 * or rental value; ZG: net rent excl. ancillary costs) and housing (ZG owners).
 */
export const estvAssumedRentShare = 0.25;

export const rentExpenses = (ctx: Parameters<DeductionRule['apply']>[0]) =>
  ctx.input.deductions?.rentExpenses ??
  ctx.input.ownHome?.rentalValue ??
  estvAssumedRentShare * ctx.household.netIncome;

/** Marker of the rent deductions: the rent (or the imputed rental value) was entered or estimated */
export const rentSource = (ctx: Parameters<DeductionRule['apply']>[0]) =>
  ctx.input.deductions?.rentExpenses === undefined && ctx.input.ownHome === undefined
    ? ('estimate' as const)
    : ('input' as const);

/**
 * [VD-LI-39] Art. 39 LI: "La valeur locative ou le loyer net ... qui excède 20% de son revenu
 * net, peut être déduit jusqu'à concurrence de (6'800) francs au maximum"; the rent can not exceed
 * (11'100) francs for single persons, (13'700) for married persons and single parents (art. 43
 * al. 2 let. c), "augmentés de (3'700) francs pour chaque enfant" (AbzMiete*_EK, MaxAbzMiete_EK).
 * An owner (ownHome) deducts with the imputed rental value (the "valeur locative" of the law;
 * the ESTV calculator only uses its rent field, enter the rental value there to compare).
 * Joint children of cohabiting parents (jointChildren.ts): no supplement per child. The law
 * gives it "pour chaque enfant mineur, en apprentissage ou aux études, dont le contribuable
 * assume l'entretien complet" (art. 39 al. 2; instructions 2025, code 660: "par enfant dont
 * l'entretien complet est assuré par la personne contribuable"), and the regulation that shares
 * the part of the quotient between the parents extends the sharing to the insurance deduction,
 * the deduction of art. 42 and the one of art. 42a only (RIFam art. 1 let. c, art. 12): a parent
 * who shares the maintenance does not bear it completely, the ceiling is the one of a single
 * person for both
 */
/** The children are joint children the taxpayer has a part of (not all of) */
const sharesChildren = (ctx: Parameters<DeductionRule['apply']>[0]) => (ctx.childShare ?? 1) < 1;

const rent: DeductionRule = {
  id: 'AbzMiete_EK',
  name: 'Déduction pour frais de logement',
  ownChildShare: true,
  apply: (ctx) => {
    const h = ctx.household;
    const maximumRent =
      tableValue(
        ctx,
        h.married || h.singleParent ? 'AbzMietePauschalVerheiratet_EK' : 'AbzMietePauschalLedig_EK'
      ) +
      (sharesChildren(ctx) ? 0 : h.children) * tableValue(ctx, 'AbzMietePauschalKind_EK');
    const excess = Math.min(rentExpenses(ctx), maximumRent) - 0.2 * reineinkommen(ctx);
    // no rounding of the deduction itself: an instruction to round it to the franc (ESTV) was
    // NOT FOUND (law audit 2026); the taxable income is rounded by the tarif
    return {
      amount: Math.min(Math.max(0, excess), tableValue(ctx, 'MaxAbzMiete_EK')),
      source: rentSource(ctx)
    };
  }
};

/**
 * [VD-LI-42] Art. 42 LI: "Une déduction supplémentaire de (17'000) francs est accordée au
 * contribuable dont le revenu net, diminué des éventuelles déductions prévues aux articles 37,
 * alinéa 1, lettre k, 39 et 40, n'excède pas (17'099) francs. ... augmentées de (5'700) francs
 * pour les époux ..., de (3'200) francs pour le contribuable désigné à l'article 43, alinéa 2,
 * lettre c, ainsi que de (3'500) francs pour chaque enfant à charge ... La déduction est réduite de
 * 100 francs pour chaque tranche de revenu de 200 francs dépassant les limites". Law applied: the
 * income after the rent deduction of art. 39, the single parent amount only for single persons
 * living alone with children (ESTV: income before the rent deduction, also cohabiting persons).
 * Amounts: ESTV items SozBeschEK*_EK (SozBeschEKAlleinerzMitK_EK: single parent with one child).
 * Joint children: the amount per child by the share of the children, inside the limit and the
 * reduction (RIFam art. 12: "la déduction pour contribuable modeste concernant l'enfant (art. 42,
 * al. 2 LI)" is shared like the part of the quotient)
 */
const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Déduction pour contribuable modeste',
  ownChildShare: true,
  apply: (ctx) => {
    const h = ctx.household;
    const single = tableValue(ctx, 'SozBeschEKledig_EK');
    const perChild = tableValue(ctx, 'SozBeschEKKind_EK');
    const amount =
      single +
      (h.married ? tableValue(ctx, 'SozBeschEKverheiratet_EK') - single : 0) +
      (h.singleParent ? tableValue(ctx, 'SozBeschEKAlleinerzMitK_EK') - single - perChild : 0) +
      childCount(ctx) * perChild;
    const steps = startedSteps(reineinkommen(ctx), amount + 99, 200);
    return { amount: Math.max(0, amount - 100 * steps) };
  }
};

/**
 * [VD-LI-42a] Art. 42a LI: "Une déduction supplémentaire est accordée aux époux vivant en ménage
 * commun et aux contribuables visés à l'article 43, alinéa 2, lettre c": (1'300) for married
 * couples, (2'800) for single parents, 1'000 per child, for net incomes up to (126'400); "Pour
 * chaque tranche de revenu net de (2'100) francs dépassant ... et jusqu'à (164'200) francs le
 * montant total de la déduction diminue de 100 francs. Au delà ..., la diminution est de 100
 * francs pour chaque tranche de revenu net de 1'000 francs."
 * Instructions 2025, code 725 (worked table and example 3)
 * https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2025.pdf#page=50
 * - the 1'000 per child is granted for each child for which the taxpayer has the 0.5 quotient
 *   share, also without an independent household alone (example 3: CHF 2'000 for two children of
 *   a cohabiting parent); the adult supplement (1'300 / 2'800) only for married couples and
 *   persons of art. 43 al. 2 let. c (not for cohabiting persons). [Assumption, DOCUMENT ONLY] the
 *   taxpayer has the full 0.5 share of every entered child (the allocation between cohabiting
 *   parents is not an input)
 * - reduction per completed tranche (2025: none from 126'300 to 128'399, first CHF 100 at
 *   128'400; none from 164'100 to 165'099)
 * Net income (code 650): before the deductions of art. 39 and 42 (KEEP, unlike art. 42).
 * Tranche width: 2'000 in 2022 (instructions 2022
 * https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2022.pdf),
 * 2'100 from 2023 (2025 instructions, 2026 law; 2023 / 2024: (threshold 2 - threshold 1) / 18
 * tranches of the ESTV thresholds = 2'100, an official text for these years was not verified)
 */
const familyStep: Record<number, number> = { 2022: 2000, 2023: 2100 };

const family: DeductionRule = {
  id: 'SozFamAbzug_EK',
  name: 'Déduction pour couples mariés et familles monoparentales',
  // joint children: the 1'000 per child by the share of the quotient, before the reduction
  // (RIFam art. 12: "la déduction supplémentaire pour enfant (art. 42a, al. 2 LI)")
  ownChildShare: true,
  apply: (ctx) => {
    const h = ctx.household;
    const children = childCount(ctx);
    if (!h.married && !h.singleParent && !(h.cohabiting && children > 0)) return undefined;
    const amount =
      (h.married ? tableValue(ctx, 'SozVerheiratet_EK') : 0) +
      (h.singleParent ? tableValue(ctx, 'SozKindAlleinerzieher_EK') : 0) +
      children * tableValue(ctx, 'SozminderjKinder_EK');
    const income = reineinkommen(ctx) + previousAmount(ctx, 'AbzMiete_EK');
    const limit1 = tableValue(ctx, 'SozFamAbzugSchwellwertAus1_EK');
    const limit2 = tableValue(ctx, 'SozFamAbzugSchwellwertAus2_EK');
    const reduction =
      100 * fullSteps(Math.min(income, limit2), limit1, lawAmount(familyStep, ctx.year)) +
      100 * fullSteps(income, limit2, 1000);
    return { amount: Math.max(0, amount - reduction) };
  }
};

export const vd: CantonDeductionRules = {
  // professional expenses 3 %, min. 2'000, max. 4'000 (Tableau des principales déductions 2026);
  // [VD-LI-37] art. 37 al. 2: second earner 1'700. No child deduction (quotient familial, art. 43)
  income: cantonIncomeRules({ insurance, social: [rent, lowIncome, family] }),
  // no social deductions on the fortune
  fortune: []
};
