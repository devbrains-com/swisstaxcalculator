import { taxMapGeometryYears } from './taxMapYears';
import { dataFileExists } from './data/loader';
import { calculateDeductionByFormat } from './deduction';
import { debtInterestAllowance, pillar3aDeduction } from './deduction/common';
import { getTaxDecutionTable, loadTaxDeductionTables } from './deduction/provider';
import { getParsedTaxYears } from './helpers';
import { getBundTaxReductionPerChild } from './income';
import { loadTaxFactors } from './factor/provider';
import { loadLocations } from './location';
import {
  estimateBvgEmployeeContribution,
  getEmployeeContributions,
  isBvgInsured,
  isPillar3aAgeEligible
} from './socialSecurity';
import { countAdjusted, taxMapDefaults, TaxMapMoreInput, validateTaxMapMore } from './taxMapInput';
import {
  TaxDeductionGeneralInput,
  TaxDeductionPerPersonInput,
  TaxDeductionSource,
  TaxInput,
  TaxInputPerson,
  TaxRelationship,
  TaxResult
} from './typesClient';
import { calculateTaxesBatch, TaxInputError } from '.';

export type { TaxMapMoreInput };

/** Input of the tax map: only what the user entered */
export interface TaxMapInput {
  year?: number;
  /** BFS number of the home municipality (optional: the taxes do not depend on it) */
  bfs?: number | null;
  /** Yearly gross income of the household (default: 100'000) */
  income?: number;
  relationship?: Extract<TaxRelationship, 's' | 'm'>;
  children?: number;
  /** Advanced inputs ("Mehr Angaben"), all optional: see taxMapInput.ts */
  more?: TaxMapMoreInput;
}

/**
 * Municipalities of a year in the fixed order of the tax map columns (static per data version,
 * cached by the client): GET /api/tax-map/locations
 */
export interface TaxMapLocations {
  year: number;
  /** Changes whenever the municipalities or their order change */
  version: string;
  bfs: number[];
  name: string[];
  /** Canton abbreviation (ZH, BE, ...) */
  canton: string[];
  /**
   * Published multipliers (Steuerfuss) of the income tax in percent of the simple tax: the one of
   * the canton and the one of the municipality (0: no municipal tax, the city of Basel)
   */
  rateCanton: number[];
  rateCity: number[];
}

/**
 * Taxes of all municipalities of a year, column-oriented (index i of every array belongs to
 * municipality i of TaxMapLocations with the same version), only what the page needs. The
 * federal tax is the same everywhere.
 */
export interface TaxMapResult {
  year: number;
  /** Version of the TaxMapLocations the columns are aligned to */
  version: string;
  home: number | null;
  income: number;
  relationship: 's' | 'm';
  children: number;
  /** Number of advanced inputs that differ from the simple case (0: the simple case) */
  adjusted: number;
  /** What was assumed per person: the page shows it next to the inputs ("Mehr Angaben") */
  persons: TaxMapPersonSummary[];
  bund: number;
  canton: number[];
  city: number[];
  church: number[];
  personal: number[];
  /** Taxes to pay (incl. federal tax, after credits) */
  total: number[];
  /** Duration of the batch calculation on the server in ms */
  calcMs: number;
}

/** A person of the household as calculated (the same in every municipality) */
export interface TaxMapPersonSummary {
  gross: number;
  /** Pension fund contribution of the year: entered, estimated (legal minimum) or none */
  pension: number;
  pensionSource: 'input' | 'estimate' | 'none';
  /** Highest deductible pillar 3a contribution (0: no earned income or too old) */
  pillar3aMax: number;
}

export const taxMapDefaultIncome = 100000;
const maxIncome = 100_000_000;

const fail = (message: string): never => {
  throw new TaxInputError(message);
};

const cantonIds = Array.from({ length: 26 }, (_, i) => i + 1);
/** The city of Basel: canton and city are one tax (StG BS § 2) */
const baselBfs = 2701;

/**
 * true if all data the gross income batch needs is present (see data/preload.ts): locations,
 * personal taxes, tarifs and deductions of the confederation (0) and every canton, tax factors of
 * every canton. Years in preparation (e.g. tarifs without the deduction tables) are not complete.
 */
const isCompleteTaxYear = (year: number) =>
  dataFileExists(`${year}/locations.json`) &&
  dataFileExists(`${year}/personalTaxes.json`) &&
  [0, ...cantonIds].every(
    (cantonId) =>
      dataFileExists(`${year}/tarifs/${cantonId}.json`) &&
      dataFileExists(`${year}/deductions/${cantonId}.json`)
  ) &&
  cantonIds.every((cantonId) => dataFileExists(`${year}/factors/${cantonId}.json`));

export { taxMapGeometryYears };

let completeYears: number[] | undefined;

/** Tax years of the tax map: complete tax data and matching map geometry (ascending) */
export const getTaxMapYears = () => {
  completeYears ??= getParsedTaxYears().filter(
    (year) => taxMapGeometryYears.includes(year) && isCompleteTaxYear(year)
  );
  return completeYears;
};

/** Latest complete tax year up to the current calendar year (else the latest complete year) */
export const getTaxMapDefaultYear = () => {
  const years = getTaxMapYears();
  const current = new Date().getFullYear();
  const past = years.filter((year) => year <= current);
  return past.length ? past[past.length - 1] : years[years.length - 1];
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Integer of a JSON body: a number, not a string, array or object (undefined / null: not given) */
const optionalInteger = (value: unknown, name: string) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value)) fail(`Invalid ${name}`);
  return value as number;
};

/** Year of the input (default year if not given), 400 for years the map cannot show */
const resolveYear = (input: unknown) => {
  const year = optionalInteger(input, 'tax year') ?? getTaxMapDefaultYear();
  if (!getTaxMapYears().includes(year)) fail(`Tax year ${year} is not supported`);
  return year;
};

/** The fields of a request: anything else is an error (a typo is not silently ignored) */
const requestKeys: readonly string[] = [
  'year',
  'bfs',
  'income',
  'relationship',
  'children',
  'more'
];

/**
 * Validates the user input (shape and types first: nothing is converted) and fills in the
 * defaults. Every invalid input is a TaxInputError (HTTP 400).
 */
