import { describe, expect, test } from 'vitest';
import type { TaxMapLocations, TaxMapResult } from '../../taxes/taxMap';
import { chf, chfAbs, parseIncome, signed } from '../format';
import {
  effectiveRates,
  marginalRates,
  parseCompare,
  percent,
  rateAt,
  rateAxis,
  shortChf,
  topList,
  withSample
} from '../detail';
import { wgs84ToLv95 } from '../lv95';
import type { MapItem } from '../model';
import {
  buildModel,
  cantonMultipliers,
  classBreaks,
  classOf,
  median,
  niceBreak,
  prepareLocations,
  taxParts
} from '../model';
import { searchLocations } from '../search';

const locations = prepareLocations({
  year: 2026,
  version: 'test',
  bfs: [261, 1701, 6417, 3271, 4003, 191, 2939],
  name: [
    'Zürich',
    'Baar',
    'Les Verrières',
    'Buchs (SG)',
    'Buchs (AG)',
    'Dübendorf',
    'Schaffhausen'
  ],
  canton: ['ZH', 'ZG', 'NE', 'SG', 'AG', 'ZH', 'SH'],
  rateCanton: [98, 82, 125, 105, 112, 98, 79],
  rateCity: [119, 51, 73, 118, 100, 96, 91]
} satisfies TaxMapLocations);

const result = (total: number[], extra: Partial<TaxMapResult> = {}): TaxMapResult => ({
  year: 2026,
  version: 'test',
  home: 261,
  income: 100000,
  relationship: 's',
  children: 0,
  adjusted: 0,
  persons: [{ gross: 100000, pension: 3213, pensionSource: 'estimate', pillar3aMax: 7258 }],
  bund: 1000,
  canton: total.map((t) => Math.round((t - 1000) * 0.6)),
  city: total.map((t) => t - 1000 - Math.round((t - 1000) * 0.6)),
  church: total.map(() => 0),
  personal: total.map(() => 0),
  total,
  calcMs: 1,
  ...extra
});

describe('format', () => {
  test('numbers', () => {
    expect(chf(12753)).toBe('12’753');
    expect(chfAbs(-7063.4)).toBe('7’063');
    // a refund keeps its sign
    expect(chf(-580)).toBe('−580');
    expect(chf(-7063.4)).toBe('−7’063');
    expect(chf(-0.2)).toBe('0');
    expect(chf(999)).toBe('999');
    expect(signed(1200)).toBe('+1’200');
    expect(signed(-300)).toBe('−300');
    expect(signed(0.2)).toBe('±0');
  });

  test('income', () => {
    expect(parseIncome("100'000")).toBe(100000);
    expect(parseIncome('100’000')).toBe(100000);
    expect(parseIncome('85k')).toBe(85000);
    expect(parseIncome('1.2m')).toBe(1200000);
    expect(parseIncome('')).toBeUndefined();
    expect(parseIncome('abc')).toBeUndefined();
  });
});

describe('class breaks', () => {
  test('nice breaks', () => {
    expect(niceBreak(5321)).toBe(5000);
    expect(niceBreak(2600)).toBe(2500);
    expect(niceBreak(149)).toBe(100);
    expect(niceBreak(0)).toBe(0);
  });

  test('symmetric, rounded and scaled with the differences', () => {
    const diffs = Array.from({ length: 101 }, (_, i) => (i - 50) * 130);
    const breaks = classBreaks(diffs);
    expect(breaks).toEqual({ band: 100, mid: 2500, outer: 5000 });
    expect(
      [-6000, -3000, -500, -100, 0, 100, 101, 2500, 2501, 5001].map((d) => classOf(d, breaks))
    ).toEqual([1, 2, 3, 4, 4, 4, 5, 5, 6, 7]);
    expect(classBreaks([0, 0, 0])).toEqual({ band: 10, mid: 25, outer: 50 });
    expect(classBreaks(diffs.map((d) => d * 20)).band).toBe(2000);
  });

  test('median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(3);
    expect(median([])).toBe(0);
  });
});

