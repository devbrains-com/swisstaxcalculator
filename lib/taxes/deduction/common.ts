/**
 * Deduction rules of the federal tax and the rules shared by all cantons (earned income,
 * pillar 3a, childcare costs, entered deductions). The amounts are taken from the ESTV deduction
 * table of the jurisdiction.
 */
import { chf } from '~/lib/utils/money';
import { TaxInputError } from '../helpers';
import { getEmployeeContributions, isPillar3aAgeEligible } from '../socialSecurity';
import { byYear, CANTON } from '../cantonRules';
import { constructionYearOf, rentalValueOf } from '../ownHome';
import { TaxInputPerson } from '../typesClient';
import { taxDeductionsGeneral, taxDeductionsPerson } from './constants';
import {
  DeductionRule,
  DeductionContext,
  byFormat,
  childRule,
  childcareCostsPerChild,
  fixedRule,
  insuranceRule,
  secondEarnerRule,
  tableItem
} from './rules';

/** Persons with a net income (target: person number of the input) */
const earners = (ctx: Parameters<DeductionRule['apply']>[0]) =>
  ctx.gross
    .map((detail, index) => ({ detail, target: `P${index + 1}` }))
    .filter(({ detail }) => detail.netIncome > 0);

/** Other professional expenses (flat rate of the table), at least the entered expenses */
const professionalExpenses: DeductionRule = {
  id: 'HauptErw_EK',
  name: taxDeductionsPerson.otherProfessionalExpenses.label.de,
  apply: (ctx) => {
    if (!tableItem(ctx, 'HauptErw_EK')) return undefined;
    return earners(ctx).map(({ detail, target }) => {
      const flat = byFormat(ctx, 'HauptErw_EK', detail.netIncome);
      const entered = chf(detail.person.deductions?.otherProfessionalExpenses ?? 0);
      return {
        target,
        amount: Math.max(flat, entered),
        source: entered > flat ? ('input' as const) : ('flat' as const)
      };
    });
  }
};

/** Travel expenses up to the maximum of the table */
const travelExpenses: DeductionRule = {
  id: 'Fahrkosten_EK',
  source: 'input',
  apply: (ctx) => {
    if (!tableItem(ctx, 'Fahrkosten_EK')) return undefined;
    return earners(ctx).map(({ detail, target }) => ({
      target,
      amount: byFormat(ctx, 'Fahrkosten_EK', detail.person.deductions?.travelExpenses ?? 0)
    }));
  }
};

/** Professional expenses of a side income (the income can not be entered: flat minimum) */
const sidelineExpenses: DeductionRule = {
  id: 'NebenErw_EK',
  source: 'input',
  apply: (ctx) => {
    if (!tableItem(ctx, 'NebenErw_EK')) return undefined;
    return ctx.gross
      .map((detail, index) => ({ detail, target: `P${index + 1}` }))
      .filter(({ detail }) => (detail.person.deductions?.professionalExpensesSideline ?? 0) > 0)
      .map(({ detail, target }) => ({
        target,
        amount: Math.max(
          byFormat(ctx, 'NebenErw_EK', 0),
          chf(detail.person.deductions?.professionalExpensesSideline ?? 0)
        )
      }));
  }
};

/**
 * Deductible part of a pillar 3a contribution: up to the maximum with a pension fund, without one
 * up to 20 % of the earned income and the higher maximum (see the rule pillar3a). `limit` applies
 * a maximum of the deduction table (S3aMax_*_EK) to an amount.
 */
export const pillar3aDeduction = (
  person: TaxInputPerson,
  year: number,
  amount: number,
  netIncome: number,
  limit: (tableId: string, amount: number) => number
) => {
  const withoutPensionFund = person.pensionFund === false;
  // earned income: gross salary less the AHV/IV/EO and ALV contributions in Rappen (past the
  // reference age: AHV allowance, no ALV), net incomes: the net income
  const contributions = getEmployeeContributions(person, year, true);
  const base =
    person.incomeType === 'gross'
      ? chf(person.income) - contributions.ahvIvEo - contributions.alv
      : netIncome;
  const tableId = withoutPensionFund ? 'S3aMax_ohneVorsorge_EK' : 'S3aMax_mitVorsorge_EK';
  let deduction = limit(tableId, amount);
  if (withoutPensionFund) deduction = Math.min(deduction, chf(base * 0.2));
  return deduction;
};

