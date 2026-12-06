import { calculateCompareMap, CompareMapResult } from './compareMap';
import { getFortuneTaxYieldLimit } from './cantonRules';
import { loadTaxDeductionTables } from './deduction/provider';
import {
  firstBuyerInterest,
  firstBuyerOccupancyYears,
  homeReformYear,
  reformHome
} from './homeReform';
import { loadLocations } from './location';
import { markFirstBuyerInterest } from './ownHome';
import {
  buildHousehold,
  Household,
  normalizeTaxMapInput,
  summarizePersons,
  TaxMapInput,
  TaxMapPersonSummary,
  TaxMapSpec,
  toTaxInput
} from './taxMap';
import { TaxResult } from './typesClient';
import { resolveYearMunicipality, taxesOf, weightedTaxes, YearTaxes } from './yearMap';
import { calculateTaxesBatch, TaxInputError } from '.';

/**
 * The map of the abolition of the imputed rental value (/eigenmietwert): what a household that
 * lives in its own home pays in taxes under the new rules of 2029 (scenario a) and under today's
 * rules (scenario b), in every municipality. The page shows a − b in the compare mode
 * (lib/steuerkarte/compare.ts): below 0 the household pays less after the reform.
 *
 * - The household is the one of the income map (the same inputs and engine household,
 *   buildHousehold) with its own home (`more.home`, required).
 * - Both scenarios are calculated with the law, the tariffs and the multipliers of the same tax
 *   year, the latest complete one: the tariffs of 2029 do not exist yet. Only the rules of the
 *   home differ (homeReform.ts): after the reform no imputed rental value, no maintenance
 *   deduction, no debt interest but the amount of first-time buyers (`firstBuyer`: the year the
 *   home could be lived in, taken at the first tax year of the new rules, 2029). The wealth tax keeps the
 *   tax value and the mortgage.
 * - Whatever the law of a canton derives from the income follows by itself (deductions that
 *   depend on the net income, caps of the tax burden, the wealth tax brake of BE art. 66 with
 *   the yield of the home and, as Bern proposes, without the first-time buyer deduction, the VD rent deduction on the imputed rental value): the canton's law
 *   of today on the income of the new rules. How the cantons adapt these rules is not known.
 * - Not modelled: let property (its share of the debt interest stays deductible), second homes
 *   and the cantonal property tax on them, the cantonal deductions that may stay (energy saving
 *   and environment until 2050 at the latest, monument preservation, demolition).
 * - Cost: two batches (one if the home changes nothing: no imputed rental value, no interest and
 *   no maintenance).
 */

/** The request: the inputs of the income map with an own home, and the first home */
export interface ReformMapInput extends TaxMapInput {
  /**
   * First-time buyer: the calendar year in which the household could first live in its first
   * home (2019 to 2028 have a deduction left in 2029). Not given: no first-time buyer deduction
   */
  firstBuyer?: number;
}

/** Debt interest of the home: entered, and what the first-time buyer rule lets deduct of it */
export interface ReformMapInterest {
  /** As entered */
  entered: number;
  /** The maximum of the first-time buyer in the tax year of the reform (0: none) */
  limit: number;
  /** Deducted after the reform: the entered interest up to the maximum */
  deducted: number;
}

/** Taxes after the reform (a) and today (b) in every municipality */
export interface ReformMapResult extends CompareMapResult {
  /** The tax year the new rules are taken at (the first-time buyer amount of that year) */
  reformYear: number;
  /** Year the first home could be lived in (null: no first-time buyer) */
  firstBuyer: number | null;
  interest: ReformMapInterest;
  income: number;
  relationship: 's' | 'm';
  children: number;
  adjusted: number;
  /** The persons of the household (the assumptions "Mehr Angaben" names) */
  persons: TaxMapPersonSummary[];
}

