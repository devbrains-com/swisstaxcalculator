import { columnsOf, CompareMapResult, TaxColumns } from './compareMap';
import {
  getContinuityTargets,
  loadContinuityFile,
  loadMunicipalityContinuity,
  MunicipalityContinuity
} from './continuity';
import { loadTaxDeductionTables } from './deduction/provider';
import { getParsedTaxYears } from './helpers';
import { loadLocations } from './location';
import {
  buildHousehold,
  deductionLabel,
  getTaxMapLocations,
  Household,
  isCompleteTaxYear,
  normalizeTaxMapInput,
  summarizePersons,
  taxMapGeometryYears,
  TaxMapInput,
  TaxMapPersonSummary,
  TaxMapSpec,
  toTaxInput
} from './taxMap';
import { TaxInput, TaxResult } from './typesClient';
import { yearMapYearsOf, YearMapYears } from './yearMapYears';
import { calculateTaxesBatch, TaxInputError } from '.';

/**
 * The year comparison (/jahresvergleich): what the same household pays in taxes in the tax year B
 * (`to`) and paid in the tax year A (`from`), in every municipality. The page shows B − A on the
 * map of year B (the compare mode, lib/steuerkarte/compare.ts: a = year B, b = year A).
 *
 * - The household is the one of the income map (the same inputs and the same engine household,
 *   buildHousehold), built once per year: the same gross salary and the same entered amounts in
 *   both years (nominal: nothing is adjusted for inflation), the assumptions of the year (the
 *   legal minimum of the pension fund, the maximum of pillar 3a, the flat deductions).
 * - Year A on the municipalities of year B: municipalities merge and change their number
 *   (lib/taxes/continuity.ts). A municipality of B that continues several municipalities of A
 *   gets the average of the taxes **calculated** in each of them, weighted by their residents
 *   (`weights`); nothing is interpolated between multipliers.
 * - Cost: one batch per year. A batch is kept per year and household (`columnsOfYear`), so
 *   another year A costs one batch, and going back to a year costs none.
 */

/** The request: the inputs of the income map, and the two years (default: the latest pair) */
export interface YearMapInput extends Omit<TaxMapInput, 'year'> {
  /** Year A: a complete tax year before `to` (default: the year before) */
  from?: number;
  /** Year B: a tax year with complete data and map geometry (default: the latest) */
  to?: number;
}

/** Taxes of year B (a) and of year A on the municipalities of year B (b) */
export interface YearMapResult extends CompareMapResult {
  /** Year A (`year` is year B: the year of the municipalities, the geometry and the page) */
  from: number;
  /** The years A can be for this year B, ascending */
  fromYears: number[];
  income: number;
  relationship: 's' | 'm';
  children: number;
  adjusted: number;
  /** The persons of the household as calculated for year B */
  persons: TaxMapPersonSummary[];
  /**
   * Municipalities (column index) that continue several municipalities of year A: their number.
   * The value of year A is the average of those municipalities, weighted by their residents
   */
  merged: Record<number, number>;
  /** Columns that received a part of another municipality since year A (not in the average) */
  partial: number[];
  /** Columns whose tax record of year A is one the BFS had ended before (a stale ESTV list) */
  stale: number[];
  /** Columns whose tax record of year A is most likely an error of the source (suspectRecordOf) */
  suspect: number[];
}

const fail = (message: string): never => {
  throw new TaxInputError(message);
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/* ───────────────────────────── years ───────────────────────────── */

let yearsPromise: Promise<YearMapYears> | undefined;

/** The years of the comparison from the data on disk (rules: yearMapYears.ts) */
export const getYearMapYears = () =>
  (yearsPromise ??= (async () => {
    const targets = getContinuityTargets();
    const files = await Promise.all(targets.map((target) => loadContinuityFile(target)));
    const mapped = new Map(
      targets.map((target, i) => [target, Object.keys(files[i].years).map(Number)])
    );
    return yearMapYearsOf({
      geometry: taxMapGeometryYears,
      complete: getParsedTaxYears().filter(isCompleteTaxYear),
      continuity: (to) => mapped.get(to) ?? []
    });
  })());

const optionalYear = (value: unknown, name: string) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value)) fail(`Invalid ${name}`);
  return value as number;
};

