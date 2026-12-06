import { taxMapDefaults, taxMapLimits } from '../taxes/taxMapInput';
import type {
  TaxMapChildInput,
  TaxMapConfession,
  TaxMapHomeInput,
  TaxMapMoreInput,
  TaxMapPersonInput
} from '../taxes/taxMapInput';
import { taxMapGeometryYears } from '../taxes/taxMapYears';

/**
 * "Mehr Angaben" on the page: the state is the object the server validates (TaxMapMoreInput).
 * This module fits it to the household (contextual fields only), and writes and reads it as one
 * compact parameter of the address, so a link carries the whole calculation.
 */

/** Children under 14 can have third-party childcare costs, from 16 "in education" is asked */
export const CARE_BELOW_AGE = 14;
export const EDUCATION_FROM_AGE = 16;

export interface MoreHousehold {
  relationship: 's' | 'm';
  children: number;
  /** Tax year of the calculation, once the page knows it (limits the year of construction) */
  year?: number;
}

/**
 * The inputs as the page keeps them: the object of the server, but with an own home that may not
 * be complete yet. The switch «Eigenes Haus» is on once `home` is there (also empty); the home is
 * sent once its imputed rental value is entered (fitMore).
 */
export type MoreState = Omit<TaxMapMoreInput, 'home'> & { home?: Partial<TaxMapHomeInput> };

const positive = (value: number | undefined) =>
  value !== undefined && value > 0 ? value : undefined;

const compact = <T extends object>(object: T): T => {
  const result = {} as T;
  for (const key of Object.keys(object) as (keyof T)[]) {
    if (object[key] !== undefined) result[key] = object[key];
  }
  return result;
};

/**
 * The advanced inputs that apply to the household: what is sent to the server and written to the
 * address. Inputs of a person 2 of a single person, of children that are no longer there or of a
 * person without a salary are left out (the state keeps them: switching back brings them back).
 *
 * A value the user set stays, also where it equals the assumption (age 40, no confession, a child
 * aged 10, no meals away from home): it is "eingegeben" from then on, for the page, the link and
 * the calculation table. Other amounts of zero are nothing entered.
 */
export const fitMore = (more: MoreState, household: MoreHousehold): TaxMapMoreInput => {
  const married = household.relationship === 'm';
  const persons = (married ? [0, 1] : [0]).map((index): TaxMapPersonInput => {
    const person = more.persons?.[index] ?? {};
    // person 1 earns the rest of the household income, person 2 only what is entered
    const earns = index === 0 || (person.income ?? 0) > 0;
    return compact<TaxMapPersonInput>({
      income: index === 1 ? positive(person.income) : undefined,
      age: person.age,
      confession: person.confession,
      pension: earns ? person.pension : undefined,
      pillar3a: earns ? positive(person.pillar3a) : undefined,
      travel: earns ? positive(person.travel) : undefined,
      // "no meals away from home" is an answer too: the assumption is confirmed
      meals: earns ? person.meals : undefined,
      expenses: earns ? positive(person.expenses) : undefined
    });
  });
  while (persons.length && !Object.keys(persons[persons.length - 1]).length) persons.pop();

  const kids = Array.from({ length: household.children }, (_, index): TaxMapChildInput => {
    const kid = more.kids?.[index] ?? {};
    const age = kid.age ?? taxMapDefaults.childAge;
    return compact<TaxMapChildInput>({
      age: kid.age,
      // adult children count as in education unless the user says otherwise
      education:
        age >= EDUCATION_FROM_AGE && kid.education !== undefined && kid.education !== age >= 18
          ? kid.education
          : undefined,
      care: age < CARE_BELOW_AGE ? positive(kid.care) : undefined
    });
  });

  // an own home counts once its imputed rental value is entered (0 too); it replaces the rent
  const home = fitHome(more.home, household.year);
  return compact<TaxMapMoreInput>({
    persons: persons.length ? persons : undefined,
    kids: kids.some((kid) => Object.keys(kid).length) ? kids : undefined,
    // with an own home the other net wealth can be negative (other debts above the other assets)
    wealth: home && more.wealth !== 0 ? more.wealth : positive(more.wealth),
    home,
    premiums: more.premiums,
    premiumsKids: household.children > 0 ? more.premiumsKids : undefined,
    rent: home ? undefined : more.rent,
    other: positive(more.other)
  });
};

