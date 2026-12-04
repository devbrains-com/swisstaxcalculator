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
      { gross: 95000, pension: 3213, pensionSource: 'estimate', pillar3aMax: 7258 },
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
          // estimated legal minimum at 52: (90'720 - 26'460) x 15 % / 2
          pkDeduction: 4819.5,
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
        'taxCanton',
        'rateCity',
        'taxCity',
        'rateChurch',
        'taxChurch'
      ]);
      expect(row(ledger, 'rateCanton')).toMatchObject({ kind: 'factor', op: '×', source: 'law' });
      expect(row(ledger, 'taxCanton')).toMatchObject({ kind: 'tax', op: '=' });
      // the confederation has its own tariff and no multiplier
      expect(row(ledger, 'taxBund')!.note).toMatch(/^Eigener Tarif des Bundes, ohne Steuerfuss/);
      const simple = row(ledger, 'simpleTax')!.values;
      const pairs = [
        ['rateCanton', 'taxCanton'],
        ['rateCity', 'taxCity'],
        ['rateChurch', 'taxChurch']
      ] as const;
      for (const [rateId, taxId] of pairs) {
        const rate = row(ledger, rateId)!;
        const tax = row(ledger, taxId)!;
        ledger.columns.forEach((_, i) => {
          // no church tax in the Vaud: no multiplier, no tax
          if (rateId === 'rateChurch' && !rate.values[i]) return expect(tax.values[i]).toBe(0);
          expect(rate.values[i]).toBeGreaterThan(0);
          const exact = Math.abs((simple[i] * rate.values[i]) / 100 - tax.values[i]) <= 1;
          // where the product is not the tax the cell is marked, never passed off as exact
          expect(rate.inexact?.[i] ?? false).toBe(!exact);
        });
      }
      // Opfikon and Zug: plain multiplication, without a mark
      expect(row(ledger, 'rateCanton')!.inexact?.slice(0, 2) ?? [false, false]).toEqual([
        false,
        false
      ]);
      // the published multipliers of the list of municipalities are the ones of the table
      const locations = await getTaxMapLocations(2026);
      const opfikon = locations.bfs.indexOf(66);
      expect(locations.rateCanton[opfikon]).toBe(row(ledger, 'rateCanton')!.values[0]);
      expect(locations.rateCity[opfikon]).toBe(row(ledger, 'rateCity')!.values[0]);
      expect(locations.rateCity[locations.bfs.indexOf(2701)]).toBe(0);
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
          pension: 3213,
          net: 89987,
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
      expect(none.bund).toBe(1721);
      expect(working.bund).toBe(1721);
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
