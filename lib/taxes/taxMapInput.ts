/**
 * Advanced inputs of the tax map ("Mehr Angaben"): the wire format, its defaults, the strict
 * validation and the number of adjusted fields. A module without dependencies: the page builds
 * and counts the same object the server validates.
 *
 * Everything is optional. A missing value is the assumption of the simple case (an employee aged
 * 40 without a confession, the pension fund estimated, no pillar 3a, no wealth, ...), so an empty
 * object calculates exactly what the map calculated before these inputs existed.
 */

/** Confession of a person: 'other' = none (no church tax) */
export type TaxMapConfession = 'other' | 'protestant' | 'roman' | 'christ';

export interface TaxMapPersonInput {
  /**
   * Gross salary of person 2 per year, part of the household income (`income` of the request,
   * which caps it): person 1 earns the rest. Not allowed for person 1.
   */
  income?: number;
  /** Age at the end of the tax year (default 40) */
  age?: number;
  confession?: TaxMapConfession;
  /**
   * Pension fund: the own yearly employee contribution, or 'none' (no pension fund). Default: the
   * estimate of the legal minimum for the salary and age.
   */
  pension?: number | 'none';
  /** Pillar 3a contribution per year (capped by the server at the legal maximum) */
  pillar3a?: number;
  /** Commuting costs per year (every jurisdiction applies its own maximum) */
  travel?: number;
  /** Additional costs of meals away from home per year (up to the federal amount of 3'200) */
  meals?: number;
  /** Actual professional expenses per year (instead of the flat rate, if higher) */
  expenses?: number;
}

export interface TaxMapChildInput {
  /** Age at the end of the tax year (default 10) */
  age?: number;
  /** In education (default: adult children yes, minors no) */
  education?: boolean;
  /** Third-party childcare costs per year (children under 14) */
  care?: number;
}

/**
 * Owner-occupied home (Wohneigentum), taxed in the system of the imputed rental value until the tax
 * year 2028 (abolished from 2029). The amounts are those of the user's own tax assessment and are
 * assumed to be the same in every municipality: the canton of the home really assesses the imputed
 * rental value and the tax value by its own method (see docs/wohneigentum.md).
 */
export interface TaxMapHomeInput {
  /** Imputed rental value (Eigenmietwert) per year, cantonal; required for an own home */
  rentalValue: number;
  /** Imputed rental value of the federal tax, if the tax bill shows another one */
  rentalValueBund?: number;
  /** Mortgage interest and other private debt interest per year */
  interest?: number;
  /** Actual maintenance costs per year (the flat rate applies where it is higher) */
  maintenance?: number;
  /**
   * Year of completion (flat maintenance rate by age; default: 15 years old, as ESTV; see
   * TaxOwnHomeInput.constructionYear)
   */
  built?: number;
  /** Tax value (Steuerwert) of the home */
  value?: number;
  /** Mortgage (debt) */
  mortgage?: number;
}

export interface TaxMapMoreInput {
  /** Person 1 and, for married couples, person 2 */
  persons?: TaxMapPersonInput[];
  /** One entry per child (as many as `children` of the request) */
  kids?: TaxMapChildInput[];
  /**
   * Net wealth (assets less debts). With an own home: without the home and its mortgage, and
   * negative if the other debts exceed the other assets (netted with the home, not below 0 in
   * total)
   */
  wealth?: number;
  /** Own home: rent deductions of tenants fall away (not combined with `rent`) */
  home?: TaxMapHomeInput;
  /** Insurance premiums of the adults per year (default: the estimate of 4'560 per adult) */
  premiums?: number;
  /** Insurance premiums of the children per year (default: the estimate per child) */
  premiumsKids?: number;
  /** Net rent per year (rent deductions of ZG and VD; default: an estimate) */
  rent?: number;
  /** Other deductions of the household per year */
  other?: number;
}

export const taxMapDefaults = {
  /** Age of an adult: decides about the estimated pension fund contributions */
  age: 40,
  /** Age of a child (the default of the engine: a minor of school age) */
  childAge: 10,
  /** Premiums per adult if none are entered (the assumption of the ESTV calculator) */
  premiumAdult: 4560,
  premiumMinorChild: 1200
} as const;

export const taxMapLimits = {
  income: 100_000_000,
  age: [18, 100],
  childAge: [0, 25],
  pension: 500_000,
  pillar3a: 40_000,
  travel: 100_000,
  meals: 3200,
  expenses: 100_000,
  care: 100_000,
  wealth: 1_000_000_000,
  premiums: 100_000,
  rent: 500_000,
  other: 1_000_000,
  rentalValue: 1_000_000,
  interest: 1_000_000,
  maintenance: 1_000_000,
  built: [1000, 2100],
  homeValue: 1_000_000_000
} as const;

const confessions: readonly string[] = ['other', 'protestant', 'roman', 'christ'];

