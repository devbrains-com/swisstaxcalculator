import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { addTaxColumns, calculateCompareMap, subtractTaxColumns, TaxColumns } from '../compareMap';
import { loadTaxDeductionTables } from '../deduction/provider';
import { loadLocations } from '../location';
import {
  calculateMarriageMap,
  MarriageMapResult,
  marriageTaxpayers,
  normalizeMarriageMapInput
} from '../marriageMap';
import { countMarriageAdjusted, marriageMapDefaults } from '../marriageMapInput';
import { getTaxMapLocations, Household, TaxMapLocations, toTaxInput } from '../taxMap';

/** BFS numbers used below */
const ZURICH = 261;
const BERN = 351;
const BASEL = 2701;
const GENEVE = 6621;
const ZUG = 1711;

describe('marriage map', () => {
  let locations: TaxMapLocations;
  const at = (bfs: number) => locations.bfs.indexOf(bfs);
  /** Taxes to pay of both scenarios in a municipality, in whole francs */
  const totals = (result: MarriageMapResult, bfs: number) => [
    Math.round(result.a.total[at(bfs)]),
    Math.round(result.b.total[at(bfs)])
  ];

  beforeAll(async () => {
    locations = await getTaxMapLocations(2026);
    await loadTaxDeductionTables(0, 2026);
  });

  describe('input', () => {
    test('defaults', () => {
      expect(normalizeMarriageMapInput({})).toMatchObject({
        year: 2026,
        bfs: null,
        incomes: [marriageMapDefaults.income1, marriageMapDefaults.income2],
        children: 0,
        wealth: 0,
        confession: 'other',
        adjusted: 0
      });
      expect(
        normalizeMarriageMapInput({ income1: 0, income2: 0, wealth: 5, confession: 'roman' })
      ).toMatchObject({ incomes: [0, 0], wealth: 5, confession: 'roman', adjusted: 2 });
      expect(countMarriageAdjusted({ wealth: 0, confession: 'other' })).toBe(0);
    });

    test('invalid input is a TaxInputError: nothing is converted or ignored', () => {
      for (const input of [
        null,
        [],
        'x',
        { income1: '90000' },
        { income1: -1 },
        { income2: 1.5 },
        { income1: 50_000_001 },
        { children: 10 },
        { wealth: -5 },
        { confession: 'none' },
        { confession: 3 },
        { year: 1999 },
        { bfs: 0 },
        { relationship: 'm' },
        { income: 100000 }
      ])
        expect(() => normalizeMarriageMapInput(input), JSON.stringify(input)).toThrow(
          TaxInputError
        );
    });

    test('an unknown municipality is an error', async () => {
      await expect(calculateMarriageMap({ bfs: 99998 })).rejects.toThrow(TaxInputError);
    });
  });

  describe('the taxpayers of both scenarios', () => {
    const taxpayers = (incomes: [number, number], children = 0, wealth = 0) =>
      marriageTaxpayers({ year: 2026, incomes, children, wealth, confession: 'protestant' });

    test('married: one taxpayer with both salaries, the wealth and the children', () => {
      const { married } = taxpayers([90000, 60000], 2, 400001);
      expect(married.relationship).toBe('m');
      expect(married.persons.map((person) => person.income)).toEqual([90000, 60000]);
      expect(married.persons.map((person) => person.confession)).toEqual([
        'protestant',
        'protestant'
      ]);
      expect(married.children).toBe(2);
      expect(married.fortune).toBe(400001);
    });

    test('unmarried: two cohabiting taxpayers with their own salary and half of the wealth', () => {
      const { married, partners } = taxpayers([90000, 60000], 2, 400001);
      expect(partners.map((partner) => partner.relationship)).toEqual(['c', 'c']);
      expect(partners.map((partner) => partner.persons.length)).toEqual([1, 1]);
      expect(partners.map((partner) => partner.persons[0].income)).toEqual([90000, 60000]);
      expect(partners.map((partner) => partner.persons[0].confession)).toEqual([
        'protestant',
        'protestant'
      ]);
      // an odd franc goes to the first partner
      expect(partners.map((partner) => partner.fortune)).toEqual([200001, 200000]);
      // the same pension fund contributions as in the married household
      expect(partners.map((partner) => partner.persons[0].pkDeduction)).toEqual(
        married.persons.map((person) => person.pkDeduction)
      );
      expect(married.persons[0].pkDeduction).toBeGreaterThan(0);
      // no pillar 3a in either scenario
      for (const household of [married, ...partners])
        for (const person of household.persons) expect(person.deductions?.pillar3a ?? 0).toBe(0);
    });

    test('the children are with the partner who earns more (the first one on a tie)', () => {
      expect(taxpayers([90000, 60000], 2).partners.map((p) => p.children)).toEqual([2, 0]);
      expect(taxpayers([60000, 90000], 2).partners.map((p) => p.children)).toEqual([0, 2]);
      expect(taxpayers([75000, 75000], 3).partners.map((p) => p.children)).toEqual([3, 0]);
      expect(taxpayers([0, 0], 1).partners.map((p) => p.children)).toEqual([1, 0]);
    });
  });

  describe('columns', () => {
    let result: MarriageMapResult;
    beforeAll(async () => {
      result = await calculateMarriageMap({
        bfs: ZURICH,
        income1: 90000,
        income2: 60000,
        children: 2,
        wealth: 300000,
        confession: 'roman'
      });
    });

    test('aligned to the municipalities of the year', () => {
      const n = locations.bfs.length;
      expect(result).toMatchObject({
        year: 2026,
        version: locations.version,
        home: ZURICH,
        incomes: [90000, 60000],
        children: 2,
        wealth: 300000,
        confession: 'roman',
        adjusted: 2,
        batches: 3
      });
      for (const columns of [result.a, result.b])
        for (const key of ['canton', 'city', 'church', 'personal', 'total'] as const)
          expect(columns[key]).toHaveLength(n);
    });

    test('a is the married couple, b the sum of the two partners, as the engine taxes them', async () => {
      const { married, partners } = marriageTaxpayers(result);
      const list = (await loadLocations(2026)).list;
      const single = async (input: Household['input'], bfs: number) => {
        const location = list.find((entry) => entry.BfsID === bfs)!;
        return await calculateTaxes(toTaxInput({ input, persons: [] }, location));
      };
      for (const bfs of [ZURICH, BERN, BASEL, GENEVE, ZUG]) {
        const i = at(bfs);
        const a = await single(married, bfs);
        const b = [await single(partners[0], bfs), await single(partners[1], bfs)];
        const sum = (of: (r: (typeof b)[number]) => number) => of(b[0]) + of(b[1]);
        expect(result.a.total[i]).toBeCloseTo(a.taxesTotalNet, 6);
        expect(result.b.total[i]).toBeCloseTo(
          sum((r) => r.taxesTotalNet),
          6
        );
        expect(result.a.bund).toBeCloseTo(a.taxesIncomeBund, 6);
        expect(result.b.bund).toBeCloseTo(
          sum((r) => r.taxesIncomeBund),
          6
        );
        expect(result.b.canton[i]).toBeCloseTo(
          sum((r) => r.taxesIncomeCanton + r.taxesFortuneCanton),
          6
        );
        expect(result.b.city[i]).toBeCloseTo(
          sum((r) => r.taxesIncomeCity + r.taxesFortuneCity),
          6
        );
        expect(result.b.church[i]).toBeCloseTo(
          sum((r) => r.taxesIncomeChurch + r.taxesFortuneChurch),
          6
        );
        // a catholic couple pays church tax in both scenarios
        expect(result.a.church[i]).toBeGreaterThan(0);
        expect(result.b.church[i]).toBeGreaterThan(0);
      }
    });
  });

  /**
   * Pinned against the ESTV calculator (swisstaxcalculator.estv.admin.ch, tax year 2026, age 40,
   * no confession, the pension fund contribution the calculator proposes): a married couple, and
   * the same two people each as "Konkubinat", the children with the higher income. The map
   * estimates the same contributions for these salaries, so the francs are those of the ESTV.
   */
  describe('against the ESTV calculator', () => {
    test('90’000 and 60’000, two children', async () => {
      const result = await calculateMarriageMap({ income1: 90000, income2: 60000, children: 2 });
      // Zürich: married 10’736; unmarried 3’407 (90’000 with the children) + 4’657 (60’000)
      expect(totals(result, ZURICH)).toEqual([10736, 8064]);
      expect(totals(result, BERN)).toEqual([17016, 15956]);
      expect(totals(result, BASEL)).toEqual([13845, 13243]);
      expect(totals(result, GENEVE)).toEqual([10955, 6843]);
      expect(totals(result, ZUG)).toEqual([2003, 1736]);
      // the federal tax: the same everywhere
      expect([Math.round(result.a.bund), Math.round(result.b.bund)]).toEqual([1035, 411]);
      expect(result.batches).toBe(3);
    });

    test('75’000 each, no children: both partners are one batch', async () => {
      const result = await calculateMarriageMap({ income1: 75000, income2: 75000 });
      // Zürich: married 15’758; unmarried 2 × 7’080
      expect(totals(result, ZURICH)).toEqual([15758, 14160]);
      expect(totals(result, BERN)).toEqual([22351, 22306]);
      expect(totals(result, BASEL)).toEqual([18931, 18148]);
      expect(totals(result, GENEVE)).toEqual([19113, 18598]);
      expect(totals(result, ZUG)).toEqual([6321, 5864]);
      expect([Math.round(result.a.bund), Math.round(result.b.bund)]).toEqual([2341, 1556]);
      expect(result.batches).toBe(2);
    });
  });

  describe('penalty and bonus', () => {
    test('one salary and children: marrying is a bonus everywhere', async () => {
      const result = await calculateMarriageMap({ income1: 120000, income2: 0, children: 2 });
      expect(totals(result, ZURICH)).toEqual([7429, 8051]);
      const difference = subtractTaxColumns(result.a, result.b);
      expect(difference.total.every((value) => value < 0)).toBe(true);
      expect(difference.bund).toBeLessThan(0);
    });

    test('two similar salaries: a penalty in most municipalities', async () => {
      const result = await calculateMarriageMap({ income1: 90000, income2: 60000, children: 2 });
      const difference = subtractTaxColumns(result.a, result.b);
      const positive = difference.total.filter((value) => value > 0).length;
      expect(positive).toBeGreaterThan(0.9 * difference.total.length);
      expect(Math.round(difference.total[at(ZURICH)])).toBe(2672);
      // the order of the partners does not matter
      const turned = await calculateMarriageMap({ income1: 60000, income2: 90000, children: 2 });
      expect(totals(turned, ZURICH)).toEqual(totals(result, ZURICH));
      expect(totals(turned, GENEVE)).toEqual(totals(result, GENEVE));
    });

    test('wealth is taxed in both scenarios, half with each partner', async () => {
      const without = await calculateMarriageMap({ income1: 90000, income2: 60000 });
      const withWealth = await calculateMarriageMap({
        income1: 90000,
        income2: 60000,
        wealth: 400000
      });
      for (const bfs of [ZURICH, BERN]) {
        const [a0, b0] = totals(without, bfs);
        const [a1, b1] = totals(withWealth, bfs);
        expect(a1).toBeGreaterThan(a0);
        expect(b1).toBeGreaterThan(b0);
      }
      // the federal tax knows no wealth tax
      expect(withWealth.a.bund).toBe(without.a.bund);
      expect(withWealth.b.bund).toBe(without.b.bund);
    });
  });
});

