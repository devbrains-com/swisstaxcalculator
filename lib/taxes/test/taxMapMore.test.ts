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
      expect(net.bund).toBe(single.persons[0].net);
      expect(taxable.bund).toBe(net.bund! - deductions.reduce((sum, d) => sum + d.bund!, 0));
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
      expect(rent.note).toContain('geschätzt');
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
        note: 'Annahme: konfessionslos'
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
  });
});