/**
 * [BSV] pillar 3a (calculated for gross / net incomes only):
 * - only with earned income, until 5 years after the AHV reference age (isPillar3aAgeEligible)
 * - with a pension fund (default, `pensionFund`): S3aMax_mitVorsorge_EK
 * - without: 20 % of the earned income (gross: salary less AHV/IV/EO and ALV contributions,
 *   ESTV circular 18a; net: the net income), max. S3aMax_ohneVorsorge_EK
 * - higher amounts (e.g. catch-up payments) are not supported and rejected
 */
const pillar3a: DeductionRule = {
  id: 'S3a_EK',
  name: taxDeductionsPerson.pillar3a.label.de,
  source: 'input',
  apply: (ctx) =>
    ctx.input.persons.map((person, index) => {
      const amount = chf(person.deductions?.pillar3a ?? 0);
      if (amount > 0 && person.income <= 0) {
        throw new TaxInputError(
          `Pillar 3a contribution of person ${index + 1} without earned income`
        );
      }
      if (amount > 0 && !isPillar3aAgeEligible(person, ctx.year)) {
        throw new TaxInputError(
          `Pillar 3a contribution of person ${index + 1} more than 5 years after the AHV reference age`
        );
      }
      const deduction = pillar3aDeduction(
        person,
        ctx.year,
        amount,
        ctx.gross[index]?.netIncome ?? 0,
        (tableId, value) => byFormat(ctx, tableId, value)
      );
      if (amount > deduction + 1e-9) {
        throw new TaxInputError(
          `${taxDeductionsPerson.pillar3a.label.de} of person ${index + 1} ` +
            `exceeds the maximum of ${deduction} (not supported)`
        );
      }
      return { target: `P${index + 1}`, amount: deduction };
    })
};

/** Entered meal costs of the earners (applied as entered) */
const mealCosts: DeductionRule = {
  id: 'Custom_Meal_EK',
  name: taxDeductionsPerson.mealCosts.label.de,
  source: 'input',
  apply: (ctx) =>
    earners(ctx).map(({ detail, target }) => ({
      target,
      amount: chf(detail.person.deductions?.mealCosts ?? 0)
    }))
};

/** Entered other deductions of the persons */
const otherDeductionsPerson: DeductionRule = {
  id: 'Custom_OtherDeductions_Person_EK',
  name: taxDeductionsPerson.otherDeductions.label.de,
  source: 'input',
  apply: (ctx) =>
    ctx.input.persons.map((person, index) => ({
      target: `P${index + 1}`,
      amount: chf(person.deductions?.otherDeductions ?? 0)
    }))
};

/** Debt interest deductible beyond the investment income [DBG-33-1a] [StHG-9-2a] */
export const debtInterestAllowance = 50000;

/**
 * Cantonal conditions of the flat maintenance rate besides the rates of the ESTV table:
 * - ageAtEnd: the age of the building is taken at the end of the tax period. AR: Merkblatt
 *   "Steuerliche Behandlung des Liegenschaftsunterhaltes" (ab 2024), Art. 25 StV ("Das Alter der
 *   Liegenschaft bestimmt sich nach dem für die Steuerperiode massgebenden Stichtag für die
 *   Vermögenssteuer"). TG: § 9 Abs. 2 StV (RB 640.11, "für Gebäude, die am Ende der
 *   Steuerperiode bis zu zehn Jahre alt sind"; Steuerpraxis StP 34 Nr. 1). SH: § 22 Abs. 1 StV
 *   (SHR 641.111, "bei einem Alter des Gebäudes bis zu 10 Jahren am Ende der Steuerperiode").
 *   All others: at the start of the tax period as the federal Liegenschaftskostenverordnung
 *   art. 5 (AG: 1 January, others not verified)
 * - maxRentalValue (per tax year, see byYear): no flat rate for a property with a gross yield
 *   above the amount, only the actual costs. AR 100'000 (Merkblatt: "höchstens Fr. 100'000", the
 *   imputed rental value counts). SH 90'000 (§ 22 Abs. 2 StV: "deren Bruttomietertrag
 *   Fr. 90'000.00 übersteigt", not indexed). GR, indexed (Art. 35 Abs. 3 StG; Wegleitung
 *   Primärsteuerpflichtige 2022 p. 62: 145'000; 2023 p. 62 and 2024 p. 63: 149'000; 2025 p. 62
 *   and Praxisfestlegung StG 35 "Liegenschaftenunterhalt" of 5.3.2026: 153'000; 2026 not
 *   published, the latest value). TG: none, § 10 Abs. 1 Ziff. 3 StV (50'000) repealed on
 *   28.6.2022, in force 1.7.2022 (ABl. 26/2022): not in force at the end of the tax period 2022.
 *   The own home is the only property of the input: its imputed rental value is the gross yield
 */
