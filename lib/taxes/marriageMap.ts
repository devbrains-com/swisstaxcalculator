import { calculateCompareMap, CompareMapResult } from './compareMap';
import { loadTaxDeductionTables } from './deduction/provider';
import {
  countMarriageAdjusted,
  marriageMapConfessions,
  MarriageMapConfession,
  marriageMapDefaults,
  marriageMapLimits
} from './marriageMapInput';
import { buildHousehold, getTaxMapDefaultYear, getTaxMapYears, Household } from './taxMap';
import { TaxInputError } from '.';

/**
 * The marriage map: what the same two people pay in taxes as a married couple (scenario a) and
 * as two unmarried partners living together (scenario b), in every municipality. a − b above 0
 * is the marriage penalty (Heiratsstrafe), below 0 the marriage bonus.
 *
 * Both scenarios are today's law of the tax year. Individual taxation (accepted on 8.3.2026, in
 * force on 1.1.2032) will tax every person on its own; the cantons have to adapt their laws until
 * then. Nothing of the law of 2032 is calculated here.
 *
 * The unmarried baseline: two taxpayers with the relationship 'c' (Konkubinat) of the engine, the
 * way the ESTV calculator taxes a cohabiting person, each with
 * - the own salary and the pension fund contribution estimated for it (the same amounts as in
 *   the married household), the own confession, half of the wealth;
 * - the tariff and the deductions of an unmarried person who does not live alone (no deductions
 *   for single households, e.g. BE);
 * - the children with the partner who earns more (partner 1 if both earn the same): this
 *   partner gets the child deductions, the insurance deduction of the children and the tariff of
 *   parents (DBG art. 36 al. 2bis and the cantonal equivalents), the other partner is taxed as a
 *   person without children. This is what the ESTV calculator offers (a child belongs to one
 *   taxpayer). The law gives the parent tariff to the parent with the higher income as well
 *   (ESTV Kreisschreiben Nr. 30, joint custody without maintenance payments) but splits the
 *   child deduction in halves in that case (DBG art. 35 al. 1 let. a; most cantons follow): with
 *   unequal incomes the whole deduction at the higher income is worth somewhat more, so the
 *   taxes of the unmarried couple are slightly too low and the penalty slightly too high. With
 *   equal incomes there is no difference.
 * Married: one taxpayer with both salaries, the whole wealth and all children (relationship 'm').
 *
 * Not modelled: pillar 3a (none in either scenario), maintenance payments, different
 * confessions, the choice of a couple to allocate children or wealth otherwise.
 */

/** The taxes of the married couple (a) and of the two unmarried partners in total (b) */
export interface MarriageMapResult extends CompareMapResult {
  /** Gross salaries of the partners as entered */
  incomes: [number, number];
  children: number;
  wealth: number;
  confession: MarriageMapConfession;
  /** Number of inputs behind "Mehr Angaben" that differ from the simple case */
  adjusted: number;
}

const fail = (message: string): never => {
  throw new TaxInputError(message);
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Integer of a JSON body: a number, not a string, array or object (undefined / null: not given) */
const optionalInteger = (value: unknown, name: string, min: number, max: number) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
    fail(`Invalid ${name}`);
  return value as number;
};

/** The fields of a request: anything else is an error (a typo is not silently ignored) */
const requestKeys: readonly string[] = [
  'year',
  'bfs',
  'income1',
  'income2',
  'children',
  'wealth',
  'confession'
];

/**
 * Validates the user input (shape and types first: nothing is converted) and fills in the
 * defaults. Every invalid input is a TaxInputError (HTTP 400).
 */
export const normalizeMarriageMapInput = (input: unknown) => {
  if (!isPlainObject(input)) fail('Invalid request body');
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (!requestKeys.includes(key)) fail(`Unknown field ${key}`);
  }
  const year = optionalInteger(body.year, 'tax year', 0, 9999) ?? getTaxMapDefaultYear();
  if (!getTaxMapYears().includes(year)) fail(`Tax year ${year} is not supported`);
  const bfs = optionalInteger(body.bfs, 'municipality', 1, 99999) ?? null;
  const income = (value: unknown, name: 'income1' | 'income2') =>
    optionalInteger(value, name, 0, marriageMapLimits.income) ?? marriageMapDefaults[name];
  const confession = body.confession ?? marriageMapDefaults.confession;
  if (
    typeof confession !== 'string' ||
    !marriageMapConfessions.includes(confession as MarriageMapConfession)
  )
    fail('Invalid confession');
  const spec = {
    year,
    bfs,
    incomes: [income(body.income1, 'income1'), income(body.income2, 'income2')] as [number, number],
    children:
      optionalInteger(body.children, 'number of children', 0, marriageMapLimits.children) ??
      marriageMapDefaults.children,
    wealth:
      optionalInteger(body.wealth, 'wealth', 0, marriageMapLimits.wealth) ??
      marriageMapDefaults.wealth,
    confession: confession as MarriageMapConfession
  };
  return { ...spec, adjusted: countMarriageAdjusted(spec) };
};

/** The validated input of a request */
export type MarriageMapSpec = ReturnType<typeof normalizeMarriageMapInput>;

/**
 * The taxpayers of both scenarios as engine inputs (without a municipality): the married couple,
 * and the two unmarried partners. Requires the federal deduction table of the year.
 */
export const marriageTaxpayers = (
  spec: Pick<MarriageMapSpec, 'year' | 'incomes' | 'children' | 'wealth' | 'confession'>
): { married: Household['input']; partners: [Household['input'], Household['input']] } => {
  const { year, incomes, children, wealth, confession } = spec;
  const married = buildHousehold({
    year,
    income: incomes[0] + incomes[1],
    relationship: 'm',
    children,
    more: {
      persons: [{ confession }, { income: incomes[1], confession }],
      ...(wealth > 0 ? { wealth } : {})
    }
  }).input;
  // the children belong to the partner who earns more (the first one if both earn the same)
  const parent = incomes[1] > incomes[0] ? 1 : 0;
  // half of the wealth each; an odd franc goes to the first partner
  const shares = [Math.ceil(wealth / 2), Math.floor(wealth / 2)];
  const partner = (index: number): Household['input'] => ({
    ...buildHousehold({
      year,
      income: incomes[index],
      relationship: 's',
      children: index === parent ? children : 0,
      more: { persons: [{ confession }], ...(shares[index] > 0 ? { wealth: shares[index] } : {}) }
    }).input,
    // unmarried and not living alone
    relationship: 'c'
  });
  return { married, partners: [partner(0), partner(1)] };
};

/**
 * Calculates the taxes of the couple, married and unmarried, in every municipality of the year:
 * three batches (two if both partners are taxed alike).
 */
export const calculateMarriageMap = async (rawInput: unknown): Promise<MarriageMapResult> => {
  const spec = normalizeMarriageMapInput(rawInput);
  // the pension fund and pillar 3a limits of the households read the federal deduction table
  await loadTaxDeductionTables(0, spec.year);
  const { married, partners } = marriageTaxpayers(spec);
  const compared = await calculateCompareMap(
    spec.year,
    spec.bfs,
    { a: [married], b: partners },
    fail
  );
  return {
    ...compared,
    incomes: spec.incomes,
    children: spec.children,
    wealth: spec.wealth,
    confession: spec.confession,
    adjusted: spec.adjusted
  };
};