export const normalizeTaxMapInput = (input: unknown) => {
  if (!isPlainObject(input)) fail('Invalid request body');
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (!requestKeys.includes(key)) fail(`Unknown field ${key}`);
  }
  const year = resolveYear(body.year);
  const bfs = optionalInteger(body.bfs, 'municipality') ?? null;
  if (bfs !== null && bfs <= 0) fail('Invalid municipality');
  const income =
    body.income === undefined || body.income === null ? taxMapDefaultIncome : body.income;
  if (typeof income !== 'number' || !Number.isFinite(income) || income < 0 || income > maxIncome)
    fail('Invalid income');
  const relationship = body.relationship ?? 's';
  if (relationship !== 's' && relationship !== 'm') fail('Invalid relationship');
  const children = optionalInteger(body.children, 'number of children') ?? 0;
  if (children < 0 || children > 20) fail('Invalid number of children');
  const household = {
    income: Math.round(income as number),
    relationship: relationship as 's' | 'm',
    children
  };
  const more = validateTaxMapMore(body.more, household, fail);
  return { year, bfs, ...household, more, adjusted: countAdjusted(more) };
};

/** The validated input of a request */
export type TaxMapSpec = ReturnType<typeof normalizeTaxMapInput>;

/** FNV-1a hash (32 bit, hex) */
const hash = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
};

const locationsByYear = new Map<number, TaxMapLocations>();

/** Municipalities of the year in the order of the tax map columns (default: latest complete year) */
export const getTaxMapLocations = async (yearInput?: unknown): Promise<TaxMapLocations> => {
  const year = resolveYear(yearInput);
  let locations = locationsByYear.get(year);
  if (!locations) {
    const list = (await loadLocations(year)).list;
    const bfs = list.map((location) => location.BfsID);
    const factors = new Map<number, Awaited<ReturnType<typeof loadTaxFactors>>>();
    for (const cantonId of new Set(list.map((location) => location.CantonID))) {
      factors.set(cantonId, await loadTaxFactors(year, cantonId));
    }
    const rates = list.map((location) => {
      const factor = factors.get(location.CantonID)?.get(location.BfsID);
      const canton = factor?.IncomeRateCanton ?? 0;
      const city = factor?.IncomeRateCity ?? 0;
      // the city of Basel levies no municipal tax: the data splits the cantonal tax in two halves
      return location.BfsID === baselBfs ? [canton + city, 0] : [canton, city];
    });
    locations = {
      year,
      // "r": the list carries the multipliers (a cached list without them is fetched again)
      version: `${year}-${hash(`r${bfs.join(',')}`)}`,
      bfs,
      name: list.map((location) => location.BfsName),
      canton: list.map((location) => location.Canton),
      rateCanton: rates.map(([canton]) => canton),
      rateCity: rates.map(([, city]) => city)
    };
    locationsByYear.set(year, locations);
  }
  return locations;
};

/** Age of an adult without an age input: decides about the pension fund contributions */
export const taxMapAge = taxMapDefaults.age;

/** What was assumed or applied for a person (for the calculation table) */
export interface TaxMapPersonFacts {
  age: number;
  /** Pension fund: an entered contribution, the estimated legal minimum, or no pension fund */
  pension: 'input' | 'estimate' | 'none';
  /** Entered pillar 3a contribution and the deductible part of it */
  pillar3a: { entered: number; applied: number; maximum: number };
}

/** A household without its municipality: the same for every municipality of a batch */
interface Household {
  input: Omit<TaxInput, 'locationId' | 'cantonId'>;
  persons: TaxMapPersonFacts[];
}

const federalDeductionItem = (year: number, id: string) =>
  getTaxDecutionTable(0, year, 'EINKOMMENSSTEUER').itemsById.get(id);

/**
 * The engine input of the household: without advanced inputs the simple case (an employee aged 40
 * with a gross salary and the minimal pension fund contributions of the BVG, no church, no wealth;
 * married = single earner), with them what the user entered. Amounts that depend on the salary
 * are capped here instead of being rejected: the pension fund contribution at the salary less the
 * social security contributions, pillar 3a at its legal maximum (the engine rejects more).
 * Requires the federal deduction table of the year (loadTaxDeductionTables(0, year)).
 */
const buildHousehold = ({
  year,
  income,
  relationship,
  children,
  more
}: Omit<TaxMapSpec, 'bfs' | 'adjusted'>): Household => {
  const married = relationship === 'm';
  // person 2 earns its part of the household income, person 1 the rest
  const second = married ? Math.min(more.persons?.[1]?.income ?? 0, income) : 0;
  const incomes = married ? [income - second, second] : [income];
  const premiums = more.premiums === undefined ? undefined : more.premiums / incomes.length;
  const facts: TaxMapPersonFacts[] = [];

  const persons = incomes.map((gross, index): TaxInputPerson => {
    const entered = more.persons?.[index] ?? {};
    const age = entered.age ?? taxMapAge;
    const person: TaxInputPerson = {
      age,
      confession: entered.confession ?? 'other',
      incomeType: 'gross',
      income: gross
    };
    let pension: TaxMapPersonFacts['pension'];
    if (!(gross > 0) || entered.pension === 'none') {
      // no salary, or no pension fund: no contributions, and the person counts as not insured
      // (pillar 3a limit, insurance deduction of some cantons)
      person.pensionFund = false;
      pension = 'none';
    } else if (typeof entered.pension === 'number') {
      const { ahvIvEo, alv, nbu } = getEmployeeContributions(person, year);
      person.pensionFund = true;
      person.pkDeduction = Math.min(entered.pension, Math.max(0, gross - ahvIvEo - alv - nbu));
      pension = 'input';
    } else {
      // below the entry threshold of the BVG there is no pension fund
      const insured = isBvgInsured(gross, age, year);
      person.pensionFund = insured;
      person.pkDeduction = insured ? estimateBvgEmployeeContribution(gross, age, year) : 0;
      pension = insured ? 'estimate' : 'none';
    }

    const deductions: TaxDeductionPerPersonInput = {};
    const pillar3a = { entered: entered.pillar3a ?? 0, applied: 0, maximum: 0 };
    if (gross > 0 && isPillar3aAgeEligible(person, year)) {
      const limit = (tableId: string, amount: number) => {
        const item = federalDeductionItem(year, tableId);
        return item ? calculateDeductionByFormat(item, amount) : 0;
      };
      pillar3a.maximum = Math.floor(pillar3aDeduction(person, year, 1e9, 0, limit));
      pillar3a.applied = Math.min(pillar3a.entered, pillar3a.maximum);
      if (pillar3a.applied > 0) deductions.pillar3a = pillar3a.applied;
    }
    if (gross > 0) {
      if (entered.travel) deductions.travelExpenses = entered.travel;
      if (entered.meals) deductions.mealCosts = entered.meals;
      if (entered.expenses) deductions.otherProfessionalExpenses = entered.expenses;
    }
    if (premiums !== undefined) deductions.insurancePremiums = premiums;
    if (Object.keys(deductions).length) person.deductions = deductions;
    facts.push({ age, pension, pillar3a });
    return person;
  });

  const input: Household['input'] = {
    calculationType: 'incomeAndWealth',
    relationship,
    year,
    children,
    fortune: more.wealth ?? 0,
    persons
  };
  const kids = more.kids;
  if (kids && children > 0) {
    const ages = kids.map((kid) => kid.age ?? taxMapDefaults.childAge);
    if (kids.some((kid) => kid.age !== undefined)) input.childrenAges = ages;
    if (kids.some((kid) => kid.education !== undefined)) {
      input.childrenAges = ages;
      input.childrenInEducation = kids.map((kid, i) => kid.education ?? ages[i] >= 18);
    }
    if (kids.some((kid) => (kid.care ?? 0) > 0)) {
      input.childrenAges = ages;
      input.childrenChildcareCosts = kids.map((kid) => kid.care ?? 0);
    }
  }
  const general: TaxDeductionGeneralInput = {};
  if (more.premiumsKids !== undefined && children > 0)
    general.insurancePremiumsKids = more.premiumsKids;
  if (more.rent !== undefined) general.rentExpenses = more.rent;
  const home = more.home;
  if (home) {
    // the same values in every municipality (the user's own assessment, see TaxMapHomeInput)
    input.ownHome = {
      rentalValue: home.rentalValue,
      taxValue: home.value ?? 0,
      mortgage: home.mortgage ?? 0
    };
    if (home.rentalValueBund !== undefined) input.ownHome.rentalValueBund = home.rentalValueBund;
    // without a year of construction: the engine's default (the ESTV assumption)
    if (home.built !== undefined) input.ownHome.constructionYear = home.built;
    if (home.interest) general.debtInterest = home.interest;
    if (home.maintenance) general.maintenanceCostsRealEstate = home.maintenance;
  }
  if (more.other) general.otherDeductions = more.other;
  if (Object.keys(general).length) input.deductions = general;
  return { input, persons: facts };
};