/**
 * Validates a request: the years first (only pairs the map can show: a year that is not complete,
 * like 2027 today, is rejected), then the household by the rules of the income map. Every invalid
 * input is a TaxInputError (HTTP 400).
 */
export const normalizeYearMapInput = async (input: unknown) => {
  if (!isPlainObject(input)) fail('Invalid request body');
  const { from: rawFrom, to: rawTo, ...household } = input as Record<string, unknown>;
  // the years of this map are `from` and `to`
  if ('year' in household) fail('Unknown field year');
  const years = await getYearMapYears();
  const to = optionalYear(rawTo, 'year to') ?? years.latest;
  if (to === undefined || !years.to.includes(to)) fail(`Tax year ${to} is not supported`);
  const fromYears = years.fromOf(to as number);
  const from = optionalYear(rawFrom, 'year from') ?? years.defaultFromOf(to as number);
  if (from === undefined || !fromYears.includes(from)) {
    fail(`Tax year ${from} can not be compared with ${to}`);
  }
  const spec = normalizeTaxMapInput({ ...household, year: to });
  return { ...spec, from: from as number, fromYears };
};

export type YearMapSpec = Awaited<ReturnType<typeof normalizeYearMapInput>>;

/**
 * The household in a tax year: the same inputs, with what the year can not have capped. A home
 * built after the year counts as new in it (the flat maintenance rate of the newest buildings).
 */
const specOfYear = (spec: YearMapSpec, year: number): Omit<TaxMapSpec, 'bfs' | 'adjusted'> => {
  const { income, relationship, children, more } = spec;
  const built = more.home?.built;
  return {
    year,
    income,
    relationship,
    children,
    more:
      more.home && built !== undefined && built > year
        ? { ...more, home: { ...more.home, built: year } }
        : more
  };
};

/** The engine households of both years (the federal deduction tables of both are loaded) */
const householdsOf = async (spec: YearMapSpec) => {
  await Promise.all([loadTaxDeductionTables(0, spec.year), loadTaxDeductionTables(0, spec.from)]);
  return {
    to: buildHousehold(specOfYear(spec, spec.year)),
    from: buildHousehold(specOfYear(spec, spec.from))
  };
};

/* ───────────────────── year A on the municipalities of year B ───────────────────── */

/**
 * The municipalities of year A a municipality of year B continues, with their shares (summing to
 * 1): the residents of each (continuity `weights`); equal shares where a population is missing.
 */
export const yearShares = (
  continuity: Pick<MunicipalityContinuity, 'predecessors' | 'weights'>,
  target: number
): [bfs: number, share: number][] => {
  const weights = continuity.weights(target);
  if (weights) return weights;
  const from = continuity.predecessors(target);
  return from.map((id) => [id, 1 / from.length]);
};

/** The taxes of one municipality by recipient */
export interface YearTaxes {
  bund: number;
  canton: number;
  city: number;
  church: number;
  personal: number;
  /** What the total differs from the sum of the recipients by: tax credits (negative) */
  credit: number;
  total: number;
}

/**
 * The average of the taxes of several municipalities, weighted by their shares: every recipient
 * in whole francs, and a total that is their sum (so the lines of a table add up; it can differ
 * from the rounded average of the totals by a franc or two).
 */
export const weightedTaxes = (
  items: (Omit<YearTaxes, 'credit'> & { share: number })[]
): YearTaxes => {
  const sum = (of: (item: Omit<YearTaxes, 'credit'>) => number) =>
    Math.round(items.reduce((total, item) => total + item.share * of(item), 0));
  const parts = {
    bund: sum((item) => item.bund),
    canton: sum((item) => item.canton),
    city: sum((item) => item.city),
    church: sum((item) => item.church),
    personal: sum((item) => item.personal),
    credit: sum(
      (item) => item.total - item.bund - item.canton - item.city - item.church - item.personal
    )
  };
  return {
    ...parts,
    total: parts.bund + parts.canton + parts.city + parts.church + parts.personal + parts.credit
  };
};

