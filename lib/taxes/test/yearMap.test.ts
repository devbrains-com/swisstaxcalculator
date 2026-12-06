import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { TaxColumns } from '../compareMap';
import { loadMunicipalityContinuity } from '../continuity';
import { loadLocations } from '../location';
import { calculateTaxMap, getTaxMapLocations, TaxMapLocations } from '../taxMap';
import {
  calculateYearMap,
  calculateYearMapDetail,
  clearYearMapCache,
  createYearMapping,
  getYearMapYears,
  mapYearColumns,
  normalizeYearMapInput,
  roundToTotal,
  suspectRecordOf,
  weightedTaxes,
  YearMapDetailResult,
  YearMapResult,
  yearShares
} from '../yearMap';
import { YEAR_MAP_FIRST_YEAR, yearMapPresets, yearMapYearsOf } from '../yearMapYears';

/** BFS numbers used below */
const ZURICH = 261;
const BERN = 351;
const BASEL = 2701;
const GENEVE = 6621;
const ZUG = 1711;
const WAEDENSWIL = 293;
const HORGEN = 295;
const BELLINZONA = 5002;
const MOUTIER = 6831;
const MOUTIER_BE = 700;
const HUNDWIL = 3002;

const range = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i);

describe('years of the year comparison', () => {
  const years = (geometry: number[], complete: number[], continuity: Record<number, number[]>) =>
    yearMapYearsOf({ geometry, complete, continuity: (to) => continuity[to] ?? [] });

  test('today: 2026 against 2025, back to 2010', () => {
    // 2027 is on disk, but not complete and without geometry
    const result = years([2026], range(2010, 2026), { 2026: range(2010, 2026) });
    expect(result.to).toEqual([2026]);
    expect(result.latest).toBe(2026);
    expect(result.defaultFromOf(2026)).toBe(2025);
    expect(result.fromOf(2026)).toEqual(range(2010, 2025));
    expect(result.fromOf(2027)).toEqual([]);
    expect(result.defaultFromOf(2027)).toBeUndefined();
  });

  test('2027 complete and added to the geometry years: 2027 against 2026, nothing else', () => {
    const result = years([2026, 2027], range(2010, 2027), {
      2026: range(2010, 2026),
      2027: range(2010, 2027)
    });
    expect(result.to).toEqual([2026, 2027]);
    expect(result.latest).toBe(2027);
    expect(result.defaultFromOf(2027)).toBe(2026);
    expect(result.fromOf(2027)).toEqual(range(2010, 2026));
    // the earlier pair stays available
    expect(result.defaultFromOf(2026)).toBe(2025);
  });

  test('2027 with geometry but incomplete tax data stays out', () => {
    const result = years([2026, 2027], range(2010, 2026), {
      2026: range(2010, 2026),
      2027: range(2010, 2027)
    });
    expect(result.to).toEqual([2026]);
    expect(result.latest).toBe(2026);
    expect(result.defaultFromOf(2026)).toBe(2025);
  });

  test('2027 complete but without geometry or without continuity stays out', () => {
    const complete = range(2010, 2027);
    expect(years([2026], complete, { 2026: range(2010, 2026) }).latest).toBe(2026);
    expect(years([2026, 2027], complete, { 2026: range(2010, 2026) }).latest).toBe(2026);
    // 2027 is never a year A of 2026
    expect(years([2026], complete, { 2026: range(2010, 2027) }).fromOf(2026)).toEqual(
      range(2010, 2025)
    );
  });

  test('a year A needs complete data and a mapping onto year B', () => {
    const result = years([2026], [2012, 2014, 2025, 2026], { 2026: [2012, 2013, 2025, 2026] });
    expect(result.fromOf(2026)).toEqual([2012, 2025]);
    expect(years([2026], [2026], { 2026: [2026] }).to).toEqual([]);
    expect(years([2026], [2026], { 2026: [2026] }).latest).toBeUndefined();
  });

  test('presets: every fifth year and the first, without the year before', () => {
    expect(yearMapPresets(range(2010, 2025))).toEqual([2020, 2015, 2010]);
    expect(yearMapPresets(range(2010, 2026))).toEqual([2025, 2020, 2015, 2010]);
    expect(yearMapPresets(range(2012, 2025))).toEqual([2020, 2015, 2012]);
    expect(yearMapPresets([2025])).toEqual([]);
    expect(yearMapPresets([])).toEqual([]);
  });

  test('the data on disk: 2026 against 2025, sixteen years A', async () => {
    const result = await getYearMapYears();
    expect(result.to).toEqual([2026]);
    expect(result.latest).toBe(2026);
    expect(result.defaultFromOf(2026)).toBe(2025);
    expect(result.fromOf(2026)).toEqual(range(2010, 2025));
    // what the page offers before the first response
    expect(result.fromOf(2026)[0]).toBe(YEAR_MAP_FIRST_YEAR);
  });
});

