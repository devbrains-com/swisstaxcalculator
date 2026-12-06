import { columnsOf, CompareMapResult, TaxColumns } from './compareMap';
import {
  getContinuityTargets,
  getFormerMunicipalities,
  listsTargetMunicipalities,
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
import { TaxFactors } from './factor/types';
import { getTaxFactors } from './factor/provider';
import { calculateIncomeAndFortune } from './income';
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
    // the tax data of a geometry year list exactly the municipalities of its geometry: nothing
    // that moved to another number, no record the BFS has ended (2027 today: 23 of them) and
    // none missing (the municipalities the year before continues in are all listed)
    const parsed = getParsedTaxYears();
    const current = new Map<number, boolean>();
    await Promise.all(
      targets.map(async (to, i) => {
        const before = Math.max(...(mapped.get(to) ?? []).filter((year) => year < to));
        if (!parsed.includes(to) || !Number.isFinite(before)) return;
        const [own, continuity] = await Promise.all([
          loadLocations(to),
          loadMunicipalityContinuity(before, to)
        ]);
        current.set(
          to,
          listsTargetMunicipalities(
            files[i].years[String(to)],
            own.list.map((location) => location.BfsID),
            continuity.targetIds()
          )
        );
      })
    );
    return yearMapYearsOf({
      geometry: taxMapGeometryYears,
      complete: parsed.filter(isCompleteTaxYear),
      continuity: (to) => mapped.get(to) ?? [],
      current: (to) => current.get(to) === true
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
}

/**
 * The mapping of the municipalities `fromIds` of year A (in the order of their columns) onto the
 * municipalities `toIds` of year B. Every municipality of B needs a predecessor.
 */
export const createYearMapping = (
  continuity: Pick<
    MunicipalityContinuity,
    'predecessors' | 'weights' | 'partialTerritory' | 'staleSince'
  >,
  fromIds: readonly number[],
  toIds: readonly number[]
): YearMapping => {
  const columnOf = new Map(fromIds.map((id, index) => [id, index]));
  const mapping: YearMapping = { sources: [], merged: {}, partial: [], stale: [] };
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
        targets.bfs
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

/**
 * Runs the batches of a request: at once, or when the server admits it (lib/taxes/admission.ts).
 * A request passes once, with all it has to calculate: it waits for a slot once (a wait per
 * batch added up to twice the limit under load) and is never refused with half of it done.
 */
export type BatchGate = <T>(work: () => Promise<T>) => Promise<T>;
const openGate: BatchGate = (work) => work();

// the household carries its year: the same inputs are another household in another year
const columnKey = (household: Household) => JSON.stringify(household.input);

/** The batch of a household is kept or being calculated: nothing to admit for it */
const hasColumns = (household: Household) => columnCache.has(columnKey(household));

/** The taxes of a household in every municipality of a year, in the order of its locations */
const columnsOfYear = (year: number, household: Household, stats: BatchStats) => {
  const key = columnKey(household);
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
 * The municipality of year B a BFS number stands for: itself, or the municipality of year B that
 * continues it (getFormerMunicipalities). A number of an earlier year reaches the map with a
 * residence stored on another map (they can show an earlier year than this one) or with an old
 * link: Reconvilier (703) is part of the municipality 718 from 2027. undefined: no municipality
 * of year B.
 */
export const resolveYearMunicipality = async (bfs: number, year: number) => {
  const { bfs: ids } = await getTaxMapLocations(year);
  if (ids.includes(bfs)) return bfs;
  return (await getFormerMunicipalities(year)).get(bfs);
};

/**
 * Calculates the taxes of the household in every municipality for both years: two batches, less
 * where a batch is kept from an earlier request. `gate`: the admission of the server for the
 * batches that have to be calculated.
 */
export const calculateYearMap = async (
  rawInput: unknown,
  gate: BatchGate = openGate
): Promise<YearMapResult> => {
  const spec = await normalizeYearMapInput(rawInput);
  const { year, from, bfs } = spec;
  const [locations, mapping, households] = await Promise.all([
    getTaxMapLocations(year),
    yearMappingOf(from, year),
    householdsOf(spec)
  ]);
  // the residence: a municipality of year B, or the one that continues an earlier number. A
  // number year B does not know is no residence (`home: null`), not an error: the taxes do not
  // depend on it, and the page learns from the answer what became of a stored number, whatever
  // list of municipalities it has loaded so far
  const home = bfs === null ? null : ((await resolveYearMunicipality(bfs, year)) ?? null);
  const stats: BatchStats = { batches: 0, calcMs: 0 };
  const batches = async () => {
    const to = await columnsOfYear(year, households.to, stats);
    return [to, await columnsOfYear(from, households.from, stats)] as const;
  };
  // admitted only if a batch has to be calculated; a refused request has calculated nothing
  const [a, before] =
    hasColumns(households.to) && hasColumns(households.from)
      ? await batches()
      : await gate(batches);
  return {
    year,
    from,
    fromYears: spec.fromYears,
    version: locations.version,
    home,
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
  /**
   * Merged: the first tax year with one tax record for the municipality as it is in year B. Not
   * the date of the merger: a merger during a year is taxed as one from the next tax year
   */
  since?: number;
  /** Territory received from other municipalities since year A (not part of the average) */
  partial: { bfs: number; name: string; year: number }[];
  /** A tax record of year A the BFS had ended before: the date of its end */
  stale?: string;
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

/** The taxes of one calculation by recipient */
export const taxesOf = (result: TaxResult): Omit<YearTaxes, 'credit'> => ({
  bund: result.taxesIncomeBund,
  canton: result.taxesIncomeCanton + result.taxesFortuneCanton,
  city: result.taxesIncomeCity + result.taxesFortuneCity,
  church: result.taxesIncomeChurch + result.taxesFortuneChurch,
  personal: result.taxesPersonnel,
  total: result.taxesTotalNet
});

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

/** The household in a municipality of one of the two years, with the multipliers in force there */
interface YearSide {
  input: TaxInput;
  factors: TaxFactors;
  result: TaxResult;
}

/** What the taxes depend on, as the groups that change between the two years */
type DriverGroup = 'deductions' | 'tariff' | 'rate';

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
const bitsOf = (mask: number) => mask.toString(2).replace(/0/g, '').length;

/**
 * The change from the taxes of year A (`a`, in a municipality of that year) to the taxes of year
 * B (`b`) in parts. Each group is switched from year A to year B on its own, through the real
 * assessment (AssessmentSwap: nothing is assumed to be proportional, caps, minimum taxes and
 * rebates apply as the law of the year has them):
 *
 * - deductions: the taxable amounts of the other year, with the net wealth and the yields
 *   behind them;
 * - tariff: the year and the municipality of the input, that is the tariffs and every rule on
 *   the tax amount (indexation, reductions per child, caps);
 * - rate: the multipliers of the other year.
 *
 * What a group changes depends on which of the others have changed before it. The amount of a
 * group is the average over every order (the Shapley value of the group): it does not depend on
 * an order, and the amounts add up to the change exactly. In another canton (a municipality that
 * changed its canton) the multipliers have no common meaning: they belong to the tariff.
 */
const driversOf = (a: YearSide, b: YearSide, sameCanton: boolean): DriverAmounts => {
  const groups: DriverGroup[] = sameCanton
    ? ['deductions', 'tariff', 'rate']
    : ['deductions', 'tariff'];
  const count = groups.length;
  const levels = new Map<number, { bund: number; local: number }>();
  /** The taxes with the groups of `mask` from year B and the others from year A */
  const levelsOf = (mask: number) => {
    let value = levels.get(mask);
    if (!value) {
      const side = (group: DriverGroup) => (mask & (1 << groups.indexOf(group)) ? b : a);
      const law = side('tariff');
      const bases = side('deductions');
      const rates = sameCanton ? side('rate') : law;
      const result =
        bases === law && rates === law
          ? law.result
          : calculateIncomeAndFortune(law.input, {
              ...(bases !== law ? { bases: bases.input } : {}),
              ...(rates !== law ? { factors: rates.factors } : {})
            });
      value = {
        bund: result.taxesIncomeBund,
        local:
          result.taxesIncomeCanton +
          result.taxesIncomeCity +
          result.taxesIncomeChurch +
          result.taxesFortuneCanton +
          result.taxesFortuneCity +
          result.taxesFortuneChurch
      };
      levels.set(mask, value);
    }
    return value;
  };
  const share = { deductions: 0, tariff: 0, rate: 0, tariffBund: 0 };
  groups.forEach((group, index) => {
    const bit = 1 << index;
    for (let mask = 0; mask < 1 << count; mask++) {
      if (mask & bit) continue;
      const size = bitsOf(mask);
      const weight = (factorial(size) * factorial(count - size - 1)) / factorial(count);
      const without = levelsOf(mask);
      const withGroup = levelsOf(mask | bit);
      share[group] += weight * (withGroup.bund - without.bund + withGroup.local - without.local);
      if (group === 'tariff') share.tariffBund += weight * (withGroup.bund - without.bund);
    }
  });
  const credit = (result: TaxResult) => {
    const taxes = taxesOf(result);
    return taxes.total - taxes.bund - taxes.canton - taxes.city - taxes.church - taxes.personal;
  };
  return {
    ...share,
    personal: b.result.taxesPersonnel - a.result.taxesPersonnel,
    credit: credit(b.result) - credit(a.result)
  };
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

/** The first tax year in which a merged municipality has one tax record (see `since`) */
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
 * year B and seven per municipality of year A it continues (its taxes, and the six mixtures of
 * the two years the parts of the change are measured with, driversOf).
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
    locationsTo.byBfsId.get((await resolveYearMunicipality(bfs as number, year)) ?? -1) ??
    fail(`Municipality ${bfs} does not exist in ${year}`);
  const shares = yearShares(continuity, target.BfsID).map(([id, share]) => ({
    location: locationsFrom.byBfsId.get(id) ?? fail(`Municipality ${id} has no taxes in ${from}`),
    share
  }));
  if (!shares.length) fail(`Municipality ${bfs} has no predecessor in ${from}`);

  const inputTo = toTaxInput(households.to, target);
  const inputsFrom = shares.map(({ location }) => toTaxInput(households.from, location));
  const [after, ...before] = await calculateTaxesBatch([inputTo, ...inputsFrom]);
  // the data of both years are loaded: the multipliers in force
  const sideOf = (input: TaxInput, result: TaxResult): YearSide => ({
    input,
    result,
    factors: getTaxFactors(input)
  });
  const sideTo = sideOf(inputTo, after);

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
      sideOf(inputsFrom[i], result),
      sideTo,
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