/** How the columns of year A become columns of year B */
export interface YearMapping {
  /** Per column of year B: the columns of year A it continues, with their shares */
  sources: [column: number, share: number][][];
  merged: Record<number, number>;
  partial: number[];
  stale: number[];
  suspect: number[];
}

/**
 * The mapping of the municipalities `fromIds` of year A (in the order of their columns) onto the
 * municipalities `toIds` of year B. Every municipality of B needs a predecessor. `isSuspect`: the
 * tax record of a municipality of year A is most likely wrong.
 */
export const createYearMapping = (
  continuity: Pick<
    MunicipalityContinuity,
    'predecessors' | 'weights' | 'partialTerritory' | 'staleSince'
  >,
  fromIds: readonly number[],
  toIds: readonly number[],
  isSuspect: (id: number) => boolean = () => false
): YearMapping => {
  const columnOf = new Map(fromIds.map((id, index) => [id, index]));
  const mapping: YearMapping = { sources: [], merged: {}, partial: [], stale: [], suspect: [] };
  toIds.forEach((target, index) => {
    const shares = yearShares(continuity, target);
    if (!shares.length) throw new Error(`Municipality ${target} has no predecessor`);
    mapping.sources.push(
      shares.map(([id, share]) => {
        const column = columnOf.get(id);
        if (column === undefined) throw new Error(`Municipality ${id} has no taxes`);
        return [column, share];
      })
    );
    if (shares.length > 1) mapping.merged[index] = shares.length;
    if (continuity.partialTerritory(target).length) mapping.partial.push(index);
    if (shares.some(([id]) => continuity.staleSince(id) !== undefined)) mapping.stale.push(index);
    if (shares.some(([id]) => isSuspect(id))) mapping.suspect.push(index);
  });
  return mapping;
};

/** The taxes of year A (columns of its municipalities) on the municipalities of year B */
export const mapYearColumns = (from: TaxColumns, mapping: YearMapping): TaxColumns => {
  const n = mapping.sources.length;
  const mapped: TaxColumns = {
    bund: from.bund,
    canton: new Array(n),
    city: new Array(n),
    church: new Array(n),
    personal: new Array(n),
    total: new Array(n)
  };
  mapping.sources.forEach((sources, i) => {
    if (sources.length === 1) {
      // the same municipality (or its one predecessor): its taxes as calculated
      const column = sources[0][0];
      mapped.canton[i] = from.canton[column];
      mapped.city[i] = from.city[column];
      mapped.church[i] = from.church[column];
      mapped.personal[i] = from.personal[column];
      mapped.total[i] = from.total[column];
      return;
    }
    const taxes = weightedTaxes(
      sources.map(([column, share]) => ({
        share,
        bund: from.bund,
        canton: from.canton[column],
        city: from.city[column],
        church: from.church[column],
        personal: from.personal[column],
        total: from.total[column]
      }))
    );
    mapped.canton[i] = taxes.canton;
    mapped.city[i] = taxes.city;
    mapped.church[i] = taxes.church;
    mapped.personal[i] = taxes.personal;
    mapped.total[i] = taxes.total;
  });
  return mapped;
};

const mappings = new Map<string, Promise<YearMapping>>();

/** The mapping of a pair of years (built once) */
const yearMappingOf = (from: number, to: number) => {
  const key = `${from}>${to}`;
  let mapping = mappings.get(key);
  if (!mapping) {
    mapping = (async () => {
      const [targets, sources, continuity] = await Promise.all([
        getTaxMapLocations(to),
        loadLocations(from),
        loadMunicipalityContinuity(from, to)
      ]);
      return createYearMapping(
        continuity,
        sources.list.map((location) => location.BfsID),
        targets.bfs,
        (id) => suspectRecordOf(from, id) !== undefined
      );
    })();
    mappings.set(key, mapping);
    mapping.catch(() => mappings.delete(key));
  }
  return mapping;
};