describe('year A on the municipalities of year B', () => {
  /**
   * 10 stays; 20 = 21 (3000 residents) + 22 (1000); 30 continues 31 and received a part of 10;
   * 40 continues 41, a record the BFS ended before; 50 = 51 + 52 without populations
   */
  const continuity = {
    predecessors: (target: number) =>
      (({ 10: [10], 20: [21, 22], 30: [31], 40: [41], 50: [51, 52] }) as Record<number, number[]>)[
        target
      ] ?? [],
    weights: (target: number) =>
      (
        ({
          10: [[10, 1]],
          20: [
            [21, 0.75],
            [22, 0.25]
          ],
          30: [[31, 1]],
          40: [[41, 1]]
        }) as Record<number, [number, number][]>
      )[target],
    partialTerritory: (target: number) =>
      target === 30 ? ([[10, '2015-01-01']] as [number, string][]) : [],
    staleSince: (id: number) => (id === 41 ? '2012-12-31' : undefined)
  };
  const fromIds = [10, 21, 22, 31, 41, 51, 52];
  const toIds = [10, 20, 30, 40, 50];
  const from: TaxColumns = {
    bund: 1000,
    canton: [100, 200, 400, 300, 500, 600, 700],
    city: [10, 20, 60, 30, 50, 61, 70],
    church: [1, 2, 6, 3, 5, 6, 7],
    personal: [0, 24, 0, 0, 0, 10, 20],
    total: [1111, 1246, 1466, 1333, 1555, 1677, 1797]
  };

  test('shares: the residents, else equal parts', () => {
    expect(yearShares(continuity, 20)).toEqual([
      [21, 0.75],
      [22, 0.25]
    ]);
    expect(yearShares(continuity, 50)).toEqual([
      [51, 0.5],
      [52, 0.5]
    ]);
    expect(yearShares(continuity, 99)).toEqual([]);
  });

  test('mapping: mergers, received territory and stale records are flagged', () => {
    const mapping = createYearMapping(continuity, fromIds, toIds);
    expect(mapping.sources).toEqual([
      [[0, 1]],
      [
        [1, 0.75],
        [2, 0.25]
      ],
      [[3, 1]],
      [[4, 1]],
      [
        [5, 0.5],
        [6, 0.5]
      ]
    ]);
    expect(mapping.merged).toEqual({ 1: 2, 4: 2 });
    expect(mapping.partial).toEqual([2]);
    expect(mapping.stale).toEqual([3]);
    expect(mapping.suspect).toEqual([]);
    // a suspect record of a predecessor marks the municipality that continues it
    const flagged = createYearMapping(continuity, fromIds, toIds, (id) => id === fromIds[2]);
    expect(flagged.suspect).toEqual([1]);
  });

  test('a municipality without predecessor or without taxes is an error, not a gap', () => {
    expect(() => createYearMapping(continuity, fromIds, [10, 99])).toThrow('no predecessor');
    expect(() => createYearMapping(continuity, [10, 21], [10, 20])).toThrow('22 has no taxes');
  });

  test('columns: one predecessor as calculated, several as the weighted average', () => {
    const mapped = mapYearColumns(from, createYearMapping(continuity, fromIds, toIds));
    expect(mapped.bund).toBe(1000);
    // 0.75 × 200 + 0.25 × 400, …
    expect(mapped.canton).toEqual([100, 250, 300, 500, 650]);
    expect(mapped.city).toEqual([10, 30, 30, 50, 66]);
    expect(mapped.church).toEqual([1, 3, 3, 5, 7]);
    expect(mapped.personal).toEqual([0, 18, 0, 0, 15]);
    // the total is the sum of the rounded parts: the lines of the detail add up
    expect(mapped.total).toEqual([1111, 1301, 1333, 1555, 1738]);
    for (let i = 0; i < toIds.length; i++) {
      expect(mapped.total[i]).toBe(
        mapped.bund + mapped.canton[i] + mapped.city[i] + mapped.church[i] + mapped.personal[i]
      );
    }
  });

  test('weighted taxes keep a tax credit: the total is not the sum of the recipients', () => {
    const taxes = weightedTaxes([
      { share: 0.6, bund: 100, canton: 1000, city: 500, church: 0, personal: 0, total: 1350 },
      { share: 0.4, bund: 100, canton: 1000, city: 800, church: 50, personal: 10, total: 1710 }
    ]);
    expect(taxes).toEqual({
      bund: 100,
      canton: 1000,
      city: 620,
      church: 20,
      personal: 4,
      credit: -250,
      total: 1494
    });
  });

  test('whole francs that add up: the rest goes to the largest part', () => {
    expect(roundToTotal({ a: 10.4, b: -3.4, c: 0.4 }, 8)).toEqual({ a: 11, b: -3, c: 0 });
    expect(roundToTotal({ a: 10.5, b: 3.5 }, 14)).toEqual({ a: 10, b: 4 });
    expect(roundToTotal({ a: 1.2, b: -7.6 }, -6)).toEqual({ a: 1, b: -7 });
    expect(roundToTotal({ a: 0, b: 0 }, 0)).toEqual({ a: 0, b: 0 });
  });
});

