import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { getTaxLocations } from '../location';
import { calculateTaxMap, TaxMapInput, TaxMapResult, taxMapDefaultIncome } from '../taxMap';
import { TaxInput } from '../typesClient';

describe('tax map', () => {
  let result: TaxMapResult;

  beforeAll(async () => {
    result = await calculateTaxMap({ year: 2026, bfs: 261, income: 100000, relationship: 's' });
  });

  test('contains every municipality of the year with aligned columns', () => {
    expect(result.bfs).toHaveLength(2110);
    for (const column of [result.canton, result.city, result.church, result.personal]) {
      expect(column).toHaveLength(result.bfs.length);
    }
    expect(result.total).toHaveLength(result.bfs.length);
    expect(new Set(result.bfs).size).toBe(result.bfs.length);
    expect(result.bfs).toContain(261);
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
      persons: [{ age: 40, confession: 'other', incomeType: 'gross', income: 100000 }]
    };
    const single = await calculateTaxes(input);
    const i = result.bfs.indexOf(261);
    expect(result.home).toBe(261);
    expect(result.total[i]).toBe(single.taxesTotalNet);
    expect(result.canton[i]).toBe(single.taxesIncomeCanton + single.taxesFortuneCanton);
    expect(result.city[i]).toBe(single.taxesIncomeCity + single.taxesFortuneCity);
    expect(result.personal[i]).toBe(single.taxesPersonnel);
    expect(result.bund).toBe(single.taxesIncomeBund);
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
      if (['SH', 'TG'].includes(cantonOf.get(married.bfs[i]) ?? '')) {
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

  test.each<[string, TaxMapInput]>([
    ['unknown municipality', { bfs: 999999 }],
    ['missing municipality', {} as TaxMapInput],
    ['bad year', { bfs: 261, year: 1999 }],
    ['negative income', { bfs: 261, income: -1 }],
    ['non numeric income', { bfs: 261, income: 'abc' as unknown as number }],
    ['relationship c', { bfs: 261, relationship: 'c' as 's' }],
    ['negative children', { bfs: 261, children: -1 }],
    ['fractional children', { bfs: 261, children: 1.5 }]
  ])('rejects invalid input: %s', async (_, input) => {
    await expect(calculateTaxMap(input)).rejects.toThrow(TaxInputError);
  });
});
