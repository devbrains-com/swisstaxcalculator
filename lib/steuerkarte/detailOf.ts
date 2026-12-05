import type { TaxMapResult } from '../taxes/taxMap';
import { cantonName } from './cantons';
import { BASEL_BFS, taxParts } from './model';
import type {
  CantonAggregate,
  MapItem,
  MapView,
  PreparedLocations,
  TaxMapModel,
  TaxPart
} from './model';

/** Detail of a municipality: its taxes by recipient and its ranks */
export interface MunicipalityDetail {
  kind: 'g';
  item: MapItem;
  cantonName: string;
  isHome: boolean;
  parts: TaxPart[];
  /** Largest part of this and the home municipality (scale of the bars) */
  partsMax: number;
  /**
   * Taxes in percent of the amount they are levied on: the gross income, on the capital map the
   * withdrawn capital (undefined without an amount)
   */
  effectiveRate?: number;
  cantonRank: number;
  cantonCount: number;
  count: number;
}

/** A municipality of a canton with its municipal part (municipal and church tax) */
export interface CantonPlace {
  id: number;
  name: string;
  /** Municipal and church tax */
  part: number;
  total: number;
}

export interface CantonDetail {
  kind: 'k';
  item: MapItem;
  isHome: boolean;
  aggregate: CantonAggregate;
  cheapest: MapItem;
  dearest: MapItem;
  count: number;
  /** What the taxes consist of: the federal tax is the same everywhere */
  bund: number;
  /** Cantonal tax: the same in the whole canton (a range where it is not, e.g. Basel-Stadt) */
  cantonTax: [number, number];
  /** Personal tax of the median municipality */
  personal: number;
  /** Municipal part of every municipality, ascending: the range strip */
  parts: number[];
  /** The municipalities with the lowest, the median and the highest taxes of the canton */
  low: CantonPlace;
  mid: CantonPlace;
  high: CantonPlace;
  /** The home municipality, if it is in this canton: its municipal part and rank in the canton */
  home?: { part: number; rank: number };
}

export type Detail = MunicipalityDetail | CantonDetail;

/**
 * Everything the detail card of a municipality (view g) or a canton (view k) shows, from one
 * result. Undefined: nothing with this id in the view.
 */
export const detailOf = (
  model: TaxMapModel | undefined,
  result: TaxMapResult | undefined,
  locations: PreparedLocations | undefined,
  id: number | null,
  of: MapView
): Detail | undefined => {
  const m = model;
  const r = result;
  const l = locations;
  if (id === null || !m || !r || !l) return undefined;
  const item = m[of].byId.get(id);
  if (!item) return undefined;
  if (of === 'k') {
    const aggregate = m.cantons.find((canton) => canton.number === id);
    if (!aggregate) return undefined;
    const cheapest = m.g.byId.get(l.bfs[aggregate.minIndex]);
    const dearest = m.g.byId.get(l.bfs[aggregate.maxIndex]);
    if (!cheapest || !dearest) return undefined;
    // the city of Basel has no municipal tax: its "city" half belongs to the canton
    const cantonOf = (index: number) =>
      r.canton[index] + (l.bfs[index] === BASEL_BFS ? r.city[index] : 0);
    const partOf = (index: number) =>
      (l.bfs[index] === BASEL_BFS ? 0 : r.city[index]) + r.church[index];
    const place = (index: number): CantonPlace => ({
      id: l.bfs[index],
      name: l.display[index],
      part: partOf(index),
      total: r.total[index]
    });
    const sorted = [...l.byCanton[id]].sort(
      (a, b) => r.total[a] - r.total[b] || l.nameRank[a] - l.nameRank[b]
    );
    const midIndex = sorted[Math.ceil(sorted.length / 2) - 1];
    const cantonTaxes = sorted.map(cantonOf);
    const inCanton = m.homeIndex >= 0 && l.cantonNo[m.homeIndex] === id;
    return {
      kind: 'k',
      item,
      isHome: m.k.home === item,
      aggregate,
      cheapest,
      dearest,
      count: m.k.items.length,
      bund: r.bund,
      cantonTax: [Math.min(...cantonTaxes), Math.max(...cantonTaxes)],
      personal: r.personal[midIndex],
      parts: sorted.map(partOf).sort((a, b) => a - b),
      low: place(sorted[0]),
      mid: place(midIndex),
      high: place(sorted[sorted.length - 1]),
      home: inCanton
        ? {
            part: partOf(m.homeIndex),
            rank: 1 + sorted.filter((index) => r.total[index] < r.total[m.homeIndex]).length
          }
        : undefined
    };
  }
  const parts = taxParts(r, l, item.index, m.homeIndex);
  const inCanton = l.byCanton[l.cantonNo[item.index]];
  let cantonRank = 1;
  for (const index of inCanton) if (r.total[index] < item.value) cantonRank++;
  return {
    kind: 'g',
    item,
    cantonName: cantonName(item.canton),
    isHome: m.g.home === item,
    parts,
    partsMax: Math.max(1, ...parts.map((p) => Math.max(Math.abs(p.value), p.home ?? 0))),
    effectiveRate: r.income > 0 ? (item.value / r.income) * 100 : undefined,
    cantonRank,
    cantonCount: inCanton.length,
    count: m.g.items.length
  };
};