/* ───────────────────────────── batches ───────────────────────────── */

/**
 * The batches kept: one per tax year and household (about 100 KB each). The year comparison asks
 * for two per request and changes one of them at a time (another year A, or the same pair after
 * a detour), so most requests calculate one batch or none.
 */
const COLUMN_CACHE_SIZE = 48;
const columnCache = new Map<string, Promise<TaxColumns>>();

interface BatchStats {
  batches: number;
  calcMs: number;
}

/** The taxes of a household in every municipality of a year, in the order of its locations */
const columnsOfYear = (year: number, household: Household, stats: BatchStats) => {
  // the household carries its year: the same inputs are another household in another year
  const key = JSON.stringify(household.input);
  const kept = columnCache.get(key);
  if (kept) {
    // the most recently used last
    columnCache.delete(key);
    columnCache.set(key, kept);
    return kept;
  }
  stats.batches++;
  const columns = (async () => {
    const locations = (await loadLocations(year)).list;
    const inputs = locations.map((location) => toTaxInput(household, location));
    const start = performance.now();
    const results = await calculateTaxesBatch(inputs);
    stats.calcMs += performance.now() - start;
    return columnsOf(results);
  })();
  columnCache.set(key, columns);
  columns.catch(() => columnCache.delete(key));
  if (columnCache.size > COLUMN_CACHE_SIZE) {
    columnCache.delete(columnCache.keys().next().value as string);
  }
  return columns;
};

/** Empties the kept batches (tests) */
export const clearYearMapCache = () => columnCache.clear();

/**
 * Calculates the taxes of the household in every municipality for both years: two batches, less
 * where a batch is kept from an earlier request.
 */
export const calculateYearMap = async (rawInput: unknown): Promise<YearMapResult> => {
  const spec = await normalizeYearMapInput(rawInput);
  const { year, from, bfs } = spec;
  const [locations, mapping, households] = await Promise.all([
    getTaxMapLocations(year),
    yearMappingOf(from, year),
    householdsOf(spec)
  ]);
  if (bfs !== null && !locations.bfs.includes(bfs)) {
    fail(`Municipality ${bfs} does not exist in ${year}`);
  }
  const stats: BatchStats = { batches: 0, calcMs: 0 };
  const a = await columnsOfYear(year, households.to, stats);
  const before = await columnsOfYear(from, households.from, stats);
  return {
    year,
    from,
    fromYears: spec.fromYears,
    version: locations.version,
    home: bfs,
    income: spec.income,
    relationship: spec.relationship,
    children: spec.children,
    adjusted: spec.adjusted,
    persons: summarizePersons(households.to),
    a,
    b: mapYearColumns(before, mapping),
    merged: mapping.merged,
    partial: mapping.partial,
    stale: mapping.stale,
    suspect: mapping.suspect,
    batches: stats.batches,
    calcMs: Math.round(stats.calcMs * 10) / 10
  };
};

/* ───────────────────────────── one municipality: why ───────────────────────────── */

/** What changed the taxes between the two years, in francs */
export interface YearMapDriver {
  /**
   * - rate: the multipliers (Steuerfuss) of canton, municipality and church
   * - tariff: the tariffs and the rules on the tax amount, at the same taxable income and wealth
   *   (the federal tariff is indexed against the cold progression)
   * - deductions: another taxable income or wealth (deductions, social security, pension fund)
   * - personal: the personal tax; credit: tax credits per child
   */
  key: 'rate' | 'tariff' | 'deductions' | 'personal' | 'credit';
  /** Its part of the change. The drivers add up to the change of the total */
  amount: number;
}

/** A multiplier in both years; `low` and `high` where several municipalities of year A differ */
export interface YearMapRate {
  from: number;
  to: number;
  low?: number;
  high?: number;
}

/** A municipality of year A that the municipality continues */
export interface YearMapSource {
  bfs: number;
  name: string;
  canton: string;
  /** Its share of the average (its residents) */
  share: number;
}

/**
 * One municipality in both years: the taxes by recipient (the values of the map), where it comes
 * from (mergers, territory) and what changed the taxes.
 */