const fail = (message: string): never => {
  throw new TaxInputError(message);
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validates a request: the household by the rules of the income map (shape and types first,
 * nothing is converted), an own home, and the year of occupancy of the first home. Every invalid input is
 * a TaxInputError (HTTP 400).
 */
export const normalizeReformMapInput = (input: unknown) => {
  if (!isPlainObject(input)) fail('Invalid request body');
  const { firstBuyer: rawFirstBuyer, ...household } = input as Record<string, unknown>;
  const spec = normalizeTaxMapInput(household);
  const home = spec.more.home ?? fail('Missing more.home (the map compares an own home)');
  let firstBuyer: number | null = null;
  if (rawFirstBuyer !== undefined && rawFirstBuyer !== null) {
    const [first, last] = firstBuyerOccupancyYears();
    if (
      typeof rawFirstBuyer !== 'number' ||
      !Number.isInteger(rawFirstBuyer) ||
      rawFirstBuyer < first ||
      rawFirstBuyer > last
    ) {
      fail(`Invalid firstBuyer (a year from ${first} to ${last})`);
    }
    firstBuyer = rawFirstBuyer as number;
  }
  return { ...spec, more: { ...spec.more, home }, firstBuyer };
};

/** The validated input of a request */
export type ReformMapSpec = ReturnType<typeof normalizeReformMapInput>;

/** The debt interest of the request under the new rules */
export const reformInterestOf = (
  spec: Pick<ReformMapSpec, 'more' | 'relationship' | 'firstBuyer'>
): ReformMapInterest => {
  const entered = spec.more.home.interest ?? 0;
  const limit =
    spec.firstBuyer === null
      ? 0
      : firstBuyerInterest(Number.MAX_SAFE_INTEGER, spec.relationship, spec.firstBuyer);
  return { entered, limit, deducted: Math.min(entered, limit) };
};

/**
 * The household under today's rules and under the new ones, as engine households (without a
 * municipality). Requires the federal deduction table of the year.
 */
export const reformHouseholds = (
  spec: Omit<TaxMapSpec, 'bfs' | 'adjusted'> & Pick<ReformMapSpec, 'more' | 'firstBuyer'>
): { today: Household; after: Household } => {
  const { year, income, relationship, children, more } = spec;
  const household = { year, income, relationship, children };
  const after = buildHousehold({
    ...household,
    more: { ...more, home: reformHome(more.home, relationship, spec.firstBuyer) }
  });
  // what is left of the debt interest is the first-time buyer deduction: no cost of a wealth
  // yield in Bern ([BE-StG-66-REFORM], a proposal)
  if (after.input.ownHome && after.input.deductions?.debtInterest) {
    markFirstBuyerInterest(after.input.ownHome);
  }
  return { today: buildHousehold({ ...household, more }), after };
};

/**
 * Calculates the taxes of the household in every municipality of the year under both sets of
 * rules: two batches (calculateCompareMap: one if both households are the same).
 */
export const calculateReformMap = async (rawInput: unknown): Promise<ReformMapResult> => {
  const spec = normalizeReformMapInput(rawInput);
  const { year, bfs } = spec;
  // the pension fund and pillar 3a limits of the household read the federal deduction table
  await loadTaxDeductionTables(0, year);
  const households = reformHouseholds(spec);
  // the residence: a municipality of the year, or the one that continues an earlier number. A
  // number the year does not know is no residence (`home: null`), not an error: the taxes do not
  // depend on it, and the page learns from the answer what became of a stored number (as the
  // year comparison: the store of both is the income store as a variant)
  const home = bfs === null ? null : ((await resolveYearMunicipality(bfs, year)) ?? null);
  const compared = await calculateCompareMap(
    year,
    home,
    { a: [households.after.input], b: [households.today.input] },
    fail
  );
  return {
    ...compared,
    reformYear: homeReformYear,
    firstBuyer: spec.firstBuyer,
    interest: reformInterestOf(spec),
    income: spec.income,
    relationship: spec.relationship,
    children: spec.children,
    adjusted: spec.adjusted,
    persons: summarizePersons(households.today)
  };
};

/* ───────────────────────────── one municipality: the rows that change ───────────────────────────── */

/** An amount under today's rules and under the new ones */
export interface ReformSide {
  today: number;
  after: number;
}

/** A row of the taxable income that the reform changes, for the canton and for the federal tax */
export interface ReformMapRow {
  /**
   * - rentalValue: the imputed rental value (income)
   * - maintenance: the maintenance deduction (`flat`: the flat rate of the jurisdiction applied
   *   today, not the entered costs)
   * - interest: the debt interest deducted
   * - other: every other deduction in total, where it changes with the income (deductions that
   *   depend on the net income)
   */
  key: 'rentalValue' | 'maintenance' | 'interest' | 'other';
  canton: ReformSide;
  bund: ReformSide;
  flat?: { canton: boolean; bund: boolean };
}

export interface ReformMapDetailResult {
  year: number;
  reformYear: number;
  bfs: number;
  /** The taxes by recipient (the values of the map) */
  taxes: { today: YearTaxes; after: YearTaxes };
  /** The rows that change, in the order of the calculation; rows without a change are left out */
  rows: ReformMapRow[];
  taxable: { canton: ReformSide; bund: ReformSide; wealth: ReformSide };
  /**
   * Wealth taxes of canton, municipality and church in total. The reform leaves tax value and
   * debts as they are; the amount moves where a canton limits the wealth tax by the wealth yield
   * (Bern, art. 66), see `wealthBrake`
   */
  wealthTax: ReformSide;
  /**
   * The canton limits the wealth taxes by the wealth yield (Bern): 'applied' where the yield is
   * known (the home is the only wealth: the limit is calculated on both sides), 'unknown' where
   * the household has other wealth or debts (their yield is not an input: the limit is not
   * calculated on either side, the wealth tax shown is the one without it). Absent elsewhere.
   */
  wealthBrake?: 'applied' | 'unknown';
  interest: ReformMapInterest;
}

const MAINTENANCE = 'Custom_MaintenanceCostsRealEstate_EK';
const INTEREST = 'Custom_DeptInterest_EK';

type Jurisdiction = 'canton' | 'bund';

const amountOf = (item: { amountCanton: number; amountBund: number }, of: Jurisdiction) =>
  of === 'canton' ? item.amountCanton : item.amountBund;

/** The amounts of a calculation the reform acts on, for one jurisdiction */
const rowsOf = (result: TaxResult, of: Jurisdiction) => {
  const items = result.details.deductionsIncome;
  const deducted = (id: string) =>
    items.filter((item) => item.id === id).reduce((total, item) => total + amountOf(item, of), 0);
  const maintenance = deducted(MAINTENANCE);
  const interest = deducted(INTEREST);
  const all = items.reduce((total, item) => total + amountOf(item, of), 0);
  const flatSource = items.find((item) => item.id === MAINTENANCE);
  return {
    rentalValue:
      (of === 'canton' ? result.details.rentalValueCanton : result.details.rentalValueBund) ?? 0,
    maintenance,
    interest,
    other: all - maintenance - interest,
    flat: (of === 'canton' ? flatSource?.source : flatSource?.sourceBund) === 'flat'
  };
};

/**
 * One municipality under both sets of rules: the taxes by recipient and the rows of the taxable
 * income that change. Cost: two calculations.
 */
export const calculateReformMapDetail = async (
  rawInput: unknown
): Promise<ReformMapDetailResult> => {
  if (!isPlainObject(rawInput)) fail('Invalid request body');
  const body = rawInput as Record<string, unknown>;
  const bfs = body.bfs;
  if (typeof bfs !== 'number' || !Number.isInteger(bfs) || bfs <= 0) fail('Invalid municipality');
  const spec = normalizeReformMapInput({ ...body, bfs: undefined });
  const { year } = spec;
  const [locations] = await Promise.all([loadLocations(year), loadTaxDeductionTables(0, year)]);
  const target =
    locations.byBfsId.get((await resolveYearMunicipality(bfs as number, year)) ?? -1) ??
    fail(`Municipality ${bfs} does not exist in ${year}`);
  const households = reformHouseholds(spec);
  const [today, after] = await calculateTaxesBatch([
    toTaxInput(households.today, target),
    toTaxInput(households.after, target)
  ]);

  const sides = {
    canton: { today: rowsOf(today, 'canton'), after: rowsOf(after, 'canton') },
    bund: { today: rowsOf(today, 'bund'), after: rowsOf(after, 'bund') }
  };
  const side = (of: Jurisdiction, key: ReformMapRow['key']): ReformSide => ({
    today: Math.round(sides[of].today[key]),
    after: Math.round(sides[of].after[key])
  });
  const rows = (['rentalValue', 'maintenance', 'interest', 'other'] as const)
    .map((key): ReformMapRow => {
      const row: ReformMapRow = { key, canton: side('canton', key), bund: side('bund', key) };
      if (key === 'maintenance') {
        row.flat = { canton: sides.canton.today.flat, bund: sides.bund.today.flat };
      }
      return row;
    })
    .filter((row) => row.canton.today !== row.canton.after || row.bund.today !== row.bund.after);
  const wealthTax = (result: TaxResult) =>
    result.taxesFortuneCanton + result.taxesFortuneCity + result.taxesFortuneChurch;
  const amounts = (of: (result: TaxResult) => number): ReformSide => ({
    today: Math.round(of(today)),
    after: Math.round(of(after))
  });

  return {
    year,
    reformYear: homeReformYear,
    bfs: target.BfsID,
    taxes: {
      today: weightedTaxes([{ share: 1, ...taxesOf(today) }]),
      after: weightedTaxes([{ share: 1, ...taxesOf(after) }])
    },
    rows,
    taxable: {
      canton: amounts((result) => result.details.taxableIncomeCanton),
      bund: amounts((result) => result.details.taxableIncomeBund),
      wealth: amounts((result) => result.details.taxableFortuneCanton)
    },
    wealthTax: amounts(wealthTax),
    ...(getFortuneTaxYieldLimit(target.CantonID)
      ? {
          wealthBrake:
            households.today.input.fortune === 0 ? ('applied' as const) : ('unknown' as const)
        }
      : {}),
    interest: reformInterestOf(spec)
  };
};