/** Household of the request the advanced inputs belong to */
export interface TaxMapHousehold {
  income: number;
  relationship: 's' | 'm';
  children: number;
  /** Tax year of the calculation: a home is not built after it */
  year?: number;
}

type Fail = (message: string) => never;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validates the advanced inputs of a request (strict: unknown fields, wrong types and amounts out
 * of range are errors, nothing is converted) and returns them without the fields that are not
 * given. `fail` throws the error of the caller (HTTP 400).
 *
 * Only what can be decided from the request itself is an error. Amounts that depend on other
 * inputs (pillar 3a above the legal maximum, a pension fund contribution above the salary) are
 * capped when the calculation is built, so a change of the income never turns a valid input into
 * an error.
 */
export const validateTaxMapMore = (
  value: unknown,
  household: TaxMapHousehold,
  fail: Fail
): TaxMapMoreInput => {
  if (value === undefined || value === null) return {};
  if (!isPlainObject(value)) fail('Invalid more');
  const body = value as Record<string, unknown>;

  const keys = (object: Record<string, unknown>, allowed: readonly string[], name: string) => {
    for (const key of Object.keys(object)) {
      if (!allowed.includes(key)) fail(`Unknown field ${name}.${key}`);
    }
  };
  /** An amount in francs: a finite number from 0 to max, rounded to the franc */
  const amount = (raw: unknown, max: number, name: string) => {
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > max) {
      fail(`Invalid ${name}`);
    }
    return Math.round(raw as number);
  };
  const integer = (raw: unknown, [min, max]: readonly [number, number], name: string) => {
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < min || raw > max) {
      fail(`Invalid ${name}`);
    }
    return raw as number;
  };
  const set = <T extends object, K extends keyof T>(target: T, key: K, v: T[K] | undefined) => {
    if (v !== undefined) target[key] = v;
  };

  keys(
    body,
    ['persons', 'kids', 'wealth', 'home', 'premiums', 'premiumsKids', 'rent', 'other'],
    'more'
  );
  const more: TaxMapMoreInput = {};

  if (body.persons !== undefined && body.persons !== null) {
    const maxPersons = household.relationship === 'm' ? 2 : 1;
    if (!Array.isArray(body.persons) || body.persons.length > maxPersons) {
      fail('Invalid more.persons');
    }
    more.persons = (body.persons as unknown[]).map((raw, index) => {
      const name = `more.persons[${index}]`;
      if (!isPlainObject(raw)) fail(`Invalid ${name}`);
      const p = raw as Record<string, unknown>;
      keys(
        p,
        ['income', 'age', 'confession', 'pension', 'pillar3a', 'travel', 'meals', 'expenses'],
        name
      );
      const person: TaxMapPersonInput = {};
      if (p.income !== undefined && p.income !== null) {
        // person 1 earns what person 2 does not: only the salary of person 2 is an input
        if (index === 0) fail(`Unknown field ${name}.income`);
        // more than the household earns is capped when the calculation is built
        set(person, 'income', amount(p.income, taxMapLimits.income, `${name}.income`));
      }
      set(person, 'age', integer(p.age, taxMapLimits.age, `${name}.age`));
      if (p.confession !== undefined && p.confession !== null) {
        if (typeof p.confession !== 'string' || !confessions.includes(p.confession)) {
          fail(`Invalid ${name}.confession`);
        }
        person.confession = p.confession as TaxMapConfession;
      }
      if (p.pension === 'none') person.pension = 'none';
      else set(person, 'pension', amount(p.pension, taxMapLimits.pension, `${name}.pension`));
      set(person, 'pillar3a', amount(p.pillar3a, taxMapLimits.pillar3a, `${name}.pillar3a`));
      set(person, 'travel', amount(p.travel, taxMapLimits.travel, `${name}.travel`));
      set(person, 'meals', amount(p.meals, taxMapLimits.meals, `${name}.meals`));
      set(person, 'expenses', amount(p.expenses, taxMapLimits.expenses, `${name}.expenses`));
      return person;
    });
  }

  if (body.kids !== undefined && body.kids !== null) {
    // contextual: as many entries as children, none without children
    if (!Array.isArray(body.kids) || body.kids.length !== household.children) {
      fail('Invalid more.kids (one entry per child)');
    }
    more.kids = (body.kids as unknown[]).map((raw, index) => {
      const name = `more.kids[${index}]`;
      if (!isPlainObject(raw)) fail(`Invalid ${name}`);
      const k = raw as Record<string, unknown>;
      keys(k, ['age', 'education', 'care'], name);
      const kid: TaxMapChildInput = {};
      set(kid, 'age', integer(k.age, taxMapLimits.childAge, `${name}.age`));
      if (k.education !== undefined && k.education !== null) {
        if (typeof k.education !== 'boolean') fail(`Invalid ${name}.education`);
        kid.education = k.education as boolean;
      }
      set(kid, 'care', amount(k.care, taxMapLimits.care, `${name}.care`));
      return kid;
    });
  }

  const hasHome = body.home !== undefined && body.home !== null;
  // other debts above the other assets: only with an own home (netted with the home)
  const wealth =
    hasHome && typeof body.wealth === 'number' && body.wealth < 0
      ? -(amount(-body.wealth, taxMapLimits.wealth, 'more.wealth') as number)
      : amount(body.wealth, taxMapLimits.wealth, 'more.wealth');
  set(more, 'wealth', wealth);
  if (hasHome) {
    const name = 'more.home';
    if (!isPlainObject(body.home)) fail(`Invalid ${name}`);
    const h = body.home as Record<string, unknown>;
    keys(
      h,
      ['rentalValue', 'rentalValueBund', 'interest', 'maintenance', 'built', 'value', 'mortgage'],
      name
    );
    const rentalValue = amount(h.rentalValue, taxMapLimits.rentalValue, `${name}.rentalValue`);
    if (rentalValue === undefined) fail(`Missing ${name}.rentalValue`);
    // a tenant's rent and an own home exclude each other
    if (body.rent !== undefined && body.rent !== null)
      fail('more.rent and more.home exclude each other');
    const home: TaxMapHomeInput = { rentalValue: rentalValue as number };
    set(
      home,
      'rentalValueBund',
      amount(h.rentalValueBund, taxMapLimits.rentalValue, `${name}.rentalValueBund`)
    );
    set(home, 'interest', amount(h.interest, taxMapLimits.interest, `${name}.interest`));
    set(
      home,
      'maintenance',
      amount(h.maintenance, taxMapLimits.maintenance, `${name}.maintenance`)
    );
    // a building of a later year than the tax year does not exist yet: without this limit it
    // would get the flat rate of the newest buildings
    const latestBuilt = Math.min(taxMapLimits.built[1], household.year ?? taxMapLimits.built[1]);
    set(home, 'built', integer(h.built, [taxMapLimits.built[0], latestBuilt], `${name}.built`));
    set(home, 'value', amount(h.value, taxMapLimits.homeValue, `${name}.value`));
    set(home, 'mortgage', amount(h.mortgage, taxMapLimits.homeValue, `${name}.mortgage`));
    more.home = home;
  }
  set(more, 'premiums', amount(body.premiums, taxMapLimits.premiums, 'more.premiums'));
  if (body.premiumsKids !== undefined && body.premiumsKids !== null) {
    if (household.children === 0) fail('Invalid more.premiumsKids (no children)');
    set(
      more,
      'premiumsKids',
      amount(body.premiumsKids, taxMapLimits.premiums, 'more.premiumsKids')
    );
  }
  set(more, 'rent', amount(body.rent, taxMapLimits.rent, 'more.rent'));
  set(more, 'other', amount(body.other, taxMapLimits.other, 'more.other'));
  return more;
};