export interface YearMapDetailResult {
  year: number;
  from: number;
  bfs: number;
  /** The municipalities of year A, the largest share first (one: the municipality itself) */
  sources: YearMapSource[];
  /** Merged: the year from which the municipality exists as it is in year B */
  since?: number;
  /** Territory received from other municipalities since year A (not part of the average) */
  partial: { bfs: number; name: string; year: number }[];
  /** A tax record of year A the BFS had ended before: the date of its end */
  stale?: string;
  /** A value of the tax data of year A that is most likely an error of the source, in words */
  suspect?: string;
  /** The taxes by recipient: of year A (the average of `sources`) and of year B */
  taxes: { from: YearTaxes; to: YearTaxes };
  /** The parts of the change, the largest first; without the ones that are 0 */
  drivers: YearMapDriver[];
  /** The tariff part: federal tax, and canton, municipality and church together */
  tariff: { bund: number; local: number };
  /** Published multipliers of the income tax in percent (absent: none in either year) */
  rates: { canton?: YearMapRate; city?: YearMapRate; church?: YearMapRate };
  taxable: {
    canton: { from: number; to: number };
    bund: { from: number; to: number };
    wealth: { from: number; to: number };
  };
  /**
   * What changed the taxable income of the canton most (at most three): the net salary (social
   * security and pension fund) and the deductions, in francs of both years
   */
  changes: { id: string; label: string; kind: 'net' | 'deduction'; from: number; to: number }[];
}

const BASEL_BFS = 2701;

/**
 * Values of the ESTV data that are most likely errors of the source. The engine calculates with
 * them (its taxes equal the ESTV calculator, which has the same value); the comparison names them
 * next to the municipality, because a change against such a year is not a change of the taxes.
 * Found by comparing every multiplier with the years before and after it (2010-2026): one case.
 */
const suspectRecords: { year: number; bfs: number; text: string }[] = [
  {
    // IncomeRateCity 43, FortuneRateCity 430 in the same record; 430 in 2012, 470 in 2014
    year: 2013,
    bfs: 3002,
    text: 'Die ESTV-Daten 2013 führen den Gemeindesteuerfuss mit 43 % (2012: 430 %, 2014: 470 %). Vermutlich ein Fehler der Quelle: Die Steuer 2013 ist zu tief, die Veränderung zu hoch.'
  }
];

/** The note about a suspect record of a municipality of year A (undefined: none) */
export const suspectRecordOf = (year: number, bfs: number) =>
  suspectRecords.find((record) => record.year === year && record.bfs === bfs)?.text;

const taxesOf = (result: TaxResult): Omit<YearTaxes, 'credit'> => ({
  bund: result.taxesIncomeBund,
  canton: result.taxesIncomeCanton + result.taxesFortuneCanton,
  city: result.taxesIncomeCity + result.taxesFortuneCity,
  church: result.taxesIncomeChurch + result.taxesFortuneChurch,
  personal: result.taxesPersonnel,
  total: result.taxesTotalNet
});

/**
 * The household with a given taxable income and wealth instead of its salaries and deductions:
 * the taxes of a year on the taxable amounts of another one. The tariff of the household (civil
 * status, children, confession) stays.
 */
const withTaxable = (
  household: Household,
  location: { BfsID: number; CantonID: number },
  income: number,
  wealth: number
): TaxInput => {
  const { ownHome: _home, deductions: _deductions, housing: _housing, ...input } = household.input;
  return {
    ...input,
    fortune: wealth,
    persons: input.persons.map((person, index) => ({
      age: person.age,
      confession: person.confession,
      ...(person.sex ? { sex: person.sex } : {}),
      incomeType: 'taxable' as const,
      income: index === 0 ? income : 0
    })),
    locationId: location.BfsID,
    cantonId: location.CantonID
  };
};

type LocalLevel = 'canton' | 'city' | 'church';
const levelKey = { canton: 'Canton', city: 'City', church: 'Church' } as const;

