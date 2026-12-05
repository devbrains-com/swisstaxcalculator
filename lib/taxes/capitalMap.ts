import {
  capitalMapDefaults,
  capitalMapLimits,
  capitalMapMaxYears,
  countCapitalAdjusted
} from './capitalMapInput';
import type { CapitalMapConfession, CapitalMapInput, CapitalMapSex } from './capitalMapInput';
import { loadLocations } from './location';
import { getPensionCapitalDefinition } from './pensionCapital/provider';
import { getTaxMapDefaultYear, getTaxMapLocations, getTaxMapYears } from './taxMap';
import { TaxInput, TaxInputPerson, TaxResult } from './typesClient';
import { calculateTaxesBatch, TaxInputError } from '.';

export type { CapitalMapInput };

/**
 * Taxes on a withdrawal of pension capital (pillar 2, vested benefits, pillar 3a) in all
 * municipalities of a year, column-oriented (index i of every array belongs to municipality i of
 * TaxMapLocations with the same version), only what the page needs.
 *
 * Staggering: the capital is withdrawn in N equal yearly parts, each taxed on its own. See
 * calculateCapitalMap for what that simplifies.
 */
export interface CapitalMapResult {
  year: number;
  /** Version of the TaxMapLocations the columns are aligned to */
  version: string;
  home: number | null;
  amount: number;
  relationship: 's' | 'm';
  children: number;
  /** Staggering of the columns `canton`, `city` and `church` (1 to 5 yearly withdrawals) */
  years: number;
  /** Number of inputs behind "Mehr Angaben" that differ from the simple case */
  adjusted: number;
  /** Capital of one withdrawal per staggering (index: years - 1) */
  parts: number[];
  /** Federal tax of all withdrawals per staggering (index: years - 1): the same everywhere */
  bund: number[];
  /** Taxes of all withdrawals of the staggering `years`, per municipality */
  canton: number[];
  city: number[];
  church: number[];
  /** Taxes in total (incl. federal tax) per staggering (index: years - 1) and municipality */
  totals: number[][];
  /** Duration of the batch calculations on the server in ms */
  calcMs: number;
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

const optionalChoice = <T extends string>(value: unknown, name: string, choices: readonly T[]) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !choices.includes(value as T)) fail(`Invalid ${name}`);
  return value as T;
};

/** The fields of a request: anything else is an error (a typo is not silently ignored) */
const requestKeys: readonly string[] = [
  'year',
  'bfs',
  'amount',
  'relationship',
  'children',
  'years',
  'age',
  'sex',
  'confession',
  'partner'
];
const partnerKeys: readonly string[] = ['capital', 'age', 'sex', 'confession'];
const confessions: readonly CapitalMapConfession[] = ['other', 'protestant', 'roman', 'christ'];
const sexes: readonly CapitalMapSex[] = ['m', 'f'];

const rejectUnknown = (body: Record<string, unknown>, keys: readonly string[], of = '') => {
  for (const key of Object.keys(body)) {
    if (!keys.includes(key)) fail(`Unknown field ${of}${key}`);
  }
};

/**
 * Validates the user input (shape and types first: nothing is converted) and fills in the
 * defaults. Every invalid input is a TaxInputError (HTTP 400).
 */