describe('year map input', () => {
  const rejects = async (input: unknown, message: string | RegExp) => {
    await expect(normalizeYearMapInput(input)).rejects.toThrow(TaxInputError);
    await expect(normalizeYearMapInput(input)).rejects.toThrow(message);
  };

  test('defaults: the latest pair', async () => {
    const spec = await normalizeYearMapInput({ income: 100000 });
    expect(spec.year).toBe(2026);
    expect(spec.from).toBe(2025);
    expect(spec.fromYears).toEqual(range(2010, 2025));
    expect((await normalizeYearMapInput({ income: 100000, from: 2010 })).from).toBe(2010);
    expect((await normalizeYearMapInput({ income: 100000, from: null, to: null })).from).toBe(2025);
  });

  test('only pairs the map can show', async () => {
    // 2027 is on disk, but its tax data are not complete
    await rejects({ income: 100000, to: 2027 }, 'Tax year 2027 is not supported');
    await rejects({ income: 100000, from: 2027 }, 'Tax year 2027 can not be compared with 2026');
    await rejects({ income: 100000, from: 2026 }, 'can not be compared');
    await rejects({ income: 100000, from: 2009 }, 'can not be compared');
    await rejects({ income: 100000, to: 2025, from: 2024 }, 'Tax year 2025 is not supported');
    await rejects({ income: 100000, from: 2020.5 }, 'Invalid year from');
    await rejects({ income: 100000, from: '2020' }, 'Invalid year from');
    await rejects({ income: 100000, to: '2026' }, 'Invalid year to');
  });

  test('the household by the rules of the income map; `year` is not a field', async () => {
    await rejects(null, 'Invalid request body');
    await rejects([], 'Invalid request body');
    await rejects({ income: 100000, year: 2026 }, 'Unknown field year');
    await rejects({ income: -1 }, /income/i);
    await rejects({ income: 100000, unknown: 1 }, /unknown/i);
    await rejects({ income: 100000, relationship: 'x' }, /relationship/i);
  });

  test('the detail needs a municipality of year B', async () => {
    await expect(calculateYearMapDetail({ income: 100000 })).rejects.toThrow(TaxInputError);
    await expect(calculateYearMapDetail({ income: 100000, bfs: 'x' })).rejects.toThrow(
      'Invalid municipality'
    );
    // Moutier BE ended in 2025
    await expect(calculateYearMapDetail({ income: 100000, bfs: MOUTIER_BE })).rejects.toThrow(
      'does not exist in 2026'
    );
    await expect(calculateYearMap({ income: 100000, bfs: MOUTIER_BE })).rejects.toThrow(
      'does not exist in 2026'
    );
  });
});

