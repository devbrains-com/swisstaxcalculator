import type { TaxMapLocations, TaxMapResult } from '../taxes/taxMap';
import { cantonName, cantonNumber, cantons } from './cantons';

/** g = Gemeinden (municipalities), k = Kantone (cantons) */
export type MapView = 'g' | 'k';

/** Locations with everything that is derived once per list */
export interface PreparedLocations extends TaxMapLocations {
  /** Name without the canton suffix: "Buchs (SG)" -> "Buchs" */
  display: string[];
  /** Position of the municipality in the alphabetical order (tie breaker of the ranking) */
  nameRank: Uint16Array;
  indexByBfs: Map<number, number>;
  /**
   * Numbers of earlier years -> the municipality of the list that continues them. Undefined: the
   * list does not say (a list of before the field, e.g. from the cache of the browser): it
   * cannot tell a number of an earlier year from an unknown one.
   */
  continuedBy?: Map<number, number>;
  /** Column indices of the municipalities per canton number (1..26) */
  byCanton: number[][];
  /** Canton number (1..26) per column index */
  cantonNo: Uint8Array;
}

export const prepareLocations = (locations: TaxMapLocations): PreparedLocations => {
  const n = locations.bfs.length;
  const display = locations.name.map((name) => name.replace(/ \([A-Z]{2}\)$/, ''));
  const collator = new Intl.Collator('de-CH');
  const order = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => collator.compare(display[a], display[b]) || locations.bfs[a] - locations.bfs[b]
  );
  const nameRank = new Uint16Array(n);
  order.forEach((index, rank) => (nameRank[index] = rank));
  const byCanton: number[][] = Array.from({ length: cantons.length + 1 }, () => []);
  const cantonNo = new Uint8Array(n);
  locations.canton.forEach((code, index) => {
    cantonNo[index] = cantonNumber(code);
    byCanton[cantonNo[index]].push(index);
  });
  return {
    ...locations,
    display,
    nameRank,
    indexByBfs: new Map(locations.bfs.map((bfs, index) => [bfs, index])),
    continuedBy: locations.continues ? new Map(locations.continues) : undefined,
    byCanton,
    cantonNo
  };
};

/**
 * The municipality of the list a stored number stands for: itself, the municipality that
 * continues a number of an earlier year (Moutier 700 -> 6831 from 2026: a residence stored
 * before the change, an old link), or null (a typo, a number of a later year). Undefined: the
 * list cannot say (it does not name the earlier numbers): the number is neither kept as a
 * municipality nor dropped until a current list answers.
 */
export const residenceIn = (
  list: Pick<PreparedLocations, 'indexByBfs' | 'continuedBy'>,
  bfs: number | null
): number | null | undefined => {
  if (bfs === null || list.indexByBfs.has(bfs)) return bfs;
  if (!list.continuedBy) return undefined;
  const now = list.continuedBy.get(bfs);
  return now !== undefined && list.indexByBfs.has(now) ? now : null;
};

/**
 * Pinned municipalities in a list: each as `residenceIn`, without the unknown ones, the residence
 * and repetitions (two numbers that merged); a number the list cannot judge stays. The same
 * array if nothing changes.
 */
export const pinnedIn = (
  list: Pick<PreparedLocations, 'indexByBfs' | 'continuedBy'>,
  pinned: readonly number[],
  home: number | null
): readonly number[] => {
  const known: number[] = [];
  for (const bfs of pinned) {
    const judged = residenceIn(list, bfs);
    const now = judged === undefined ? bfs : judged;
    if (now !== null && now !== home && !known.includes(now)) known.push(now);
  }
  return known.length === pinned.length && known.every((bfs, i) => bfs === pinned[i])
    ? pinned
    : known;
};

/** Symmetric class breaks in CHF: |diff| <= band is "about the same" */
export interface Breaks {
  band: number;
  mid: number;
  outer: number;
}