/**
 * Latest year of construction: a building is not newer than the tax year. Before the page knows
 * the tax year (the server decides it, see useTaxMap), the latest year the map can show.
 */
export const latestBuilt = (year?: number) =>
  Math.min(taxMapLimits.built[1], year ?? Math.max(...taxMapGeometryYears));

/** A year of construction the calculation of the tax year takes (undefined: none, out of range) */
export const builtYear = (value: unknown, year?: number) =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= taxMapLimits.built[0] &&
  value <= latestBuilt(year)
    ? value
    : undefined;

/** The home without a year of construction after the tax year (the same object if it is fine) */
export const fitBuilt = <T extends Partial<TaxMapHomeInput>>(
  home: T | undefined,
  year?: number
): T | undefined => {
  if (!home || home.built === undefined || builtYear(home.built, year) !== undefined) return home;
  const rest = { ...home };
  delete rest.built;
  return rest;
};

/**
 * The own home as it is sent, undefined without an imputed rental value. Every entered amount is
 * kept, an explicit 0 too: it is what the user typed (and a federal imputed rental value of 0
 * overrides the default, the cantonal value), so a link shows the fields as they were filled in.
 * Only a year of construction after the tax year is left out (the server refuses it).
 */
const fitHome = (
  home: Partial<TaxMapHomeInput> | undefined,
  year?: number
): TaxMapHomeInput | undefined => {
  const rentalValue = home?.rentalValue;
  if (!home || rentalValue === undefined) return undefined;
  return compact<TaxMapHomeInput>({
    rentalValue,
    rentalValueBund: home.rentalValueBund,
    interest: home.interest,
    maintenance: home.maintenance,
    built: builtYear(home.built, year),
    value: home.value,
    mortgage: home.mortgage
  });
};

/**
 * The amounts of a home that wait: entered, but not sent, because the home has no imputed rental
 * value yet (fitHome sends no home without one). Empty with an imputed rental value, 0 included.
 * The fields show them as waiting and say so (class and description, not by colour alone).
 */
export const waitingHomeFields = (
  home: Partial<TaxMapHomeInput> | undefined
): ReadonlySet<keyof TaxMapHomeInput> => {
  const waiting = new Set<keyof TaxMapHomeInput>();
  if (!home || home.rentalValue !== undefined) return waiting;
  for (const key of HOME_FIELDS) if (home[key] !== undefined) waiting.add(key);
  return waiting;
};

/** Every amount of a home but the imputed rental value it needs */
const HOME_FIELDS = [
  'rentalValueBund',
  'interest',
  'maintenance',
  'built',
  'value',
  'mortgage'
] as const satisfies readonly (keyof TaxMapHomeInput)[];

/* ───── own home: the switch «Eigenes Haus», its amounts ───── */

/** The inputs and what is kept of an own home while its switch is off */
export interface HomeState {
  more: MoreState;
  homeKept?: Partial<TaxMapHomeInput>;
}

/**
 * The switch «Eigenes Haus / eigene Wohnung». Off, the home leaves the inputs and its amounts are
 * kept (like the amounts remembered per mode); on, they are back. The rent and a negative other
 * wealth stay in the state either way: fitMore sends what applies.
 *
 * Other debts (a negative other wealth) need a home. While they wait for the switch, something is
 * always kept of the home, an empty one if no amount is left: it is what tells the stored state
 * that the debts belong to a home that is switched off (sanitizeMore), so they survive a reload.
 */
export const switchHome = ({ more, homeKept }: HomeState, on: boolean): HomeState => {
  if (on === (more.home !== undefined)) return { more, homeKept };
  if (on) return { more: { ...more, home: homeKept ?? {} } };
  const { home, ...rest } = more;
  const debts = (rest.wealth ?? 0) < 0;
  return { more: rest, homeKept: home && (debts || Object.keys(home).length) ? home : undefined };
};