describe('model', () => {
  //                    ZH     ZG    NE     SG    AG    ZH     SH
  const r = result([12753, 5690, 20513, 9000, 9000, 12753, 12900]);
  const model = buildModel(r, locations, 261);

  test('differences, ranks (ties share the rank) and names', () => {
    expect(model.reference).toBe(12753);
    expect(model.referenceIsMedian).toBe(false);
    expect(model.g.items.map((i) => [i.name, i.rank, i.diff])).toEqual([
      ['Baar', 1, -7063],
      ['Buchs', 2, -3753],
      ['Buchs', 2, -3753],
      ['Dübendorf', 4, 0],
      ['Zürich', 4, 0],
      ['Schaffhausen', 6, 147],
      ['Les Verrières', 7, 7760]
    ]);
    // ties are ordered alphabetically, then by BFS number
    expect(model.g.items.slice(1, 3).map((i) => i.canton)).toEqual(['SG', 'AG']);
    expect(model.g.home?.id).toBe(261);
    expect(model.g.byId.get(1701)?.cls).toBe(1);
    expect(model.g.maxAbs).toBe(7760);
  });

  test('summary of the home municipality', () => {
    expect(model.breaks).toEqual({ band: 60, mid: 1500, outer: 3000 });
    expect(model.summary).toEqual({ rank: 4, count: 7, cheaper: 3, same: 1, dearer: 2 });
    expect(model.g.counts.reduce((a, b) => a + b, 0)).toBe(7);
  });

  test('cantons: median of their municipalities, compared with the home municipality', () => {
    expect(model.cantons.map((c) => c.code)).toEqual(['ZH', 'ZG', 'SH', 'SG', 'AG', 'NE']);
    const zh = model.k.byId.get(1);
    expect(zh).toMatchObject({ name: 'Zürich', canton: 'ZH', value: 12753, diff: 0 });
    expect(model.k.home).toBe(zh);
    expect(model.k.items[0]).toMatchObject({ canton: 'ZG', rank: 1, diff: -7063 });
    expect(model.cantons[0]).toMatchObject({ count: 2, minIndex: 0, maxIndex: 0 });
    // same class breaks as the municipalities, so both views use the same colors
    expect(model.k.byId.get(9)?.cls).toBe(model.g.byId.get(1701)?.cls);
  });

  test('without a home the reference is the median of all municipalities', () => {
    const m = buildModel(r, locations, null);
    expect(m.referenceIsMedian).toBe(true);
    expect(m.reference).toBe(12753);
    expect(m.summary).toBeUndefined();
    expect(m.g.home).toBeUndefined();
    expect(buildModel(r, locations, 999999).referenceIsMedian).toBe(true);
  });

  test('tax parts with the child credit that only reduces the total', () => {
    const credit = result([5000, 4000, 4000, 4000, 4000, 4000, 3400], {});
    credit.total[6] -= 300;
    const parts = taxParts(credit, locations, 6, 0);
    expect(parts.map((p) => p.key)).toEqual([
      'bund',
      'canton',
      'city',
      'church',
      'personal',
      'credit'
    ]);
    expect(parts[5].value).toBe(-300);
    expect(parts[0]).toMatchObject({ value: 1000, home: 1000 });
    expect(parts.reduce((sum, p) => sum + p.value, 0)).toBe(credit.total[6]);
    expect(taxParts(credit, locations, 1, -1).map((p) => p.home)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined
    ]);
  });

  test('Basel: canton and city are one amount (no municipal tax of its own)', () => {
    const basel = prepareLocations({
      year: 2026,
      version: 'test',
      bfs: [2701, 2703, 261],
      name: ['Basel', 'Riehen', 'Zürich'],
      canton: ['BS', 'BS', 'ZH'],
      rateCanton: [200, 100, 98],
      rateCity: [0, 40, 119]
    });
    // the card of the canton: both cantonal multipliers with where they apply, and the
    // municipal range (the city of Basel has none)
    const bs = prepareLocations({
      year: 2026,
      version: 'test',
      bfs: [2701, 2702, 2703, 261, 66],
      name: ['Basel', 'Bettingen', 'Riehen', 'Zürich', 'Opfikon'],
      canton: ['BS', 'BS', 'BS', 'ZH', 'ZH'],
      rateCanton: [100, 50, 50, 95, 95],
      rateCity: [0, 37.5, 40, 119, 94]
    });
    expect(cantonMultipliers(bs, [0, 1, 2])).toEqual({
      canton: '50 % in Bettingen und Riehen, 100 % in Basel (Kanton und Stadt)',
      city: '37,5–40 %'
    });
    expect(cantonMultipliers(bs, [3, 4])).toEqual({ canton: '95 %', city: '94–119 %' });
    expect(cantonMultipliers(bs, [])).toBeUndefined();
    const r = result([11000, 10000, 12000], {
      canton: [5000, 5000, 6000],
      city: [5000, 4000, 5000]
    });
    const parts = taxParts(r, basel, 0, 2);
    expect(parts.map((p) => p.key)).toEqual(['bund', 'canton', 'church', 'personal']);
    expect(parts[1]).toMatchObject({
      label: 'Kanton (inkl. Stadt Basel)',
      value: 10000,
      home: 11000
    });
    expect(parts.reduce((sum, p) => sum + p.value, 0)).toBe(11000);
    // Riehen keeps its municipal tax
    expect(taxParts(r, basel, 1, 2).map((p) => p.key)).toEqual([
      'bund',
      'canton',
      'city',
      'church',
      'personal'
    ]);
    // seen from Basel the canton/city split of other places has no comparable home value
    expect(taxParts(r, basel, 1, 0).map((p) => p.home)).toEqual([1000, undefined, undefined, 0, 0]);
  });
});

