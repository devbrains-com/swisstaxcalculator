import {
  capitalMapDefaults,
  capitalMapLimits,
  capitalMapMaxYears,
  countCapitalAdjusted
} from './capitalMapInput';
import type { CapitalMapConfession, CapitalMapInput, CapitalMapSex } from './capitalMapInput';
import { loadLocations } from './location';
import { getPensionCapitalDefinition, pensionCapitalFirstYear } from './pensionCapital/provider';
import { getTaxMapDefaultYear, getTaxMapLocations, getTaxMapYears } from './taxMap';
import { TaxInput, TaxInputPerson, TaxResult } from './typesClient';
import { calculateTaxesBatch, TaxInputError } from '.';

export type { CapitalMapInput };

/**
 * Taxes on a withdrawal of pension capital (pillar 2, vested benefits, pillar 3a) in all
 * municipalities of a year, column-oriented (index i of every array belongs to municipality i of
 * TaxMapLocations with the same version), only what the page needs.
 *
 * Staggering: the capital is withdrawn in N yearly parts that are as equal as whole francs allow
 * and add up to the capital, each taxed on its own. See calculateCapitalMap for what that
 * simplifies.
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
  /**
   * Capital withdrawn in each year per staggering (index: years - 1): whole francs that add up
   * to `amount` and differ by one at most.
   */
  payouts: number[][];
  /** Federal tax of all withdrawals per staggering (index: years - 1): the same everywhere */
  bund: number[];
  /** Taxes of all withdrawals of the staggering `years`, per municipality */
  canton: number[];
  city: number[];
  church: number[];
  /** Taxes in total (incl. federal tax) per staggering (index: years - 1) and municipality */
  totals: number[][];
  /**
   * Taxes in total (incl. federal tax) of each year of the staggering `years`, per municipality:
   * the years of a staggering are not taxed alike where the parts differ by a franc or the age
   * matters (TI, VS). Empty for one year (it is `totals[0]`).
   */
  yearly: number[][];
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
  if (year < pensionCapitalFirstYear) {
    fail(
      `Pension capital taxes are not available for the tax year ${year} (supported from ${pensionCapitalFirstYear})`
    );
  }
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
 * `years` whole parts of a capital that add up to it: the francs left over go one each to the
 * first years (or to the last ones)
 */
const splitCapital = (capital: number, years: number, lastYears = false) => {
  const part = Math.floor(capital / years);
  const rest = capital - part * years;
  return Array.from(
    { length: years },
    (_, year) => part + ((lastYears ? years - 1 - year : year) < rest ? 1 : 0)
  );
};

/**
 * Capital of each of `years` yearly withdrawals per person (person 1, spouse). Each person's
 * capital is split on its own, so the parts of both add up exactly to what they receive: nothing
 * is rounded away or added (a rounded part of 10'000 instead of 9'999.50 can cross a threshold
 * of a tariff). The francs that do not divide go to the first years for person 1 and to the last
 * ones for the spouse: that way the withdrawals of the household are as equal as they can be too.
 */
export const capitalMapPayouts = (
  spec: Pick<CapitalMapSpec, 'amount' | 'partner'>,
  years: number
): (readonly [first: number, second: number])[] => {
  const first = splitCapital(spec.amount - spec.partner.capital, years);
  const second = splitCapital(spec.partner.capital, years, true);
  return first.map((capital, year) => [capital, second[year]] as const);
};

/** The household of one withdrawal: `later` years after the first one (the ages advance) */
const withdrawal = (
  spec: CapitalMapSpec,
  [first, second]: readonly [number, number],
  later: number
) => {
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
 * - equal parts of amount / N in whole francs that add up to the amount: the francs that do not
 *   divide are spread over the years (spouses: each one's capital on its own);
 * - every withdrawal is taxed with the tarifs and multipliers of the tax year of the request
 *   (those of later years are not known);
 * - the ages advance by one year per withdrawal (they only matter where the capital is converted
 *   into an annuity by age and sex: TI and VS), the household stays as it is;
 * - no other capital payment falls into the same years, and the tax office accepts the
 *   staggering (it can add up withdrawals that are staggered too tightly).
 *
 * A calculation is only reused where everything the tariff reads is the same: the withdrawals of
 * a staggering with the same parts are one batch of all municipalities where the age does not
 * matter, and one batch per year of those where it does.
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
  const ageless: number[] = [];
  const ageCantons = new Map<number, boolean>();
  locations.forEach((location, index) => {
    let dependsOnAge = ageCantons.get(location.CantonID);
    if (dependsOnAge === undefined) {
      const definition = getPensionCapitalDefinition(location.CantonID, year);
      dependsOnAge = definition.annuityFactor === 'conversionTable';
      ageCantons.set(location.CantonID, dependsOnAge);
    }
    (dependsOnAge ? byAge : ageless).push(index);
  });

  /**
   * One batch per set of inputs the tariffs read: the parts of both persons, and the year of the
   * withdrawal only where the age matters. Withdrawals with the same key are taxed alike.
   */
  const batches = new Map<string, Promise<TaxResult[]>>();
  const batch = (payout: readonly [number, number], later: number, indices: number[]) => {
    const key = `${payout[0]}:${payout[1]}:${later}:${indices === byAge ? 'age' : 'all'}`;
    let results = batches.get(key);
    if (!results) {
      const household = withdrawal(spec, payout, later);
      results = calculateTaxesBatch(
        indices.map(
          (index): TaxInput => ({
            ...household,
            locationId: locations[index].BfsID,
            cantonId: locations[index].CantonID
          })
        )
      );
      batches.set(key, results);
    }
    return results;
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
    payouts: [],
    bund: [],
    canton: [],
    city: [],
    church: [],
    totals: [],
    yearly: [],
    calcMs: 0
  };

  const start = performance.now();
  const columns = () => new Array<number>(locations.length).fill(0);
  for (let years = 1; years <= capitalMapMaxYears; years++) {
    const payouts = capitalMapPayouts(spec, years);
    const canton = columns();
    const city = columns();
    const church = columns();
    const total = columns();
    const yearly: number[][] = [];
    let bund = 0;
    for (let later = 0; later < years; later++) {
      const ofYear = columns();
      const sets: [number[], TaxResult[]][] = [
        // the age does not matter: the year of the withdrawal is not part of the key
        [ageless, await batch(payouts[later], 0, ageless)],
        [byAge, byAge.length ? await batch(payouts[later], later, byAge) : []]
      ];
      for (const [indices, results] of sets) {
        results.forEach((r, position) => {
          const index = indices[position];
          canton[index] += r.taxesIncomeCanton;
          city[index] += r.taxesIncomeCity;
          church[index] += r.taxesIncomeChurch;
          total[index] += r.taxesTotalNet;
          ofYear[index] = r.taxesTotalNet;
        });
      }
      // the federal tax does not depend on the municipality or the age
      bund += (sets[0][1][0] ?? sets[1][1][0])?.taxesIncomeBund ?? 0;
      yearly.push(ofYear);
    }
    result.payouts.push(payouts.map(([first, second]) => first + second));
    result.bund.push(bund);
    result.totals.push(total);
    if (years === spec.years) {
      Object.assign(result, { canton, city, church, yearly: years > 1 ? yearly : [] });
    }
  }
  result.calcMs = Math.round((performance.now() - start) * 10) / 10;
  return result;
};
