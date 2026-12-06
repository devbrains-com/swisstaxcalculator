import type { CompareMapResult, TaxColumns } from '../taxes/compareMap';
import type { TaxMapLocations, TaxMapResult } from '../taxes/taxMap';
import { chfAbs } from './format';
import { BASEL_BFS, buildModel } from './model';
import type { Breaks, PreparedLocations, TaxMapModel, ViewModel } from './model';

/**
 * Compare mode of the map: two scenarios (a, b) per municipality, the map shows a − b on a
 * diverging scale centred on 0. The first use is the marriage map (/heirat: married − unmarried),
 * the mode itself knows nothing about marriage: a page names its scenarios (MapVersus), gets
 * both from the server (CompareMapResult, lib/taxes/compareMap.ts) and hands the difference to
 * the shared map model. Map, legend, ranking and sheets then work as on the other maps and word
 * themselves from MapVersus.
 */

/** The words of a comparison: what the two scenarios are and what a difference means */
export interface MapVersus {
  /** The scenarios, as an adjective or short noun: "verheiratet", "unverheiratet" */
  a: string;
  b: string;
  /** a − b above 0 and below 0, as nouns: "Heiratsstrafe", "Heiratsbonus" */
  positive: string;
  negative: string;
  /** `positive` and `negative` are adjectives ("höher", "tiefer"): they follow an amount */
  adjective?: boolean;
  /** Unit of the difference: "CHF pro Jahr" */
  unit: string;
  /** The period of the unit, after an amount in words: "pro Jahr" (CHF 13 mehr pro Jahr) */
  period: string;
  /** What the difference is, as a caption of the legend: "Steuerdifferenz pro Jahr in CHF" */
  caption: string;
  /**
   * What the two scenarios are where they change with an input and the list has no room for the
   * caption (the ranking sheet of small screens): "2026 gegenüber 2013". It takes the place of
   * the count there
   */
  pair?: string;
}

/**
 * The colours of a comparison in words (the key of the map, its description for assistive
 * technology). The scale itself is in heirat.css (.cmpscale): moss green where scenario b costs
 * more, plum where a costs more; not the blue and orange of the income map.
 */
export const COMPARE_COLOURS = { negative: 'Grün', positive: 'Violett' } as const;

/** Order of the ranking: from the largest value of a − b ('desc') or from the smallest */
export type CompareOrder = 'desc' | 'asc';

/**
 * The federal tax of a municipality (column index). It is the same everywhere unless a canton
 * assesses it by a practice of its own (TaxColumns.bundOther: joint children in TI)
 */
export const federalAt = (columns: Pick<TaxColumns, 'bund' | 'bundOther'>, index: number) =>
  columns.bundOther?.[index] ?? columns.bund;

/**
 * The cantons whose municipalities have another federal tax than the rest in a scenario, as
 * abbreviations in the order of the municipalities ([]: the same everywhere)
 */
export const federalExceptions = (
  result: Pick<CompareMapResult, 'a' | 'b'>,
  locations: Pick<TaxMapLocations, 'canton'>
): string[] => {
  const cantons = new Set<string>();
  for (const columns of [result.a, result.b]) {
    for (const index of Object.keys(columns.bundOther ?? {})) {
      cantons.add(locations.canton[Number(index)]);
    }
  }
  return [...cantons];
};

/** A canton in a sentence: "im Tessin", "ausserhalb des Tessins" */
const cantonPlace: Record<string, { in: string; outside: string }> = {
  TI: { in: 'im Tessin', outside: 'ausserhalb des Tessins' }
};

/**
 * The federal line in a few words: "überall gleich"; with a canton that has its own federal tax
 * "Wert im Tessin" there and "Gleich ausserhalb des Tessins" everywhere else
 */
export const federalLabel = (except?: { cantons: string[]; here: boolean }) => {
  if (!except) return 'überall gleich';
  const place = except.cantons.length === 1 ? cantonPlace[except.cantons[0]] : undefined;
  if (place) return except.here ? `Wert ${place.in}` : `Gleich ${place.outside}`;
  const list = except.cantons.join(', ');
  return except.here ? `Wert in ${list}` : `Gleich ausserhalb von ${list}`;
};

