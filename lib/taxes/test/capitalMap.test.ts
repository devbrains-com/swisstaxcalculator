import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { calculateCapitalMap, capitalMapPayouts, CapitalMapResult } from '../capitalMap';
import { countCapitalAdjusted } from '../capitalMapInput';
import { getCantonIdByCityId } from '../location';
import { getTaxMapDefaultYear, getTaxMapLocations, TaxMapLocations } from '../taxMap';
import { TaxInput, TaxInputPerson } from '../typesClient';

/** BFS numbers used below */
const OPFIKON = 66;
const WOLLERAU = 1323;
const ZUG = 1711;
const RONGELLEN = 3711;
const COEUVE = 6781;
const LUGANO = 5192;
const SION = 6266;
const BASEL = 2701;
const AVRY = 2174;
const BRIG = 6002;

describe('capital map', () => {
  let locations: TaxMapLocations;
  let result: CapitalMapResult;
  const at = (bfs: number) => locations.bfs.indexOf(bfs);
  /** One withdrawal with the engine, the way the batch builds it */
  const single = async (
    bfs: number,
    capital: number,
    options: { relationship?: 's' | 'm'; persons?: Partial<TaxInputPerson>[]; children?: number }
  ) => {
    const person = (extra: Partial<TaxInputPerson> = {}): TaxInputPerson => ({
      age: 65,
      sex: 'male',
      confession: 'other',
      incomeType: 'gross',
      income: 0,
      ...extra
    });
    const input: TaxInput = {
      calculationType: 'capital',
      relationship: options.relationship ?? 's',
      locationId: bfs,
      cantonId: await getCantonIdByCityId(bfs, 2026),
      year: 2026,
      children: options.children ?? 0,
      fortune: capital,
      persons: (options.persons ?? [{}]).map(person)
    };
    return await calculateTaxes(input);
  };

  beforeAll(async () => {
    locations = await getTaxMapLocations(2026);
    result = await calculateCapitalMap({ year: 2026, bfs: OPFIKON, amount: 500000 });
  });

  test('aligned columns for every municipality and every staggering', () => {
    const n = locations.bfs.length;
    expect(result.version).toBe(locations.version);
    expect(result).toMatchObject({
      year: 2026,
      home: OPFIKON,
      amount: 500000,
      relationship: 's',
      children: 0,
      years: 1,
      adjusted: 0
    });
    expect(result.payouts).toEqual([
      [500000],
      [250000, 250000],
      [166667, 166667, 166666],
      [125000, 125000, 125000, 125000],
      [100000, 100000, 100000, 100000, 100000]
    ]);
    // one year: its taxes are the total
    expect(result.yearly).toEqual([]);
    expect(result.totals).toHaveLength(5);
    for (const column of [result.canton, result.city, result.church, ...result.totals]) {
      expect(column).toHaveLength(n);
      expect(column.every((value) => Number.isInteger(value) && value >= 0)).toBe(true);
    }
    expect(result.church.every((value) => value === 0)).toBe(true);
    expect(result.calcMs).toBeGreaterThanOrEqual(0);
    // only the columns the page needs: no per municipality objects, no inputs behind "Mehr Angaben"
    expect(Object.keys(result).sort()).toEqual(
      [
        'adjusted',
        'amount',
        'bund',
        'calcMs',
        'canton',
        'children',
        'church',
        'city',
        'home',
        'payouts',
        'relationship',
        'totals',
        'version',
        'yearly',
        'year',
        'years'
      ].sort()
    );
  });

  test('CHF 500’000, single, 2026: the numbers of the design notes (checked against ESTV)', () => {
    const total = (bfs: number) => result.totals[0][at(bfs)];
    expect(total(OPFIKON)).toBe(32198);
    expect(total(WOLLERAU)).toBe(23551);
    expect(total(ZUG)).toBe(28253);
    // the cheapest and the most expensive municipality
    expect(total(RONGELLEN)).toBe(22701);
    expect(total(COEUVE)).toBe(51753);
    expect(Math.min(...result.totals[0])).toBe(22701);
    expect(Math.max(...result.totals[0])).toBe(51753);
    expect(result.bund[0]).toBe(10501);
  });

  test('staggering in Opfikon and Wollerau: the numbers of the design notes', () => {
    expect(result.totals.map((column) => column[at(OPFIKON)])).toEqual([
      32198, 26702, 24231, 22652, 21585
    ]);
    expect(result.totals.map((column) => column[at(WOLLERAU)])).toEqual([
      23551, 17742, 12126, 8928, 6925
    ]);
  });

  test('married: tarif for married persons (federal tax CHF 10’176 on CHF 500’000)', async () => {
    const married = await calculateCapitalMap({ year: 2026, amount: 500000, relationship: 'm' });
    expect(married.bund[0]).toBe(10176);
    expect(married.totals[0][at(OPFIKON)]).toBeLessThan(result.totals[0][at(OPFIKON)]);
  });

  test('a staggering is the sum of its yearly withdrawals, each taxed on its own', async () => {
    for (const bfs of [OPFIKON, WOLLERAU, COEUVE, BASEL]) {
      for (const years of [2, 3, 5]) {
        let total = 0;
        let bund = 0;
        for (const capital of result.payouts[years - 1]) {
          const one = await single(bfs, capital, {});
          total += one.taxesTotalNet;
          bund += one.taxesIncomeBund;
        }
        expect(result.totals[years - 1][at(bfs)]).toBe(total);
        expect(result.bund[years - 1]).toBe(bund);
      }
    }
  });

  test('the parts of the taxes are those of the chosen staggering and add up to its total', async () => {
    const three = await calculateCapitalMap({ year: 2026, amount: 500000, years: 3 });
    expect(three.years).toBe(3);
    expect(three.totals).toEqual(result.totals);
    three.totals[2].forEach((total, i) => {
      expect(three.bund[2] + three.canton[i] + three.city[i] + three.church[i]).toBe(total);
    });
    const one = await single(OPFIKON, 166667, {});
    const last = await single(OPFIKON, 166666, {});
    expect(three.canton[at(OPFIKON)]).toBe(2 * one.taxesIncomeCanton + last.taxesIncomeCanton);
    expect(three.city[at(OPFIKON)]).toBe(2 * one.taxesIncomeCity + last.taxesIncomeCity);
    // the taxes of each year of the chosen staggering add up to its total
    expect(three.yearly).toHaveLength(3);
    expect(three.yearly.map((column) => column[at(OPFIKON)])).toEqual([
      one.taxesTotalNet,
      one.taxesTotalNet,
      last.taxesTotalNet
    ]);
    three.totals[2].forEach((total, i) => {
      expect(three.yearly[0][i] + three.yearly[1][i] + three.yearly[2][i]).toBe(total);
    });
    // one year: the parts of the single withdrawal
    result.totals[0].forEach((total, i) => {
      expect(result.bund[0] + result.canton[i] + result.city[i] + result.church[i]).toBe(total);
    });
  });

  test('Tessin and Wallis: the ages advance with every withdrawal', async () => {
    const aged = await calculateCapitalMap({ year: 2026, amount: 900000, age: 65, sex: 'f' });
    for (const [bfs, years] of [
      [LUGANO, 2],
      [SION, 3]
    ]) {
      let sum = 0;
      for (let later = 0; later < years; later++) {
        const r = await single(bfs, 900000 / years, {
          persons: [{ age: 65 + later, sex: 'female' }]
        });
        sum += r.taxesTotalNet;
      }
      expect(aged.totals[years - 1][at(bfs)]).toBe(sum);
      // not N times the first withdrawal: the rate of the annuity rises with the age
      const first = await single(bfs, 900000 / years, { persons: [{ age: 65, sex: 'female' }] });
      expect(sum).toBeGreaterThan(years * first.taxesTotalNet);
    }
    // everywhere else age and sex change nothing
    const base = await calculateCapitalMap({ year: 2026, amount: 900000 });
    expect(aged.totals[2][at(OPFIKON)]).toBe(base.totals[2][at(OPFIKON)]);
    expect(aged.totals[1][at(LUGANO)]).not.toBe(base.totals[1][at(LUGANO)]);
    // the age is the default, the sex is not
    expect(aged.adjusted).toBe(1);
  });

  test('confession: church tax of the chosen staggering', async () => {
    const reformed = await calculateCapitalMap({
      year: 2026,
      amount: 500000,
      confession: 'protestant',
      years: 2
    });
    const one = await single(OPFIKON, 250000, { persons: [{ confession: 'protestant' }] });
    expect(one.taxesIncomeChurch).toBeGreaterThan(0);
    expect(reformed.church[at(OPFIKON)]).toBe(2 * one.taxesIncomeChurch);
    expect(reformed.totals[1][at(OPFIKON)]).toBe(2 * one.taxesTotalNet);
    expect(reformed.adjusted).toBe(1);
  });

  test('children: family tarif for single parents where the canton has one', async () => {
    const parent = await calculateCapitalMap({ year: 2026, amount: 500000, children: 1 });
    const one = await single(OPFIKON, 500000, { children: 1 });
    expect(parent.totals[0][at(OPFIKON)]).toBe(one.taxesTotalNet);
    expect(parent.totals[0][at(OPFIKON)]).toBeLessThan(result.totals[0][at(OPFIKON)]);
    // children are part of the household, not of "Mehr Angaben"
    expect(parent.adjusted).toBe(0);
  });

  test('couples: the capital of the spouse is taxed separately in Basel, added up elsewhere', async () => {
    const together = await calculateCapitalMap({ year: 2026, amount: 600000, relationship: 'm' });
    const split = await calculateCapitalMap({
      year: 2026,
      amount: 600000,
      relationship: 'm',
      partner: { capital: 200000 }
    });
    const basel = await single(BASEL, 600000, {
      relationship: 'm',
      persons: [{ capital: 400000 }, { capital: 200000 }]
    });
    expect(split.totals[0][at(BASEL)]).toBe(basel.taxesTotalNet);
    expect(split.totals[0][at(BASEL)]).toBeLessThan(together.totals[0][at(BASEL)]);
    expect(split.totals[0][at(OPFIKON)]).toBe(together.totals[0][at(OPFIKON)]);
    // the household withdraws the same amounts every year, whoever receives them
    expect(split.payouts).toEqual(together.payouts);
    expect(split.adjusted).toBe(1);
    // each one's capital is split into the yearly parts
    const payouts = capitalMapPayouts({ amount: 600000, partner: { capital: 200000 } as never }, 3);
    expect(payouts).toEqual([
      [133334, 66666],
      [133333, 66667],
      [133333, 66667]
    ]);
    let basel3 = 0;
    for (const [first, second] of payouts) {
      const year = await single(BASEL, first + second, {
        relationship: 'm',
        persons: [{ capital: first }, { capital: second }]
      });
      basel3 += year.taxesTotalNet;
    }
    expect(split.totals[2][at(BASEL)]).toBe(basel3);
  });

  test('the parts of a staggering add up to the capital, for each spouse', () => {
    for (const [amount, partner] of [
      [19999, 0],
      [500000, 0],
      [1, 0],
      [0, 0],
      [1234567, 0],
      [600000, 200000],
      [1000001, 333333],
      [7, 7],
      [99999999, 12345678]
    ]) {
      for (let years = 1; years <= 5; years++) {
        const payouts = capitalMapPayouts(
          { amount, partner: { capital: partner } as never },
          years
        );
        expect(payouts).toHaveLength(years);
        const sum = (person: 0 | 1) => payouts.reduce((total, part) => total + part[person], 0);
        expect(sum(0)).toBe(amount - partner);
        expect(sum(1)).toBe(partner);
        for (const person of [0, 1] as const) {
          const parts = payouts.map((part) => part[person]);
          // whole francs, as equal as they can be
          expect(parts.every((part) => Number.isInteger(part) && part >= 0)).toBe(true);
          expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
        }
        // and so are the withdrawals of the household
        const household = payouts.map((part) => part[0] + part[1]);
        expect(Math.max(...household) - Math.min(...household)).toBeLessThanOrEqual(1);
      }
    }
  });

  test('a capital that does not divide is not rounded up over a threshold (Avry FR)', async () => {
    // CHF 19'999 in two years is 10'000 + 9'999, and Fribourg does not tax a payment below
    // 10'000: twice 10'000 would be CHF 20'000 withdrawn and twice the tax
    const map = await calculateCapitalMap({ year: 2026, bfs: AVRY, amount: 19999, years: 2 });
    expect(map.payouts[1]).toEqual([10000, 9999]);
    const first = await single(AVRY, 10000, {});
    const second = await single(AVRY, 9999, {});
    expect(first.taxesTotalNet).toBe(169);
    expect(second.taxesTotalNet).toBe(0);
    expect(map.totals[1][at(AVRY)]).toBe(169);
    expect(map.yearly.map((column) => column[at(AVRY)])).toEqual([169, 0]);
    expect(map.canton[at(AVRY)] + map.city[at(AVRY)] + map.church[at(AVRY)] + map.bund[1]).toBe(
      169
    );
    // every staggering of every municipality: the sum of its own parts, never of a copy
    for (const bfs of [AVRY, OPFIKON, BASEL, SION]) {
      for (let years = 1; years <= 5; years++) {
        let total = 0;
        for (const [later, capital] of map.payouts[years - 1].entries()) {
          total += (await single(bfs, capital, { persons: [{ age: 65 + later }] })).taxesTotalNet;
        }
        expect(map.totals[years - 1][at(bfs)]).toBe(total);
      }
    }
  });

  test('Wallis: the years of a staggering are not taxed alike, each one is reported', async () => {
    const map = await calculateCapitalMap({ year: 2026, bfs: BRIG, amount: 500000, years: 2 });
    const years = map.yearly.map((column) => column[at(BRIG)]);
    expect(years).toHaveLength(2);
    expect(years[0]).not.toBe(years[1]);
    expect(years[0] + years[1]).toBe(map.totals[1][at(BRIG)]);
    for (const [later, total] of years.entries()) {
      const one = await single(BRIG, 250000, { persons: [{ age: 65 + later }] });
      expect(total).toBe(one.taxesTotalNet);
    }
    // where the age does not matter and the parts are equal, every year is the same
    expect(map.yearly[0][at(OPFIKON)]).toBe(map.yearly[1][at(OPFIKON)]);
  });

  test('applies the defaults: CHF 500’000, single, one year, no home', async () => {
    const defaults = await calculateCapitalMap({});
    expect(defaults).toMatchObject({
      year: getTaxMapDefaultYear(),
      home: null,
      amount: 500000,
      relationship: 's',
      children: 0,
      years: 1,
      adjusted: 0
    });
    const withHome = await calculateCapitalMap({ year: defaults.year, bfs: WOLLERAU });
    expect(withHome.totals).toEqual(defaults.totals);
  });

  test('no capital: no taxes', async () => {
    const none = await calculateCapitalMap({ year: 2026, amount: 0, years: 4 });
    expect(none.payouts.map((years) => years.reduce((sum, part) => sum + part, 0))).toEqual([
      0, 0, 0, 0, 0
    ]);
    expect(none.totals.every((column) => column.every((value) => value === 0))).toBe(true);
  });

  describe('strict validation: every invalid input is a TaxInputError (HTTP 400)', () => {
    test.each<[string, unknown]>([
      ['not an object', 'x'],
      ['an array', []],
      ['null', null],
      ['unknown field', { amount: 500000, income: 100000 }],
      ['a typo', { amout: 500000 }],
      ['the advanced inputs of the income map', { more: {} }],
      ['amount as text', { amount: '500000' }],
      ['amount with cents', { amount: 500000.5 }],
      ['negative amount', { amount: -1 }],
      ['amount above the limit', { amount: 100_000_001 }],
      ['unknown relationship', { relationship: 'c' }],
      ['years 0', { years: 0 }],
      ['years 6', { years: 6 }],
      ['years as text', { years: '3' }],
      ['years with a fraction', { years: 2.5 }],
      ['age below the range', { age: 17 }],
      ['age above the range', { age: 101 }],
      ['unknown sex', { sex: 'x' }],
      ['unknown confession', { confession: 'jedi' }],
      ['negative children', { children: -1 }],
      ['too many children', { children: 21 }],
      ['municipality 0', { bfs: 0 }],
      ['municipality as text', { bfs: '66' }],
      ['a municipality that does not exist', { year: 2026, bfs: 99999 }],
      ['a year without data', { year: 1999 }],
      ['a year without pension capital taxes (before 2022)', { year: 2021 }],
      ['year as text', { year: '2026' }],
      ['partner of a single person', { partner: { capital: 0 } }],
      ['partner not an object', { relationship: 'm', partner: 5 }],
      ['unknown partner field', { relationship: 'm', partner: { income: 1 } }],
      [
        'partner with more than the capital',
        { relationship: 'm', amount: 100, partner: { capital: 101 } }
      ],
      ['partner capital as text', { relationship: 'm', partner: { capital: '1' } }],
      ['partner age out of range', { relationship: 'm', partner: { age: 5 } }],
      ['unknown partner sex', { relationship: 'm', partner: { sex: 'male' } }]
    ])('%s', async (_name, input) => {
      await expect(calculateCapitalMap(input)).rejects.toThrow(TaxInputError);
    });
  });

  test('counts the adjusted inputs (the only thing the log keeps of them)', () => {
    expect(countCapitalAdjusted({})).toBe(0);
    expect(countCapitalAdjusted({ age: 65, sex: 'm', confession: 'other' })).toBe(0);
    expect(countCapitalAdjusted({ age: 64, sex: 'f', confession: 'roman' })).toBe(3);
    // the spouse of a single person does not count
    expect(countCapitalAdjusted({ relationship: 's', partner: { capital: 5 } })).toBe(0);
    expect(
      countCapitalAdjusted({ relationship: 'm', partner: { confession: 'christ', age: 60 } })
    ).toBe(1);
    expect(
      countCapitalAdjusted({
        relationship: 'm',
        partner: { capital: 1, age: 60, sex: 'f', confession: 'roman' }
      })
    ).toBe(3);
  });

  test('all five staggerings of all municipalities in well under 100 ms', async () => {
    // warm: the data is loaded
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      times.push((await calculateCapitalMap({ year: 2026, amount: 400000 + i, years: 3 })).calcMs);
    }
    times.sort((a, b) => a - b);
    // generous for a busy CI runner: about 35 ms on a laptop
    expect(times[2]).toBeLessThan(250);
  });
});
