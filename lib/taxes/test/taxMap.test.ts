import { existsSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { getTaxLocations } from '../location';
import {
  calculateTaxMap,
  calculateTaxMapDetail,
  getTaxMapDefaultYear,
  getTaxMapLocations,
  getTaxMapYears,
  taxMapGeometryYears,
  TaxMapLocations,
  TaxMapResult,
  taxMapDefaultIncome
} from '../taxMap';
import { estimateBvgEmployeeContribution } from '../socialSecurity';
import { TaxInput } from '../typesClient';

describe('tax map', () => {
  let result: TaxMapResult;
  let locations: TaxMapLocations;

  beforeAll(async () => {
    result = await calculateTaxMap({ year: 2026, bfs: 261, income: 100000, relationship: 's' });
    locations = await getTaxMapLocations(2026);
  });

  test('locations: every municipality of the year once, in the order of locations.json', async () => {
    const list = await getTaxLocations(2026);
    expect(locations.year).toBe(2026);
    expect(locations.bfs).toHaveLength(2110);
    expect(new Set(locations.bfs).size).toBe(locations.bfs.length);
    expect(locations.bfs).toEqual(list.map((l) => l.BfsID));
    expect(locations.name).toEqual(list.map((l) => l.BfsName));
    expect(locations.canton).toEqual(list.map((l) => l.Canton));
    expect(locations.version).toMatch(/^2026-[0-9a-f]{8}$/);
    expect((await getTaxMapLocations()).version).toBe(locations.version);
    await expect(getTaxMapLocations(1999)).rejects.toThrow(TaxInputError);
  });

  test('contains every municipality of the year with aligned columns', () => {
    expect(result.version).toBe(locations.version);
    expect(result).not.toHaveProperty('bfs');
    for (const column of [result.canton, result.city, result.church, result.personal]) {
      expect(column).toHaveLength(locations.bfs.length);
    }
    expect(result.total).toHaveLength(locations.bfs.length);
    expect(result.total.every((t) => Number.isFinite(t) && t > 0)).toBe(true);
    expect(result.church.every((t) => t === 0)).toBe(true);
    expect(result.calcMs).toBeGreaterThanOrEqual(0);
  });

  test('home municipality equals calculateTaxes of the same input', async () => {
    const input: TaxInput = {
      calculationType: 'incomeAndWealth',
      relationship: 's',
      locationId: 261,
      cantonId: 26,
      year: 2026,
      children: 0,
      fortune: 0,
      // minimal BVG contribution of an employee aged 40: (90'720 - 26'460) x 10 % / 2
      persons: [
        { age: 40, confession: 'other', incomeType: 'gross', income: 100000, pkDeduction: 3538 }
      ]
    };
    const single = await calculateTaxes(input);
    const i = locations.bfs.indexOf(261);
    expect(result.home).toBe(261);
    expect(result.total[i]).toBe(single.taxesTotalNet);
    expect(result.canton[i]).toBe(single.taxesIncomeCanton + single.taxesFortuneCanton);
    expect(result.city[i]).toBe(single.taxesIncomeCity + single.taxesFortuneCity);
    expect(result.personal[i]).toBe(single.taxesPersonnel);
    expect(result.bund).toBe(single.taxesIncomeBund);
  });

  describe('pension fund (BVG): only insured above the entry threshold', () => {
    const zurich = (income: number, person: Partial<TaxInput['persons'][number]>): TaxInput => ({
      calculationType: 'incomeAndWealth',
      relationship: 's',
      locationId: 261,
      cantonId: 26,
      year: 2026,
      children: 0,
      fortune: 0,
      persons: [{ age: 40, confession: 'other', incomeType: 'gross', income, ...person }]
    });
    const totalOf = async (income: number, relationship: 's' | 'm' = 's') => {
      const map = await calculateTaxMap({ year: 2026, income, relationship });
      return map.total[locations.bfs.indexOf(261)];
    };

    // federal tax under 25 CHF not levied (DBG Art. 36 Abs. 3)
    test('Zürich, CHF 22’000, single: no pension fund, CHF 373', async () => {
      expect(await totalOf(22000)).toBe(373);
      const without = await calculateTaxes(zurich(22000, { pensionFund: false, pkDeduction: 0 }));
      expect(without.taxesTotalNet).toBe(373);
      // as a member of a pension fund (without contributions) it would be more
      const member = await calculateTaxes(zurich(22000, { pensionFund: true, pkDeduction: 0 }));
      expect(member.taxesTotalNet).toBe(470);
    });

    test.each([
      // [income, pensionFund, pkDeduction]: entry threshold 2026 CHF 22'680
      [22680, false, 0],
      [22681, true, 189]
    ])('salary %i: pensionFund %s, contribution %i', async (income, pensionFund, pkDeduction) => {
      const single = await calculateTaxes(zurich(income, { pensionFund, pkDeduction }));
      expect(await totalOf(income)).toBe(single.taxesTotalNet);
      // and not the other way round
      const other = await calculateTaxes(
        zurich(income, { pensionFund: !pensionFund, pkDeduction: 0 })
      );
      expect(await totalOf(income)).not.toBe(other.taxesTotalNet);
    });

    test('curve: samples below the threshold are without pension fund too', async () => {
      const detail = await calculateTaxMapDetail({ year: 2026, bfs: [261], income: 22000 });
      const [series] = detail.series;
      expect(series.at).toBe(373);
      for (const income of [20000, 25000]) {
        const insured = income > 22680;
        const single = await calculateTaxes(
          zurich(income, {
            pensionFund: insured,
            pkDeduction: insured ? estimateBvgEmployeeContribution(income, 40, 2026) : 0
          })
        );
        expect(series.total[detail.incomes.indexOf(income)]).toBe(single.taxesTotalNet);
      }
      // the marginal rate at the income of the user: CHF 1'000 more crosses the threshold
      const next = await totalOf(23000);
      expect(series.marginal).toBeCloseTo((next - 373) / 10, 1);
    });

    test('married: the partner without income has no pension fund (same taxes as before)', async () => {
      const married: TaxInput = {
        ...zurich(100000, { pensionFund: true, pkDeduction: 3538 }),
        relationship: 'm'
      };
      married.persons.push({ age: 40, confession: 'other', incomeType: 'gross', income: 0 });
      expect(await totalOf(100000, 'm')).toBe((await calculateTaxes(married)).taxesTotalNet);
    });
  });

  test('the federal tax is the same everywhere', async () => {
    const parts = (r: TaxMapResult, i: number) =>
      r.canton[i] + r.city[i] + r.church[i] + r.personal[i] + r.bund;
    // single without children: no tax credits, total = cantonal parts + federal tax everywhere
    result.total.forEach((t, i) => expect(t).toBeCloseTo(parts(result, i), 2));

    // married with children: tax credits per child only in SH and TG reduce the total
    const married = await calculateTaxMap({ year: 2026, bfs: 261, relationship: 'm', children: 2 });
    const cantonOf = new Map((await getTaxLocations(2026)).map((l) => [l.BfsID, l.Canton]));
    married.total.forEach((t, i) => {
      if (['SH', 'TG'].includes(cantonOf.get(locations.bfs[i]) ?? '')) {
        expect(t).toBeLessThan(parts(married, i));
      } else {
        expect(t).toBeCloseTo(parts(married, i), 2);
      }
    });
    expect(married.bund).toBeLessThan(result.bund);
  });

  test('applies the defaults', async () => {
    const r = await calculateTaxMap({ bfs: 261 });
    expect(r.year).toBe(2026);
    expect(r.income).toBe(taxMapDefaultIncome);
    expect(r.relationship).toBe('s');
    expect(r.children).toBe(0);
    expect(r.total).toEqual(result.total);
  });

  test('the home municipality is optional and does not change the taxes', async () => {
    const r = await calculateTaxMap({ year: 2026, income: 100000 });
    expect(r.home).toBeNull();
    expect(r.total).toEqual(result.total);
    expect((await calculateTaxMap({ bfs: null })).home).toBeNull();
  });

  test.each<[string, unknown]>([
    ['unknown municipality', { bfs: 999999 }],
    ['non numeric municipality', { bfs: 'abc' }],
    ['fractional municipality', { bfs: 261.5 }],
    ['bad year', { bfs: 261, year: 1999 }],
    ['incomplete year (no deduction tables)', { bfs: 261, year: 2027 }],
    ['year without map geometry', { bfs: 261, year: 2025 }],
    ['non numeric year', { bfs: 261, year: 'abc' }],
    ['year as a numeric string', { year: '2026' }],
    ['blank year', { year: '' }],
    ['municipality as a string', { bfs: '261' }],
    ['municipality as an array', { bfs: [261] }],
    ['municipality as an object', { bfs: { id: 261 } }],
    ['municipality zero', { bfs: 0 }],
    ['blank income', { income: '' }],
    ['income as a string', { income: '100000' }],
    ['income as an array', { income: [100000] }],
    ['income NaN', { income: NaN }],
    ['income infinite', { income: Infinity }],
    ['income as a boolean', { income: true }],
    ['children as a string', { children: '2' }],
    ['children as an object', { children: {} }],
    ['relationship as an array', { relationship: ['s'] }],
    ['body is an array', []],
    ['body is a string', 'income=1'],
    ['body is null', null],
    ['body is missing', undefined],
    ['negative income', { bfs: 261, income: -1 }],
    ['non numeric income', { bfs: 261, income: 'abc' }],
    ['relationship c', { bfs: 261, relationship: 'c' }],
    ['negative children', { bfs: 261, children: -1 }],
    ['fractional children', { bfs: 261, children: 1.5 }]
  ])('rejects invalid input: %s', async (_, input) => {
    await expect(calculateTaxMap(input)).rejects.toThrow(TaxInputError);
  });

  describe('detail (tax rate curve)', () => {
    test('series over the gross income, consistent with the map', async () => {
      const detail = await calculateTaxMapDetail({ year: 2026, bfs: [261, 1711], income: 100000 });
      expect(detail.income).toBe(100000);
      expect(detail.incomes).toHaveLength(48);
      expect(detail.incomes[0]).toBeGreaterThan(0);
      expect(detail.incomes[47]).toBe(240000);
      expect(detail.series.map((s) => s.bfs)).toEqual([261, 1711]);
      for (const series of detail.series) {
        expect(series.total).toHaveLength(48);
        // taxes never fall with a higher income
        series.total.forEach((t, i) => i && expect(t).toBeGreaterThanOrEqual(series.total[i - 1]));
        expect(series.marginal).toBeGreaterThan(5);
        expect(series.marginal).toBeLessThan(60);
      }
      // a point of the curve equals the map of that income
      const i = 20;
      const map = await calculateTaxMap({ year: 2026, income: detail.incomes[i] });
      expect(detail.series[0].total[i]).toBe(map.total[locations.bfs.indexOf(261)]);
      expect(detail.series[1].total[i]).toBe(map.total[locations.bfs.indexOf(1711)]);
      // Zug is cheaper than Zurich
      expect(detail.series[1].total[i]).toBeLessThan(detail.series[0].total[i]);
    });

    test('the curve covers high incomes', async () => {
      const detail = await calculateTaxMapDetail({
        bfs: 261,
        income: 400000,
        relationship: 'm',
        children: 2
      });
      expect(detail.incomes[47]).toBe(960_000);
      expect(detail.series).toHaveLength(1);
    });

    test('exact values at the income of the user', async () => {
      const income = 123456;
      const detail = await calculateTaxMapDetail({
        bfs: [1701],
        income,
        relationship: 'm',
        children: 1
      });
      const map = await calculateTaxMap({ income, relationship: 'm', children: 1 });
      const next = await calculateTaxMap({ income: income + 1000, relationship: 'm', children: 1 });
      const i = locations.bfs.indexOf(1701);
      expect(detail.series[0].at).toBe(map.total[i]);
      expect(detail.series[0].marginal).toBeCloseTo((next.total[i] - map.total[i]) / 10, 1);
    });

    test.each<[string, unknown]>([
      ['no municipality', undefined],
      ['unknown municipality', 999999],
      ['too many municipalities', [261, 1711, 351, 2701, 5586]],
      ['duplicate', [261, 261]],
      ['empty', []],
      ['a string', '261'],
      ['strings in the list', ['261']],
      ['nested arrays', [[261]]],
      ['an object', { id: 261 }],
      ['a fraction', 261.5]
    ])('rejects %s', async (_, bfs) => {
      await expect(calculateTaxMapDetail({ bfs })).rejects.toThrow(TaxInputError);
    });
    test.each<[string, unknown]>([
      ['an array', [261]],
      ['null', null],
      ['a string', 'bfs=261']
    ])('rejects a body that is %s', async (_, body) => {
      await expect(calculateTaxMapDetail(body)).rejects.toThrow(TaxInputError);
    });
    test('rejects an incomplete year', async () => {
      await expect(calculateTaxMapDetail({ bfs: 261, year: 2027 })).rejects.toThrow(TaxInputError);
    });
  });

  describe('tax year', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    test('only years with all data of the gross income batch are offered', () => {
      // data/parsed/2027 exists, but the deduction tables (e.g. of the confederation) are missing
      expect(getTaxMapYears()).toContain(2026);
      expect(getTaxMapYears()).not.toContain(2027);
      // complete tax data, but no map geometry of that year
      expect(getTaxMapYears()).not.toContain(2025);
      for (const year of taxMapGeometryYears) {
        expect(existsSync(`public/geo/ch-${year}.topo.json`)).toBe(true);
        expect(existsSync(`public/geo/plz-${year}.json`)).toBe(true);
      }
    });

    test.each([
      ['2026-12-04T12:00:00Z', 2026],
      // the folder of the new year exists, its data is incomplete: stay on the last complete year
      ['2027-01-01T00:30:00Z', 2026],
      ['2031-06-01T12:00:00Z', 2026],
      // before the first year of the map: latest year of the map
      ['2025-03-01T12:00:00Z', 2026],
      ['2019-06-01T12:00:00Z', 2026]
    ])('default year at %s is %i', async (now, year) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(now));
      expect(getTaxMapDefaultYear()).toBe(year);
      const r = await calculateTaxMap({ bfs: 261 });
      expect(r.year).toBe(year);
      expect(r.total).toHaveLength((await getTaxMapLocations()).bfs.length);
      expect((await getTaxMapLocations()).year).toBe(year);
    });
  });
});
