import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, calculateTaxesBatch, TaxInputError } from '..';
import { hasFirstBuyerInterest, markFirstBuyerInterest } from '../ownHome';
import {
  calculateReformMap,
  calculateReformMapDetail,
  normalizeReformMapInput,
  ReformMapDetailResult,
  reformHouseholds,
  ReformMapResult
} from '../reformMap';
import { calculateTaxMap, getTaxMapLocations, TaxMapLocations } from '../taxMap';
import { TaxMapHomeInput } from '../taxMapInput';

/**
 * The map of the abolition of the imputed rental value (/eigenmietwert): the same household under
 * the rules of 2029 (a) and under today's rules (b), both with the law of the tax year 2026
 */
describe('reform map', () => {
  let locations: TaxMapLocations;
  /** One municipality per canton: the first one of the list */
  let perCanton: { canton: string; bfs: number }[];
  const at = (values: number[], bfs: number) => values[locations.bfs.indexOf(bfs)];
  const diff = (result: ReformMapResult) => result.a.total.map((a, i) => a - result.b.total[i]);

  beforeAll(async () => {
    locations = await getTaxMapLocations(2026);
    const seen = new Map<string, number>();
    locations.canton.forEach((canton, i) => {
      if (!seen.has(canton)) seen.set(canton, locations.bfs[i]);
    });
    perCanton = [...seen].map(([canton, bfs]) => ({ canton, bfs }));
  });

  const home: TaxMapHomeInput = {
    rentalValue: 24000,
    interest: 9000,
    value: 800000,
    mortgage: 600000
  };
  const couple = { year: 2026, income: 150000, relationship: 'm', children: 0 } as const;

  test('validation', async () => {
    const reject = (body: unknown, message?: string) =>
      message
        ? expect(calculateReformMap(body)).rejects.toThrow(message)
        : expect(calculateReformMap(body)).rejects.toThrow(TaxInputError);
    await reject(undefined);
    await reject([]);
    // the map compares an own home
    await reject({ ...couple }, 'Missing more.home');
    await reject({ ...couple, more: {} }, 'Missing more.home');
    await reject({ ...couple, more: { rent: 20000 } }, 'Missing more.home');
    await reject({ ...couple, more: { home: {} } }, 'Missing more.home.rentalValue');
    // the household by the rules of the income map
    await reject({ ...couple, more: { home }, roof: 1 }, 'Unknown field roof');
    await reject({ ...couple, income: '150000', more: { home } });
    await reject({ ...couple, year: 2009, more: { home } });
    await reject({ ...couple, relationship: 'c', more: { home } });
    // the year of the first purchase: a year with a deduction left in 2029
    for (const firstBuyer of [2018, 2029, 2028.5, '2024', [2024], {}, true]) {
      await reject({ ...couple, more: { home }, firstBuyer }, 'Invalid firstBuyer');
    }
    expect(
      normalizeReformMapInput({ ...couple, more: { home }, firstBuyer: 2019 }).firstBuyer
    ).toBe(2019);
    expect(
      normalizeReformMapInput({ ...couple, more: { home }, firstBuyer: null }).firstBuyer
    ).toBe(null);
    expect(normalizeReformMapInput({ more: { home } })).toMatchObject({
      year: 2026,
      income: 100000,
      relationship: 's',
      firstBuyer: null
    });
    await expect(calculateReformMapDetail({ ...couple, more: { home } })).rejects.toThrow(
      'Invalid municipality'
    );
    await expect(
      calculateReformMapDetail({ ...couple, bfs: 99999, more: { home } })
    ).rejects.toThrow('does not exist');
    await expect(calculateReformMapDetail({ ...couple, bfs: 261 })).rejects.toThrow(
      'Missing more.home'
    );
  });

  test('today is the income map, the reform is the same household without the rules of the home', async () => {
    const result = await calculateReformMap({ ...couple, bfs: 261, more: { home } });
    expect(result).toMatchObject({
      year: 2026,
      reformYear: 2029,
      home: 261,
      firstBuyer: null,
      batches: 2,
      income: 150000,
      relationship: 'm',
      children: 0,
      interest: { entered: 9000, limit: 0, deducted: 0 }
    });
    expect(result.version).toBe(locations.version);
    expect(result.a.total).toHaveLength(locations.bfs.length);
    // b: exactly the income map with the own home
    const today = await calculateTaxMap({ ...couple, more: { home } });
    expect(result.b.total).toEqual(today.total);
    expect(result.b.bund).toBe(today.bund);
    // a: a home without imputed rental value and interest, the wealth as before
    const after = await calculateTaxMap({
      ...couple,
      more: { home: { rentalValue: 0, value: 800000, mortgage: 600000 } }
    });
    expect(result.a.total).toEqual(after.total);
    expect(result.a.bund).toBe(after.bund);
    // hand calculation of the federal tax base: 24'000 less 20 % flat maintenance (4'800) less
    // 9'000 interest = 10'200 less taxable income
    const detail = await calculateReformMapDetail({ ...couple, bfs: 261, more: { home } });
    expect(detail.taxable.bund.today - detail.taxable.bund.after).toBe(10200);
    expect(detail.taxable.canton.today - detail.taxable.canton.after).toBe(10200);
    // pinned: Zürich, married, 150'000
    expect(at(result.b.total, 261)).toBe(detail.taxes.today.total);
    expect(at(result.a.total, 261)).toBe(detail.taxes.after.total);
    expect(detail.taxes.today.total - detail.taxes.after.total).toBe(2629);
    expect(result.b.bund - result.a.bund).toBe(751);
  });

  test('per jurisdiction: the rows explain the change of the taxable income in every canton', async () => {
    const body = {
      ...couple,
      children: 2,
      more: { home: { ...home, rentalValueBund: 26000, maintenance: 5500, built: 2000 } }
    };
    const checked: ReformMapDetailResult[] = [];
    for (const { canton, bfs } of perCanton) {
      const detail = await calculateReformMapDetail({ ...body, bfs });
      checked.push(detail);
      const row = (key: string) => detail.rows.find((entry) => entry.key === key);
      for (const of of ['canton', 'bund'] as const) {
        const side = (key: string) => row(key)?.[of] ?? { today: 0, after: 0 };
        // after the reform: no imputed rental value, no maintenance, no interest
        expect(side('rentalValue'), `${canton} ${of}`).toEqual({
          today: of === 'bund' ? 26000 : 24000,
          after: 0
        });
        expect(side('maintenance').after, `${canton} ${of}`).toBe(0);
        expect(side('interest'), `${canton} ${of}`).toEqual({ today: 9000, after: 0 });
        // today: the entered costs, or the flat rate of the jurisdiction where it is higher
        expect(side('maintenance').today, `${canton} ${of}`).toBeGreaterThanOrEqual(5500);
        expect(row('maintenance')?.flat?.[of], `${canton} ${of}`).toBe(
          side('maintenance').today > 5500
        );
        // taxable income = income − deductions: the rows are the whole change
        const change =
          side('rentalValue').after -
          side('rentalValue').today -
          (side('maintenance').after - side('maintenance').today) -
          (side('interest').after - side('interest').today) -
          (side('other').after - side('other').today);
        const taxable = detail.taxable[of];
        // rounded amounts: within a franc per row
        expect(Math.abs(taxable.after - taxable.today - change), `${canton} ${of}`).toBeLessThan(4);
      }
      // the federal tax is the same in every municipality
      expect(detail.taxes.today.bund).toBe(checked[0].taxes.today.bund);
      expect(detail.taxes.after.bund).toBe(checked[0].taxes.after.bund);
      // the wealth is not part of the reform
      expect(detail.taxable.wealth.after, canton).toBe(detail.taxable.wealth.today);
      expect(detail.wealthTax.after, canton).toBe(detail.wealthTax.today);
      expect(detail.wealthBrake, canton).toBe(canton === 'BE' ? 'applied' : undefined);
    }
    // the federal flat rate (20 % of 26'000 = 5'200) is below the entered 5'500
    expect(checked[0].rows.find((row) => row.key === 'maintenance')?.bund.today).toBe(5500);
    // cantonal flat rates differ (ZH 20 % for all ages: 4'800 is below the entered 5'500)
    const zh = await calculateReformMapDetail({ ...body, bfs: 261 });
    expect(zh.rows.find((row) => row.key === 'maintenance')).toMatchObject({
      canton: { today: 5500, after: 0 },
      flat: { canton: false, bund: false }
    });
  });

  test('no mortgage: lower taxes in every municipality', async () => {
    const result = await calculateReformMap({
      ...couple,
      more: { home: { rentalValue: 24000, value: 800000 } }
    });
    expect(result.interest).toEqual({ entered: 0, limit: 0, deducted: 0 });
    const values = diff(result);
    expect(Math.max(...values)).toBeLessThan(0);
    expect(result.a.bund).toBeLessThan(result.b.bund);
    // more than with a mortgage: the interest was deducted from the imputed rental value
    const mortgaged = diff(await calculateReformMap({ ...couple, more: { home } }));
    values.forEach((value, i) => expect(value).toBeLessThan(mortgaged[i]));
  });

  test('interest above the imputed rental value: higher taxes in every municipality', async () => {
    const leveraged = { rentalValue: 20000, interest: 30000, value: 800000, mortgage: 1000000 };
    const result = await calculateReformMap({ ...couple, more: { home: leveraged } });
    const values = diff(result);
    expect(Math.min(...values)).toBeGreaterThan(0);
    expect(result.a.bund).toBeGreaterThan(result.b.bund);
    // today the home lowers the taxable income by 30'000 + 4'000 − 20'000 = 14'000
    const detail = await calculateReformMapDetail({
      ...couple,
      bfs: 261,
      more: { home: leveraged }
    });
    expect(detail.taxable.bund.after - detail.taxable.bund.today).toBe(14000);
    // the limit of today's rules: imputed rental value + 50'000
    const capped = await calculateReformMapDetail({
      ...couple,
      income: 400000,
      bfs: 261,
      more: { home: { ...leveraged, interest: 90000 } }
    });
    expect(capped.rows.find((row) => row.key === 'interest')?.bund).toEqual({
      today: 70000,
      after: 0
    });
    expect(capped.interest.entered).toBe(90000);
  });

  test('first-time buyers: the deduction declines with the years since the purchase', async () => {
    const leveraged = { rentalValue: 20000, interest: 30000, value: 800000, mortgage: 1000000 };
    const body = { ...couple, more: { home: leveraged } };
    const none = await calculateReformMap(body);
    let before: ReformMapResult | undefined;
    // bought in 2019 (the last year with a deduction in 2029) to 2028 (the full maximum)
    for (let year = 2019; year <= 2028; year++) {
      const result = await calculateReformMap({ ...body, firstBuyer: year });
      const limit = (year - 2018) * 1000;
      expect(result.firstBuyer).toBe(year);
      expect(result.interest).toEqual({ entered: 30000, limit, deducted: limit });
      // today's side does not depend on it
      expect(result.b.total).toEqual(none.b.total);
      // a later purchase deducts more: lower taxes after the reform, in every municipality
      const earlier: ReformMapResult = before ?? none;
      result.a.total.forEach((value, i) => expect(value).toBeLessThan(earlier.a.total[i]));
      expect(result.a.bund).toBeLessThan(earlier.a.bund);
      before = result;
    }
    // per jurisdiction: the same amount for the canton and the federal tax
    const detail = await calculateReformMapDetail({ ...body, bfs: 351, firstBuyer: 2024 });
    expect(detail.rows.find((row) => row.key === 'interest')).toMatchObject({
      canton: { today: 30000, after: 6000 },
      bund: { today: 30000, after: 6000 }
    });
    // single: half the maximum; the interest is the limit if it is lower
    const single = await calculateReformMap({
      year: 2026,
      income: 120000,
      relationship: 's',
      firstBuyer: 2028,
      more: { home: leveraged }
    });
    expect(single.interest).toEqual({ entered: 30000, limit: 5000, deducted: 5000 });
    const small = await calculateReformMap({
      ...couple,
      firstBuyer: 2028,
      more: { home: { ...home, interest: 4000 } }
    });
    expect(small.interest).toEqual({ entered: 4000, limit: 10000, deducted: 4000 });
    // no mortgage interest: the first-time buyer changes nothing
    const paid = { ...couple, more: { home: { rentalValue: 24000, value: 800000 } } };
    const withBuyer = await calculateReformMap({ ...paid, firstBuyer: 2028 });
    expect(withBuyer.a.total).toEqual((await calculateReformMap(paid)).a.total);
    expect(withBuyer.interest).toEqual({ entered: 0, limit: 10000, deducted: 0 });
  });

  test('zero imputed rental value', async () => {
    // nothing the reform acts on: both sides are the same household, one batch
    const nothing = await calculateReformMap({
      ...couple,
      more: { home: { rentalValue: 0, value: 800000, mortgage: 600000 } }
    });
    expect(nothing.batches).toBe(1);
    expect(nothing.a.total).toEqual(nothing.b.total);
    expect(nothing.a.bund).toBe(nothing.b.bund);
    const detail = await calculateReformMapDetail({
      ...couple,
      bfs: 261,
      more: { home: { rentalValue: 0, value: 800000, mortgage: 600000 } }
    });
    expect(detail.rows).toEqual([]);
    expect(detail.taxes.after).toEqual(detail.taxes.today);
    // with interest or actual maintenance costs: they fall away, higher taxes
    const costs = await calculateReformMap({
      ...couple,
      more: { home: { rentalValue: 0, interest: 5000, maintenance: 3000 } }
    });
    expect(costs.batches).toBe(2);
    expect(Math.min(...diff(costs))).toBeGreaterThan(0);
    const rows = (
      await calculateReformMapDetail({
        ...couple,
        bfs: 261,
        more: { home: { rentalValue: 0, interest: 5000, maintenance: 3000 } }
      })
    ).rows;
    expect(rows.map((row) => row.key)).toEqual(['maintenance', 'interest']);
    expect(rows[0]).toMatchObject({ bund: { today: 3000, after: 0 }, flat: { bund: false } });
  });

  test('negative other wealth: the wealth is netted as today, the wealth tax does not change', async () => {
    const body = {
      ...couple,
      more: { wealth: -150000, home: { ...home, value: 900000, mortgage: 600000 } }
    };
    const result = await calculateReformMap(body);
    expect(Math.max(...diff(result))).toBeLessThan(0);
    for (const bfs of [261, 351, 6621, 5586, 1711]) {
      const detail = await calculateReformMapDetail({ ...body, bfs });
      expect(detail.taxable.wealth.after).toBe(detail.taxable.wealth.today);
      expect(detail.wealthTax.after).toBe(detail.wealthTax.today);
      expect(at(result.a.total, bfs)).toBe(detail.taxes.after.total);
      expect(at(result.b.total, bfs)).toBe(detail.taxes.today.total);
    }
    // debts above everything: no taxable wealth on either side
    const indebted = await calculateReformMapDetail({
      ...couple,
      bfs: 261,
      more: { wealth: -500000, home }
    });
    expect(indebted.taxable.wealth).toEqual({ today: 0, after: 0 });
    expect(indebted.wealthTax).toEqual({ today: 0, after: 0 });
  });

  test('BE art. 66: the wealth tax brake follows the yield of the home (home as the only wealth)', async () => {
    // the one place where the wealth tax moves: Bern limits the wealth taxes to 25 % of the
    // wealth yield, at least 2.4 per mille of the taxable wealth. Without the imputed rental
    // value the home has no yield: the minimum applies
    const only = {
      ...couple,
      more: { home: { rentalValue: 24000, interest: 9000, value: 800000 } }
    };
    const bern = await calculateReformMapDetail({ ...only, bfs: 351 });
    expect(bern.taxable.wealth.after).toBe(bern.taxable.wealth.today);
    expect(bern.wealthTax).toEqual({ today: 2550, after: 1876 });
    expect(bern.wealthBrake).toBe('applied');
    // [BE-StG-66-REFORM] the first-time buyer deduction is no cost of the yield: the brake of a
    // first-time buyer is the one without the deduction (the yield of the home is 0, not below)
    const buyer = await calculateReformMapDetail({ ...only, bfs: 351, firstBuyer: 2028 });
    expect(buyer.interest).toEqual({ entered: 9000, limit: 10000, deducted: 9000 });
    expect(buyer.wealthTax).toEqual(bern.wealthTax);
    // the treatment is a mark on the home of the reform side, not a field of the input
    const marked = reformHouseholds(normalizeReformMapInput({ ...only, firstBuyer: 2028 }));
    expect(hasFirstBuyerInterest(marked.after.input.ownHome)).toBe(true);
    expect(hasFirstBuyerInterest(marked.today.input.ownHome)).toBe(false);
    expect(JSON.stringify(marked.after.input)).not.toContain('firstBuyer');
    expect(
      hasFirstBuyerInterest(reformHouseholds(normalizeReformMapInput(only)).after.input.ownHome)
    ).toBe(false);
    // not with other wealth (its yield is not an input: the brake is not applied on either side)
    const other = await calculateReformMapDetail({
      ...only,
      bfs: 351,
      more: { wealth: 100000, home: only.more.home }
    });
    expect(other.wealthTax.after).toBe(other.wealthTax.today);
    expect(other.wealthBrake).toBe('unknown');
    // and in no other canton
    for (const { canton, bfs } of perCanton.filter((entry) => entry.canton !== 'BE')) {
      const detail = await calculateReformMapDetail({ ...only, bfs });
      expect(detail.wealthTax.after, canton).toBe(detail.wealthTax.today);
    }
  });

  test('the first-time buyer treatment of the Bern brake is internal: the public input rejects it', async () => {
    // Bern 2026, the home as the only wealth: /api/taxes calculates the law of the tax year
    const input = {
      calculationType: 'incomeAndWealth',
      relationship: 'm',
      locationId: 351,
      cantonId: 4,
      year: 2026,
      children: 0,
      fortune: 0,
      persons: [
        { age: 40, confession: 'other', incomeType: 'gross', income: 150000 },
        { age: 40, confession: 'other', incomeType: 'gross', income: 0 }
      ],
      ownHome: { rentalValue: 24000, taxValue: 800000 },
      deductions: { debtInterest: 9000 }
    } as unknown as Parameters<typeof calculateTaxes>[0];
    const wealthTax = (result: Awaited<ReturnType<typeof calculateTaxes>>) =>
      Math.round(result.taxesFortuneCanton + result.taxesFortuneCity + result.taxesFortuneChurch);
    const plain = wealthTax(await calculateTaxes(input));
    // a request that names the flag is refused (strict validation: 400 on /api/taxes), single
    // and in a batch: a tax year before 2029 is never calculated with the proposal
    const flagged = {
      ...input,
      ownHome: { ...input.ownHome, firstBuyerInterest: true }
    } as typeof input;
    await expect(calculateTaxes(flagged)).rejects.toThrow(TaxInputError);
    await expect(calculateTaxes(flagged)).rejects.toThrow(
      'Unknown field ownHome.firstBuyerInterest'
    );
    await expect(calculateTaxesBatch([input, flagged])).rejects.toThrow(
      'Input 1: Unknown field ownHome.firstBuyerInterest'
    );
    // the same input again: nothing of the refused request stays
    expect(wealthTax(await calculateTaxes(input))).toBe(plain);
    // only the mark of the reform map reaches the engine (here on a home that still has an
    // imputed rental value, to see it: the interest is no cost of the yield)
    const internal = { ...input, ownHome: markFirstBuyerInterest({ ...input.ownHome! }) };
    expect(wealthTax(await calculateTaxes(internal))).toBeGreaterThan(plain);
    // a copy of the marked home, as a request body would be, is not marked
    const copy = { ...input, ownHome: JSON.parse(JSON.stringify(internal.ownHome)) };
    expect(wealthTax(await calculateTaxes(copy))).toBe(plain);
  });

  test('deductions that depend on the income follow (VD)', async () => {
    const detail = await calculateReformMapDetail({ ...couple, bfs: 5586, more: { home } });
    const other = detail.rows.find((row) => row.key === 'other');
    // the federal tax has none; Vaud: a deduction grows as the net income falls
    expect(other?.bund.today).toBe(other?.bund.after);
    expect(other?.canton.after).toBeGreaterThan(other?.canton.today ?? Infinity);
  });

  test('the residence: an earlier number is the municipality that continues it', async () => {
    const moved = await calculateReformMap({ ...couple, bfs: 700, more: { home } });
    expect(moved.home).toBe(6831);
    const unknown = await calculateReformMap({ ...couple, bfs: 99999, more: { home } });
    expect(unknown.home).toBe(null);
    expect(unknown.a.total).toEqual(moved.a.total);
    const detail = await calculateReformMapDetail({ ...couple, bfs: 700, more: { home } });
    expect(detail.bfs).toBe(6831);
  });
});
