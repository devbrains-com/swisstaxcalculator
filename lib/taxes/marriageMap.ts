import { calculateCompareMap, CompareMapResult } from './compareMap';
import { loadTaxDeductionTables } from './deduction/provider';
import { keepParentIncomes } from './jointChildren';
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
 * The unmarried baseline: the two live together and are not married. Their children are joint
 * children with joint parental custody ("gemeinsame elterliche Sorge"), no maintenance payments
 * between the parents, and the children live with both. Each partner is a taxpayer of its own
 * (relationship 'c', Konkubinat) with
 * - the own salary and the pension fund contribution estimated for it (the same amounts as in
 *   the married household), the own confession, half of the wealth;
 * - the tariff and the deductions of an unmarried person who does not live alone (no deductions
 *   for single households, e.g. BE);
 * - the children as the law of each jurisdiction allocates joint children (jointChildren.ts, a
 *   table with the source per canton): the federal tax and most cantons give each parent half
 *   of the child deduction and of the child's insurance deduction and tax one parent, the one
 *   who bears most of the maintenance, at the tariff of parents; some cantons give the child
 *   deduction to that parent alone (AG, SG, TG, SZ, GR, GL, BL, ZG), UR and JU have no tariff of
 *   parents for cohabiting persons, VD and VS split their own instruments (parts of the
 *   quotient, family rebate). The parent who bears most of the maintenance: the one with the
 *   higher net income of the jurisdiction (ESTV Kreisschreiben Nr. 30, ch. 14.8.2), partner 1
 *   if both earn the same.
 *   BE, FR, OW, TI and GE give the whole deduction to one parent where the other one has not
 *   the income the canton asks for (each parent is judged from its own salary); TI does so for
 *   the federal tax too.
 *   The ESTV calculator cannot do this: there a child belongs to one taxpayer with all its
 *   deductions. Its results are only the same where the law does so too.
 * - VD, ZG (rent deductions, no rent is asked for): one household rent, 25 % of the net salaries
 *   of both, borne by the partners in proportion to their net salaries, the same rent as the
 *   married couple's.
 * Married: one taxpayer with both salaries, the whole wealth and all children (relationship 'm').
 *
 * Not modelled: pillar 3a (none in either scenario), maintenance payments, other custody
 * arrangements, different confessions, the BS deduction for the support of a partner without
 * income (StG § 35 al. 1 let. h), an allocation of the wealth other than by halves.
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
  const incomes: [number, number] = [
    income(body.income1, 'income1'),
    income(body.income2, 'income2')
  ];
  // the limit is the one of the household: what the page lets the couple enter in total
  if (incomes[0] + incomes[1] > marriageMapLimits.income) fail('Invalid income');
  const spec = {
    year,
    bfs,
    incomes,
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
  // joint children: the parent who bears most of their maintenance is the one with the higher net
  // income of the jurisdiction (jointChildren.ts, isMainParent). Where both have the same: the
  // one with the higher salary, the first one if both earn the same
  const main = incomes[1] > incomes[0] ? 1 : 0;
  // half of the wealth each; an odd franc goes to the first partner
  const shares = [Math.ceil(wealth / 2), Math.floor(wealth / 2)];
  const alone = [0, 1].map(
    (index) =>
      buildHousehold({
        year,
        income: incomes[index],
        relationship: 's',
        children,
        more: { persons: [{ confession }], ...(shares[index] > 0 ? { wealth: shares[index] } : {}) }
      }).input
  );
  const partner = (index: number): Household['input'] => ({
    ...alone[index],
    // unmarried and not living alone
    relationship: 'c',
    ...(children > 0
      ? {
          jointChildren: {
            role: index === main ? ('main' as const) : ('other' as const),
            partner: alone[1 - index].persons[0]
          }
        }
      : {})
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
  // the two partners are the same in every municipality and belong to this request: the engine
  // may keep what it derives from them (jointChildren.ts)
  keepParentIncomes(partners);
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
