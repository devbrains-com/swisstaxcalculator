import type { MapItem } from './model';

/** Row of a short ranking: the first places, the highlighted rows and the last place */
export interface TopRow {
  item: MapItem;
  /** Rank within the list (ties share the rank) */
  rank: number;
  /** Rows were left out before this one */
  gap: boolean;
}

/**
 * Short version of a ranking: the first `top` rows, the rows with the ids to keep (own and
 * selected municipality) and the last row. `items` are sorted from the cheapest.
 */
export const topList = (
  items: MapItem[],
  keep: (number | null | undefined)[],
  top = 3
): TopRow[] => {
  const n = items.length;
  const ranks = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    ranks[i] = i > 0 && items[i].value === items[i - 1].value ? ranks[i - 1] : i + 1;
  }
  const wanted = new Set<number>();
  for (let i = 0; i < Math.min(top, n); i++) wanted.add(i);
  if (n) wanted.add(n - 1);
  const ids = new Set(keep.filter((id): id is number => typeof id === 'number'));
  if (ids.size) items.forEach((item, i) => ids.has(item.id) && wanted.add(i));
  const rows: TopRow[] = [];
  let previous = -1;
  for (const i of [...wanted].sort((a, b) => a - b)) {
    rows.push({ item: items[i], rank: ranks[i], gap: i > previous + 1 });
    previous = i;
  }
  return rows;
};

/** Point of a tax rate curve */
export interface RatePoint {
  income: number;
  /** Percent */
  rate: number;
}

/** Effective tax rate (taxes / gross income) at every income of the curve, in percent */
export const effectiveRates = (incomes: number[], total: number[]): RatePoint[] =>
  incomes.map((income, i) => ({ income, rate: income > 0 ? (total[i] / income) * 100 : 0 }));

/**
 * Marginal tax rate between neighbouring incomes of the curve (share of an additional franc that
 * goes to the taxes), in percent, at the middle of every step.
 */
export const marginalRates = (incomes: number[], total: number[]): RatePoint[] => {
  const points: RatePoint[] = [];
  for (let i = 1; i < incomes.length; i++) {
    const step = incomes[i] - incomes[i - 1];
    if (step <= 0) continue;
    points.push({
      income: (incomes[i] + incomes[i - 1]) / 2,
      rate: Math.max(0, ((total[i] - total[i - 1]) / step) * 100)
    });
  }
  return points;
};

/** Linear interpolation of a curve at an income (clamped to the ends) */
export const rateAt = (points: RatePoint[], income: number) => {
  if (!points.length) return 0;
  if (income <= points[0].income) return points[0].rate;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (income <= b.income)
      return a.rate + ((b.rate - a.rate) * (income - a.income)) / (b.income - a.income);
  }
  return points[points.length - 1].rate;
};

/** Rounds the upper end of an axis up to a multiple of 5 or 10 percent */
export const niceRateMax = (max: number) => {
  const step = max > 30 ? 10 : 5;
  return Math.max(step, Math.ceil((max + 0.5) / step) * step);
};

/** Short amounts of an axis: 50k, 250k, 1,2 Mio. */
export const shortChf = (value: number) =>
  value >= 1_000_000
    ? `${(value / 1_000_000).toLocaleString('de-CH', { maximumFractionDigits: 1 })} Mio.`
    : `${Math.round(value / 1000)}k`;

/** Percent with one decimal and a decimal comma */
export const percent = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');

export const MAX_COMPARE = 3;

/** Parses the compared municipalities of the address (vs=261,1711) */
export const parseCompare = (raw: string | null, isKnown?: (bfs: number) => boolean) => {
  const ids: number[] = [];
  for (const part of (raw ?? '').split(',')) {
    const id = Number(part);
    if (!part || !Number.isInteger(id) || id <= 0 || ids.includes(id)) continue;
    if (isKnown && !isKnown(id)) continue;
    ids.push(id);
    if (ids.length === MAX_COMPARE) break;
  }
  return ids;
};
