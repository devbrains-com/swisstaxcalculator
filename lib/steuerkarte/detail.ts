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
 * goes to the taxes), in percent, at the middle of every step. Negative where more income lowers
 * the taxes (never clamped: the chart has to agree with the numbers next to it).
 */
export const marginalRates = (incomes: number[], total: number[]): RatePoint[] => {
  const points: RatePoint[] = [];
  for (let i = 1; i < incomes.length; i++) {
    const step = incomes[i] - incomes[i - 1];
    if (step <= 0) continue;
    points.push({
      income: (incomes[i] + incomes[i - 1]) / 2,
      rate: ((total[i] - total[i - 1]) / step) * 100
    });
  }
  return points;
};

/**
 * Adds an exactly calculated sample to a curve (replaces a point at the same income): the value
 * at the income of the user, so that the chart shows the same number as the text next to it
 * instead of an interpolation between its neighbours.
 */
export const withSample = (points: RatePoint[], income: number, rate: number): RatePoint[] => {
  const sample = { income, rate };
  const index = points.findIndex((point) => point.income >= income);
  if (index < 0) return [...points, sample];
  return [
    ...points.slice(0, index),
    sample,
    ...points.slice(points[index].income === income ? index + 1 : index)
  ];
};

/** Linear interpolation of a curve at an income (clamped to the ends), exact at its points */
export const rateAt = (points: RatePoint[], income: number) => {
  if (!points.length) return 0;
  if (income <= points[0].income) return points[0].rate;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (income === b.income) return b.rate;
    if (income < b.income)
      return a.rate + ((b.rate - a.rate) * (income - a.income)) / (b.income - a.income);
  }
  return points[points.length - 1].rate;
};

/** Step of the rate axis for its range: 5, 10, 20 or 50 percent */
const rateStep = (range: number) => (range > 160 ? 50 : range > 60 ? 20 : range > 30 ? 10 : 5);

/**
 * Range and ticks of the rate axis: from 0 (or below, where taxes are a refund) to above the
 * highest rate, at most ±limit percent (a refund on a tiny income is thousands of percent).
 */
export const rateAxis = (rates: number[], limit = 100) => {
  const highest = Math.min(limit, Math.max(10, ...rates));
  const lowest = Math.max(-limit, Math.min(0, ...rates));
  const step = rateStep(highest - lowest);
  const max = Math.min(limit, Math.max(step, Math.ceil((highest + 0.5) / step) * step));
  const min = lowest < 0 ? Math.max(-limit, Math.floor((lowest - 0.5) / step) * step) : 0;
  const ticks: number[] = [];
  for (let tick = min; tick <= max; tick += step) ticks.push(tick);
  return { min, max, step, ticks };
};

/** Short amounts of an axis: 50k, 250k, 1,2 Mio. */
export const shortChf = (value: number) =>
  value >= 1_000_000
    ? `${(value / 1_000_000).toLocaleString('de-CH', { maximumFractionDigits: 1 })} Mio.`
    : `${Math.round(value / 1000)}k`;

/** Percent with one decimal and a decimal comma, −1,9 with a real minus sign */
export const percent = (value: number, digits = 1) => {
  const text = Math.abs(value).toFixed(digits).replace('.', ',');
  return (value < 0 && Number(text.replace(',', '.')) !== 0 ? '−' : '') + text;
};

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