/** A row of the ranking: a municipality or a canton */
export interface MapItem {
  /** BFS number of the municipality or canton number (1..26) */
  id: number;
  /** Municipality: column index, canton: canton number */
  index: number;
  name: string;
  /** Canton abbreviation */
  canton: string;
  /** Taxes per year (canton: median of its municipalities) */
  value: number;
  /** Difference to the reference (home municipality, or the Swiss median without a home) */
  diff: number;
  /** Rank from the cheapest (ties share the rank) */
  rank: number;
  /** Class 1 (much cheaper) ... 4 (about the same) ... 7 (much more expensive) */
  cls: number;
}

export interface ViewModel {
  view: MapView;
  /** Sorted from the cheapest to the most expensive */
  items: MapItem[];
  byId: Map<number, MapItem>;
  /** Number of items per class (index 1..7) */
  counts: number[];
  /** Largest absolute difference (scale of the bars) */
  maxAbs: number;
  /** Item of the home municipality or home canton */
  home?: MapItem;
}

export interface CantonAggregate {
  number: number;
  code: string;
  name: string;
  count: number;
  median: number;
  /** Column index of the cheapest and the most expensive municipality */
  minIndex: number;
  maxIndex: number;
}

export interface TaxMapSummary {
  rank: number;
  count: number;
  cheaper: number;
  same: number;
  dearer: number;
}

export interface TaxMapModel {
  /** Reference value of all differences */
  reference: number;
  /** true: no home municipality, the reference is the median of all municipalities */
  referenceIsMedian: boolean;
  homeIndex: number;
  breaks: Breaks;
  g: ViewModel;
  k: ViewModel;
  cantons: CantonAggregate[];
  /** Position of the home municipality among all municipalities (undefined without a home) */
  summary?: TaxMapSummary;
}

/** Largest "round" number (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 x 10^n) that is not above the value */
export const niceBreak = (value: number) => {
  if (!(value > 0)) return 0;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const mantissa = value / power;
  let step = 1;
  for (const candidate of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8])
    if (candidate <= mantissa) step = candidate;
  return Math.round(step * power);
};

export const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

/**
 * Class breaks from the data: the outer break is the rounded 80 % quantile of the absolute
 * differences, the middle break half of it and the neutral band a fiftieth (CHF 100 for an
 * outer break of CHF 5'000), so the scale adapts to small and large incomes.
 */
export const classBreaks = (diffs: ArrayLike<number>): Breaks => {
  const abs = Array.from(diffs, (diff) => Math.abs(diff)).sort((a, b) => a - b);
  const quantile = abs.length ? abs[Math.floor(0.8 * (abs.length - 1))] : 0;
  const outer = Math.max(50, niceBreak(quantile));
  return { band: Math.max(10, niceBreak(outer / 50)), mid: outer / 2, outer };
};

export const classOf = (diff: number, { band, mid, outer }: Breaks) =>
  diff < -outer
    ? 1
    : diff < -mid
      ? 2
      : diff < -band
        ? 3
        : diff <= band
          ? 4
          : diff <= mid
            ? 5
            : diff <= outer
              ? 6
              : 7;

const buildView = (
  view: MapView,
  rows: Omit<MapItem, 'diff' | 'rank' | 'cls'>[],
  order: (item: { index: number }) => number,
  reference: number,
  breaks: Breaks,
  homeId: number | undefined,
  descending: boolean
): ViewModel => {
  const items = rows as MapItem[];
  items.sort((a, b) => (descending ? b.value - a.value : a.value - b.value) || order(a) - order(b));
  const counts = [0, 0, 0, 0, 0, 0, 0, 0];
  let maxAbs = 1;
  items.forEach((item, position) => {
    item.diff = item.value - reference;
    item.rank =
      position && items[position - 1].value === item.value
        ? items[position - 1].rank
        : position + 1;
    item.cls = classOf(item.diff, breaks);
    counts[item.cls]++;
    maxAbs = Math.max(maxAbs, Math.abs(item.diff));
  });
  const byId = new Map(items.map((item) => [item.id, item]));
  return {
    view,
    items,
    byId,
    counts,
    maxAbs,
    home: homeId === undefined ? undefined : byId.get(homeId)
  };
};