/** "im Kanton Tessin", "in den Kantonen Tessin und Genf" */
export const inCantonsText = (names: string[]) =>
  names.length === 1
    ? `im Kanton ${names[0]}`
    : `in den Kantonen ${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;

/** The federal tax of a − b where it is not the one of the other municipalities */
const federalDifference = (a: TaxColumns, b: TaxColumns): Pick<TaxColumns, 'bundOther'> => {
  const other: Record<number, number> = {};
  for (const key of new Set([
    ...Object.keys(a.bundOther ?? {}),
    ...Object.keys(b.bundOther ?? {})
  ])) {
    const index = Number(key);
    const value = federalAt(a, index) - federalAt(b, index);
    if (value !== a.bund - b.bund) other[index] = value;
  }
  return Object.keys(other).length ? { bundOther: other } : {};
};

/** a − b per recipient and municipality */
export const compareDifference = (a: TaxColumns, b: TaxColumns): TaxColumns => ({
  bund: a.bund - b.bund,
  ...federalDifference(a, b),
  canton: a.canton.map((value, i) => value - b.canton[i]),
  city: a.city.map((value, i) => value - b.city[i]),
  church: a.church.map((value, i) => value - b.church[i]),
  personal: a.personal.map((value, i) => value - b.personal[i]),
  total: a.total.map((value, i) => value - b.total[i])
});

/**
 * The difference a − b as the result the shared map model reads (lib/steuerkarte/model.ts): its
 * columns are differences, `income` is the amount percentages refer to.
 */
export const compareAsTaxMapResult = (
  result: CompareMapResult,
  household: Pick<TaxMapResult, 'income' | 'relationship' | 'children' | 'adjusted'>
): TaxMapResult => ({
  year: result.year,
  version: result.version,
  home: result.home,
  ...household,
  persons: [],
  ...compareDifference(result.a, result.b),
  calcMs: result.calcMs
});

/**
 * The model of a comparison: the values are a − b, the classes are centred on 0 (class 4: about
 * no difference, 1 to 3: b costs more, 5 to 7: a costs more) and the ranking starts where the
 * difference is largest.
 */
export const buildCompareModel = (
  difference: TaxMapResult,
  locations: PreparedLocations,
  homeBfs: number | null,
  order: CompareOrder = 'desc'
): TaxMapModel =>
  buildModel(difference, locations, homeBfs, { centre: 'zero', descending: order === 'desc' });

/** Which way a difference goes: a costs more (1), b costs more (−1), about the same (0) */
export const compareSide = (value: number, breaks: Pick<Breaks, 'band'>) =>
  value > breaks.band ? 1 : value < -breaks.band ? -1 : 0;

/**
 * The word for a difference: the noun of its side outside the neutral band ("Heiratsstrafe",
 * "Heiratsbonus"), "etwa gleich" inside the band, and "kein Unterschied" only for exactly CHF 0
 * (in whole francs). The same rule in the headline, the summary, the detail, the tooltip and the
 * ranking.
 */
export const compareWord = (value: number, versus: MapVersus, breaks: Pick<Breaks, 'band'>) => {
  if (Math.round(value) === 0) return 'kein Unterschied';
  const side = compareSide(value, breaks);
  return side > 0 ? versus.positive : side < 0 ? versus.negative : 'etwa gleich';
};

/** A difference is not 0 and inside the neutral band: "etwa gleich", shown with its amount */
export const compareIsAbout = (value: number, breaks: Pick<Breaks, 'band'>) =>
  Math.round(value) !== 0 && compareSide(value, breaks) === 0;

/** The neutral class with its band (it depends on the amounts): "etwa gleich (±CHF 20)" */
export const compareNeutralText = (breaks: Pick<Breaks, 'band'>) =>
  `etwa gleich (±CHF ${chfAbs(breaks.band)})`;

/** A small difference in words, what scenario a costs more or less: "CHF 13 mehr pro Jahr" */
export const compareAmountText = (value: number, versus: Pick<MapVersus, 'period'>) =>
  `CHF ${chfAbs(value)} ${Math.round(value) > 0 ? 'mehr' : 'weniger'} ${versus.period}`;

/** How many municipalities (or cantons) of a view fall on each side of 0 */
export const compareCounts = (view: Pick<ViewModel, 'counts'> | undefined) => {
  const counts = view?.counts ?? [];
  const sum = (classes: number[]) => classes.reduce((total, cls) => total + (counts[cls] ?? 0), 0);
  return { negative: sum([1, 2, 3]), same: sum([4]), positive: sum([5, 6, 7]) };
};

/** One recipient of the taxes in both scenarios */
export interface ComparePart {
  key: 'bund' | 'canton' | 'city' | 'church' | 'personal' | 'credit';
  label: string;
  a: number;
  b: number;
  /** a − b */
  diff: number;
  /** The same amounts in every municipality (the federal tax) */
  everywhere?: boolean;
  /**
   * The federal tax where it is not the same everywhere: the cantons with amounts of their own
   * (abbreviations), and whether this municipality is in one of them
   */
  except?: { cantons: string[]; here: boolean };
}

/**
 * The taxes of a municipality (column index) in both scenarios by recipient, and their sum. The
 * city of Basel has no municipal tax of its own (one amount with the canton); a recipient that
 * gets nothing in either scenario is left out, except the confederation, the canton and the
 * municipality. Tax credits (child credits of SH and TG) are their own line.
 */
export const compareParts = (
  result: Pick<CompareMapResult, 'a' | 'b'>,
  locations: Pick<TaxMapLocations, 'bfs' | 'canton'>,
  index: number
): { parts: ComparePart[]; total: Omit<ComparePart, 'key' | 'label'> } => {
  const { a, b } = result;
  const basel = locations.bfs[index] === BASEL_BFS;
  const part = (key: ComparePart['key'], label: string, of: (c: TaxColumns) => number) => {
    const values = { a: of(a), b: of(b) };
    return { key, label, ...values, diff: values.a - values.b };
  };
  const cantons = federalExceptions(result, locations);
  const parts: ComparePart[] = [
    {
      ...part('bund', 'Bund', (c) => federalAt(c, index)),
      ...(cantons.length
        ? { except: { cantons, here: cantons.includes(locations.canton[index]) } }
        : { everywhere: true })
    },
    ...(basel
      ? [part('canton', 'Kanton (inkl. Stadt Basel)', (c) => c.canton[index] + c.city[index])]
      : [
          part('canton', 'Kanton', (c) => c.canton[index]),
          part('city', 'Gemeinde', (c) => c.city[index])
        ]),
    part('church', 'Kirche', (c) => c.church[index]),
    part('personal', 'Personalsteuer', (c) => c.personal[index])
  ];
  const sum = (of: 'a' | 'b') => parts.reduce((total, p) => total + p[of], 0);
  const credit = part(
    'credit',
    'Kinder-Gutschrift',
    (c) => c.total[index] - sum(c === a ? 'a' : 'b')
  );
  if (Math.abs(credit.a) >= 0.5 || Math.abs(credit.b) >= 0.5) parts.push(credit);
  const total = { a: a.total[index], b: b.total[index] };
  return {
    parts: parts.filter(
      (p) => ['bund', 'canton', 'city'].includes(p.key) || p.a !== 0 || p.b !== 0
    ),
    total: { ...total, diff: total.a - total.b }
  };
};

/**
 * How much of the difference is federal tax (the same in every municipality, see federalAt) and
 * how much comes from the canton, the municipality and the church of the place
 */
export const compareShares = (result: Pick<CompareMapResult, 'a' | 'b'>, index: number) => {
  const total = result.a.total[index] - result.b.total[index];
  const bund = federalAt(result.a, index) - federalAt(result.b, index);
  return { total, bund, local: total - bund };
};

/** The share of partner 2 of a household income, in francs (whole francs, at most half) */
export const splitIncome = (total: number, percent: number): [first: number, second: number] => {
  const share = Math.round((total * Math.max(0, Math.min(50, percent))) / 100);
  // an odd franc of two equal halves goes to the first partner
  const second = Math.min(share, Math.floor(total / 2));
  return [total - second, second];
};