describe('year map', () => {
  let locations: TaxMapLocations;
  const at = (bfs: number) => locations.bfs.indexOf(bfs);

  beforeAll(async () => {
    locations = await getTaxMapLocations(2026);
  });

  test('2026 against 2025: year B is the income map, year A the engine in 2025', async () => {
    clearYearMapCache();
    const result = await calculateYearMap({ income: 100000, bfs: ZURICH });
    expect(result.year).toBe(2026);
    expect(result.from).toBe(2025);
    expect(result.home).toBe(ZURICH);
    expect(result.batches).toBe(2);
    expect(result.a.total).toHaveLength(locations.bfs.length);
    expect(result.b.total).toHaveLength(locations.bfs.length);

    // year B: the same columns as the income map of 2026
    const map = await calculateTaxMap({ income: 100000, year: 2026 });
    expect(result.version).toBe(map.version);
    expect(result.a.total).toEqual(map.total);
    expect(result.persons).toEqual(map.persons);

    // year A: the engine with the same gross salary in the municipality of 2025
    const zurich2025 = await calculateTaxes(await calculateTaxMapInput(2025, ZURICH));
    expect(result.b.total[at(ZURICH)]).toBe(zurich2025.taxesTotalNet);
    expect([result.b.total[at(ZURICH)], result.a.total[at(ZURICH)]]).toEqual([12151, 11925]);
  });

  /** The engine input of the default household of the income map in a year and municipality */
  const calculateTaxMapInput = async (year: number, bfs: number) => {
    const { buildHousehold, normalizeTaxMapInput, toTaxInput } = await import('../taxMap');
    const { loadTaxDeductionTables } = await import('../deduction/provider');
    await loadTaxDeductionTables(0, year);
    // validated as a household of 2026 (the income map has no earlier year), built for `year`
    const { income, relationship, children, more } = normalizeTaxMapInput({ income: 100000 });
    const household = buildHousehold({ year, income, relationship, children, more });
    return toTaxInput(household, (await loadLocations(year)).byBfsId.get(bfs)!);
  };

  test('a batch is kept per year and household', async () => {
    clearYearMapCache();
    const input = { income: 90000, relationship: 'm', children: 1 };
    expect((await calculateYearMap(input)).batches).toBe(2);
    expect((await calculateYearMap(input)).batches).toBe(0);
    // another year A: one batch, year B is kept
    const older = await calculateYearMap({ ...input, from: 2015 });
    expect(older.batches).toBe(1);
    expect(older.from).toBe(2015);
    // back: none
    expect((await calculateYearMap({ ...input, from: 2025 })).batches).toBe(0);
    // the home municipality is not part of the household
    expect((await calculateYearMap({ ...input, bfs: BERN })).batches).toBe(0);
    // another household: two
    expect((await calculateYearMap({ ...input, children: 2 })).batches).toBe(2);
  });

  test('every year A covers every municipality of 2026', async () => {
    const merged: Record<number, number> = {};
    for (const from of range(2010, 2025)) {
      const result = await calculateYearMap({ income: 80000, from });
      expect(result.b.total).toHaveLength(locations.bfs.length);
      for (const column of ['canton', 'city', 'church', 'personal', 'total'] as const) {
        expect(result.b[column].every((value) => Number.isFinite(value) && value >= 0)).toBe(true);
      }
      merged[from] = Object.keys(result.merged).length;
    }
    // fewer mergers the closer the year
    expect(merged[2010]).toBeGreaterThan(150);
    expect(merged[2025]).toBeGreaterThan(0);
    expect(merged[2025]).toBeLessThan(merged[2018]);
    expect(merged[2018]).toBeLessThan(merged[2010]);
  }, 60000);

  test('a merged municipality: the average of the taxes calculated in its predecessors', async () => {
    const from = 2018;
    const result = await calculateYearMap({ income: 100000, from });
    const column = at(WAEDENSWIL);
    expect(result.merged[column]).toBe(3);

    const continuity = await loadMunicipalityContinuity(from, 2026);
    const shares = yearShares(continuity, WAEDENSWIL);
    expect(shares.map(([id]) => id).sort()).toEqual([134, 140, 142]);
    expect(shares.reduce((sum, [, share]) => sum + share, 0)).toBeCloseTo(1, 6);

    const parts = await Promise.all(
      shares.map(async ([id]) => calculateTaxes(await calculateTaxMapInput(from, id)))
    );
    const expected = weightedTaxes(
      parts.map((taxes, i) => ({
        share: shares[i][1],
        bund: taxes.taxesIncomeBund,
        canton: taxes.taxesIncomeCanton + taxes.taxesFortuneCanton,
        city: taxes.taxesIncomeCity + taxes.taxesFortuneCity,
        church: taxes.taxesIncomeChurch + taxes.taxesFortuneChurch,
        personal: taxes.taxesPersonnel,
        total: taxes.taxesTotalNet
      }))
    );
    expect(result.b.total[column]).toBe(expected.total);
    expect(result.b.city[column]).toBe(expected.city);
    // not one of the predecessors: between the lowest and the highest
    const totals = parts.map((taxes) => taxes.taxesTotalNet);
    expect(result.b.total[column]).toBeGreaterThan(Math.min(...totals));
    expect(result.b.total[column]).toBeLessThan(Math.max(...totals));
  });

  test('the detail of a municipality has the values of the map', async () => {
    const households = [
      { income: 100000 },
      { income: 150000, relationship: 'm', children: 2, more: { wealth: 300000 } },
      { income: 60000, children: 1 }
    ];
    for (const household of households) {
      for (const from of [2025, 2017, 2010]) {
        const map = await calculateYearMap({ ...household, from });
        for (const bfs of [ZURICH, BERN, BASEL, GENEVE, WAEDENSWIL, BELLINZONA, MOUTIER]) {
          const detail = await calculateYearMapDetail({ ...household, from, bfs });
          const label = `${bfs} ${from} ${JSON.stringify(household)}`;
          expect([label, detail.taxes.to.total]).toEqual([label, map.a.total[at(bfs)]]);
          expect([label, detail.taxes.from.total]).toEqual([label, map.b.total[at(bfs)]]);
          expect([label, detail.taxes.from.city]).toEqual([label, map.b.city[at(bfs)]]);
          expectDriversAddUp(detail, label);
        }
      }
    }
  }, 60000);

  /** The drivers add up to the change of the total, and the tariff part to its two halves */
  const expectDriversAddUp = (detail: YearMapDetailResult, label: string) => {
    const change = detail.taxes.to.total - detail.taxes.from.total;
    expect([label, detail.drivers.reduce((sum, driver) => sum + driver.amount, 0)]).toEqual([
      label,
      change
    ]);
    const tariff = detail.drivers.find((driver) => driver.key === 'tariff')?.amount ?? 0;
    expect([label, detail.tariff.bund + detail.tariff.local]).toEqual([label, tariff]);
    expect(detail.drivers.every((driver) => driver.amount !== 0)).toBe(true);
    const sizes = detail.drivers.map((driver) => Math.abs(driver.amount));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    for (const side of ['from', 'to'] as const) {
      const taxes = detail.taxes[side];
      expect(taxes.total).toBe(
        taxes.bund + taxes.canton + taxes.city + taxes.church + taxes.personal + taxes.credit
      );
    }
  };

  test('why, Zürich 2025 → 2026: the multiplier of the canton, and the tariff', async () => {
    const detail = await calculateYearMapDetail({ income: 100000, bfs: ZURICH });
    expect(detail.sources).toEqual([{ bfs: ZURICH, name: 'Zürich', canton: 'ZH', share: 1 }]);
    expect(detail.since).toBeUndefined();
    expect(detail.partial).toEqual([]);
    expect(detail.taxes.from.total).toBe(12151);
    expect(detail.taxes.to.total).toBe(11925);
    // canton 98 → 95 %, the city stays at 119 %
    expect(detail.rates.canton).toEqual({ from: 98, to: 95 });
    expect(detail.rates.city).toEqual({ from: 119, to: 119 });
    expect(detail.drivers).toEqual([
      { key: 'rate', amount: -143 },
      { key: 'tariff', amount: -83 }
    ]);
    // the multiplier part: the cantonal tax of 2026 at 95 %, measured against 98 %
    expect(detail.drivers[0].amount).toBe(-Math.round((detail.taxes.to.canton * 3) / 95));
    expect(detail.tariff).toEqual({ bund: -3, local: -80 });
    // the same salary and the same deductions in both years
    expect(detail.taxable.canton.from).toBe(detail.taxable.canton.to);
    expect(detail.changes).toEqual([]);
  });

  test('why, a long span: deductions and the net salary are named', async () => {
    const detail = await calculateYearMapDetail({
      income: 120000,
      relationship: 'm',
      children: 2,
      from: 2019,
      bfs: BASEL
    });
    expect(detail.drivers.map((driver) => driver.key)).toEqual(['deductions', 'tariff']);
    expect(detail.taxable.canton.to).toBeLessThan(detail.taxable.canton.from);
    expect(detail.changes.length).toBeGreaterThan(0);
    expect(detail.changes.length).toBeLessThanOrEqual(3);
    for (const change of detail.changes) {
      expect(change.label).toBeTruthy();
      expect(change.from).not.toBe(change.to);
    }
    // Basel: one tax of canton and city, one multiplier
    expect(detail.rates).toEqual({ canton: { from: 100, to: 100 } });
  });

  test('a merged municipality: since when, from what, and the range of the multipliers', async () => {
    const detail = await calculateYearMapDetail({ income: 100000, from: 2018, bfs: WAEDENSWIL });
    expect(detail.since).toBe(2019);
    expect(detail.sources.map((source) => source.name)).toEqual([
      'Wädenswil',
      'Schönenberg (ZH)',
      'Hütten'
    ]);
    expect(detail.sources.reduce((sum, source) => sum + source.share, 0)).toBeCloseTo(1, 3);
    expect(detail.rates.city).toMatchObject({ to: 102, low: 104, high: 131 });
    expect(detail.rates.city!.from).toBeGreaterThan(104);
    expect(detail.rates.city!.from).toBeLessThan(108);
    // not merged yet in the year before the merger, one municipality from the merger on
    const later = await calculateYearMapDetail({ income: 100000, from: 2019, bfs: WAEDENSWIL });
    expect(later.sources).toHaveLength(1);
    expect(later.since).toBeUndefined();
    expect(later.rates.city).not.toHaveProperty('low');
  });

  test('a municipality that changed its canton: no common multiplier, all of it is the tariff', async () => {
    const detail = await calculateYearMapDetail({ income: 100000, bfs: MOUTIER });
    expect(detail.sources).toEqual([{ bfs: MOUTIER_BE, name: 'Moutier', canton: 'BE', share: 1 }]);
    expect(detail.drivers.some((driver) => driver.key === 'rate')).toBe(false);
    expectDriversAddUp(detail, 'Moutier');
  });

  test('a record that is most likely an error of the source is named', async () => {
    expect(suspectRecordOf(2013, HUNDWIL)).toMatch(/43 %/);
    expect(suspectRecordOf(2014, HUNDWIL)).toBeUndefined();
    const detail = await calculateYearMapDetail({ income: 100000, from: 2013, bfs: HUNDWIL });
    expect(detail.suspect).toMatch(/Fehler der Quelle/);
    expect(detail.suspect).not.toMatch(/ß/);
    const other = await calculateYearMapDetail({ income: 100000, from: 2014, bfs: HUNDWIL });
    expect(other.suspect).toBeUndefined();
    // the map marks its column: the ranking names it where it stands out
    const map = await calculateYearMap({ income: 100000, from: 2013 });
    const locations = await getTaxMapLocations(map.year);
    expect(map.suspect.map((index) => locations.bfs[index])).toEqual([HUNDWIL]);
    expect((await calculateYearMap({ income: 100000, from: 2014 })).suspect).toEqual([]);
  });

  test('a home built after year A counts as new in it', async () => {
    const home = {
      rentalValue: 24000,
      interest: 8000,
      value: 900000,
      mortgage: 500000,
      built: 2022
    };
    const input = { income: 150000, more: { home }, bfs: ZURICH };
    const detail = await calculateYearMapDetail({ ...input, from: 2015 });
    const map = await calculateYearMap({ ...input, from: 2015 });
    expect(detail.taxes.from.total).toBe(map.b.total[at(ZURICH)]);
    expect(detail.taxes.to.total).toBe(map.a.total[at(ZURICH)]);
    expectDriversAddUp(detail, 'home');
  });
});