describe('search', () => {
  const plz = {
    year: 2026,
    source: 'test',
    rows: [
      [8001, 'Zürich', 261],
      [8050, 'Zürich', 261],
      [8600, 'Dübendorf', 191],
      [9470, 'Buchs SG', 3271],
      [9470, 'Werdenberg', 3271]
    ] as [number, string, number][]
  };

  test('by name: prefix first, without diacritics, with the matched range', () => {
    expect(searchLocations('bu', locations).map((s) => `${s.name} ${s.canton}`)).toEqual([
      'Buchs SG',
      'Buchs AG'
    ]);
    expect(searchLocations('zurich', locations)[0]).toMatchObject({ bfs: 261, match: [0, 6] });
    expect(searchLocations('verr', locations)[0]).toMatchObject({ bfs: 6417, match: [4, 8] });
    expect(searchLocations('  ', locations)).toEqual([]);
    expect(searchLocations('xyz', locations)).toEqual([]);
  });

  test('by postal code and locality', () => {
    expect(searchLocations('80', locations, plz).map((s) => [s.plz, s.bfs])).toEqual([
      [8001, 261],
      [8050, 261]
    ]);
    expect(searchLocations('9470', locations, plz)).toHaveLength(1);
    expect(searchLocations('8600 düb', locations, plz)[0]).toMatchObject({ bfs: 191, plz: 8600 });
    expect(searchLocations('8050', locations)).toEqual([]);
    expect(searchLocations('werden', locations, plz)[0]).toMatchObject({
      bfs: 3271,
      locality: 'Werdenberg'
    });
  });
});

describe('LV95', () => {
  test('Bern (old observatory) is the origin of the coordinate system', () => {
    const [east, north] = wgs84ToLv95(46.951082, 7.438637);
    expect(east).toBeCloseTo(2600000, -1);
    expect(north).toBeCloseTo(1200000, -1);
  });
});