/** The multiplier a level applied, in percent of its base (church: the average of the payers) */
const appliedRate = (result: TaxResult, level: LocalLevel, type: 'income' | 'fortune') => {
  const basis = result.details.basis;
  if (!basis) return 0;
  if (level !== 'church') return basis[level][type].rate;
  const payers = basis.church.persons.filter((person) => person[type].rate > 0);
  if (!payers.length) return basis.church[type].rate;
  return payers.reduce((total, person) => total + person.share * person[type].rate, 0);
};

/** The multiplier of the church as people know it: the one of the persons who pay church tax */
const churchRate = (result: TaxResult) => {
  const basis = result.details.basis;
  const payers = basis?.church.persons.filter((person) => person.income.rate > 0) ?? [];
  if (!payers.length) return basis?.church.income.rate ?? 0;
  return payers.reduce((total, person) => total + person.income.rate, 0) / payers.length;
};

/** Published multipliers of canton and municipality (Basel: one tax, canton and city together) */
const publishedRates = (result: TaxResult) => {
  const published = result.details.basis?.published ?? { canton: 0, city: 0 };
  return result.input.locationId === BASEL_BFS
    ? { canton: published.canton + published.city, city: 0 }
    : published;
};

type DriverAmounts = Record<YearMapDriver['key'], number> & { tariffBund: number };

/**
 * The change from the taxes of year A (`a`, in a municipality of that year) to the taxes of year
 * B (`b`) in parts. `canton` and `bund`: the taxes of year B on the taxable income and wealth of
 * year A (the cantonal and the federal one).
 *
 * Per level: tax B − tax A = (tax B − C) + (C − tax A), C the tax of year B on the taxable
 * amounts of year A. The first part is what other taxable amounts change (deductions), the second
 * what the law of year B changes at the same amounts; of it, the part of a multiplier is
 * C × (rate B − rate A) / rate B (C is proportional to the multiplier), the rest is the tariff.
 * In another canton (a municipality that changed its canton) there is no common multiplier: all
 * of the second part is the tariff. The parts add up to the change exactly.
 */
const driversOf = (
  a: TaxResult,
  b: TaxResult,
  canton: TaxResult,
  bund: TaxResult,
  sameCanton: boolean
): DriverAmounts => {
  const amounts: DriverAmounts = {
    rate: 0,
    tariff: 0,
    deductions: 0,
    personal: 0,
    credit: 0,
    tariffBund: 0
  };
  for (const level of ['canton', 'city', 'church'] as const) {
    for (const type of ['income', 'fortune'] as const) {
      const key = `taxes${type === 'income' ? 'Income' : 'Fortune'}${levelKey[level]}` as const;
      const before = a[key];
      const same = canton[key];
      const rateA = appliedRate(a, level, type);
      const rateB = appliedRate(b, level, type);
      let rate = 0;
      if (sameCanton && rateA !== rateB) {
        // a tax that is not levied any more: all of it is the multiplier
        rate = rateB > 0 ? (same * (rateB - rateA)) / rateB : -before;
      }
      amounts.rate += rate;
      amounts.tariff += same - before - rate;
      amounts.deductions += b[key] - same;
    }
  }
  amounts.tariffBund = bund.taxesIncomeBund - a.taxesIncomeBund;
  amounts.tariff += amounts.tariffBund;
  amounts.deductions += b.taxesIncomeBund - bund.taxesIncomeBund;
  amounts.personal = b.taxesPersonnel - a.taxesPersonnel;
  const credit = (result: TaxResult) => {
    const taxes = taxesOf(result);
    return taxes.total - taxes.bund - taxes.canton - taxes.city - taxes.church - taxes.personal;
  };
  amounts.credit = credit(b) - credit(a);
  return amounts;
};

/**
 * Whole francs that add up to `total`: every part rounded, what is left (a franc or two) goes to
 * the largest part.
 */
