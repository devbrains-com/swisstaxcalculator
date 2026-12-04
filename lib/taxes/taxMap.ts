import { taxMapGeometryYears } from './taxMapYears';
import { dataFileExists } from './data/loader';
import { getParsedTaxYears } from './helpers';
import { loadLocations } from './location';
import { estimateBvgEmployeeContribution, isBvgInsured } from './socialSecurity';
import { TaxInput, TaxRelationship } from './typesClient';
import { calculateTaxesBatch, TaxInputError } from '.';

/** Input of the tax map: only what the user entered */
export interface TaxMapInput {
  year?: number;
  /** BFS number of the home municipality (optional: the taxes do not depend on it) */
  bfs?: number | null;
  /** Yearly gross income of the household (default: 100'000) */
  income?: number;
  relationship?: Extract<TaxRelationship, 's' | 'm'>;
  children?: number;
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

export const taxMapDefaultIncome = 100000;
const maxIncome = 100_000_000;

const fail = (message: string): never => {
  throw new TaxInputError(message);
};

const cantonIds = Array.from({ length: 26 }, (_, i) => i + 1);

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

/**
 * Validates the user input (shape and types first: nothing is converted) and fills in the
 * defaults. Every invalid input is a TaxInputError (HTTP 400).
 */
export const normalizeTaxMapInput = (input: unknown) => {
  if (!isPlainObject(input)) fail('Invalid request body');
  const body = input as Record<string, unknown>;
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
  return {
    year,
    bfs,
    income: Math.round(income as number),
    relationship: relationship as 's' | 'm',
    children
  };
};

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
    locations = {
      year,
      version: `${year}-${hash(bfs.join(','))}`,
      bfs,
      name: list.map((location) => location.BfsName),
      canton: list.map((location) => location.Canton)
    };
    locationsByYear.set(year, locations);
  }
  return locations;
};

/** Age of the earner: decides about the pension fund contributions (no age input yet) */
export const taxMapAge = 40;

/**
 * Simple case: an employee with a gross salary and the minimal pension fund contributions of
 * the BVG, no church, no wealth; married = single earner.
 */
const toTaxInput = (
  location: { BfsID: number; CantonID: number },
  year: number,
  income: number,
  relationship: 's' | 'm',
  children: number
): TaxInput => {
  // below the entry threshold of the BVG there is no pension fund: no contributions, and the
  // person counts as not insured (pillar 3a limit, insurance deduction of some cantons)
  const insured = isBvgInsured(income, taxMapAge, year);
  const persons: TaxInput['persons'] = [
    {
      age: taxMapAge,
      confession: 'other',
      incomeType: 'gross',
      income,
      pensionFund: insured,
      pkDeduction: insured ? estimateBvgEmployeeContribution(income, taxMapAge, year) : 0
    }
  ];
  if (relationship === 'm') {
    persons.push({
      age: taxMapAge,
      confession: 'other',
      incomeType: 'gross',
      income: 0,
      pensionFund: false
    });
  }
  return {
    calculationType: 'incomeAndWealth',
    relationship,
    locationId: location.BfsID,
    cantonId: location.CantonID,
    year,
    children,
    fortune: 0,
    persons
  };
};

/** Calculates the taxes of the user input in every municipality of the year (one batch) */
export const calculateTaxMap = async (rawInput: unknown): Promise<TaxMapResult> => {
  const { year, bfs, income, relationship, children } = normalizeTaxMapInput(rawInput);
  const locations = (await loadLocations(year)).list;
  const { version } = await getTaxMapLocations(year);
  if (bfs !== null && !locations.some((location) => location.BfsID === bfs)) {
    fail(`Municipality ${bfs} does not exist in ${year}`);
  }

  const inputs = locations.map((location) =>
    toTaxInput(location, year, income, relationship, children)
  );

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
export const calculateTaxMapDetail = async (rawInput: unknown): Promise<TaxMapDetailResult> => {
  if (!isPlainObject(rawInput)) fail('Invalid request body');
  const body = rawInput as Record<string, unknown>;
  const { year, income, relationship, children } = normalizeTaxMapInput({
    ...body,
    bfs: undefined
  });
  const raw = body.bfs;
  const ids = (Array.isArray(raw) ? raw : [raw]) as number[];
  if (ids.length < 1 || ids.length > taxMapDetailMaxLocations) fail('Invalid municipalities');
  if (!ids.every((id) => typeof id === 'number' && Number.isInteger(id) && id > 0))
    fail('Invalid municipalities');
  if (new Set(ids).size !== ids.length) fail('Duplicate municipality');
  const byBfs = new Map((await loadLocations(year)).list.map((l) => [l.BfsID, l]));
  const locations = ids.map(
    (id) => byBfs.get(id) ?? fail(`Municipality ${id} does not exist in ${year}`)
  );

  const max = curveMaxIncome(income);
  const incomes = Array.from({ length: curveSteps }, (_, i) => ((i + 1) * max) / curveSteps);
  // the curve and two more incomes for the marginal rate at the income of the user
  const grid = [...incomes, income, income + marginalStep];
  const results = await calculateTaxesBatch(
    locations.flatMap((location) =>
      grid.map((gross) => toTaxInput(location, year, gross, relationship, children))
    )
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
  return { year, income, relationship, children, incomes, series };
};