const summarizePersons = (household: Household): TaxMapPersonSummary[] =>
  household.input.persons.map((person, index) => ({
    gross: person.income ?? 0,
    pension: Math.round(person.pkDeduction ?? 0),
    pensionSource: household.persons[index].pension,
    pillar3aMax: household.persons[index].pillar3a.maximum
  }));

/**
 * The household with another household income: the one way an income is varied (the curve and
 * the marginal rate of the map, the table and the curve). Person 2 keeps its salary as far as the
 * household income allows, amounts that depend on the salary are capped again.
 */
const householdAt = (spec: Omit<TaxMapSpec, 'bfs' | 'adjusted'>, income: number) =>
  buildHousehold({ ...spec, income });

const toTaxInput = (
  household: Household,
  location: { BfsID: number; CantonID: number }
): TaxInput => ({
  ...household.input,
  locationId: location.BfsID,
  cantonId: location.CantonID
});

/** Calculates the taxes of the user input in every municipality of the year (one batch) */
export const calculateTaxMap = async (rawInput: unknown): Promise<TaxMapResult> => {
  const spec = normalizeTaxMapInput(rawInput);
  const { year, bfs, income, relationship, children, adjusted } = spec;
  const locations = (await loadLocations(year)).list;
  const { version } = await getTaxMapLocations(year);
  if (bfs !== null && !locations.some((location) => location.BfsID === bfs)) {
    fail(`Municipality ${bfs} does not exist in ${year}`);
  }

  await loadTaxDeductionTables(0, year);
  const household = buildHousehold(spec);
  const inputs = locations.map((location) => toTaxInput(household, location));

  const start = performance.now();
  const results = await calculateTaxesBatch(inputs);
  const calcMs = performance.now() - start;

  const n = results.length;
  const result: TaxMapResult = {
    year,
    version,
    home: bfs,
    income,
    relationship,
    children,
    adjusted,
    persons: summarizePersons(household),
    bund: results[0]?.taxesIncomeBund ?? 0,
    canton: new Array(n),
    city: new Array(n),
    church: new Array(n),
    personal: new Array(n),
    total: new Array(n),
    calcMs: Math.round(calcMs * 10) / 10
  };
  results.forEach((r, i) => {
    result.canton[i] = r.taxesIncomeCanton + r.taxesFortuneCanton;
    result.city[i] = r.taxesIncomeCity + r.taxesFortuneCity;
    result.church[i] = r.taxesIncomeChurch + r.taxesFortuneChurch;
    result.personal[i] = r.taxesPersonnel;
    result.total[i] = r.taxesTotalNet;
  });
  return result;
};

/** Input of the detail of single municipalities: the user input and the municipalities */
export interface TaxMapDetailInput extends Omit<TaxMapInput, 'bfs'> {
  /** BFS numbers (1 to 4: the selected municipality, the home, compared ones) */
  bfs: number | number[];
}

/**
 * Taxes of the user's household over the gross income in single municipalities: the series of
 * the tax rate curve (effective rate = total / income, marginal rate = slope). Only what the
 * chart needs.
 */
export interface TaxMapDetailResult {
  year: number;
  income: number;
  relationship: 's' | 'm';
  children: number;
  adjusted: number;
  /** Gross incomes of the curve (ascending, equal steps) */
  incomes: number[];
  series: {
    bfs: number;
    /** Taxes to pay at every income of the curve */
    total: number[];
    /** Taxes to pay at the income of the user (the value of the map) */
    at: number;
    /** Marginal rate at the income of the user in % (tax on the next 1'000 francs) */
    marginal: number;
  }[];
}

export const taxMapDetailMaxLocations = 4;
const curveSteps = 48;
const marginalStep = 1000;

/** Upper end of the curve: at least 240'000 and 2.4 times the income, rounded up to a nice step */
const curveMaxIncome = (income: number) => {
  const target = Math.min(Math.max(240_000, income * 2.4), maxIncome);
  const magnitude = 10 ** Math.floor(Math.log10(target / curveSteps));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((m) => m * curveSteps >= target);
  return (step ?? magnitude * 10) * curveSteps;
};

/**
 * Calculates the tax rate curve of the user input in up to four municipalities. Cost: 50
 * calculations per municipality (48 incomes of the curve and two for the income of the user), at
 * most 200 per request (about 5 ms).
 */
/** The municipalities of a request for single municipalities (1 to 4, known, no duplicates) */
const resolveLocations = async (raw: unknown, year: number) => {
  const ids = (Array.isArray(raw) ? raw : [raw]) as number[];
  if (ids.length < 1 || ids.length > taxMapDetailMaxLocations) fail('Invalid municipalities');
  if (!ids.every((id) => typeof id === 'number' && Number.isInteger(id) && id > 0))
    fail('Invalid municipalities');
  if (new Set(ids).size !== ids.length) fail('Duplicate municipality');
  const byBfs = new Map((await loadLocations(year)).list.map((l) => [l.BfsID, l]));
  return ids.map((id) => byBfs.get(id) ?? fail(`Municipality ${id} does not exist in ${year}`));
};