/**
 * Spot checks against the ESTV calculator (API_calculateSimpleTaxes, queried on 2026-12-06 with
 * the taxable income of our calculation; the taxable wealth is 0): the taxes of both years in a
 * few municipalities, by recipient. For a merged municipality the calculator was asked for every
 * municipality of year A; the expected value is their average weighted by our shares.
 *
 * The deductions that lead to the taxable income are compared with ESTV for every year by the
 * fixtures (estvFixtures.test.ts). Ticino is not part of these checks: there the engine applies
 * the law where the ESTV calculator deviates (docs/estv-differences.md: [TI-LT-290], [TI-LT-35]).
 */
describe('ESTV spot checks of the year comparison', () => {
  type Estv = [bund: number, canton: number, city: number, church: number, personal: number];
  interface SpotCheck {
    name: string;
    input: Record<string, unknown>;
    /** Taxable income of canton and federation our calculation led to (asserted) */
    taxable: { from: [canton: number, bund: number]; to: [canton: number, bund: number] };
    to: Estv;
    /** Per municipality of year A (BFS number): what ESTV calculates */
    from: Record<number, Estv>;
  }

  const married = {
    relationship: 'm',
    children: 2,
    more: { persons: [{ confession: 'roman' }, { confession: 'roman' }] }
  };
  const checks: SpotCheck[] = [
    {
      name: 'Zürich 2025 → 2026',
      input: { income: 100000, bfs: ZURICH },
      taxable: { from: [84388, 85488], to: [84388, 85488] },
      to: [1721, 4519, 5661, 0, 24],
      from: { [ZURICH]: [1724, 4698, 5705, 0, 24] }
    },
    {
      name: 'Zürich 2010 → 2026',
      input: { income: 100000, bfs: ZURICH, from: 2010 },
      taxable: { from: [85524, 86224], to: [84388, 85488] },
      to: [1721, 4519, 5661, 0, 24],
      from: { [ZURICH]: [2179, 5203, 6192, 0, 24] }
    },
    {
      name: 'Bern 2020 → 2026',
      input: { income: 100000, bfs: BERN, from: 2020 },
      taxable: { from: [77497, 85797], to: [77138, 85488] },
      to: [1721, 9708, 5025, 0, 0],
      from: { [BERN]: [1930, 10118, 5092, 0, 0] }
    },
    {
      name: 'Genève 2015 → 2026',
      input: { income: 100000, bfs: GENEVE, from: 2015 },
      taxable: { from: [84081, 85944], to: [83610, 85488] },
      to: [1721, 10268, 3571, 0, 25],
      from: { [GENEVE]: [1943, 11948, 4156, 0, 25] }
    },
    {
      name: 'Zug 2018 → 2026, married, two children, roman catholic',
      input: { income: 150000, ...married, bfs: ZUG, from: 2018 },
      taxable: { from: [70084, 112584], to: [37248, 111114] },
      to: [1869, 761, 508, 58, 0],
      from: { [ZUG]: [2182, 1977, 1398, 169, 0] }
    },
    {
      name: 'Basel 2019 → 2026, married, two children',
      input: { income: 120000, relationship: 'm', children: 2, bfs: BASEL, from: 2019 },
      taxable: { from: [49628, 85258], to: [40027, 83869] },
      to: [591, 4200, 4200, 0, 0],
      from: { [BASEL]: [777, 5456, 5456, 0, 0] }
    },
    {
      name: 'Moutier 2025 (BE) → 2026 (JU)',
      input: { income: 100000, bfs: MOUTIER },
      taxable: { from: [77138, 85488], to: [82487, 85488] },
      to: [1721, 8593, 6935, 0, 0],
      from: { [MOUTIER_BE]: [1724, 9713, 6334, 0, 0] }
    },
    {
      // the record of 2013 with the municipal multiplier 43 %: ESTV calculates with it too
      name: 'Hundwil 2013 → 2026',
      input: { income: 100000, bfs: HUNDWIL, from: 2013 },
      taxable: { from: [85966, 85956], to: [84887, 85488] },
      to: [1721, 5678, 7398, 0, 0],
      from: { [HUNDWIL]: [1943, 5326, 763, 0, 0] }
    },
    {
      name: 'Wädenswil 2018 (Wädenswil, Schönenberg, Hütten) → 2026',
      input: { income: 100000, bfs: WAEDENSWIL, from: 2018 },
      taxable: { from: [85068, 85968], to: [84388, 85488] },
      to: [1721, 4519, 4852, 0, 24],
      from: {
        142: [1943, 4946, 5144, 0, 24],
        140: [1943, 4946, 5540, 0, 24],
        134: [1943, 4946, 6479, 0, 24]
      }
    },
    {
      name: 'Horgen 2017 (Horgen, Hirzel) → 2026',
      input: { income: 100000, bfs: HORGEN, from: 2017 },
      taxable: { from: [85068, 85968], to: [84388, 85488] },
      to: [1721, 4519, 4281, 0, 24],
      from: {
        133: [1943, 4946, 4303, 0, 24],
        132: [1943, 4946, 6430, 0, 24]
      }
    }
  ];

  const parts = (taxes: YearMapDetailResult['taxes']['to']): Estv => [
    taxes.bund,
    taxes.canton,
    taxes.city,
    taxes.church,
    taxes.personal
  ];

  test.each(checks)('$name', async (check) => {
    const detail = await calculateYearMapDetail(check.input);
    const map: YearMapResult = await calculateYearMap({ ...check.input, bfs: undefined });
    const column = (await getTaxMapLocations(2026)).bfs.indexOf(check.input.bfs as number);

    // the taxable income the ESTV values were asked for
    expect([detail.taxable.canton.to, detail.taxable.bund.to]).toEqual(check.taxable.to);
    expect([detail.taxable.canton.from, detail.taxable.bund.from]).toEqual(check.taxable.from);
    expect(detail.taxable.wealth).toEqual({ from: 0, to: 0 });

    // year B
    expect(parts(detail.taxes.to)).toEqual(check.to);
    expect(map.a.total[column]).toBe(check.to.reduce((sum, value) => sum + value, 0));

    // year A: the ESTV values of its municipalities, weighted by our shares
    expect(detail.sources.map((source) => source.bfs).sort()).toEqual(
      Object.keys(check.from).map(Number).sort()
    );
    const continuity = await loadMunicipalityContinuity(detail.from, 2026);
    const expected = weightedTaxes(
      yearShares(continuity, detail.bfs).map(([id, share]) => {
        const [bund, canton, city, church, personal] = check.from[id];
        return {
          share,
          bund,
          canton,
          city,
          church,
          personal,
          total: bund + canton + city + church + personal
        };
      })
    );
    expect(parts(detail.taxes.from)).toEqual(parts(expected));
    expect(map.b.total[column]).toBe(expected.total);
  });
});