export interface ModelOptions {
  /**
   * What the scale is centred on. 'home' (default): the taxes of the home municipality, or the
   * median of all municipalities without one. 'zero': the compare mode, where the values are
   * differences of two scenarios already (lib/steuerkarte/compare.ts): the classes say which
   * scenario costs more here, wherever the user lives.
   */
  centre?: 'home' | 'zero';
  /** Ranking from the highest value to the lowest (default: from the lowest) */
  descending?: boolean;
}

/**
 * Everything the page shows, derived from one server result: differences to the home
 * municipality, ranks, class breaks, counts and the canton aggregates.
 *
 * Cantons show the median of the taxes of their municipalities (every municipality counts
 * the same, not weighted by population).
 */
export const buildModel = (
  result: TaxMapResult,
  locations: PreparedLocations,
  homeBfs: number | null,
  { centre = 'home', descending = false }: ModelOptions = {}
): TaxMapModel => {
  const total = result.total;
  const homeIndex = homeBfs === null ? -1 : (locations.indexByBfs.get(homeBfs) ?? -1);
  const zero = centre === 'zero';
  const referenceIsMedian = !zero && homeIndex < 0;
  const reference = zero ? 0 : referenceIsMedian ? median(total) : total[homeIndex];
  const breaks = classBreaks(total.map((value) => value - reference));
  const hasHome = homeIndex >= 0;

  const g = buildView(
    'g',
    total.map((value, index) => ({
      id: locations.bfs[index],
      index,
      name: locations.display[index],
      canton: locations.canton[index],
      value
    })),
    (item) => locations.nameRank[item.index],
    reference,
    breaks,
    hasHome ? locations.bfs[homeIndex] : undefined,
    descending
  );

  const aggregates: CantonAggregate[] = [];
  cantons.forEach(([code, name], position) => {
    const indices = locations.byCanton[position + 1];
    if (!indices.length) return;
    let minIndex = indices[0];
    let maxIndex = indices[0];
    for (const index of indices) {
      if (total[index] < total[minIndex]) minIndex = index;
      if (total[index] > total[maxIndex]) maxIndex = index;
    }
    aggregates.push({
      number: position + 1,
      code,
      name,
      count: indices.length,
      median: median(indices.map((index) => total[index])),
      minIndex,
      maxIndex
    });
  });
  const k = buildView(
    'k',
    aggregates.map((canton) => ({
      id: canton.number,
      index: canton.number,
      name: canton.name,
      canton: canton.code,
      value: canton.median
    })),
    (item) => item.index,
    reference,
    breaks,
    hasHome ? locations.cantonNo[homeIndex] : undefined,
    descending
  );

  // the position of the home among all municipalities: not where the scale is centred on zero
  let summary: TaxMapSummary | undefined;
  if (!zero && hasHome) {
    let cheaper = 0;
    let dearer = 0;
    let rank = 1;
    for (const value of total) {
      if (value < reference) rank++;
      if (value - reference < -breaks.band) cheaper++;
      else if (value - reference > breaks.band) dearer++;
    }
    summary = {
      rank,
      count: total.length,
      cheaper,
      dearer,
      same: total.length - cheaper - dearer - 1
    };
  }

  return { reference, referenceIsMedian, homeIndex, breaks, g, k, cantons: aggregates, summary };
};

export interface TaxPart {
  key: 'bund' | 'canton' | 'city' | 'church' | 'personal' | 'credit';
  label: string;
  value: number;
  /** Value of the same part in the home municipality */
  home?: number;
  note?: string;
}

/**
 * The city of Basel levies no municipal tax of its own (StG BS § 2 Abs. 3): the data splits
 * the cantonal tax into a canton and a city half, the page shows them as one amount.
 */
export const BASEL_BFS = 2701;

