import { loadTaxDeductionTables } from './deduction/provider';
import { loadLocations } from './location';
import { getTaxMapLocations, Household, toTaxInput } from './taxMap';
import { TaxResult } from './typesClient';
import { calculateTaxesBatch } from '.';

/**
 * Compare mode of the map: two scenarios (A, B) for every municipality of a year. The page shows
 * A − B per municipality on a scale centred on 0 (lib/steuerkarte/compare.ts).
 *
 * A scenario is a list of taxpayers: households that are taxed on their own and whose taxes add
 * up (a married couple is one taxpayer, the same two people unmarried are two). Everything that
 * can be written as engine inputs can be compared this way: married against unmarried
 * (marriageMap.ts), an own home with and without the imputed rental value, one set of deductions
 * against another. Two tax years need the municipalities of both years mapped onto each other
 * first: the columns of this module belong to the municipalities of one year.
 */

/** Taxes of every municipality by recipient (index i: municipality i of TaxMapLocations) */
export interface TaxColumns {
  /** Federal tax: the same in every municipality, except those of bundOther */
  bund: number;
  /**
   * Federal tax of the municipalities (column index) where it is not `bund`: a canton that
   * assesses the federal tax by a practice of its own (joint children in TI,
   * jointChildrenFederalPractice). Absent where the federal tax is the same everywhere.
   */
  bundOther?: Record<number, number>;
  canton: number[];
  city: number[];
  church: number[];
  personal: number[];
  /** Taxes to pay (incl. federal tax, after credits) */
  total: number[];
}

/** Two scenarios in every municipality of a year: the page shows a − b */
export interface CompareMapResult {
  year: number;
  /** Version of the TaxMapLocations the columns are aligned to */
  version: string;
  home: number | null;
  a: TaxColumns;
  b: TaxColumns;
  /** Number of batches calculated (taxpayers that are taxed alike are calculated once) */
  batches: number;
  /** Duration of the batch calculations on the server in ms */
  calcMs: number;
}

/** The federal tax of a municipality (column index) */
export const bundAt = (columns: Pick<TaxColumns, 'bund' | 'bundOther'>, index: number) =>
  columns.bundOther?.[index] ?? columns.bund;

/** The municipalities with another federal tax than `bund`, of several columns */
const bundOtherOf = (
  n: number,
  bund: number,
  at: (index: number) => number
): Pick<TaxColumns, 'bundOther'> => {
  const other: Record<number, number> = {};
  let any = false;
  for (let i = 0; i < n; i++) {
    const value = at(i);
    if (value !== bund) {
      other[i] = value;
      any = true;
    }
  }
  return any ? { bundOther: other } : {};
};

/** The taxes of a batch (one result per municipality) by recipient */
export const columnsOf = (results: TaxResult[]): TaxColumns => {
  const n = results.length;
  const bund = results[0]?.taxesIncomeBund ?? 0;
  const columns: TaxColumns = {
    bund,
    ...bundOtherOf(n, bund, (i) => results[i].taxesIncomeBund),
    canton: new Array(n),
    city: new Array(n),
    church: new Array(n),
    personal: new Array(n),
    total: new Array(n)
  };
  results.forEach((r, i) => {
    columns.canton[i] = r.taxesIncomeCanton + r.taxesFortuneCanton;
    columns.city[i] = r.taxesIncomeCity + r.taxesFortuneCity;
    columns.church[i] = r.taxesIncomeChurch + r.taxesFortuneChurch;
    columns.personal[i] = r.taxesPersonnel;
    columns.total[i] = r.taxesTotalNet;
  });
  return columns;
};

const arrays = ['canton', 'city', 'church', 'personal', 'total'] as const;

/** The taxes of several taxpayers added up, per recipient and municipality */
export const addTaxColumns = (parts: TaxColumns[]): TaxColumns => {
  const n = parts[0]?.total.length ?? 0;
  const sum: TaxColumns = { bund: 0, canton: [], city: [], church: [], personal: [], total: [] };
  for (const key of arrays) sum[key] = new Array<number>(n).fill(0);
  for (const part of parts) {
    sum.bund += part.bund;
    for (const key of arrays) {
      const target = sum[key];
      const source = part[key];
      for (let i = 0; i < n; i++) target[i] += source[i];
    }
  }
  if (parts.some((part) => part.bundOther)) {
    const at = (i: number) => parts.reduce((total, part) => total + bundAt(part, i), 0);
    Object.assign(sum, bundOtherOf(n, sum.bund, at));
  }
  return sum;
};

/** a − b per recipient and municipality: what the map of the compare mode colours */
export const subtractTaxColumns = (a: TaxColumns, b: TaxColumns): TaxColumns => {
  const difference: TaxColumns = {
    bund: a.bund - b.bund,
    canton: [],
    city: [],
    church: [],
    personal: [],
    total: []
  };
  for (const key of arrays) difference[key] = a[key].map((value, i) => value - b[key][i]);
  if (a.bundOther || b.bundOther) {
    const at = (i: number) => bundAt(a, i) - bundAt(b, i);
    Object.assign(difference, bundOtherOf(a.total.length, difference.bund, at));
  }
  return difference;
};

/**
 * Calculates two scenarios in every municipality of the year. Each scenario is a list of
 * taxpayers (engine households without a municipality); taxpayers with the same input, also
 * across the scenarios, are one batch.
 */
export const calculateCompareMap = async (
  year: number,
  bfs: number | null,
  scenarios: { a: Household['input'][]; b: Household['input'][] },
  fail: (message: string) => never
): Promise<CompareMapResult> => {
  const locations = (await loadLocations(year)).list;
  const { version } = await getTaxMapLocations(year);
  if (bfs !== null && !locations.some((location) => location.BfsID === bfs)) {
    fail(`Municipality ${bfs} does not exist in ${year}`);
  }
  await loadTaxDeductionTables(0, year);

  const start = performance.now();
  const batches = new Map<string, Promise<TaxColumns>>();
  const batch = (input: Household['input']) => {
    const key = JSON.stringify(input);
    let columns = batches.get(key);
    if (!columns) {
      columns = calculateTaxesBatch(
        locations.map((location) => toTaxInput({ input, persons: [] }, location))
      ).then(columnsOf);
      batches.set(key, columns);
    }
    return columns;
  };
  const scenario = async (taxpayers: Household['input'][]) => {
    const parts: TaxColumns[] = [];
    for (const taxpayer of taxpayers) parts.push(await batch(taxpayer));
    return parts.length === 1 ? parts[0] : addTaxColumns(parts);
  };
  const a = await scenario(scenarios.a);
  const b = await scenario(scenarios.b);
  return {
    year,
    version,
    home: bfs,
    a,
    b,
    batches: batches.size,
    calcMs: Math.round((performance.now() - start) * 10) / 10
  };
};