describe('compare map (two scenarios per municipality)', () => {
  const columns = (bund: number, total: number[]): TaxColumns => ({
    bund,
    canton: total.map((t) => t - bund - 10),
    city: total.map(() => 6),
    church: total.map(() => 3),
    personal: total.map(() => 1),
    total
  });

  test('taxpayers add up per recipient and municipality', () => {
    const sum = addTaxColumns([columns(100, [1000, 2000]), columns(40, [500, 700])]);
    expect(sum).toEqual({
      bund: 140,
      canton: [1340, 2540],
      city: [12, 12],
      church: [6, 6],
      personal: [2, 2],
      total: [1500, 2700]
    });
    expect(addTaxColumns([])).toEqual({
      bund: 0,
      canton: [],
      city: [],
      church: [],
      personal: [],
      total: []
    });
  });

  test('a − b per recipient and municipality', () => {
    const difference = subtractTaxColumns(columns(100, [1000, 2000]), columns(140, [1500, 1800]));
    expect(difference.bund).toBe(-40);
    expect(difference.total).toEqual([-500, 200]);
    expect(difference.canton).toEqual([-460, 240]);
    expect(difference.city).toEqual([0, 0]);
  });

  test('a scenario compared with itself is one batch and no difference', async () => {
    await loadTaxDeductionTables(0, 2026);
    const { married } = marriageTaxpayers({
      year: 2026,
      incomes: [80000, 0],
      children: 0,
      wealth: 0,
      confession: 'other'
    });
    const fail = (message: string): never => {
      throw new TaxInputError(message);
    };
    const result = await calculateCompareMap(2026, null, { a: [married], b: [married] }, fail);
    expect(result.batches).toBe(1);
    expect(result.home).toBeNull();
    expect(subtractTaxColumns(result.a, result.b).total.every((value) => value === 0)).toBe(true);
    await expect(
      calculateCompareMap(2026, 99998, { a: [married], b: [married] }, fail)
    ).rejects.toThrow(TaxInputError);
  });
});