export const roundToTotal = <K extends string>(parts: Record<K, number>, total: number) => {
  const keys = Object.keys(parts) as K[];
  const rounded = {} as Record<K, number>;
  for (const key of keys) rounded[key] = Math.round(parts[key]);
  const rest = total - keys.reduce((sum, key) => sum + rounded[key], 0);
  if (rest !== 0 && keys.length) {
    const largest = keys.reduce((best, key) =>
      Math.abs(parts[key]) > Math.abs(parts[best]) ? key : best
    );
    rounded[largest] += rest;
  }
  return rounded;
};

/** The year from which a merged municipality exists as it is in year B */
const mergedSince = async (bfs: number, from: number, to: number) => {
  for (let year = from + 1; year <= to; year++) {
    const continuity = await loadMunicipalityContinuity(year, to).catch(() => undefined);
    if (continuity && continuity.predecessors(bfs).length === 1) return year;
  }
  return undefined;
};

const round4 = (value: number) => Math.round(value * 10000) / 10000;

/**
 * One municipality of year B in both years, and why its taxes changed. Cost: one calculation for
 * year B and three per municipality of year A it continues (its taxes, and the taxes of year B on
 * its cantonal and federal taxable amounts).
 */
export const calculateYearMapDetail = async (rawInput: unknown): Promise<YearMapDetailResult> => {
  if (!isPlainObject(rawInput)) fail('Invalid request body');
  const body = rawInput as Record<string, unknown>;
  const bfs = body.bfs;
  if (typeof bfs !== 'number' || !Number.isInteger(bfs) || bfs <= 0) fail('Invalid municipality');
  const spec = await normalizeYearMapInput({ ...body, bfs: undefined });
  const { year, from } = spec;
  const [locationsTo, locationsFrom, continuity, households] = await Promise.all([
    loadLocations(year),
    loadLocations(from),
    loadMunicipalityContinuity(from, year),
    householdsOf(spec)
  ]);
  const target =
    locationsTo.byBfsId.get(bfs as number) ?? fail(`Municipality ${bfs} does not exist in ${year}`);
  const shares = yearShares(continuity, target.BfsID).map(([id, share]) => ({
    location: locationsFrom.byBfsId.get(id) ?? fail(`Municipality ${id} has no taxes in ${from}`),
    share
  }));
  if (!shares.length) fail(`Municipality ${bfs} has no predecessor in ${from}`);

  const [after, ...before] = await calculateTaxesBatch([
    toTaxInput(households.to, target),
    ...shares.map(({ location }) => toTaxInput(households.from, location))
  ]);
  // the taxes of year B on the taxable amounts of every municipality of year A
  const same = await calculateTaxesBatch(
    before.flatMap((result) => [
      withTaxable(
        households.to,
        target,
        result.details.taxableIncomeCanton,
        result.details.taxableFortuneCanton
      ),
      withTaxable(
        households.to,
        target,
        result.details.taxableIncomeBund,
        result.details.taxableFortuneCanton
      )
    ])
  );

  const taxes = {
    from: weightedTaxes(
      before.map((result, i) => ({ share: shares[i].share, ...taxesOf(result) }))
    ),
    to: weightedTaxes([{ share: 1, ...taxesOf(after) }])
  };

  const raw: DriverAmounts = {
    rate: 0,
    tariff: 0,
    deductions: 0,
    personal: 0,
    credit: 0,
    tariffBund: 0
  };
  before.forEach((result, i) => {
    const parts = driversOf(
      result,
      after,
      same[2 * i],
      same[2 * i + 1],
      shares[i].location.CantonID === target.CantonID
    );
    for (const key of Object.keys(raw) as (keyof DriverAmounts)[]) {
      raw[key] += shares[i].share * parts[key];
    }
  });
  const { tariffBund, ...parts } = raw;
  const amounts = roundToTotal(parts, taxes.to.total - taxes.from.total);
  const drivers = (Object.keys(amounts) as YearMapDriver['key'][])
    .map((key) => ({ key, amount: amounts[key] }))
    .filter((driver) => driver.amount !== 0)
    .sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount));
  const federal = Math.round(tariffBund);

  const weighted = (of: (result: TaxResult) => number) =>
    before.reduce((total, result, i) => total + shares[i].share * of(result), 0);
  const rate = (of: (result: TaxResult) => number): YearMapRate | undefined => {
    const values = before.map(of);
    const rateTo = round4(of(after));
    const low = round4(Math.min(...values));
    const high = round4(Math.max(...values));
    if (!rateTo && !high) return undefined;
    return {
      from: round4(weighted(of)),
      to: rateTo,
      ...(low !== high ? { low, high } : {})
    };
  };
  const rates: YearMapDetailResult['rates'] = {};
  const cantonRate = rate((result) => publishedRates(result).canton);
  const cityRate = rate((result) => publishedRates(result).city);
  const church = rate(churchRate);
  if (cantonRate) rates.canton = cantonRate;
  if (cityRate) rates.city = cityRate;
  if (church) rates.church = church;

  // what moved the taxable income: from the municipality with the largest share (the deductions
  // are those of its canton, the same for all municipalities of a merger within a canton)
  const main =
    before[shares.reduce((best, entry, i) => (entry.share > shares[best].share ? i : best), 0)];
  const deductions = (result: TaxResult) => {
    const sums = new Map<string, { label: string; amount: number }>();
    for (const item of result.details.deductionsIncome) {
      const entry = sums.get(item.id) ?? { label: deductionLabel(item.id, item.name), amount: 0 };
      entry.amount += item.amountCanton;
      sums.set(item.id, entry);
    }
    return sums;
  };
  const deductionsFrom = deductions(main);
  const deductionsTo = deductions(after);
  const changes: YearMapDetailResult['changes'] = [
    {
      id: 'net',
      label: 'Nettolohn',
      kind: 'net' as const,
      from: Math.round(main.details.netIncomeCanton),
      to: Math.round(after.details.netIncomeCanton)
    },
    ...[...new Set([...deductionsFrom.keys(), ...deductionsTo.keys()])].map((id) => ({
      id,
      label: (deductionsTo.get(id) ?? deductionsFrom.get(id))!.label,
      kind: 'deduction' as const,
      from: Math.round(deductionsFrom.get(id)?.amount ?? 0),
      to: Math.round(deductionsTo.get(id)?.amount ?? 0)
    }))
  ]
    .filter((change) => change.from !== change.to)
    .sort((x, y) => Math.abs(y.to - y.from) - Math.abs(x.to - x.from))
    .slice(0, 3);

  const partial = continuity.partialTerritory(target.BfsID).map(([id, date]) => ({
    bfs: id,
    name: locationsTo.byBfsId.get(id)?.BfsName ?? locationsFrom.byBfsId.get(id)?.BfsName ?? `${id}`,
    year: Number(date.slice(0, 4))
  }));
  const stale = shares
    .map(({ location }) => continuity.staleSince(location.BfsID))
    .find((date) => date !== undefined);
  const since = shares.length > 1 ? await mergedSince(target.BfsID, from, year) : undefined;
  const suspect = shares
    .map(({ location }) => suspectRecordOf(from, location.BfsID))
    .find((text) => text !== undefined);

  return {
    year,
    from,
    bfs: target.BfsID,
    sources: shares
      .map(({ location, share }) => ({
        bfs: location.BfsID,
        name: location.BfsName,
        canton: location.Canton,
        share: round4(share)
      }))
      .sort((x, y) => y.share - x.share),
    ...(since !== undefined ? { since } : {}),
    partial,
    ...(stale !== undefined ? { stale } : {}),
    ...(suspect !== undefined ? { suspect } : {}),
    taxes,
    drivers,
    tariff: { bund: federal, local: amounts.tariff - federal },
    rates,
    taxable: {
      canton: {
        from: Math.round(weighted((result) => result.details.taxableIncomeCanton)),
        to: Math.round(after.details.taxableIncomeCanton)
      },
      bund: {
        from: Math.round(weighted((result) => result.details.taxableIncomeBund)),
        to: Math.round(after.details.taxableIncomeBund)
      },
      wealth: {
        from: Math.round(weighted((result) => result.details.taxableFortuneCanton)),
        to: Math.round(after.details.taxableFortuneCanton)
      }
    },
    changes
  };
};