export const calculateTaxMapDetail = async (rawInput: unknown): Promise<TaxMapDetailResult> => {
  if (!isPlainObject(rawInput)) fail('Invalid request body');
  const body = rawInput as Record<string, unknown>;
  const spec = normalizeTaxMapInput({ ...body, bfs: undefined });
  const { year, income, relationship, children, adjusted } = spec;
  const locations = await resolveLocations(body.bfs, year);

  const max = curveMaxIncome(income);
  const incomes = Array.from({ length: curveSteps }, (_, i) => ((i + 1) * max) / curveSteps);
  // the curve and two more incomes for the marginal rate at the income of the user
  const grid = [...incomes, income, income + marginalStep];
  await loadTaxDeductionTables(0, year);
  const households = grid.map((gross) => householdAt(spec, gross));
  const results = await calculateTaxesBatch(
    locations.flatMap((location) => households.map((household) => toTaxInput(household, location)))
  );
  const series = locations.map((location, l) => {
    const total = grid.map((_, i) => results[l * grid.length + i].taxesTotalNet);
    const [at, next] = total.slice(incomes.length);
    return {
      bfs: location.BfsID,
      total: total.slice(0, incomes.length),
      at,
      marginal: Math.round(((next - at) / marginalStep) * 1000) / 10
    };
  });
  return { year, income, relationship, children, adjusted, incomes, series };
};

/* ───────────────────────────── calculation table ───────────────────────────── */

/** Group of "Mehr Angaben" where the value of a row can be changed */
export type TaxMapEditGroup =
  | 'p1'
  | 'p2'
  | 'kinder'
  | 'pk'
  | 's3a'
  | 'weg'
  | 'kk'
  | 'verm'
  | 'beruf'
  | 'essen'
  | 'miete'
  | 'eigentum'
  | 'uebrige';

/** From the gross salary to the net salary of a person (the same in every municipality) */
export interface TaxMapLedgerPerson {
  /** 1 or 2 */
  person: number;
  age: number;
  gross: number;
  ahvIvEo: number;
  alv: number;
  nbu: number;
  pension: number;
  net: number;
  /** Pension fund: entered, estimated (legal minimum) or none */
  pensionSource: 'input' | 'estimate' | 'none';
  /** Highest deductible pillar 3a contribution */
  pillar3aMax: number;
}

/**
 * A row of the calculation table.
 * - net: an amount before the deductions (net salary, net wealth), the same everywhere
 * - deduction: reduces the taxable amount (shown with a minus, more is better)
 * - result: the taxable income or wealth
 * - group: a caption inside a section (no values): who levies the taxes below it
 * - basis: the simple tax (einfache Steuer) of the cantonal tariff; factor: a multiplier
 *   (Steuerfuss) in percent of it. Together they explain the tax below them: basis × factor = tax
 * - tax: a tax by level; credit: a credit deducted from the taxes
 * - total: taxes to pay; rate: a percentage
 */
export interface TaxMapLedgerRow {
  id: string;
  section: 'income' | 'wealth' | 'taxes';
  kind:
    | 'net'
    | 'deduction'
    | 'result'
    | 'group'
    | 'basis'
    | 'factor'
    | 'tax'
    | 'credit'
    | 'total'
    | 'rate';
  label: string;
  /** Sign in front of the label: the row multiplies the simple tax, or is the product */
  op?: '×' | '=';
  /**
   * Per municipality, only on factor rows: simple tax × this multiplier is not the tax below it
   * (a rule of the canton changes the amount: rebates, surcharges, a maximum burden, another base)
   */
  inexact?: boolean[];
  /** Short explanation: what was assumed, entered or limited */
  note?: string;
  /**
   * Where the value comes from (none: a sum or result): the origin in the first municipality that
   * has the row, else the federal one
   */
  source?: TaxDeductionSource;
  /**
   * Origin per municipality (null: no value there), only if one differs from `source`: the same
   * input can be the entered amount in one canton and a flat rate of the law in another
   */
  sources?: (TaxDeductionSource | null)[];
  /** Origin of the federal value, only if it differs from `source` */
  sourceBund?: TaxDeductionSource;
  edit?: TaxMapEditGroup;
  /** Value of the federal tax (null: the confederation has no such row) */
  bund: number | null;
  /** Value per municipality, in the order of `columns` */
  values: number[];
}

export interface TaxMapLedgerColumn {
  bfs: number;
  /** Canton abbreviation */
  canton: string;
  /** Taxes to pay: the value of the map */
  total: number;
}

/**
 * The calculation of single municipalities, row by row: from the gross to the net salary, the
 * deductions of the confederation and every municipality's canton with their origin, the taxable
 * amounts, the taxes by level, the total and the rates.
 */
export interface TaxMapLedgerResult {
  year: number;
  income: number;
  relationship: 's' | 'm';
  children: number;
  adjusted: number;
  persons: TaxMapLedgerPerson[];
  /** Federal tax (the same everywhere, part of every total) */
  bund: number;
  columns: TaxMapLedgerColumn[];
  rows: TaxMapLedgerRow[];
}

const chfText = (value: number) =>
  Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '’');

/** Known deductions in the order of the table: label and where to change the input */
const ledgerDeductions: [id: string, label: string, edit?: TaxMapEditGroup][] = [
  ['HauptErw_EK', 'Berufskosten', 'beruf'],
  ['Fahrkosten_EK', 'Fahrkosten Arbeitsweg', 'weg'],
  ['Custom_Meal_EK', 'Auswärtige Verpflegung', 'essen'],
  ['NebenErw_EK', 'Berufskosten Nebenerwerb'],
  ['S3a_EK', 'Säule 3a', 's3a'],
  ['KKSpar_EK', 'Versicherungsprämien', 'kk'],
  ['Custom_OtherDeductions_Person_EK', 'Übrige Abzüge', 'uebrige'],
  ['Custom_OtherDeductions_General_EK', 'Übrige Abzüge', 'uebrige'],
  ['Custom_DeptInterest_EK', 'Schuldzinsen', 'eigentum'],
  ['Custom_MaintenanceCostsRealEstate_EK', 'Liegenschaftsunterhalt', 'eigentum'],
  ['FremdBetr_EK', 'Kinderbetreuung', 'kinder'],
  ['EigenBetr_EK', 'Eigenbetreuung der Kinder', 'kinder'],
  ['ZweitVerdiener_EK', 'Zweitverdienerabzug'],
  ['SozKind_EK', 'Kinderabzug', 'kinder'],
  ['SozKleinkind_EK', 'Kleinkinderabzug', 'kinder'],
  ['SozZusKinderabzugAbAnzahl3_EK', 'Zusatzabzug ab dem dritten Kind'],
  ['SozKindAlleinerzieher_EK', 'Kinderabzug für Alleinerziehende'],
  ['SozVerheiratet_EK', 'Verheiratetenabzug'],
  ['SozAlleinerzieher_EK', 'Abzug für Alleinerziehende'],
  ['SozLedig_EK', 'Abzug für Alleinstehende'],
  ['SozAlleinEigenemHaushalt_EK', 'Eigener Haushalt'],
  ['SozFamAbzug_EK', 'Familienabzug'],
  ['SozZusAbzug_EK', 'Zusatzabzug'],
  ['SozEntlastung_EK', 'Entlastungsabzug'],
  ['SozBeschEK_EK', 'Abzug für bescheidene Einkommen'],
  ['AbzMiete_EK', 'Mietzinsabzug', 'miete']
];
const ledgerDeductionIndex = new Map(ledgerDeductions.map(([id], index) => [id, index]));