const flatMaintenanceConditions: Record<
  number,
  { ageAtEnd?: boolean; maxRentalValue?: Record<number, number> }
> = {
  [CANTON.AR]: { ageAtEnd: true, maxRentalValue: { 2022: 100000 } },
  [CANTON.GR]: { maxRentalValue: { 2022: 145000, 2023: 149000, 2025: 153000 } },
  [CANTON.SH]: { ageAtEnd: true, maxRentalValue: { 2022: 90000 } },
  [CANTON.TG]: { ageAtEnd: true }
};

/** Conditions of the flat maintenance rate of the jurisdiction (the federal tax: none) */
const flatConditionsOf = (ctx: DeductionContext) => {
  const conditions =
    ctx.jurisdiction === 'canton' ? flatMaintenanceConditions[ctx.input.cantonId] : undefined;
  return {
    ageAtEnd: conditions?.ageAtEnd ?? false,
    maxRentalValue: conditions?.maxRentalValue && byYear(conditions.maxRentalValue, ctx.year)
  };
};

/**
 * Item of the flat maintenance rate of the own home by the age of the building: [DBG-32-4]
 * Liegenschaftskostenverordnung (SR 642.116.2) art. 5: 10 % of the imputed rental value if the
 * building is up to 10 years old at the start of the tax period, 20 % if older; the cantons have
 * their own rates (ESTV items ImmoUnterhalt*_EK, e.g. BL 20 / 25 %, SH and GE 15 / 25 %, ZH, AI,
 * SG 20 % for all ages, NE with maxima). VD distinguishes up to and over 20 years (owner-occupied:
 * 20 / 30 %, ESTV Dossier "Besteuerung der Eigenmietwerte", 2026, ch. 6.2.4.2).
 *
 * With the year of completion only, for the tax year Y: up to N years old at the start of Y if
 * Y - built <= N (completed during Y - N: less than N years on 1 January of Y); at the end of Y
 * (AR, TG, SH) if Y - built < N (completed during Y - N: more than N years on 31 December of Y).
 */
const flatMaintenanceItem = (ctx: DeductionContext) => {
  const years = ctx.year - constructionYearOf(ctx.input);
  const upTo = (limit: number) => (flatConditionsOf(ctx).ageAtEnd ? years < limit : years <= limit);
  if (tableItem(ctx, 'ImmoUnterhaltSelbsbewBIS20Jahre_EK')) {
    return upTo(20) ? 'ImmoUnterhaltSelbsbewBIS20Jahre_EK' : 'ImmoUnterhaltSelbsbewUeber20Jahre_EK';
  }
  return upTo(10) ? 'ImmoUnterhaltUnter11Jahre_EK' : 'ImmoUnterhaltUeber10Jahre_EK';
};

/**
 * The flat maintenance rate a jurisdiction applies to the own home of the input, for the display:
 * the percent of the imputed rental value by the age of the building, and the maximum where the
 * table has one (NE). Undefined: no flat rate there (no own home, no table item, or a property
 * above the yield limit of the canton). `table`: the income deduction table of the jurisdiction.
 */
export const flatMaintenanceRate = (
  ctx: Pick<DeductionContext, 'input' | 'year' | 'jurisdiction' | 'table'>
): { percent: number; maximum?: number } | undefined => {
  if (!ctx.input.ownHome) return undefined;
  const context = ctx as DeductionContext;
  const maxRentalValue = flatConditionsOf(context).maxRentalValue;
  const item = tableItem(context, flatMaintenanceItem(context));
  if (!item || !item.percent) return undefined;
  if (maxRentalValue !== undefined && rentalValueOf(ctx.input, ctx.jurisdiction) > maxRentalValue)
    return undefined;
  return item.format.includes('MAXIMUM') && item.maximum > 0
    ? { percent: item.percent, maximum: item.maximum }
    : { percent: item.percent };
};

/**
 * Maintenance costs of real estate. Own home: [DBG-32-4] [StHG-9-3] the taxpayer chooses every
 * year between the actual costs and the flat rate (all cantons, ESTV Dossier ch. 6.2.4): the higher
 * of the entered costs and the flat rate of the jurisdiction (percent of its imputed rental
 * value), if the flat rate is allowed (flatMaintenanceConditions). Without an own home: the
 * entered costs.
 */