/**
 * Tax parts of a municipality (column index); tax credits (child credits of SH and TG) only
 * reduce the total and are shown as their own line.
 */
export const taxParts = (
  result: TaxMapResult,
  locations: Pick<TaxMapLocations, 'bfs'>,
  index: number,
  homeIndex: number
): TaxPart[] => {
  const basel = locations.bfs[index] === BASEL_BFS;
  const homeIsBasel = homeIndex >= 0 && locations.bfs[homeIndex] === BASEL_BFS;
  const home = (column: number[]) => (homeIndex < 0 ? undefined : column[homeIndex]);
  // the split of Basel is not comparable with the canton and municipal tax of other places
  const split = (column: number[]) => (homeIsBasel && !basel ? undefined : home(column));
  const parts: TaxPart[] = [
    {
      key: 'bund',
      label: 'Bund',
      value: result.bund,
      home: homeIndex < 0 ? undefined : result.bund
    },
    ...(basel
      ? [
          {
            key: 'canton' as const,
            label: 'Kanton (inkl. Stadt Basel)',
            value: result.canton[index] + result.city[index],
            home: homeIndex < 0 ? undefined : result.canton[homeIndex] + result.city[homeIndex],
            note: 'Die Stadt Basel erhebt keine eigene Gemeindesteuer.'
          }
        ]
      : [
          {
            key: 'canton' as const,
            label: 'Kanton',
            value: result.canton[index],
            home: split(result.canton)
          },
          {
            key: 'city' as const,
            label: 'Gemeinde',
            value: result.city[index],
            home: split(result.city)
          }
        ]),
    { key: 'church', label: 'Kirche', value: result.church[index], home: home(result.church) },
    {
      key: 'personal',
      label: 'Personalsteuer',
      value: result.personal[index],
      home: home(result.personal)
    }
  ];
  const credit = result.total[index] - parts.reduce((sum, p) => sum + p.value, 0);
  if (Math.abs(credit) >= 0.5) {
    parts.push({ key: 'credit', label: 'Abzug Kinder-Gutschrift', value: credit });
  }
  return parts;
};

/**
 * The published multipliers of a canton for its card: the one of the canton, and the range of the
 * ones of its municipalities. A canton with more than one cantonal multiplier names each with
 * where it applies (Basel-Stadt: the city of Basel pays canton and city in one, Riehen and
 * Bettingen the canton and their municipality). Undefined: no multipliers in the list.
 */
export const cantonMultipliers = (
  locations: Pick<PreparedLocations, 'bfs' | 'display' | 'rateCanton' | 'rateCity'>,
  indices: number[]
) => {
  if (!indices.length || !locations.rateCanton || !locations.rateCity) return undefined;
  const fuss = (value: number) => String(Math.round(value * 1000) / 1000).replace('.', ',');
  const places = new Map<number, number[]>();
  for (const index of indices) {
    const rate = locations.rateCanton[index];
    places.set(rate, [...(places.get(rate) ?? []), index]);
  }
  const and = (names: string[]) =>
    names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
  // the multiplier of most municipalities first
  const groups = [...places.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
  const canton =
    groups.length === 1
      ? `${fuss(groups[0][0])} %`
      : groups
          .map(([rate, list]) => {
            const combined = list.length === 1 && locations.bfs[list[0]] === BASEL_BFS;
            const where =
              list.length <= 3
                ? and(list.map((index) => locations.display[index]))
                : `${list.length} Gemeinden`;
            return `${fuss(rate)} % in ${where}${combined ? ' (Kanton und Stadt)' : ''}`;
          })
          .join(', ');
  const cities = indices.map((index) => locations.rateCity[index]).filter((rate) => rate > 0);
  const low = Math.min(...cities);
  const high = Math.max(...cities);
  return {
    canton,
    city: !cities.length ? '' : low === high ? `${fuss(low)} %` : `${fuss(low)}–${fuss(high)} %`
  };
};

export { cantonName };