/** estimate before input before flat before law: what the user can replace is shown first */
const sourceRank: Record<TaxDeductionSource, number> = { estimate: 3, input: 2, flat: 1, law: 0 };
const strongerSource = (a: TaxDeductionSource | undefined, b: TaxDeductionSource | undefined) =>
  a === undefined ? b : b === undefined ? a : sourceRank[b] > sourceRank[a] ? b : a;

const joinAnd = (parts: string[]) =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} und ${parts.at(-1)}`;

/**
 * Calculates the table of up to four municipalities (the home municipality and the compared ones)
 * for the user input. Cost: two calculations per municipality (the income of the user and
 * 1'000 francs more for the marginal rate), at most 8 per request. The totals are the values of
 * the map: both use the same household (buildHousehold).
 */
export const calculateTaxMapLedger = async (rawInput: unknown): Promise<TaxMapLedgerResult> => {
  if (!isPlainObject(rawInput)) fail('Invalid request body');
  const body = rawInput as Record<string, unknown>;
  const spec = normalizeTaxMapInput({ ...body, bfs: undefined });
  const { year, income, relationship, children, adjusted, more } = spec;
  const locations = await resolveLocations(body.bfs, year);

  await loadTaxDeductionTables(0, year);
  const household = buildHousehold(spec);
  const more1000 = householdAt(spec, income + marginalStep);
  const results = await calculateTaxesBatch(
    locations.flatMap((location) => [
      toTaxInput(household, location),
      toTaxInput(more1000, location)
    ])
  );
  const at = locations.map((_, i) => results[2 * i]);
  const next = locations.map((_, i) => results[2 * i + 1]);
  const first = at[0];
  const each = (value: (result: TaxResult, index: number) => number) => at.map(value);

  /* gross to net: the same in every municipality */
  const persons: TaxMapLedgerPerson[] = (first.details.grossNetDetails ?? [])
    .map((detail, index) => ({
      person: index + 1,
      age: household.persons[index].age,
      gross: detail.grossIncome,
      ahvIvEo: detail.ahvIvEo,
      alv: detail.alv,
      nbu: detail.nbu,
      pension: detail.pk,
      net: detail.netIncome,
      pensionSource: household.persons[index].pension,
      pillar3aMax: household.persons[index].pillar3a.maximum
    }))
    .filter((person) => person.gross > 0 || person.person === 1);
  const earners = persons.filter((person) => person.gross > 0);
  const both = earners.length > 1;
  const netIncome = first.details.netIncomeCanton;
  const rows: TaxMapLedgerRow[] = [];

  /* income deductions: one row per deduction, summed over persons and children */
  type Sum = {
    bund: number;
    values: number[];
    /** origin per municipality and of the federal value */
    sources: (TaxDeductionSource | undefined)[];
    sourceBund?: TaxDeductionSource;
    /** origin of the row: the first municipality that has it, else the federal one */
    source?: TaxDeductionSource;
    name: string;
  };
  const sums = new Map<string, Sum>();
  at.forEach((result, column) => {
    for (const item of result.details.deductionsIncome) {
      let sum = sums.get(item.id);
      if (!sum) {
        sum = {
          bund: 0,
          values: locations.map(() => 0),
          sources: locations.map(() => undefined),
          name: item.name
        };
        sums.set(item.id, sum);
      }
      sum.values[column] += item.amountCanton;
      if (item.amountCanton > 0) {
        sum.sources[column] = strongerSource(sum.sources[column], item.source);
      }
      // the federal deductions are the same in every municipality: taken from the first one
      if (column === 0) {
        sum.bund += item.amountBund;
        if (item.amountBund > 0) sum.sourceBund = strongerSource(sum.sourceBund, item.sourceBund);
      }
    }
  });
  const rowSource = (sum: Sum) => sum.sources.find((source) => source) ?? sum.sourceBund;

  const federal = (id: string) => federalDeductionItem(year, id);
  // only dependent children count (minors and adult children in education, as in the engine)
  const allKids = Array.from({ length: children }, (_, i) => more.kids?.[i] ?? {});
  const kids = allKids.filter((kid) => {
    const age = kid.age ?? taxMapDefaults.childAge;
    return age < 18 || (kid.education ?? true);
  });
  const independentKids = allKids.length - kids.length;
  const kidAges = kids.map((kid) => kid.age ?? taxMapDefaults.childAge);
  const agesEntered = kids.some((kid) => kid.age !== undefined);
  const cantonsOf = (values: number[]) =>
    joinAnd([
      ...new Set(locations.filter((_, i) => values[i] > 0).map((location) => location.Canton))
    ]);

  const noteOf = (id: string, sum: Sum): string | undefined => {
    const differs = sum.values.some((value) => Math.round(value) !== Math.round(sum.bund));
    switch (id) {
      case 'HauptErw_EK': {
        if (sum.source === 'input')
          return 'Deine tatsächlichen Kosten, wo sie höher sind als die Pauschale';
        const item = federal(id);
        const flat = item
          ? `Pauschale${both ? ' je Person' : ''}: ${String(item.percent).replace('.', ',')} % vom Nettolohn, mind. ${chfText(item.minimum)}, höchstens ${chfText(item.maximum)}`
          : 'Pauschale statt deiner tatsächlichen Kosten';
        return differs ? `${flat}; Kantone teils anders` : flat;
      }
      case 'Fahrkosten_EK': {
        const item = federal(id);
        return item?.maximum
          ? `Der Bund lässt höchstens ${chfText(item.maximum)} zu, die Kantone teils mehr`
          : undefined;
      }
      case 'Custom_Meal_EK':
        return 'Mehrkosten, wenn du nicht zu Hause essen kannst';
      case 'S3a_EK': {
        const parts = household.persons
          .map((facts, index) => ({ facts, index }))
          .filter(({ facts }) => facts.pillar3a.applied > 0)
          .map(({ facts, index }) => {
            const capped = facts.pillar3a.entered >= facts.pillar3a.maximum;
            const amount = `${chfText(facts.pillar3a.applied)}${capped ? ' (Maximum)' : ''}`;
            return both || index > 0 ? `Person ${index + 1}: ${amount}` : capped ? 'Maximum' : '';
          })
          .filter(Boolean);
        return parts.join(' · ') || undefined;
      }
      case 'KKSpar_EK': {
        const adults = relationship === 'm' ? 2 : 1;
        const entered = more.premiums !== undefined;
        let total = more.premiums ?? adults * taxMapDefaults.premiumAdult;
        total += !kids.length
          ? 0
          : (more.premiumsKids ??
            kidAges.reduce(
              (acc, age) =>
                acc + (age < 18 ? taxMapDefaults.premiumMinorChild : taxMapDefaults.premiumAdult),
              0
            ));
        const estimated = sum.source === 'estimate';
        const what = estimated
          ? `Annahme${entered || more.premiumsKids !== undefined ? ' (teils)' : ''}: Prämien von zusammen ${chfText(total)}`
          : `Prämien ${chfText(total)}`;
        return `${what}; jeder Kanton begrenzt den Abzug anders`;
      }
      case 'Custom_DeptInterest_EK': {
        const entered = more.home?.interest ?? 0;
        const capped = [sum.bund, ...sum.values].some((value) => value + 0.5 < entered);
        return capped
          ? `Abziehbar bis zum Eigenmietwert plus ${chfText(debtInterestAllowance)}`
          : 'Hypothekarzinsen';
      }
      case 'Custom_MaintenanceCostsRealEstate_EK': {
        const cells = [sum.sourceBund, ...sum.sources];
        if (!cells.includes('flat')) return 'Deine tatsächlichen Kosten';
        // without a year of construction: the ESTV assumption (defaultBuildingAge: 11 to 20 years)
        const age =
          more.home?.built === undefined
            ? 'Gebäude angenommen 11–20 Jahre alt'
            : `Baujahr ${more.home.built}`;
        const flat = `Pauschale in % des Eigenmietwerts, je nach Kanton und Alter (${age})`;
        return cells.includes('input') ? `${flat}; wo höher: deine tatsächlichen Kosten` : flat;
      }
      case 'Custom_OtherDeductions_Person_EK':
      case 'Custom_OtherDeductions_General_EK':
        return 'In voller Höhe abgezogen, ohne die Grenzen einzelner Kantone';
      case 'FremdBetr_EK': {
        const item = federal(id);
        return item?.maximum
          ? `Kita, Hort, Tagesfamilie; der Bund lässt höchstens ${chfText(item.maximum)} je Kind zu`
          : 'Kita, Hort, Tagesfamilie';
      }
      case 'EigenBetr_EK':
        return `Für Kinder ohne Fremdbetreuung, nur ${cantonsOf(sum.values)}`;
      case 'ZweitVerdiener_EK':
        return 'Weil ihr beide verdient';
      case 'SozKind_EK': {
        const count = kids.length === 1 ? '1 Kind' : `${kids.length} Kinder`;
        return agesEntered
          ? `${count}, ${joinAnd(kidAges.map(String))} Jahre`
          : `${count}, Alter angenommen: ${taxMapDefaults.childAge} Jahre`;
      }
      case 'SozVerheiratet_EK':
        return 'Sozialabzug für Ehepaare';
      case 'SozLedig_EK':
      case 'SozAlleinerzieher_EK':
        return 'Sozialabzug des Kantons';
      case 'AbzMiete_EK':
        // Zug: tenants only; Vaud: also owners, with the imputed rental value
        if (more.home) return 'Nur Waadt: Teil des Eigenmietwerts über 20 % des Reineinkommens';
        return sum.source === 'estimate'
          ? 'Nur Zug und Waadt; Annahme: Miete von 25 % des Nettolohns'
          : `Nur Zug und Waadt; Miete ${chfText(more.rent ?? 0)}`;
      default:
        // a deduction only some of the compared cantons know
        return sum.bund === 0 && sum.values.some((value) => value === 0)
          ? `Gibt es nur in ${cantonsOf(sum.values)}`
          : undefined;
    }
  };

  rows.push({
    id: 'net',
    section: 'income',
    kind: 'net',
    label: 'Nettolohn',
    note: both ? 'Beide Personen zusammen' : undefined,
    bund: first.details.netIncomeBund,
    values: each(() => netIncome)
  });
  if (more.home) {
    const bundDiffers = more.home.rentalValueBund !== undefined;
    rows.push({
      id: 'rentalValue',
      section: 'income',
      kind: 'net',
      label: 'Eigenmietwert',
      note: bundDiffers
        ? 'Dein Wert, überall gleich angenommen; Bund mit eigenem Wert'
        : 'Dein Wert, überall gleich angenommen',
      source: 'input',
      edit: 'eigentum',
      bund: first.details.rentalValueBund ?? 0,
      values: each((r) => r.details.rentalValueCanton ?? 0)
    });
  }
  const order = (id: string) => ledgerDeductionIndex.get(id) ?? ledgerDeductions.length;
  // the two "other deductions" of the engine (per person, household) are one row
  const merged = new Map<string, Sum>();
  for (const [id, sum] of sums) {
    const key =
      id === 'Custom_OtherDeductions_Person_EK' ? 'Custom_OtherDeductions_General_EK' : id;
    const target = merged.get(key);
    if (!target) merged.set(key, sum);
    else {
      target.bund += sum.bund;
      target.values = target.values.map((value, i) => value + sum.values[i]);
      target.sources = target.sources.map((source, i) => strongerSource(source, sum.sources[i]));
      target.sourceBund = strongerSource(target.sourceBund, sum.sourceBund);
    }
  }
  for (const sum of merged.values()) sum.source = rowSource(sum);
  [...merged.entries()]
    .sort(([a], [b]) => order(a) - order(b))
    .forEach(([id, sum]) => {
      if (!(sum.bund > 0) && !sum.values.some((value) => value > 0)) return;
      const known = ledgerDeductions[order(id)];
      const source = sum.source ?? 'law';
      const row: TaxMapLedgerRow = {
        id,
        section: 'income',
        kind: 'deduction',
        label: known?.[1] ?? sum.name,
        note: noteOf(id, sum),
        source,
        // an owner's rent deduction (VD) is based on the imputed rental value
        edit: id === 'AbzMiete_EK' && more.home ? 'eigentum' : known?.[2],
        bund: sum.bund,
        values: sum.values
      };
      // the origin per cell where it is not the one of the row
      if (sum.sources.some((cell) => cell && cell !== source)) {
        row.sources = sum.sources.map((cell) => cell ?? null);
      }
      if (sum.sourceBund && sum.sourceBund !== source) row.sourceBund = sum.sourceBund;
      rows.push(row);
    });
  /* wealth */
  const ownHome = household.input.ownHome;
  const homeValue = ownHome?.taxValue ?? 0;
  // other debts above the other assets (negative, only with a home) and the mortgage count up to
  // the assets: the shown parts add up to the net wealth, which is not negative
  const wealth = Math.max(household.input.fortune, -homeValue);
  const mortgage = Math.max(0, Math.min(ownHome?.mortgage ?? 0, wealth + homeValue));
  const netWealth = wealth + homeValue - mortgage;
  const wealthNote = !ownHome
    ? 'Vermögen minus Schulden'
    : household.input.fortune < 0
      ? wealth > household.input.fortune
        ? 'Übrige Schulden zählen höchstens bis zum Vermögen'
        : 'Übrige Schulden über dem übrigen Vermögen'
      : 'Ohne Eigenheim und Hypothek';
  if (household.input.fortune !== 0 || homeValue > 0 || (ownHome?.mortgage ?? 0) > 0) {
    rows.push({
      id: 'wealth',
      section: 'wealth',
      kind: 'net',
      label: ownHome ? 'Übriges Reinvermögen' : 'Reinvermögen',
      note: wealthNote,
      source: 'input',
      edit: 'verm',
      bund: null,
      values: each(() => wealth)
    });
    if (ownHome) {
      rows.push({
        id: 'homeValue',
        section: 'wealth',
        kind: 'net',
        label: 'Steuerwert Eigenheim',
        note: 'Dein Wert, überall gleich angenommen',
        source: 'input',
        edit: 'eigentum',
        bund: null,
        values: each(() => homeValue)
      });
      rows.push({
        id: 'mortgage',
        section: 'wealth',
        kind: 'deduction',
        label: 'Hypothek',
        note:
          mortgage < (ownHome.mortgage ?? 0)
            ? 'Schulden zählen höchstens bis zum Vermögen'
            : 'Schulden werden vom Vermögen abgezogen',
        source: 'input',
        edit: 'eigentum',
        bund: null,
        values: each(() => mortgage)
      });
    }
    rows.push({
      id: 'wealthAllowance',
      section: 'wealth',
      kind: 'deduction',
      label: 'Freibeträge Vermögen',
      note: 'Sozialabzüge des Kantons',
      source: 'law',
      bund: null,
      // not more than the wealth: the taxable wealth is not negative
      values: each((r) => netWealth - r.details.taxableFortuneCanton)
    });
    rows.push({
      id: 'taxableWealth',
      section: 'wealth',
      kind: 'result',
      label: 'Steuerbares Vermögen',
      note: 'Der Bund kennt keine Vermögenssteuer',
      bund: null,
      values: each((r) => r.details.taxableFortuneCanton)
    });
  }

  /* taxes by level */
  const bund = first.taxesIncomeBund;
  // the city of Basel levies no municipal tax: the data splits the cantonal tax in two halves
  const isBasel = (index: number) => locations[index].BfsID === baselBfs;
  const confessions = household.input.persons
    .map((person) => person.confession)
    .filter((confession) => confession !== 'other');
  const confessionNames: Record<string, string> = {
    protestant: 'evangelisch-reformiert',
    roman: 'römisch-katholisch',
    christ: 'christkatholisch'
  };
  const rule = 'Hier gelten zusätzliche Regeln des Kantons';
  /** einfache Steuer × Steuerfuss = Steuer, within a franc of rounding */
  const multiplies = (simple: number, rate: number, tax: number) =>
    Math.abs((simple * rate) / 100 - tax) <= 1;
  /** Cantons of the municipalities where a multiplication does not give the tax */
  const inexactNote = (flags: boolean[]) => {
    if (!flags.some(Boolean)) return '';
    const where = joinAnd([
      ...new Set(locations.filter((_, i) => flags[i]).map((location) => location.Canton))
    ]);
    return ` ${rule} (${where}, mit * markiert): Abzüge vom Steuerbetrag, Zuschläge oder eine Höchstbelastung. Darum ergibt einfache Steuer mal Steuerfuss dort nicht genau den Betrag.`;
  };
  const basisOf = (r: TaxResult) => r.details.basis;
  /** The simple tax the multipliers of the table apply to: income and wealth, cantonal tariff */
  const simple = each((r) => {
    const basis = basisOf(r);
    return basis ? basis.simpleIncomeCanton + basis.simpleFortuneCanton : 0;
  });
  const cantonTax = each(
    (r, i) =>
      r.taxesIncomeCanton +
      r.taxesFortuneCanton +
      (isBasel(i) ? r.taxesIncomeCity + r.taxesFortuneCity : 0)
  );
  const cityTax = each((r, i) => (isBasel(i) ? 0 : r.taxesIncomeCity + r.taxesFortuneCity));
  const churchTax = each((r) => r.taxesIncomeChurch + r.taxesFortuneChurch);
  const cantonRate = each((r, i) => {
    const basis = basisOf(r);
    return basis ? basis.rateIncomeCanton + (isBasel(i) ? basis.rateIncomeCity : 0) : 0;
  });
  const cityRate = each((r, i) => (isBasel(i) ? 0 : (basisOf(r)?.rateIncomeCity ?? 0)));
  const churchRate = each((r, i) => (churchTax[i] ? (basisOf(r)?.rateIncomeChurch ?? 0) : 0));
  const cantonInexact = cantonRate.map((rate, i) => !multiplies(simple[i], rate, cantonTax[i]));
  const cityInexact = cityRate.map(
    (rate, i) => rate > 0 && !multiplies(simple[i], rate, cityTax[i])
  );
  const churchInexact = churchRate.map(
    (rate, i) => rate > 0 && !multiplies(simple[i], rate, churchTax[i])
  );
  const withFlags = (flags: boolean[]) => (flags.some(Boolean) ? { inexact: flags } : {});

  rows.push({
    id: 'groupBund',
    section: 'taxes',
    kind: 'group',
    label: 'Bund',
    bund: null,
    values: each(() => 0)
  });
  rows.push({
    id: 'taxableIncomeBund',
    section: 'taxes',
    kind: 'result',
    label: 'Steuerbares Einkommen',
    note: 'Der Bund rechnet mit eigenen Abzügen. Darum ist sein steuerbares Einkommen ein anderes als das des Kantons, aber überall in der Schweiz dasselbe.',
    bund: first.details.taxableIncomeBund,
    values: each(() => first.details.taxableIncomeBund)
  });
  rows.push({
    id: 'taxBund',
    section: 'taxes',
    kind: 'tax',
    label: 'Direkte Bundessteuer',
    note: [
      'Eigener Tarif des Bundes, ohne Steuerfuss: in jeder Gemeinde gleich',
      kids.length > 0
        ? `Nach Abzug von ${chfText(getBundTaxReductionPerChild(year))} je Kind vom Steuerbetrag`
        : '',
      independentKids > 0
        ? `${independentKids === 1 ? 'Ein volljähriges Kind' : `${independentKids} volljährige Kinder`} ohne Ausbildung ${independentKids === 1 ? 'zählt' : 'zählen'} steuerlich nicht mehr: kein Kinderabzug, kein Elterntarif`
        : ''
    ]
      .filter(Boolean)
      .join('. '),
    source: 'law',
    bund,
    values: each(() => bund)
  });
  rows.push({
    id: 'groupCanton',
    section: 'taxes',
    kind: 'group',
    label: 'Kanton und Gemeinde',
    bund: null,
    values: each(() => 0)
  });
  rows.push({
    id: 'taxableIncome',
    section: 'taxes',
    kind: 'result',
    label: 'Steuerbares Einkommen',
    note: 'Nach den Abzügen des Kantons. Kanton und Gemeinde rechnen mit demselben Betrag.',
    bund: null,
    values: each((r) => r.details.taxableIncomeCanton)
  });
  rows.push({
    id: 'simpleTax',
    section: 'taxes',
    kind: 'basis',
    label: 'Einfache Steuer',
    note: `Was der Tarif des Kantons auf dem steuerbaren Einkommen${wealth > 0 ? ' und Vermögen' : ''} ergibt. Kanton, Gemeinde und Kirche erheben davon je ihren Steuerfuss: einfache Steuer mal Steuerfuss gleich Steuer.`,
    source: 'law',
    bund: null,
    values: simple
  });
  rows.push({
    id: 'rateCanton',
    section: 'taxes',
    kind: 'factor',
    op: '×',
    label: 'Steuerfuss Kanton',
    note: `Im ganzen Kanton gleich, jedes Jahr vom Kanton festgelegt.${inexactNote(cantonInexact)}`,
    source: 'law',
    bund: null,
    values: cantonRate,
    ...withFlags(cantonInexact)
  });
  rows.push({
    id: 'taxCanton',
    section: 'taxes',
    kind: 'tax',
    op: '=',
    label: 'Kantonssteuer',
    note: netWealth > 0 ? 'Einkommen und Vermögen' : undefined,
    source: 'law',
    bund: null,
    values: cantonTax
  });
  rows.push({
    id: 'rateCity',
    section: 'taxes',
    kind: 'factor',
    op: '×',
    label: 'Steuerfuss Gemeinde',
    note: `Legt jede Gemeinde selbst fest: der Grund, warum die Steuern im selben Kanton verschieden hoch sind.${inexactNote(cityInexact)}`,
    source: 'law',
    bund: null,
    values: cityRate,
    ...withFlags(cityInexact)
  });
  rows.push({
    id: 'taxCity',
    section: 'taxes',
    kind: 'tax',
    op: '=',
    label: 'Gemeindesteuer',
    note: locations.some((_, i) => isBasel(i))
      ? 'Die Stadt Basel erhebt keine eigene Gemeindesteuer'
      : undefined,
    source: 'law',
    bund: null,
    values: cityTax
  });
  // the confession counts as entered once it is part of the request (also "none")
  const confessionEntered = (more.persons ?? []).some((person) => person.confession !== undefined);
  if (churchRate.some((rate) => rate > 0)) {
    rows.push({
      id: 'rateChurch',
      section: 'taxes',
      kind: 'factor',
      op: '×',
      label: 'Steuerfuss Kirche',
      note: `Steuerfuss der Kirchgemeinde deiner Konfession.${inexactNote(churchInexact)}`,
      source: 'law',
      bund: null,
      values: churchRate,
      ...withFlags(churchInexact)
    });
  }
  rows.push({
    id: 'taxChurch',
    section: 'taxes',
    kind: 'tax',
    op: churchRate.some((rate) => rate > 0) ? '=' : undefined,
    label: 'Kirchensteuer',
    note: confessions.length
      ? [...new Set(confessions.map((confession) => confessionNames[confession]))].join(', ')
      : 'Konfessionslos: keine Kirchensteuer',
    source: confessions.length || confessionEntered ? 'input' : 'estimate',
    edit: 'p1',
    bund: null,
    values: churchTax
  });
  if (at.some((r) => r.taxesPersonnel !== 0)) {
    rows.push({
      id: 'taxPersonal',
      section: 'taxes',
      kind: 'tax',
      label: 'Personalsteuer',
      note: 'Fester Betrag pro Person',
      source: 'law',
      bund: null,
      values: each((r) => r.taxesPersonnel)
    });
  }
  if (at.some((r) => r.taxesCredit !== 0)) {
    rows.push({
      id: 'taxCredit',
      section: 'taxes',
      kind: 'credit',
      label: 'Kinder-Gutschrift',
      note: 'Vom Steuerbetrag abgezogen',
      source: 'law',
      bund: null,
      values: each((r) => r.taxesCredit)
    });
  }
  rows.push({
    id: 'total',
    section: 'taxes',
    kind: 'total',
    label: 'Steuern pro Jahr',
    bund: null,
    values: each((r) => r.taxesTotalNet)
  });
  if (income > 0) {
    rows.push({
      id: 'effectiveRate',
      section: 'taxes',
      kind: 'rate',
      label: 'Steuerbelastung',
      note: 'Steuern geteilt durch Bruttolohn',
      bund: null,
      values: each((r) => Math.round((r.taxesTotalNet / income) * 10000) / 100)
    });
  }
  rows.push({
    id: 'marginalRate',
    section: 'taxes',
    kind: 'rate',
    label: 'Grenzsteuersatz',
    note: 'Von 1’000 Franken mehr Lohn',
    bund: null,
    values: each(
      (r, i) => Math.round(((next[i].taxesTotalNet - r.taxesTotalNet) / marginalStep) * 1000) / 10
    )
  });

  return {
    year,
    income,
    relationship,
    children,
    adjusted,
    persons,
    bund,
    columns: locations.map((location, i) => ({
      bfs: location.BfsID,
      canton: location.Canton,
      total: at[i].taxesTotalNet
    })),
    rows
  };
};