/** Sets amounts of the home; undefined empties a field (an entered 0 stays a value) */
export const patchHome = (more: MoreState, patch: Partial<TaxMapHomeInput>): MoreState => ({
  ...more,
  home: compact<Partial<TaxMapHomeInput>>({ ...more.home, ...patch })
});

/** «Angabe entfernen»: the home is gone, and other debts with it (they need a home) */
export const removeHome = (more: MoreState): MoreState => {
  const rest = { ...more };
  delete rest.home;
  if ((rest.wealth ?? 0) < 0) delete rest.wealth;
  return rest;
};

/* ───── address: m=a45.cr.s7258.2i60000.k0a3.w500000.hm24000.hz9000 ───── */

const confessionCodes: Record<string, TaxMapConfession> = {
  n: 'other',
  p: 'protestant',
  r: 'roman',
  c: 'christ'
};
const confessionCode = (confession: TaxMapConfession) =>
  Object.keys(confessionCodes).find((code) => confessionCodes[code] === confession);

/**
 * Writes the inputs as tokens joined by dots. A token is a field letter and its value, with the
 * prefix "2" for person 2 and "k<n>" for child n:
 * person: i income (person 2), a age, c confession (n: none, p, r, c), p pension fund (amount, n:
 * none),
 * s pillar 3a, t commuting, e meals, b professional expenses · child: a age, u in education
 * (1, 0), c childcare · household: w wealth, d negative wealth (with an own home: other debts
 * above the other assets, d50000 = -50'000), v premiums, q premiums of the children, r rent,
 * o other deductions · own home (prefix "h"): m imputed rental value, f federal imputed rental
 * value, z debt interest, u maintenance, j year of construction, s tax value, y mortgage.
 */
export const encodeMore = (more: TaxMapMoreInput): string => {
  const tokens: string[] = [];
  const add = (prefix: string, key: string, value: number | string | undefined) => {
    if (value !== undefined) tokens.push(`${prefix}${key}${value}`);
  };
  (more.persons ?? []).forEach((person, index) => {
    const prefix = index === 0 ? '' : '2';
    add(prefix, 'i', person.income);
    add(prefix, 'a', person.age);
    add(prefix, 'c', person.confession && confessionCode(person.confession));
    add(prefix, 'p', person.pension === 'none' ? 'n' : person.pension);
    add(prefix, 's', person.pillar3a);
    add(prefix, 't', person.travel);
    add(prefix, 'e', person.meals);
    add(prefix, 'b', person.expenses);
  });
  (more.kids ?? []).forEach((kid, index) => {
    add(`k${index}`, 'a', kid.age);
    add(`k${index}`, 'u', kid.education === undefined ? undefined : kid.education ? 1 : 0);
    add(`k${index}`, 'c', kid.care);
  });
  if (more.wealth !== undefined && more.wealth < 0) add('', 'd', -more.wealth);
  else add('', 'w', more.wealth);
  if (more.home) {
    const home = more.home;
    add('h', 'm', home.rentalValue);
    add('h', 'f', home.rentalValueBund);
    add('h', 'z', home.interest);
    add('h', 'u', home.maintenance);
    add('h', 'j', home.built);
    add('h', 's', home.value);
    add('h', 'y', home.mortgage);
  }
  add('', 'v', more.premiums);
  add('', 'q', more.premiumsKids);
  add('', 'r', more.rent);
  add('', 'o', more.other);
  return tokens.join('.');
};

const MAX_KIDS = 20;

/**
 * Reads the parameter of the address; tokens that are unknown or out of range are ignored (a year
 * of construction after the tax year `year` too: default the latest year of the map).
 */