/**
 * Number of advanced fields that differ from the assumptions of the simple case: the number
 * behind "3 Angaben angepasst", and the only thing the usage log keeps of these inputs.
 */
export const countAdjusted = (more: TaxMapMoreInput | undefined): number => {
  if (!more) return 0;
  let count = 0;
  for (const person of more.persons ?? []) {
    if ((person.income ?? 0) > 0) count++;
    if (person.age !== undefined && person.age !== taxMapDefaults.age) count++;
    if (person.confession !== undefined && person.confession !== 'other') count++;
    if (person.pension !== undefined) count++;
    if ((person.pillar3a ?? 0) > 0) count++;
    if ((person.travel ?? 0) > 0) count++;
    if ((person.meals ?? 0) > 0) count++;
    if ((person.expenses ?? 0) > 0) count++;
  }
  for (const kid of more.kids ?? []) {
    const age = kid.age ?? taxMapDefaults.childAge;
    if (age !== taxMapDefaults.childAge) count++;
    if (kid.education !== undefined && kid.education !== age >= 18) count++;
    if ((kid.care ?? 0) > 0) count++;
  }
  if ((more.wealth ?? 0) !== 0) count++;
  if (more.home) {
    // the own home itself (with its imputed rental value) and every further amount entered
    count++;
    const home = more.home;
    if (home.rentalValueBund !== undefined) count++;
    if ((home.interest ?? 0) > 0) count++;
    if ((home.maintenance ?? 0) > 0) count++;
    if (home.built !== undefined) count++;
    if ((home.value ?? 0) > 0) count++;
    if ((home.mortgage ?? 0) > 0) count++;
  }
  if (more.premiums !== undefined) count++;
  if (more.premiumsKids !== undefined) count++;
  if (more.rent !== undefined) count++;
  if ((more.other ?? 0) > 0) count++;
  return count;
};

/** true if the object has no effect on the calculation (nothing is sent to the server) */
export const isEmptyMore = (more: TaxMapMoreInput | undefined) => countAdjusted(more) === 0;