describe('detail helpers', () => {
  const item = (id: number, value: number): MapItem => ({
    id,
    index: id,
    name: `G${id}`,
    canton: 'ZH',
    value,
    diff: 0,
    rank: 0,
    cls: 4
  });
  const items = [100, 200, 200, 300, 400, 500, 600, 700].map((value, i) => item(i + 1, value));

  test('top list: first places, highlighted rows, last place, shared ranks, gaps', () => {
    const rows = topList(items, [6, null, undefined], 3);
    expect(rows.map((row) => row.item.id)).toEqual([1, 2, 3, 6, 8]);
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 2, 6, 8]);
    expect(rows.map((row) => row.gap)).toEqual([false, false, false, true, true]);
    // highlighted rows inside the top are not repeated, short lists stay complete
    expect(topList(items.slice(0, 3), [2], 3).map((row) => row.item.id)).toEqual([1, 2, 3]);
    expect(topList(items, [4], 3).map((row) => row.gap)).toEqual([
      false,
      false,
      false,
      false,
      true
    ]);
    expect(topList([], [1])).toEqual([]);
  });

  test('tax rate curve', () => {
    const incomes = [50000, 100000, 150000];
    const total = [2500, 10000, 22500];
    expect(effectiveRates(incomes, total).map((p) => p.rate)).toEqual([5, 10, 15]);
    const marginal = marginalRates(incomes, total);
    expect(marginal).toEqual([
      { income: 75000, rate: 15 },
      { income: 125000, rate: 25 }
    ]);
    expect(rateAt(marginal, 100000)).toBe(20);
    expect(rateAt(marginal, 10)).toBe(15);
    expect(rateAt(marginal, 1e9)).toBe(25);
    expect(shortChf(250000)).toBe('250k');
    expect(percent(17.75)).toBe('17,8');
    expect(percent(-11.6)).toBe('−11,6');
    expect(percent(-0.04)).toBe('0,0');
  });

  test('more income can lower the taxes: negative marginal rate, not clamped', () => {
    expect(marginalRates([10000, 20000], [-200, -580])).toEqual([{ income: 15000, rate: -3.8 }]);
  });

  test('exact sample at the income of the user', () => {
    const points = effectiveRates([50000, 100000, 150000], [2500, 10000, 22500]);
    const withOwn = withSample(points, 123456, 12.3);
    expect(withOwn.map((p) => p.income)).toEqual([50000, 100000, 123456, 150000]);
    expect(rateAt(withOwn, 123456)).toBe(12.3);
    // an income of the curve is replaced, incomes outside are added at the ends
    expect(withSample(points, 100000, 9.9)).toEqual([
      { income: 50000, rate: 5 },
      { income: 100000, rate: 9.9 },
      { income: 150000, rate: 15 }
    ]);
    expect(withSample(points, 1000, -58)[0]).toEqual({ income: 1000, rate: -58 });
    expect(withSample(points, 200000, 20).at(-1)).toEqual({ income: 200000, rate: 20 });
    expect(points).toHaveLength(3);
  });

  test('rate axis: starts at zero, goes below for refunds, limited', () => {
    expect(rateAxis([5, 23.2])).toEqual({
      min: 0,
      max: 25,
      step: 5,
      ticks: [0, 5, 10, 15, 20, 25]
    });
    expect(rateAxis([41]).max).toBe(50);
    expect(rateAxis([-11.6, 12])).toEqual({
      min: -15,
      max: 15,
      step: 5,
      ticks: [-15, -10, -5, 0, 5, 10, 15]
    });
    expect(rateAxis([-58, 12])).toEqual({
      min: -60,
      max: 20,
      step: 20,
      ticks: [-60, -40, -20, 0, 20]
    });
    const extreme = rateAxis([-5800, 30]);
    expect([extreme.min, extreme.max]).toEqual([-100, 40]);
    expect(extreme.ticks).toContain(0);
  });

  test('compared municipalities of the address', () => {
    expect(parseCompare('261,1711,abc,261,,351,2701')).toEqual([261, 1711, 351]);
    expect(parseCompare(null)).toEqual([]);
    expect(parseCompare('261,5', (bfs) => bfs === 261)).toEqual([261]);
  });
});