export const decodeMore = (raw: string | null | undefined, year?: number): TaxMapMoreInput => {
  const more: TaxMapMoreInput = {};
  const person = (index: number) => {
    more.persons ??= [];
    while (more.persons.length <= index) more.persons.push({});
    return more.persons[index];
  };
  const kid = (index: number) => {
    more.kids ??= [];
    while (more.kids.length <= index) more.kids.push({});
    return more.kids[index];
  };
  const amount = (text: string, max: number) => {
    if (!/^\d{1,10}$/.test(text)) return undefined;
    const value = Number(text);
    return value <= max ? value : undefined;
  };
  const within = (text: string, [min, max]: readonly [number, number]) => {
    const value = amount(text, max);
    return value !== undefined && value >= min ? value : undefined;
  };
  const set = <T extends object, K extends keyof T>(
    target: () => T,
    key: K,
    value: T[K] | undefined
  ) => {
    if (value !== undefined) target()[key] = value;
  };

  for (const token of (raw ?? '').split('.')) {
    const match = token.match(/^(2|k\d{1,2}|h)?([a-z])([0-9]+|[a-z])$/);
    if (!match) continue;
    const [, prefix, key, value] = match;
    if (prefix === 'h') {
      const target = () => (more.home ??= {} as TaxMapHomeInput);
      if (key === 'm') set(target, 'rentalValue', amount(value, taxMapLimits.rentalValue));
      else if (key === 'f') set(target, 'rentalValueBund', amount(value, taxMapLimits.rentalValue));
      else if (key === 'z') set(target, 'interest', amount(value, taxMapLimits.interest));
      else if (key === 'u') set(target, 'maintenance', amount(value, taxMapLimits.maintenance));
      else if (key === 'j')
        set(target, 'built', builtYear(amount(value, taxMapLimits.built[1]), year));
      else if (key === 's') set(target, 'value', amount(value, taxMapLimits.homeValue));
      else if (key === 'y') set(target, 'mortgage', amount(value, taxMapLimits.homeValue));
      continue;
    }
    if (prefix?.startsWith('k')) {
      const index = Number(prefix.slice(1));
      if (index >= MAX_KIDS) continue;
      const target = () => kid(index);
      if (key === 'a') set(target, 'age', within(value, taxMapLimits.childAge));
      else if (key === 'u' && (value === '0' || value === '1'))
        kid(index).education = value === '1';
      else if (key === 'c') set(target, 'care', amount(value, taxMapLimits.care));
      continue;
    }
    if (prefix === '2' || 'iacpsteb'.includes(key)) {
      const index = prefix === '2' ? 1 : 0;
      const target = () => person(index);
      if (key === 'i' && index === 1) set(target, 'income', amount(value, taxMapLimits.income));
      else if (key === 'a') set(target, 'age', within(value, taxMapLimits.age));
      else if (key === 'c') set(target, 'confession', confessionCodes[value]);
      else if (key === 'p')
        set(target, 'pension', value === 'n' ? 'none' : amount(value, taxMapLimits.pension));
      else if (key === 's') set(target, 'pillar3a', amount(value, taxMapLimits.pillar3a));
      else if (key === 't') set(target, 'travel', amount(value, taxMapLimits.travel));
      else if (key === 'e') set(target, 'meals', amount(value, taxMapLimits.meals));
      else if (key === 'b') set(target, 'expenses', amount(value, taxMapLimits.expenses));
      continue;
    }
    const target = () => more;
    if (key === 'w') set(target, 'wealth', amount(value, taxMapLimits.wealth));
    else if (key === 'd') {
      const debts = amount(value, taxMapLimits.wealth);
      if (debts !== undefined) more.wealth = -debts;
    } else if (key === 'v') set(target, 'premiums', amount(value, taxMapLimits.premiums));
    else if (key === 'q') set(target, 'premiumsKids', amount(value, taxMapLimits.premiums));
    else if (key === 'r') set(target, 'rent', amount(value, taxMapLimits.rent));
    else if (key === 'o') set(target, 'other', amount(value, taxMapLimits.other));
  }
  // a home without its imputed rental value is not a valid input (see fitMore)
  if (more.home && more.home.rentalValue === undefined) delete more.home;
  // negative wealth only with an own home
  if (!more.home && (more.wealth ?? 0) < 0) delete more.wealth;
  return more;
};

/* ───── browser storage: the inputs survive a reload ───── */