export const normalizeCapitalMapInput = (input: unknown) => {
  if (!isPlainObject(input)) fail('Invalid request body');
  const body = input as Record<string, unknown>;
  rejectUnknown(body, requestKeys);

  const year = optionalInteger(body.year, 'tax year', 0, 9999) ?? getTaxMapDefaultYear();
  if (!getTaxMapYears().includes(year)) fail(`Tax year ${year} is not supported`);
  const bfs = optionalInteger(body.bfs, 'municipality', 1, 99999) ?? null;
  const amount =
    optionalInteger(body.amount, 'amount', 0, capitalMapLimits.amount) ?? capitalMapDefaults.amount;
  const relationship = optionalChoice(body.relationship, 'relationship', ['s', 'm']) ?? 's';
  const children =
    optionalInteger(body.children, 'number of children', 0, capitalMapLimits.children) ?? 0;
  const years =
    optionalInteger(body.years, 'number of years', 1, capitalMapMaxYears) ??
    capitalMapDefaults.years;
  const [minAge, maxAge] = capitalMapLimits.age;
  const age = optionalInteger(body.age, 'age', minAge, maxAge) ?? capitalMapDefaults.age;
  const sex = optionalChoice(body.sex, 'sex', sexes) ?? capitalMapDefaults.sex;
  const confession =
    optionalChoice(body.confession, 'confession', confessions) ?? capitalMapDefaults.confession;

  let partner: {
    capital: number;
    age: number;
    sex: CapitalMapSex;
    confession: CapitalMapConfession;
  };
  if (body.partner === undefined || body.partner === null) {
    partner = { capital: 0, age, sex: capitalMapDefaults.sex, confession: 'other' };
  } else {
    if (relationship !== 'm') fail('partner requires the relationship m');
    if (!isPlainObject(body.partner)) fail('Invalid partner');
    const raw = body.partner as Record<string, unknown>;
    rejectUnknown(raw, partnerKeys, 'partner.');
    partner = {
      // at most the whole capital: person 1 receives the rest
      capital: optionalInteger(raw.capital, 'partner.capital', 0, amount) ?? 0,
      age: optionalInteger(raw.age, 'partner.age', minAge, maxAge) ?? age,
      sex: optionalChoice(raw.sex, 'partner.sex', sexes) ?? capitalMapDefaults.sex,
      confession:
        optionalChoice(raw.confession, 'partner.confession', confessions) ??
        capitalMapDefaults.confession
    };
  }

  const spec = { year, bfs, amount, relationship, children, years, age, sex, confession, partner };
  return { ...spec, adjusted: countCapitalAdjusted(spec) };
};

/** The validated input of a request */
export type CapitalMapSpec = ReturnType<typeof normalizeCapitalMapInput>;

const engineSex = (sex: CapitalMapSex): TaxInputPerson['sex'] => (sex === 'f' ? 'female' : 'male');

/**
 * Capital of one of `years` equal withdrawals per person (person 1, spouse), rounded to the
 * franc: the parts of a capital that is not divisible may differ from it by less than a franc
 * per withdrawal.
 */
export const capitalMapParts = (
  spec: Pick<CapitalMapSpec, 'amount' | 'partner'>,
  years: number
) => {
  const second = Math.round(spec.partner.capital / years);
  return [Math.round((spec.amount - spec.partner.capital) / years), second] as const;
};

/** The household of one withdrawal: `later` years after the first one (the ages advance) */
const withdrawal = (spec: CapitalMapSpec, years: number, later: number) => {
  const [first, second] = capitalMapParts(spec, years);
  const person = (
    of: { age: number; sex: CapitalMapSex; confession: CapitalMapConfession },
    capital: number
  ): TaxInputPerson => ({
    age: of.age + later,
    sex: engineSex(of.sex),
    confession: of.confession,
    incomeType: 'gross',
    income: 0,
    capital
  });
  const input: Omit<TaxInput, 'locationId' | 'cantonId'> = {
    calculationType: 'capital',
    year: spec.year,
    relationship: spec.relationship,
    children: spec.children,
    fortune: first + second,
    persons:
      spec.relationship === 'm'
        ? [person(spec, first), person(spec.partner, second)]
        : [person(spec, first)]
  };
  return input;
};

