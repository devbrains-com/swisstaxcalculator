import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { getTaxLocations } from '../location';
import { getTaxDecutionTable, loadTaxDeductionTables } from '../deduction/provider';
import {
  calculateTaxMap,
  calculateTaxMapDetail,
  calculateTaxMapLedger,
  getTaxMapLocations,
  TaxMapLedgerResult,
  TaxMapLocations
} from '../taxMap';
import { countAdjusted, isEmptyMore, TaxMapMoreInput } from '../taxMapInput';
import { TaxInput } from '../typesClient';

/** "Mehr Angaben" of the tax map: validation, the engine input, the calculation table */
describe('tax map: advanced inputs', () => {
  let locations: TaxMapLocations;
  const at = (totals: number[], bfs: number) => totals[locations.bfs.indexOf(bfs)];

  beforeAll(async () => {
    locations = await getTaxMapLocations(2026);
  });

  const couple: TaxMapMoreInput = {
    persons: [
      { age: 52, confession: 'roman', pillar3a: 5000, travel: 4200, meals: 3200, expenses: 6000 },
      { income: 60000, age: 35, confession: 'protestant', pension: 2500 }
    ],
    kids: [{ age: 3, care: 12000 }, { age: 19 }],
    wealth: 500000,
    premiums: 9000,
    premiumsKids: 2600,
    rent: 30000,
    other: 2000
  };

  test('no advanced inputs, or only the assumptions of the simple case: the same result', async () => {
    const simple = await calculateTaxMap({ year: 2026, income: 95000, relationship: 'm' });
    const same = await calculateTaxMap({
      year: 2026,
      income: 95000,
      relationship: 'm',
      more: { persons: [{ age: 40, confession: 'other' }, { income: 0 }], wealth: 0 }
    });
    expect(simple.adjusted).toBe(0);
    // what the page shows next to the inputs: the estimate and the pillar 3a maximum
    expect(simple.persons).toEqual([
      { gross: 95000, pension: 3363, pensionSource: 'estimate', pillar3aMax: 7258 },
      { gross: 0, pension: 0, pensionSource: 'none', pillar3aMax: 0 }
    ]);
    expect(same.adjusted).toBe(0);
    expect(same.total).toEqual(simple.total);
    expect((await calculateTaxMap({ year: 2026, income: 95000, more: {} })).adjusted).toBe(0);
  });

  test('every municipality equals calculateTaxes of the entered household', async () => {
    const map = await calculateTaxMap({
      year: 2026,
      income: 180000,
      relationship: 'm',
      children: 2,
      more: couple
    });
    expect(map.adjusted).toBe(countAdjusted(couple));
    expect(map.adjusted).toBe(18);
    const input = (locationId: number, cantonId: number): TaxInput => ({
      calculationType: 'incomeAndWealth',
      relationship: 'm',
      locationId,
      cantonId,
      year: 2026,
      children: 2,
      childrenAges: [3, 19],
      childrenChildcareCosts: [12000, 0],
      fortune: 500000,
      persons: [
        {
          age: 52,
          confession: 'roman',
          incomeType: 'gross',
          income: 120000,
          pensionFund: true,
          // estimate at 52: (90'720 - 26'460) x 15 % / 2 + 3.5 % x (120'000 - 90'720) = 5'844.3
          pkDeduction: 5844,
          deductions: {
            pillar3a: 5000,
            travelExpenses: 4200,
            mealCosts: 3200,
            otherProfessionalExpenses: 6000,
            insurancePremiums: 4500
          }
        },
        {
          age: 35,
          confession: 'protestant',
          incomeType: 'gross',
          income: 60000,
          pensionFund: true,
          pkDeduction: 2500,
          deductions: { insurancePremiums: 4500 }
        }
      ],
      deductions: { insurancePremiumsKids: 2600, rentExpenses: 30000, otherDeductions: 2000 }
    });
    const list = await getTaxLocations(2026);
    for (const bfs of [261, 1711, 5586]) {
      const canton = list.find((location) => location.BfsID === bfs)!.CantonID;
      const single = await calculateTaxes(input(bfs, canton));
      expect(at(map.total, bfs)).toBe(single.taxesTotalNet);
      expect(at(map.church, bfs)).toBe(single.taxesIncomeChurch + single.taxesFortuneChurch);
      // the canton of Vaud has no separate church tax
      if (bfs !== 5586) expect(at(map.church, bfs)).toBeGreaterThan(0);
    }
  });

  test('amounts that depend on the salary are capped, not rejected', async () => {
    const base = { year: 2026, income: 100000 };
    const maximum = await calculateTaxMap({ ...base, more: { persons: [{ pillar3a: 7258 }] } });
    const above = await calculateTaxMap({ ...base, more: { persons: [{ pillar3a: 40000 }] } });
    expect(above.total).toEqual(maximum.total);
    expect(at(maximum.total, 261)).toBeLessThan(
      at((await calculateTaxMap(base)).total, 261) - 1000
    );
    // without a pension fund: 20 % of the earned income, at most the large maximum
    const ledger = await calculateTaxMapLedger({
      ...base,
      bfs: 261,
      more: { persons: [{ pension: 'none', pillar3a: 40000 }] }
    });
    const s3a = ledger.rows.find((row) => row.id === 'S3a_EK')!;
    // 20 % of the salary less AHV/IV/EO and ALV: 93'600
    expect(s3a.bund).toBe(18720);
    expect(s3a.values).toEqual([s3a.bund]);
    expect(ledger.persons[0]).toMatchObject({ pension: 0, pensionSource: 'none' });

    // a pension fund contribution above the salary: the net salary is zero, not negative
    const pension = await calculateTaxMapLedger({
      year: 2026,
      income: 20000,
      bfs: 261,
      more: { persons: [{ pension: 400000 }] }
    });
    expect(pension.persons[0].net).toBe(0);
    // person 2 cannot earn more than the household
    const second = await calculateTaxMapLedger({
      year: 2026,
      income: 50000,
      relationship: 'm',
      bfs: 261,
      more: { persons: [{}, { income: 80000 }] }
    });
    expect(second.persons.map((person) => person.gross)).toEqual([0, 50000]);
  });

  test('past the AHV reference age: no pension fund by default, an entered one is kept', async () => {
    const ledgerOf = (persons: TaxMapMoreInput['persons']) =>
      calculateTaxMapLedger({ year: 2026, income: 100000, bfs: 261, more: { persons } });
    const s3a = (ledger: Awaited<ReturnType<typeof ledgerOf>>) =>
      ledger.rows.find((row) => row.id === 'S3a_EK')?.bund ?? 0;

    // 65 (the year of the 65th birthday): still insured, the estimate
    const at65 = await ledgerOf([{ age: 65 }]);
    expect(at65.persons[0]).toMatchObject({ pensionSource: 'estimate', pillar3aMax: 7258 });
    expect(at65.persons[0].noPensionReason).toBeUndefined();

    // 66: the default is no pension fund (BVG Art. 13; men's reference age, sex is no input),
    // labelled as an assumption; no ALV, AHV allowance of 16'800; pillar 3a still possible with
    // earned income (5 years after the reference age): 20 % of 100'000 - 5.3 % x 83'200
    const at66 = await ledgerOf([{ age: 66, pillar3a: 25000 }]);
    expect(at66.persons[0]).toMatchObject({
      ahvIvEo: 4410,
      alv: 0,
      pension: 0,
      pensionSource: 'none',
      noPensionReason: 'referenceAge',
      pillar3aMax: 19118
    });
    expect(s3a(at66)).toBe(19118);

    // continued insurance (BVG Art. 33b): the entered contribution, the small maximum
    const continued = await ledgerOf([{ age: 66, pension: 5000, pillar3a: 25000 }]);
    expect(continued.persons[0]).toMatchObject({ pension: 5000, pensionSource: 'input' });
    expect(continued.persons[0].noPensionReason).toBeUndefined();
    expect(continued.persons[0].pillar3aMax).toBe(7258);
    expect(s3a(continued)).toBe(7258);

    // still insured without employee contributions: CHF 0 keeps the pension fund
    const zero = await ledgerOf([{ age: 66, pension: 0, pillar3a: 25000 }]);
    expect(zero.persons[0]).toMatchObject({
      pension: 0,
      pensionSource: 'input',
      pillar3aMax: 7258
    });
    expect(s3a(zero)).toBe(7258);

    // chosen "none": no assumption to explain
    const none = await ledgerOf([{ age: 66, pension: 'none' }]);
    expect(none.persons[0].noPensionReason).toBeUndefined();

    // pillar 3a up to the year of the 70th birthday, not after
    expect((await ledgerOf([{ age: 70 }])).persons[0].pillar3aMax).toBe(19118);
    expect((await ledgerOf([{ age: 71 }])).persons[0].pillar3aMax).toBe(0);

    // below the entry threshold: no pension fund by law
    const low = await calculateTaxMapLedger({ year: 2026, income: 20000, bfs: 261 });
    expect(low.persons[0]).toMatchObject({ pensionSource: 'none', noPensionReason: 'threshold' });
  });

  test('pillar 3a: the same maxima in every canton as in the federal table', async () => {
    for (const year of [2026]) {
      await loadTaxDeductionTables(0, year);
      const federal = getTaxDecutionTable(0, year, 'EINKOMMENSSTEUER').itemsById;
      for (const id of ['S3aMax_mitVorsorge_EK', 'S3aMax_ohneVorsorge_EK']) {
        const expected = federal.get(id)!;
        expect(expected.maximum).toBeGreaterThan(0);
        for (let canton = 1; canton <= 26; canton++) {
          await loadTaxDeductionTables(canton, year);
          const item = getTaxDecutionTable(canton, year, 'EINKOMMENSSTEUER').itemsById.get(id);
          expect([canton, id, item?.maximum, item?.percent]).toEqual([
            canton,
            id,
            expected.maximum,
            expected.percent
          ]);
        }
      }
    }
  });

  test.each<[string, unknown, Record<string, unknown>?]>([
    ['more as an array', []],
    ['more as a string', 'wealth=1'],
    ['unknown field', { fortune: 1 }],
    ['wealth as a string', { wealth: '1000' }],
    ['negative wealth', { wealth: -1 }],
    ['wealth above the range', { wealth: 2e9 }],
    ['wealth NaN', { wealth: NaN }],
    ['persons as an object', { persons: {} }],
    ['two persons for a single person', { persons: [{}, {}] }],
    ['three persons', { persons: [{}, {}, {}] }, { relationship: 'm' }],
    ['a person as a number', { persons: [40] }],
    ['unknown field of a person', { persons: [{ salary: 1 }] }],
    ['a salary of person 1', { persons: [{ income: 50000 }] }],
    ['a negative salary of person 2', { persons: [{}, { income: -1 }] }, { relationship: 'm' }],
    ['age below 18', { persons: [{ age: 17 }] }],
    ['age above 100', { persons: [{ age: 101 }] }],
    ['fractional age', { persons: [{ age: 40.5 }] }],
    ['age as a string', { persons: [{ age: '40' }] }],
    ['unknown confession', { persons: [{ confession: 'jedi' }] }],
    ['confession as a number', { persons: [{ confession: 1 }] }],
    ['pension as a word', { persons: [{ pension: 'yes' }] }],
    ['negative pension', { persons: [{ pension: -5 }] }],
    ['pillar 3a above the range', { persons: [{ pillar3a: 40001 }] }],
    ['meals above the federal amount', { persons: [{ meals: 3201 }] }],
    ['travel as a boolean', { persons: [{ travel: true }] }],
    ['kids without children', { kids: [{}] }],
    ['fewer kids than children', { kids: [{}] }, { children: 2 }],
    ['kids as an object', { kids: {} }, { children: 1 }],
    ['age of a child above 25', { kids: [{ age: 26 }] }, { children: 1 }],
    ['education as a string', { kids: [{ education: 'yes' }] }, { children: 1 }],
    ['childcare as a string', { kids: [{ care: '100' }] }, { children: 1 }],
    ['unknown field of a child', { kids: [{ name: 'x' }] }, { children: 1 }],
    ['premiums of children without children', { premiumsKids: 1200 }],
    ['premiums above the range', { premiums: 100001 }],
    ['rent as an array', { rent: [1] }],
    ['other deductions infinite', { other: Infinity }]
  ])('rejects invalid advanced input: %s', async (_, more, household = {}) => {
    const body = { year: 2026, bfs: 261, ...household, more };
    await expect(calculateTaxMap(body)).rejects.toThrow(TaxInputError);
    await expect(calculateTaxMapLedger(body)).rejects.toThrow(TaxInputError);
    await expect(calculateTaxMapDetail(body)).rejects.toThrow(TaxInputError);
  });

  test('number of adjusted fields: only what differs from the simple case', () => {
    expect(countAdjusted(undefined)).toBe(0);
    expect(countAdjusted({})).toBe(0);
    expect(isEmptyMore({ persons: [{ age: 40, confession: 'other', pillar3a: 0 }] })).toBe(true);
    expect(countAdjusted({ kids: [{ age: 10, education: false, care: 0 }] })).toBe(0);
    expect(countAdjusted({ kids: [{ age: 20 }, { age: 12, education: true }] })).toBe(3);
    expect(countAdjusted({ persons: [{ pension: 'none' }], premiums: 4560 })).toBe(2);
  });

  describe('calculation table', () => {
    let single: TaxMapLedgerResult;
    const row = (ledger: TaxMapLedgerResult, id: string) =>
      ledger.rows.find((entry) => entry.id === id);

    beforeAll(async () => {
      // Opfikon, Zug, Bern, Lausanne
      single = await calculateTaxMapLedger({
        year: 2026,
        bfs: [66, 1711, 351, 5586],
        income: 100000
      });
    });

    test('totals, taxes by level and the marginal rate are the values of the map', async () => {
      const map = await calculateTaxMap({ year: 2026, income: 100000 });
      const detail = await calculateTaxMapDetail({
        year: 2026,
        bfs: [66, 1711, 351, 5586],
        income: 100000
      });
      const columns = [66, 1711, 351, 5586];
      expect(single.columns.map((column) => column.bfs)).toEqual(columns);
      expect(single.columns.map((column) => column.canton)).toEqual(['ZH', 'ZG', 'BE', 'VD']);
      expect(single.columns.map((column) => column.total)).toEqual(
        columns.map((bfs) => at(map.total, bfs))
      );
      expect(row(single, 'total')!.values).toEqual(columns.map((bfs) => at(map.total, bfs)));
      expect(row(single, 'taxCanton')!.values).toEqual(columns.map((bfs) => at(map.canton, bfs)));
      expect(row(single, 'taxCity')!.values).toEqual(columns.map((bfs) => at(map.city, bfs)));
      expect(row(single, 'taxPersonal')!.values).toEqual(
        columns.map((bfs) => at(map.personal, bfs))
      );
      expect(single.bund).toBe(map.bund);
      expect(row(single, 'taxBund')).toMatchObject({ bund: map.bund, source: 'law' });
      expect(row(single, 'marginalRate')!.values).toEqual(detail.series.map((s) => s.marginal));
      expect(row(single, 'effectiveRate')!.values[0]).toBe(
        Math.round(at(map.total, 66) / 10) / 100
      );
      expect(single.adjusted).toBe(0);
    });

    test('the table adds up: net salary less the deductions is the taxable income', () => {
      const deductions = single.rows.filter(
        (entry) => entry.section === 'income' && entry.kind === 'deduction'
      );
      const net = row(single, 'net')!;
      const taxable = row(single, 'taxableIncome')!;
      const taxableBund = row(single, 'taxableIncomeBund')!;
      expect(net.bund).toBe(single.persons[0].net);
      // the confederation has its own deductions: its taxable income is the same everywhere
      expect(taxableBund.bund).toBe(net.bund! - deductions.reduce((sum, d) => sum + d.bund!, 0));
      expect(taxableBund.values).toEqual(single.columns.map(() => taxableBund.bund));
      expect(taxable.bund).toBeNull();
      single.columns.forEach((_, i) => {
        expect(taxable.values[i]).toBe(
          net.values[i] - deductions.reduce((sum, d) => sum + d.values[i], 0)
        );
      });
      // and the taxes by level are the total
      const taxes = single.rows.filter((entry) => entry.kind === 'tax');
      single.columns.forEach((column, i) => {
        expect(taxes.reduce((sum, tax) => sum + tax.values[i], 0)).toBe(column.total);
      });
    });

    /**
     * The calculation the table shows per level and municipality: base × multiplier (+ the
     * correction of a cantonal rule) + the wealth tax of the level. Undefined: no formula shown.
     */
    const shown = (ledger: TaxMapLedgerResult, level: 'Canton' | 'City' | 'Church', i: number) => {
      const value = (id: string) => row(ledger, id)?.values[i];
      // a couple of two confessions: the half of each person × the multiplier of its church
      if (level === 'Church' && row(ledger, 'rateChurch1')) {
        const terms = [1, 2].map((n) => ({
          base: value(`baseChurch${n}`)!,
          rate: value(`rateChurch${n}`)!
        }));
        if (terms.every((term) => term.rate === 0)) return undefined;
        const adjust = value('adjustChurch') ?? 0;
        return {
          base: terms[0].base,
          rate: terms[0].rate,
          adjust,
          result:
            terms.reduce((acc, term) => acc + (term.base * term.rate) / 100, 0) +
            adjust +
            (value('wealthChurch') ?? 0),
          tax: value('taxChurch')!
        };
      }
      const rate = value(`rate${level}`) ?? 0;
      if (rate === 0) return undefined;
      const base =
        level === 'Canton'
          ? value('simpleTax')!
          : level === 'City'
            ? (value('simpleTaxCity') ?? value('simpleTax')!)
            : (value('baseChurch') ?? value('simpleTax')!);
      const adjust = value(`adjust${level}`) ?? 0;
      return {
        base,
        rate,
        adjust,
        result: (base * rate) / 100 + adjust + (value(`wealth${level}`) ?? 0),
        tax: value(`tax${level}`)!
      };
    };

    test('taxes by level: taxable income, simple tax times multiplier is the tax', async () => {
      // Opfikon, Zug, Bern, Lausanne; reformed: the church has a multiplier too
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [66, 1711, 351, 5586],
        income: 100000,
        more: { persons: [{ confession: 'protestant' }], wealth: 400000 }
      });
      const ids = ledger.rows.filter((entry) => entry.section === 'taxes').map((entry) => entry.id);
      expect(ids.slice(0, ids.indexOf('taxChurch') + 1)).toEqual([
        'groupBund',
        'taxableIncomeBund',
        'taxBund',
        'groupCanton',
        'taxableIncome',
        'simpleTax',
        'rateCanton',
        'wealthCanton',
        'taxCanton',
        'rateCity',
        'wealthCity',
        'taxCity',
        'rateChurch',
        'wealthChurch',
        'taxChurch'
      ]);
      expect(row(ledger, 'rateCanton')).toMatchObject({ kind: 'factor', op: '×', source: 'law' });
      expect(row(ledger, 'wealthCanton')).toMatchObject({ kind: 'tax', op: '+' });
      expect(row(ledger, 'taxCanton')).toMatchObject({ kind: 'tax', op: '=' });
      // the confederation has its own tariff and no multiplier
      expect(row(ledger, 'taxBund')!.note).toMatch(/^Eigener Tarif des Bundes, ohne Steuerfuss/);
      for (const level of ['Canton', 'City', 'Church'] as const) {
        ledger.columns.forEach((_, i) => {
          const formula = shown(ledger, level, i);
          // no church tax in the Vaud: no multiplier, no tax
          if (!formula)
            return expect([level, i, row(ledger, 'taxChurch')!.values[i]]).toEqual([
              'Church',
              3,
              0
            ]);
          expect(formula.adjust).toBe(0);
          expect(Math.abs(formula.result - formula.tax)).toBeLessThanOrEqual(0.55);
        });
      }
      // the wealth tax: the calculation of every municipality is in the note, with the wealth
      // multiplier (Vaud: 155 % on the wealth, 147,25 % on the income)
      const wealthNote = row(ledger, 'wealthCanton')!.note!;
      const products = [...wealthNote.matchAll(/([\d’]+\.\d\d) × ([\d,]+) % = ([\d’]+)/g)];
      expect(products).toHaveLength(4);
      const number = (text: string) => Number(text.replace(/’/g, '').replace(',', '.'));
      products.forEach((match, i) => {
        expect(
          Math.abs((number(match[1]) * number(match[2])) / 100 - number(match[3]))
        ).toBeLessThanOrEqual(0.55);
        expect(number(match[3])).toBe(row(ledger, 'wealthCanton')!.values[i]);
      });
      expect(number(products[3][2])).toBe(155);
      expect(row(ledger, 'rateCanton')!.values[3]).toBe(147.25);
      expect(row(ledger, 'rateCanton')!.note).toContain('VD: veröffentlicht 155 %');
      // the published multipliers of the list of municipalities are the ones of the table
      const locations = await getTaxMapLocations(2026);
      const opfikon = locations.bfs.indexOf(66);
      expect(locations.rateCanton[opfikon]).toBe(row(ledger, 'rateCanton')!.values[0]);
      expect(locations.rateCity[opfikon]).toBe(row(ledger, 'rateCity')!.values[0]);
      expect(locations.rateCity[locations.bfs.indexOf(2701)]).toBe(0);
    });

    test('all 26 cantons: wherever a formula is shown, base × multiplier is the amount', async () => {
      const list = await getTaxLocations(2026);
      const byName = (name: string) => list.find((location) => location.BfsName === name)!.BfsID;
      const cantons = new Map<number, number>();
      for (const location of list) {
        if (!cantons.has(location.CantonID)) cantons.set(location.CantonID, location.BfsID);
      }
      expect(cantons.size).toBe(26);
      // one municipality per canton, plus the ones with rules of their own
      const bfs = [
        ...new Set([
          ...cantons.values(),
          ...['Brig-Glis', 'Altdorf (UR)', 'Basel', 'Riehen', 'Genève', 'Lausanne', 'Luzern'].map(
            byName
          )
        ])
      ];
      const households: Record<string, unknown>[] = [
        { income: 100000, more: { persons: [{ confession: 'protestant' }] } },
        { income: 100000, more: { persons: [{ confession: 'roman' }], wealth: 800000 } },
        {
          income: 70000,
          relationship: 'm',
          children: 2,
          more: { persons: [{ confession: 'protestant' }, { confession: 'roman' }], wealth: 300000 }
        },
        {
          income: 600000,
          relationship: 'm',
          more: {
            persons: [{ confession: 'protestant' }, { confession: 'protestant', income: 200000 }],
            wealth: 5000000
          }
        },
        { income: 20000, relationship: 'm', children: 3 }
      ];
      const corrected = new Set<string>();
      let formulas = 0;
      for (const household of households) {
        for (let start = 0; start < bfs.length; start += 4) {
          const ledger = await calculateTaxMapLedger({
            year: 2026,
            bfs: bfs.slice(start, start + 4),
            ...household
          });
          ledger.columns.forEach((column, i) => {
            for (const level of ['Canton', 'City', 'Church'] as const) {
              const formula = shown(ledger, level, i);
              const where = `${column.canton} ${column.bfs} ${level} ${JSON.stringify(household)}`;
              if (!formula) {
                // no formula: only where the level levies no tax
                expect(level, where).not.toBe('Canton');
                expect(row(ledger, `tax${level}`)!.values[i], where).toBe(0);
                continue;
              }
              formulas++;
              // the city of Basel: two halves, each rounded to the franc
              const tolerance = column.bfs === 2701 && level === 'Canton' ? 1.05 : 0.55;
              expect(Math.abs(formula.result - formula.tax), where).toBeLessThanOrEqual(tolerance);
              if (formula.adjust !== 0) corrected.add(column.canton);
            }
          });
          // the wealth taxes: every calculation written into a note (one product, or the two of
          // a couple of two confessions) is the amount of its row in that municipality
          for (const id of ['wealthCanton', 'wealthCity', 'wealthChurch']) {
            const number = (text: string) => Number(text.replace(/’/g, '').replace(',', '.'));
            const entry = row(ledger, id);
            for (const part of (entry?.note ?? '').split(' · ')) {
              const written = part.match(/((?:[\d’]+\.\d\d × [\d,]+ %(?: \+ )?)+) = ([\d’]+)$/);
              if (!written) continue;
              formulas++;
              const sum = [...written[1].matchAll(/([\d’]+\.\d\d) × ([\d,]+) %/g)].reduce(
                (acc, term) => acc + (number(term[1]) * number(term[2])) / 100,
                0
              );
              expect(Math.abs(sum - number(written[2])), `${id} ${part}`).toBeLessThanOrEqual(1.05);
              expect(entry!.values, `${id} ${part}`).toContain(number(written[2]));
            }
          }
        }
      }
      expect(formulas).toBeGreaterThan(400);
      // a correction between multiplier and tax only where the canton has such a rule:
      // family rebate and deduction per child (VS, NE), maximum burden (LU, VD)
      expect([...corrected].filter((canton) => !['VS', 'NE', 'LU', 'VD'].includes(canton))).toEqual(
        []
      );
      expect(corrected.has('VS')).toBe(true);
      expect(corrected.has('NE')).toBe(true);
    });

    test('Brig-Glis (VS): the municipality has its own tariff, families a rebate', async () => {
      const single = await calculateTaxMapLedger({ year: 2026, bfs: [6002, 261], income: 100000 });
      const own = row(single, 'simpleTaxCity')!;
      expect(own).toMatchObject({ kind: 'basis', label: 'Einfache Steuer Gemeinde' });
      expect(own.note).toContain('VS');
      // another simple tax than the canton in Brig-Glis, the same one in Zürich
      expect(own.values[0]).not.toBe(row(single, 'simpleTax')!.values[0]);
      expect(own.values[1]).toBe(row(single, 'simpleTax')!.values[1]);
      const city = shown(single, 'City', 0)!;
      expect(city.base).toBe(own.values[0]);
      expect(Math.round((city.base * city.rate) / 100)).toBe(row(single, 'taxCity')!.values[0]);
      expect(row(single, 'adjustCanton')).toBeUndefined();

      const family = await calculateTaxMapLedger({
        year: 2026,
        bfs: [6002, 261],
        income: 100000,
        relationship: 'm',
        children: 2
      });
      const adjust = row(family, 'adjustCanton')!;
      expect(adjust).toMatchObject({ kind: 'adjust', op: '−', label: 'Abzug für Familien' });
      expect(adjust.note).toMatch(/VS: 35 % Familienrabatt .*, 300 Franken Abzug je Kind\./);
      expect(adjust.values[0]).toBeLessThan(0);
      expect(adjust.values[1]).toBe(0);
      expect(row(family, 'adjustCity')!.values[0]).toBeLessThan(0);
      for (const level of ['Canton', 'City'] as const) {
        const formula = shown(family, level, 0)!;
        expect(Math.abs(formula.result - formula.tax)).toBeLessThanOrEqual(0.55);
      }
    });

    test('church: Uri taxes the income, the Jura the cantonal tax, Baselland by confession', async () => {
      const list = await getTaxLocations(2026);
      const byName = (name: string) => list.find((location) => location.BfsName === name)!.BfsID;
      const jura = list.find((location) => location.Canton === 'JU')!.BfsID;
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [byName('Altdorf (UR)'), jura, 261],
        income: 100000,
        more: { persons: [{ confession: 'protestant' }] }
      });
      const base = row(ledger, 'baseChurch')!;
      expect(base).toMatchObject({ kind: 'basis', label: 'Grundlage Kirchensteuer' });
      expect(base.note).toContain('UR: 1 % des steuerbaren Einkommens.');
      expect(base.note).toContain('JU: die Kantonssteuer.');
      expect(base.note).toContain('ZH: die einfache Steuer.');
      // Uri: 1 % of the taxable income (rounded down to 100), not the simple tax
      const taxable = row(ledger, 'taxableIncome')!.values[0];
      expect(base.values[0]).toBe(Math.floor(taxable / 100));
      expect(base.values[1]).toBe(row(ledger, 'taxCanton')!.values[1]);
      expect(base.values[2]).toBe(row(ledger, 'simpleTax')!.values[2]);
      ledger.columns.forEach((_, i) => {
        const formula = shown(ledger, 'Church', i)!;
        expect(Math.abs(formula.result - formula.tax)).toBeLessThanOrEqual(0.55);
      });
    });

    test('church of a couple of two confessions: base and multiplier of each person', async () => {
      const list = await getTaxLocations(2026);
      const byName = (name: string) => list.find((location) => location.BfsName === name)!.BfsID;
      const jura = list.find((location) => location.Canton === 'JU')!.BfsID;
      const persons = [{ confession: 'protestant' }, { confession: 'roman' }] as const;
      // Liestal alone: reformed on the taxable income, roman catholic on the simple tax. The
      // calculation of both is there without another column that has a church multiplier
      const liestal = await calculateTaxMapLedger({
        year: 2026,
        bfs: [byName('Liestal')],
        income: 100000,
        relationship: 'm',
        more: { persons: [...persons] }
      });
      const ids = liestal.rows.map((entry) => entry.id);
      expect(ids.slice(ids.indexOf('taxCity') + 1, ids.indexOf('taxChurch') + 1)).toEqual([
        'baseChurch1',
        'rateChurch1',
        'baseChurch2',
        'rateChurch2',
        'taxChurch'
      ]);
      expect(row(liestal, 'rateChurch')).toBeUndefined();
      expect(row(liestal, 'baseChurch1')).toMatchObject({
        kind: 'basis',
        op: undefined,
        label: 'Grundlage Kirche Person 1'
      });
      expect(row(liestal, 'baseChurch2')).toMatchObject({ kind: 'basis', op: '+' });
      expect(row(liestal, 'rateChurch2')).toMatchObject({ kind: 'factor', op: '×' });
      expect(row(liestal, 'taxChurch')!.op).toBe('=');
      // each person on its half: of the taxable income (reformed), of the simple tax (catholic)
      expect(row(liestal, 'baseChurch1')!.values[0]).toBe(
        row(liestal, 'taxableIncome')!.values[0] / 2
      );
      expect(row(liestal, 'baseChurch2')!.values[0]).toBeCloseTo(
        row(liestal, 'simpleTax')!.values[0] / 2,
        1
      );
      expect(row(liestal, 'baseChurch1')!.note).toContain(
        'Person 1 (evangelisch-reformiert) zahlt die Kirchensteuer ihrer Konfession auf ihrer Hälfte. BL: die Hälfte des steuerbaren Einkommens.'
      );
      expect(row(liestal, 'baseChurch2')!.note).toContain('BL: die Hälfte der einfachen Steuer.');
      const formula = shown(liestal, 'Church', 0)!;
      expect(formula.adjust).toBe(0);
      expect(Math.abs(formula.result - formula.tax)).toBeLessThanOrEqual(0.55);
      expect(formula.tax).toBeGreaterThan(0);

      // with wealth and next to other cantons: the sum of both persons is the tax everywhere, and
      // the wealth tax of the church names what each church multiplies
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [byName('Liestal'), 261, byName('Altdorf (UR)'), jura],
        income: 120000,
        relationship: 'm',
        children: 2,
        more: { persons: [...persons], wealth: 900000 }
      });
      ledger.columns.forEach((_, i) => {
        const both = shown(ledger, 'Church', i)!;
        expect(Math.abs(both.result - both.tax)).toBeLessThanOrEqual(0.55);
      });
      // the multipliers are the ones of the churches (a single person of that confession)
      for (const [n, confession] of [
        [1, 'protestant'],
        [2, 'roman']
      ] as const) {
        const alone = await calculateTaxMapLedger({
          year: 2026,
          bfs: [byName('Liestal'), 261, byName('Altdorf (UR)'), jura],
          income: 120000,
          more: { persons: [{ confession }] }
        });
        expect(row(ledger, `rateChurch${n}`)!.values).toEqual(row(alone, 'rateChurch')!.values);
      }
      const note = row(ledger, 'wealthChurch')!.note!;
      expect(note).toContain('Jede Person auf der Hälfte ihrer Grundlage');
      expect(note).toContain(
        'BL: Person 1 10 % des steuerbaren Vermögens nach Abzug von 7’500 Franken je Kind, Person 2 einfache Steuer auf dem Vermögen.'
      );
      expect(note).not.toContain('Einfache Steuer auf dem steuerbaren Vermögen mal Steuerfuss');
      // every municipality: the two products of the note add up to the wealth tax of the church
      const number = (text: string) => Number(text.replace(/’/g, '').replace(',', '.'));
      const sums = [
        ...note.matchAll(/([\d’]+\.\d\d) × ([\d,]+) % \+ ([\d’]+\.\d\d) × ([\d,]+) % = ([\d’]+)/g)
      ];
      expect(sums).toHaveLength(4);
      sums.forEach((match, i) => {
        const sum =
          (number(match[1]) * number(match[2])) / 100 + (number(match[3]) * number(match[4])) / 100;
        expect(Math.abs(sum - number(match[5]))).toBeLessThanOrEqual(0.55);
        expect(number(match[5])).toBe(row(ledger, 'wealthChurch')!.values[i]);
      });
    });

    test('wealth tax of the church: the note names the actual basis (UR, JU, BL)', async () => {
      const list = await getTaxLocations(2026);
      const byName = (name: string) => list.find((location) => location.BfsName === name)!.BfsID;
      const jura = list.find((location) => location.Canton === 'JU')!.BfsID;
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [byName('Altdorf (UR)'), jura, byName('Liestal'), 261],
        income: 100000,
        more: { persons: [{ confession: 'protestant' }], wealth: 800000 }
      });
      const note = row(ledger, 'wealthChurch')!.note!;
      expect(note).toContain('Grundlage mal Steuerfuss der Kirche.');
      expect(note).toContain('UR: 0,3 ‰ des steuerbaren Vermögens.');
      expect(note).toContain('JU: Vermögenssteuer des Kantons.');
      expect(note).toContain('BL: 10 % des steuerbaren Vermögens.');
      expect(note).toContain('ZH: einfache Steuer auf dem Vermögen.');
      // not a "simple tax" for every canton
      expect(note).not.toContain('Einfache Steuer auf dem steuerbaren Vermögen mal Steuerfuss');
      const number = (text: string) => Number(text.replace(/’/g, '').replace(',', '.'));
      const products = [...note.matchAll(/([\d’]+\.\d\d) × ([\d,]+) % = ([\d’]+)/g)];
      expect(products).toHaveLength(4);
      const taxableWealth = row(ledger, 'taxableWealth')!.values;
      // Uri: 0.3 per mille of the taxable wealth; the Jura: the cantonal wealth tax
      expect(number(products[0][1])).toBeCloseTo(
        Math.floor(taxableWealth[0] / 1000) * 1000 * 0.0003,
        2
      );
      expect(number(products[1][1])).toBe(row(ledger, 'wealthCanton')!.values[1]);
      expect(number(products[2][1])).toBeCloseTo(taxableWealth[2] * 0.1, 2);
      products.forEach((match, i) => {
        expect(
          Math.abs((number(match[1]) * number(match[2])) / 100 - number(match[3]))
        ).toBeLessThanOrEqual(0.55);
        expect(number(match[3])).toBe(row(ledger, 'wealthChurch')!.values[i]);
      });
      // canton and municipality do multiply a simple tax
      expect(row(ledger, 'wealthCanton')!.note).toContain(
        'Einfache Steuer auf dem steuerbaren Vermögen mal Steuerfuss.'
      );
      // the income: the Jura taxes the cantonal tax on the income, not the one with the wealth
      expect(row(ledger, 'baseChurch')!.note).toContain('JU: die Kantonssteuer auf dem Einkommen.');
      expect(row(ledger, 'baseChurch')!.values[1]).toBeLessThan(
        row(ledger, 'taxCanton')!.values[1]
      );
    });

    test('Basel: canton and city in one multiplier; Geneva: the wealth tax has a supplement', async () => {
      const list = await getTaxLocations(2026);
      const geneva = list.find((location) => location.BfsName === 'Genève')!.BfsID;
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [2701, geneva],
        income: 150000,
        more: { wealth: 3000000 }
      });
      expect(row(ledger, 'rateCanton')!.values[0]).toBe(100);
      expect(row(ledger, 'rateCity')!.values[0]).toBe(0);
      expect(row(ledger, 'rateCanton')!.note).toContain('GE: veröffentlicht 147,5 %');
      // Geneva: not simple tax × multiplier, so no product is written
      const note = row(ledger, 'wealthCanton')!.note!;
      expect(note).toMatch(
        /Genève: [\d’]+, mit Regel des Kantons \(Zusatzsteuer auf hohen Vermögen\)/
      );
      expect(note).toMatch(/Basel: [\d’]+\.\d\d × 100 % = /);
    });

    test('without a confession there is no church multiplier; none entered is an input', async () => {
      expect(row(single, 'rateChurch')).toBeUndefined();
      expect(row(single, 'taxChurch')).toMatchObject({ source: 'estimate', op: undefined });
      const entered = await calculateTaxMapLedger({
        year: 2026,
        bfs: [66],
        income: 100000,
        more: { persons: [{ confession: 'other' }] }
      });
      expect(row(entered, 'taxChurch')).toMatchObject({ source: 'input' });
      expect(entered.adjusted).toBe(0);
    });

    test('gross to net with the estimated pension fund', () => {
      expect(single.persons).toEqual([
        {
          person: 1,
          age: 40,
          gross: 100000,
          ahvIvEo: 5300,
          alv: 1100,
          nbu: 400,
          pension: 3538,
          net: 89662,
          pensionSource: 'estimate',
          pillar3aMax: 7258
        }
      ]);
    });

    test('Zug: single-person deduction of 12’000 and the rent deduction (rent estimated)', () => {
      // columns: Opfikon (ZH), Zug, Bern, Lausanne (VD)
      expect(row(single, 'SozLedig_EK')).toMatchObject({
        label: 'Abzug für Alleinstehende',
        source: 'law',
        bund: 0
      });
      expect(row(single, 'SozLedig_EK')!.values[1]).toBe(12000);
      const rent = row(single, 'AbzMiete_EK')!;
      expect(rent).toMatchObject({
        label: 'Mietzinsabzug',
        source: 'estimate',
        edit: 'miete',
        bund: 0
      });
      expect(rent.values[0]).toBe(0);
      expect(rent.values[1]).toBeGreaterThan(0);
      expect(rent.values[2]).toBe(0);
      expect(rent.note).toContain('Annahme');
    });

    test('Zug: an entered rent is marked as entered', async () => {
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [1711, 66],
        income: 100000,
        more: { rent: 24000 }
      });
      const rent = row(ledger, 'AbzMiete_EK')!;
      expect(rent.source).toBe('input');
      // 30 % of the rent
      expect(rent.values).toEqual([7200, 0]);
      expect(ledger.adjusted).toBe(1);
    });

    test('Bern: Eigener Haushalt of 2’400', () => {
      const own = row(single, 'SozAlleinEigenemHaushalt_EK')!;
      expect(own).toMatchObject({ label: 'Eigener Haushalt', source: 'law', bund: 0 });
      expect(own.values).toEqual([0, 0, 2400, 0]);
      expect(own.note).toBe('Gibt es nur in BE');
    });

    test('origin of the values: flat rate, estimate, input, law', async () => {
      expect(row(single, 'HauptErw_EK')).toMatchObject({ source: 'flat', edit: 'beruf' });
      expect(row(single, 'KKSpar_EK')).toMatchObject({ source: 'estimate', edit: 'kk' });
      expect(row(single, 'taxChurch')).toMatchObject({
        source: 'estimate',
        note: 'Konfessionslos: keine Kirchensteuer'
      });
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [66, 1711],
        income: 180000,
        relationship: 'm',
        children: 2,
        more: couple
      });
      expect(row(ledger, 'HauptErw_EK')).toMatchObject({ source: 'input' });
      expect(row(ledger, 'KKSpar_EK')).toMatchObject({ source: 'input' });
      expect(row(ledger, 'S3a_EK')).toMatchObject({ source: 'input', edit: 's3a', bund: 5000 });
      expect(row(ledger, 'Fahrkosten_EK')).toMatchObject({ source: 'input', bund: 3300 });
      expect(row(ledger, 'Fahrkosten_EK')!.values[0]).toBe(4200);
      expect(row(ledger, 'Custom_Meal_EK')).toMatchObject({ source: 'input', bund: 3200 });
      expect(row(ledger, 'FremdBetr_EK')).toMatchObject({ source: 'input', bund: 12000 });
      expect(row(ledger, 'Custom_OtherDeductions_General_EK')).toMatchObject({
        label: 'Übrige Abzüge',
        source: 'input',
        bund: 2000,
        values: [2000, 2000]
      });
      expect(row(ledger, 'ZweitVerdiener_EK')).toMatchObject({ source: 'law' });
      expect(row(ledger, 'SozKind_EK')).toMatchObject({ source: 'law', edit: 'kinder' });
      expect(row(ledger, 'taxChurch')).toMatchObject({ source: 'input' });
      expect(row(ledger, 'taxChurch')!.values.every((value) => value > 0)).toBe(true);
      expect(ledger.persons.map((person) => person.pensionSource)).toEqual(['estimate', 'input']);
      // wealth: allowances and the taxable wealth per canton
      expect(row(ledger, 'wealth')).toMatchObject({
        source: 'input',
        bund: null,
        values: [500000, 500000]
      });
      const taxable = row(ledger, 'taxableWealth')!.values;
      expect(row(ledger, 'wealthAllowance')!.values).toEqual(
        taxable.map((value) => 500000 - value)
      );
      // the totals are still the values of the map
      const map = await calculateTaxMap({
        year: 2026,
        income: 180000,
        relationship: 'm',
        children: 2,
        more: couple
      });
      expect(ledger.columns.map((column) => column.total)).toEqual([
        at(map.total, 66),
        at(map.total, 1711)
      ]);
      expect(ledger.adjusted).toBe(map.adjusted);
    });

    test('no wealth: no wealth rows; Basel: the cantonal tax in one row', async () => {
      expect(single.rows.some((entry) => entry.section === 'wealth')).toBe(false);
      const ledger = await calculateTaxMapLedger({ year: 2026, bfs: [2701, 2702], income: 100000 });
      const map = await calculateTaxMap({ year: 2026, income: 100000 });
      expect(row(ledger, 'taxCity')!.values[0]).toBe(0);
      expect(row(ledger, 'taxCanton')!.values[0]).toBe(at(map.canton, 2701) + at(map.city, 2701));
      expect(ledger.columns[0].total).toBe(at(map.total, 2701));
    });

    test('an adult child who is not in education is no child: no parent tariff, no credit', async () => {
      const zurich = (more?: TaxMapMoreInput, children = 1, relationship = 's') =>
        calculateTaxMapLedger({
          year: 2026,
          bfs: [261],
          income: 100000,
          relationship,
          children,
          more
        });
      const none = await zurich(undefined, 0);
      const working = await zurich({ kids: [{ age: 24, education: false }] });
      const student = await zurich({ kids: [{ age: 24 }] });
      // [FED-DEPENDENT-CHILD] the federal tax of a single person without children, not the parent
      // tariff less 263 per child
      expect(none.bund).toBe(1701);
      expect(working.bund).toBe(1701);
      expect(student.bund).toBeLessThan(1000);
      expect(working.columns[0].total).toBe(none.columns[0].total);
      expect(row(working, 'taxableIncome')).toEqual(row(none, 'taxableIncome'));
      expect(row(working, 'SozKind_EK')).toBeUndefined();
      expect(row(student, 'SozKind_EK')!.note).toBe('1 Kind, 24 Jahre');
      expect(row(working, 'taxBund')!.note).toMatch(/volljähriges Kind ohne Ausbildung zählt/);
      expect(row(student, 'taxBund')!.note).toMatch(/Nach Abzug von 263 je Kind/);

      // one of two children: the family is taxed as with one child
      const two = await zurich({ kids: [{ age: 24, education: false }, { age: 9 }] }, 2, 'm');
      const one = await zurich({ kids: [{ age: 9 }] }, 1, 'm');
      expect(two.bund).toBe(one.bund);
      expect(two.columns[0].total).toBe(one.columns[0].total);
      expect(row(two, 'SozKind_EK')!.note).toBe('1 Kind, 9 Jahre');

      // the whole map: also the cantonal tariffs, splitting and child credits (SH, TG, VD, FR)
      const map = (more: TaxMapMoreInput | undefined, children: number) =>
        calculateTaxMap({ year: 2026, income: 100000, children, more });
      const mapNone = await map(undefined, 0);
      const mapWorking = await map({ kids: [{ age: 24, education: false }] }, 1);
      expect(mapWorking.total).toEqual(mapNone.total);
      expect(mapWorking.bund).toBe(mapNone.bund);
      // a minor always counts, also when not in education
      const mapMinor = await map({ kids: [{ age: 17, education: false }] }, 1);
      expect(mapMinor.total).toEqual((await map({ kids: [{ age: 17 }] }, 1)).total);
      expect(mapMinor.bund).toBeLessThan(mapNone.bund);
    });

    test('the marginal rate of the table is the one of the curve and of a fresh calculation', async () => {
      // person 2 earns more than the household income: its salary is capped, and so is the
      // salary the extra 1'000 francs go to
      for (const [income, second] of [
        [100000, 125000],
        [225000, 125000],
        [100000, 40000]
      ]) {
        const request = {
          year: 2026,
          bfs: [261, 1711],
          income,
          relationship: 'm',
          more: { persons: [{}, { income: second }] }
        };
        const ledger = await calculateTaxMapLedger(request);
        const detail = await calculateTaxMapDetail(request);
        const fresh = await calculateTaxMapLedger({ ...request, income: income + 1000 });
        const marginal = row(ledger, 'marginalRate')!.values;
        expect(marginal).toEqual(detail.series.map((series) => series.marginal));
        expect(marginal).toEqual(
          ledger.columns.map(
            (column, i) => Math.round(((fresh.columns[i].total - column.total) / 1000) * 1000) / 10
          )
        );
        expect(marginal.every((rate) => rate > 0 && rate < 60)).toBe(true);
      }
    });

    test('the origin is per municipality: an entered premium is a flat rate of the law elsewhere', async () => {
      // Zürich deducts the entered premiums (below its maximum), other cantons a fixed amount
      const ledger = await calculateTaxMapLedger({
        year: 2026,
        bfs: [261, 4001, 1711],
        income: 100000,
        more: { premiums: 2000 }
      });
      const premiums = row(ledger, 'KKSpar_EK')!;
      expect(premiums.values).toEqual([2000, 3800, 2000]);
      // the row names the origin of the first municipality, the cells say where it differs:
      // Aargau deducts a flat amount whatever the premiums are
      expect(premiums.source).toBe('input');
      expect(premiums.sources).toEqual(['input', 'flat', 'input']);
      expect(premiums.sourceBund).toBeUndefined();
      // rows with one origin everywhere carry no cells
      expect(row(single, 'SozLedig_EK')!.sources).toBeUndefined();
    });

    test.each<[string, unknown]>([
      ['no municipality', undefined],
      ['unknown municipality', 999999],
      ['too many municipalities', [261, 1711, 351, 2701, 5586]],
      ['duplicate', [261, 261]],
      ['empty', []],
      ['a string', '261']
    ])('rejects %s', async (_, bfs) => {
      await expect(calculateTaxMapLedger({ bfs })).rejects.toThrow(TaxInputError);
    });

    test('unknown fields of a request are rejected, not ignored', async () => {
      const typo = { year: 2026, income: 100000, typo: 5 };
      await expect(calculateTaxMap(typo)).rejects.toThrow(TaxInputError);
      await expect(calculateTaxMap(typo)).rejects.toThrow('Unknown field typo');
      await expect(calculateTaxMapLedger({ ...typo, bfs: [261] })).rejects.toThrow(TaxInputError);
      await expect(calculateTaxMapDetail({ ...typo, bfs: [261] })).rejects.toThrow(TaxInputError);
      await expect(calculateTaxMap({ year: 2026, income: 100000, kids: 2 })).rejects.toThrow(
        TaxInputError
      );
    });
  });
});