/**
 * Reads an own home that was stored in the browser. Lenient like sanitizeMore: a home without its
 * imputed rental value stays (the switch is on, the amount is not entered yet); undefined if the
 * value is not an object. A year of construction after the tax year `year` (default: the latest
 * year of the map) is dropped like any value out of range.
 */
export const sanitizeHome = (
  value: unknown,
  year?: number
): Partial<TaxMapHomeInput> | undefined => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const amount = (entry: unknown, max: number) =>
    typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry <= max
      ? entry
      : undefined;
  return compact<Partial<TaxMapHomeInput>>({
    rentalValue: amount(raw.rentalValue, taxMapLimits.rentalValue),
    rentalValueBund: amount(raw.rentalValueBund, taxMapLimits.rentalValue),
    interest: amount(raw.interest, taxMapLimits.interest),
    maintenance: amount(raw.maintenance, taxMapLimits.maintenance),
    built: builtYear(raw.built, year),
    value: amount(raw.value, taxMapLimits.homeValue),
    mortgage: amount(raw.mortgage, taxMapLimits.homeValue)
  });
};

/**
 * Reads advanced inputs that were stored in the browser. Lenient where the address is strict
 * about the household: the stored state keeps inputs that do not apply right now (person 2 of a
 * single person, more children than entered, an own home without its imputed rental value).
 * Unknown fields, wrong types and values out of range are dropped, never repaired.
 *
 * `keepDebts`: a negative wealth stays without a home too (the switch «Eigenes Haus» is off and
 * its values are kept: back on, the other debts are back as well). `year`: see sanitizeHome.
 */
export const sanitizeMore = (value: unknown, keepDebts = false, year?: number): MoreState => {
  const more: MoreState = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return more;
  const raw = value as Record<string, unknown>;
  const isObject = (entry: unknown): entry is Record<string, unknown> =>
    typeof entry === 'object' && entry !== null && !Array.isArray(entry);
  const amount = (entry: unknown, max: number) =>
    typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry <= max
      ? entry
      : undefined;
  const within = (entry: unknown, [min, max]: readonly [number, number]) => {
    const number = amount(entry, max);
    return number !== undefined && number >= min ? number : undefined;
  };

  if (Array.isArray(raw.persons)) {
    more.persons = raw.persons.slice(0, 2).map((entry, index) => {
      if (!isObject(entry)) return {};
      const confession = Object.values(confessionCodes).find((name) => name === entry.confession);
      return compact<TaxMapPersonInput>({
        income: index === 1 ? amount(entry.income, taxMapLimits.income) : undefined,
        age: within(entry.age, taxMapLimits.age),
        confession,
        pension: entry.pension === 'none' ? 'none' : amount(entry.pension, taxMapLimits.pension),
        pillar3a: amount(entry.pillar3a, taxMapLimits.pillar3a),
        travel: amount(entry.travel, taxMapLimits.travel),
        meals: amount(entry.meals, taxMapLimits.meals),
        expenses: amount(entry.expenses, taxMapLimits.expenses)
      });
    });
  }
  if (Array.isArray(raw.kids)) {
    more.kids = raw.kids.slice(0, MAX_KIDS).map((entry) => {
      if (!isObject(entry)) return {};
      return compact<TaxMapChildInput>({
        age: within(entry.age, taxMapLimits.childAge),
        education: typeof entry.education === 'boolean' ? entry.education : undefined,
        care: amount(entry.care, taxMapLimits.care)
      });
    });
  }
  const home = sanitizeHome(raw.home, year);
  // negative wealth (other debts above the other assets) only with an own home
  const debts =
    (home || keepDebts) && typeof raw.wealth === 'number' && raw.wealth < 0
      ? amount(-raw.wealth, taxMapLimits.wealth)
      : undefined;
  return compact<MoreState>({
    ...more,
    wealth: debts !== undefined ? -debts : amount(raw.wealth, taxMapLimits.wealth),
    home,
    premiums: amount(raw.premiums, taxMapLimits.premiums),
    premiumsKids: amount(raw.premiumsKids, taxMapLimits.premiums),
    rent: amount(raw.rent, taxMapLimits.rent),
    other: amount(raw.other, taxMapLimits.other)
  });
};