/**
 * Taxes on a withdrawal of pension capital in every municipality of the year, for every
 * staggering from one to five years.
 *
 * Staggering is not a rule of the law but follows from it: every tax year is taxed on its own
 * (DBG Art. 38, StHG Art. 11 Abs. 3), so N yearly withdrawals are N calculations of a part of the
 * capital, added up. What this simplifies:
 * - equal parts of amount / N, rounded to the franc (spouses: each one's capital / N);
 * - every withdrawal is taxed with the tarifs and multipliers of the tax year of the request
 *   (those of later years are not known);
 * - the ages advance by one year per withdrawal (they only matter where the capital is converted
 *   into an annuity by age and sex: TI and VS), the household stays as it is;
 * - no other capital payment falls into the same years, and the tax office accepts the
 *   staggering (it can add up withdrawals that are staggered too tightly).
 *
 * One batch of all municipalities per staggering; the later withdrawals of a staggering are only
 * calculated where the age matters, everywhere else they equal the first one.
 */
export const calculateCapitalMap = async (rawInput: unknown): Promise<CapitalMapResult> => {
  const spec = normalizeCapitalMapInput(rawInput);
  const { year, bfs } = spec;
  const locations = (await loadLocations(year)).list;
  const { version } = await getTaxMapLocations(year);
  if (bfs !== null && !locations.some((location) => location.BfsID === bfs)) {
    fail(`Municipality ${bfs} does not exist in ${year}`);
  }
  /** Municipalities where the tax depends on the age (annuity by the conversion table) */
  const byAge: number[] = [];
  const ageCantons = new Map<number, boolean>();
  locations.forEach((location, index) => {
    let dependsOnAge = ageCantons.get(location.CantonID);
    if (dependsOnAge === undefined) {
      const definition = getPensionCapitalDefinition(location.CantonID, year);
      dependsOnAge = definition.annuityFactor === 'conversionTable';
      ageCantons.set(location.CantonID, dependsOnAge);
    }
    if (dependsOnAge) byAge.push(index);
  });

  const inputsOf = (years: number, later: number, indices?: number[]): TaxInput[] => {
    const household = withdrawal(spec, years, later);
    const at = (index: number): TaxInput => ({
      ...household,
      locationId: locations[index].BfsID,
      cantonId: locations[index].CantonID
    });
    return indices ? indices.map(at) : locations.map((_, index) => at(index));
  };

  const result: CapitalMapResult = {
    year,
    version,
    home: bfs,
    amount: spec.amount,
    relationship: spec.relationship,
    children: spec.children,
    years: spec.years,
    adjusted: spec.adjusted,
    parts: [],
    bund: [],
    canton: [],
    city: [],
    church: [],
    totals: [],
    calcMs: 0
  };

  const start = performance.now();
  for (let years = 1; years <= capitalMapMaxYears; years++) {
    const first = await calculateTaxesBatch(inputsOf(years, 0));
    const canton = first.map((r) => r.taxesIncomeCanton * years);
    const city = first.map((r) => r.taxesIncomeCity * years);
    const church = first.map((r) => r.taxesIncomeChurch * years);
    const total = first.map((r) => r.taxesTotalNet * years);
    // where the age matters, the later withdrawals replace the copies of the first one
    for (let later = 1; later < years && byAge.length; later++) {
      const results = await calculateTaxesBatch(inputsOf(years, later, byAge));
      results.forEach((r: TaxResult, position) => {
        const index = byAge[position];
        canton[index] += r.taxesIncomeCanton - first[index].taxesIncomeCanton;
        city[index] += r.taxesIncomeCity - first[index].taxesIncomeCity;
        church[index] += r.taxesIncomeChurch - first[index].taxesIncomeChurch;
        total[index] += r.taxesTotalNet - first[index].taxesTotalNet;
      });
    }
    const [capitalFirst, capitalSecond] = capitalMapParts(spec, years);
    result.parts.push(capitalFirst + capitalSecond);
    // the federal tax does not depend on the municipality or the age
    result.bund.push((first[0]?.taxesIncomeBund ?? 0) * years);
    result.totals.push(total);
    if (years === spec.years) Object.assign(result, { canton, city, church });
  }
  result.calcMs = Math.round((performance.now() - start) * 10) / 10;
  return result;
};