const maintenanceCosts: DeductionRule = {
  id: 'Custom_MaintenanceCostsRealEstate_EK',
  name: taxDeductionsGeneral.maintenanceCostsRealEstate.label.de,
  source: 'input',
  apply: (ctx) => {
    const entered = chf(ctx.input.deductions?.maintenanceCostsRealEstate ?? 0);
    if (!ctx.input.ownHome) return { amount: entered };
    const rentalValue = rentalValueOf(ctx.input, ctx.jurisdiction);
    const maxRentalValue = flatConditionsOf(ctx).maxRentalValue;
    const id = flatMaintenanceItem(ctx);
    const flat =
      tableItem(ctx, id) && (maxRentalValue === undefined || rentalValue <= maxRentalValue)
        ? byFormat(ctx, id, rentalValue)
        : 0;
    return flat > entered
      ? { amount: flat, source: 'flat' as const }
      : { amount: entered, source: 'input' as const };
  }
};

/** Entered general deductions (other deductions, debt interest, maintenance of real estate) */
const generalDeductions: DeductionRule[] = [
  {
    id: 'Custom_OtherDeductions_General_EK',
    name: taxDeductionsGeneral.otherDeductions.label.de,
    source: 'input',
    apply: (ctx) => ({ amount: chf(ctx.input.deductions?.otherDeductions ?? 0) })
  },
  {
    id: 'Custom_DeptInterest_EK',
    name: taxDeductionsGeneral.debtInterest.label.de,
    source: 'input',
    // [DBG-33-1a] [StHG-9-2a] private debt interest "im Umfang der nach den Artikeln 20, 20a und 21
    // steuerbaren Vermögenserträge und weiterer 50 000 Franken": the imputed rental value of the
    // jurisdiction is such an income (art. 21 al. 1 let. b DBG). [DOCUMENT ONLY] other investment
    // income is not an input: the limit is lower than the law if there is any
    apply: (ctx) => ({
      amount: chf(
        Math.min(
          ctx.input.deductions?.debtInterest ?? 0,
          debtInterestAllowance + rentalValueOf(ctx.input, ctx.jurisdiction)
        )
      )
    })
  },
  maintenanceCosts
];

/**
 * [DBG-33-3] [StHG-9-2m] third-party childcare costs "für jedes Kind, das das 14. Altersjahr noch
 * nicht vollendet hat", up to the maximum per child (table FremdBetr_EK, or the law amount of
 * maximum(ctx) where the table differs from the law); entered costs only (childcareCostsPerChild)
 */
export const childcareCostsRuleWith = (
  maximum?: (ctx: DeductionContext) => number | undefined,
  maxAge?: (ctx: DeductionContext) => number | undefined
): DeductionRule => ({
  id: 'FremdBetr_EK',
  source: 'input',
  apply: (ctx) => {
    if (!tableItem(ctx, 'FremdBetr_EK')) return undefined;
    const costs = childcareCostsPerChild(ctx, maxAge?.(ctx));
    const max = maximum?.(ctx);
    return costs.map((cost, index) => ({
      target: `K${index + 1}`,
      amount:
        cost > 0
          ? max !== undefined
            ? Math.min(cost, max)
            : byFormat(ctx, 'FremdBetr_EK', cost)
          : 0
    }));
  }
});

export const childcareCostsRule = childcareCostsRuleWith();

/** Deductions of the earned income (before the insurance and the second earner deduction) */
export const earnedIncomeRules: DeductionRule[] = [
  professionalExpenses,
  travelExpenses,
  sidelineExpenses,
  pillar3a,
  mealCosts
];

/** Entered deductions of the persons and the household */
export const enteredDeductionRules: DeductionRule[] = [otherDeductionsPerson, ...generalDeductions];

/**
 * Income deductions of a canton in the usual order: earned income, insurance premiums, entered
 * deductions, childcare costs, second earner deduction (needs the earned income deductions),
 * then the social deductions of the canton
 */
export const cantonIncomeRules = (
  options: {
    insurance?: DeductionRule;
    childcare?: DeductionRule;
    secondEarner?: DeductionRule;
    social?: DeductionRule[];
  } = {}
): DeductionRule[] => [
  ...earnedIncomeRules,
  options.insurance ?? insuranceRule(),
  ...enteredDeductionRules,
  options.childcare ?? childcareCostsRule,
  options.secondEarner ?? secondEarnerRule(),
  ...(options.social ?? [])
];

/**
 * Federal income deductions (DBG): insurance (art. 33 para. 1 let. g, 1bis), second earner
 * (art. 33 para. 2), childcare (art. 33 para. 3), married and child deduction (art. 35)
 */
export const federalIncomeRules: DeductionRule[] = [
  ...earnedIncomeRules,
  insuranceRule(),
  ...enteredDeductionRules,
  childcareCostsRule,
  secondEarnerRule(),
  fixedRule('SozVerheiratet_EK', (ctx) => ctx.household.married),
  childRule(() => 'SozKind_EK')
];
