import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import {
  calculateTaxMap,
  calculateTaxMapLedger,
  getTaxMapLocations,
  TaxMapLocations
} from '../taxMap';
import { countAdjusted, TaxMapHomeInput } from '../taxMapInput';

/** The own home in "Mehr Angaben" of the tax map: validation, the engine input, the table */
describe('tax map: own home', () => {
  let locations: TaxMapLocations;
  const at = (totals: number[], bfs: number) => totals[locations.bfs.indexOf(bfs)];

  beforeAll(async () => {
    locations = await getTaxMapLocations(2026);
  });

  const home: TaxMapHomeInput = {
    rentalValue: 24000,
    interest: 9000,
    built: 1995,
    value: 700000,
    mortgage: 500000
  };

  test('validation', async () => {
    const reject = (more: unknown) =>
      expect(calculateTaxMap({ year: 2026, income: 120000, more })).rejects.toThrow(TaxInputError);
    await reject({ home: {} });
    await reject({ home: { rentalValue: -1 } });
    await reject({ home: { rentalValue: '24000' } });
    await reject({ home: { rentalValue: 24000, built: 999 } });
    await reject({ home: { rentalValue: 24000, built: 1995.5 } });
    // a building is not newer than the tax year (it would get the flat rate of the newest ones)
    await reject({ home: { rentalValue: 24000, built: 2090 } });
    await reject({ home: { rentalValue: 24000, built: 2027 } });
    await expect(
      calculateTaxMapLedger({
        year: 2026,
        income: 120000,
        bfs: [261],
        more: { home: { rentalValue: 24000, built: 2027 } }
      })
    ).rejects.toThrow('Invalid more.home.built');
    const newest = await calculateTaxMap({
      year: 2026,
      income: 120000,
      more: { home: { rentalValue: 24000, built: 2026 } }
    });
    expect(newest.adjusted).toBe(2);
    await reject({ home: { rentalValue: 24000, roof: 1 } });
    await reject({ home: [] });
    // a tenant's rent and an own home exclude each other
    await reject({ home, rent: 20000 });
    // negative wealth only with an own home, within the limit
    await reject({ wealth: -50000 });
    await reject({ wealth: -2e9, home });
  });

  test('other debts above the other assets: netted with the home', async () => {
    // home 900'000, mortgage 500'000, other net wealth -50'000: net wealth 350'000
    const owner = await calculateTaxMap({
      year: 2026,
      income: 120000,
      more: { wealth: -50000, home: { rentalValue: 24000, value: 900000, mortgage: 500000 } }
    });
    const same = await calculateTaxMap({
      year: 2026,
      income: 120000,
      more: { wealth: 350000, home: { rentalValue: 24000 } }
    });
    expect(owner.total).toEqual(same.total);
    expect(owner.adjusted).toBe(4);

    const ledger = await calculateTaxMapLedger({
      year: 2026,
      income: 120000,
      bfs: [261, 351],
      more: { wealth: -50000, home: { rentalValue: 24000, value: 900000, mortgage: 500000 } }
    });
    const row = (id: string) => ledger.rows.find((r) => r.id === id)!;
    expect(row('wealth')).toMatchObject({
      values: [-50000, -50000],
      note: 'Übrige Schulden über dem übrigen Vermögen'
    });
    expect(row('mortgage').values).toEqual([500000, 500000]);
    // the rows add up to the taxable wealth
    for (let column = 0; column < 2; column++) {
      const shown =
        row('wealth').values[column] +
        row('homeValue').values[column] -
        row('mortgage').values[column] -
        row('wealthAllowance').values[column];
      expect(shown).toBe(row('taxableWealth').values[column]);
    }

    // more debts than the home is worth: the shown parts stop at 0
    const indebted = await calculateTaxMapLedger({
      year: 2026,
      income: 120000,
      bfs: [261],
      more: { wealth: -200000, home: { rentalValue: 24000, value: 100000, mortgage: 50000 } }
    });
    const at0 = (id: string) => indebted.rows.find((r) => r.id === id)!.values[0];
    expect(at0('wealth')).toBe(-100000);
    expect(at0('mortgage')).toBe(0);
    expect(at0('taxableWealth')).toBe(0);
    expect(indebted.rows.find((r) => r.id === 'wealth')!.note).toBe(
      'Übrige Schulden zählen höchstens bis zum Vermögen'
    );
  });

  test('adjusted inputs: the home and every amount entered', () => {
    expect(countAdjusted({ home: { rentalValue: 24000 } })).toBe(1);
    expect(countAdjusted({ home })).toBe(5);
    expect(countAdjusted({ home: { ...home, maintenance: 0, rentalValueBund: 26000 } })).toBe(6);
  });

  test('every municipality equals calculateTaxes with the own home', async () => {
    const more = { wealth: 100000, home: { ...home, maintenance: 8000, rentalValueBund: 25000 } };
    const map = await calculateTaxMap({ year: 2026, income: 150000, relationship: 'm', more });
    expect(map.adjusted).toBe(countAdjusted(more));
    for (const [bfs, cantonId] of [
      [261, 26],
      [351, 4],
      [1711, 25],
      [5586, 23],
      [6621, 8]
    ]) {
      const single = await calculateTaxes({
        calculationType: 'incomeAndWealth',
        relationship: 'm',
        locationId: bfs,
        cantonId,
        year: 2026,
        children: 0,
        fortune: 100000,
        ownHome: {
          rentalValue: 24000,
          rentalValueBund: 25000,
          constructionYear: 1995,
          taxValue: 700000,
          mortgage: 500000
        },
        deductions: { debtInterest: 9000, maintenanceCostsRealEstate: 8000 },
        persons: [
          {
            age: 40,
            confession: 'other',
            incomeType: 'gross',
            income: 150000,
            pensionFund: true,
            // the estimate of the legal minimum at 40
            pkDeduction: map.persons[0].pension
          },
          { age: 40, confession: 'other', incomeType: 'gross', income: 0, pensionFund: false }
        ]
      });
      expect(at(map.total, bfs)).toBe(single.taxesTotalNet);
    }
  });

  test('the own home changes the taxes against a tenant', async () => {
    const tenant = await calculateTaxMap({ year: 2026, income: 120000, more: { rent: 0 } });
    const owner = await calculateTaxMap({
      year: 2026,
      income: 120000,
      more: { home: { rentalValue: 24000, interest: 9000 } }
    });
    // ZH: + 24'000 - 4'800 flat - 9'000 = + 10'200 taxable income: more taxes everywhere here
    expect(at(owner.total, 261)).toBeGreaterThan(at(tenant.total, 261) + 2000);
    expect(owner.bund).toBeGreaterThan(tenant.bund);
  });

  test('the table: rental value, home deductions and wealth rows', async () => {
    const ledger = await calculateTaxMapLedger({
      year: 2026,
      income: 120000,
      // Zürich, Liestal (BL flat 25 %), Lausanne (owner's rent deduction)
      bfs: [261, 2829, 5586],
      more: {
        wealth: 20000,
        home: { rentalValue: 30000, interest: 95000, value: 400000, mortgage: 600000 }
      }
    });
    const row = (id: string) => ledger.rows.find((r) => r.id === id)!;
    expect(ledger.rows.map((r) => r.id).slice(0, 2)).toEqual(['net', 'rentalValue']);
    expect(row('rentalValue')).toMatchObject({
      kind: 'net',
      source: 'input',
      edit: 'eigentum',
      bund: 30000,
      values: [30000, 30000, 30000]
    });
    // capped at the rental value + 50'000
    expect(row('Custom_DeptInterest_EK')).toMatchObject({
      label: 'Schuldzinsen',
      bund: 80000,
      values: [80000, 80000, 80000],
      edit: 'eigentum',
      note: 'Abziehbar bis zum Eigenmietwert plus 50’000: 80’000',
      // the limit cuts the amount everywhere
      tags: ['max.', 'max.', 'max.'],
      tagBund: 'max.'
    });
    // flat rate: federal and ZH 20 %, BL 25 % (building of 15 years assumed), VD 20 %
    expect(row('Custom_MaintenanceCostsRealEstate_EK')).toMatchObject({
      source: 'flat',
      bund: 6000,
      values: [6000, 7500, 6000]
    });
    expect(row('Custom_MaintenanceCostsRealEstate_EK').note).toContain('11–20 Jahre');
    // the flat rate of every column, by canton and age of the building
    expect(row('Custom_MaintenanceCostsRealEstate_EK')).toMatchObject({
      tags: ['20 %', '25 %', '20 %'],
      tagBund: '20 %'
    });
    // wealth: the mortgage counts up to the assets (20'000 + 400'000)
    expect(row('wealth')).toMatchObject({
      label: 'Übriges Reinvermögen',
      values: [20000, 20000, 20000]
    });
    expect(row('homeValue').values).toEqual([400000, 400000, 400000]);
    expect(row('mortgage')).toMatchObject({
      kind: 'deduction',
      values: [420000, 420000, 420000],
      note: 'Schulden zählen höchstens bis zum Vermögen'
    });
    expect(row('taxableWealth').values).toEqual([0, 0, 0]);
    // the rows add up to the taxable income (positive here)
    const income = ledger.rows.filter((r) => r.section === 'income');
    for (let column = 0; column < 3; column++) {
      const net = income.filter((r) => r.kind === 'net').reduce((t, r) => t + r.values[column], 0);
      const deductions = income
        .filter((r) => r.kind === 'deduction')
        .reduce((t, r) => t + r.values[column], 0);
      // the taxable income is rounded (to the franc, ZH down to 100); the rows are in francs
      const rest = net - deductions - row('taxableIncome').values[column];
      expect(rest).toBeGreaterThan(-1);
      expect(rest).toBeLessThan(100);
    }
  });

  test('the table: what makes up the home deductions in every column', async () => {
    const row = async (id: string, more: unknown, bfs = [261, 2939, 6458, 6621]) => {
      const ledger = await calculateTaxMapLedger({ year: 2026, income: 150000, bfs, more });
      return ledger.rows.find((r) => r.id === id)!;
    };
    const maintenance = 'Custom_MaintenanceCostsRealEstate_EK';
    const interest = 'Custom_DeptInterest_EK';

    // Zürich, Schaffhausen, Neuchâtel, Genève; a building of 6 years, actual costs of 15'000:
    // only ZH has a higher flat rate (20 % for all ages), the others and the federal tax take
    // the actual costs
    const mixed = {
      home: {
        rentalValue: 80000,
        rentalValueBund: 70000,
        interest: 20000,
        maintenance: 15000,
        built: 2020
      }
    };
    expect(await row(maintenance, mixed)).toMatchObject({
      source: 'flat',
      bund: 15000,
      values: [16000, 15000, 15000, 15000],
      sources: ['flat', 'input', 'input', 'input'],
      sourceBund: 'input',
      tags: ['20 %', null, null, null]
    });
    expect((await row(maintenance, mixed)).tagBund).toBeUndefined();
    expect((await row(maintenance, mixed)).note).toContain('Baujahr 2020');
    // interest below the limit: no caption, the limit is named in the note
    const within = await row(interest, mixed);
    expect(within.values).toEqual([20000, 20000, 20000, 20000]);
    // (the row still says that it can have captions: the table keeps their line free)
    expect(within.tags).toEqual([null, null, null, null]);
    expect(within.tagBund).toBeUndefined();
    expect(within.note).toBe('Hypothekarzinsen; abziehbar bis zum Eigenmietwert plus 50’000');

    // interest above the limit, which is lower for the federal tax (its own rental value)
    const capped = { home: { rentalValue: 80000, rentalValueBund: 70000, interest: 140000 } };
    expect(await row(interest, capped)).toMatchObject({
      bund: 120000,
      values: [130000, 130000, 130000, 130000],
      tags: ['max.', 'max.', 'max.', 'max.'],
      tagBund: 'max.',
      note: 'Abziehbar bis zum Eigenmietwert plus 50’000: 130’000, beim Bund 120’000'
    });
    // the flat rates without a year of construction (15 years assumed): ZH 20 %, SH and GE 25 %,
    // NE 20 % up to its maximum of 12'000; federal 20 % of 70'000
    expect(await row(maintenance, capped)).toMatchObject({
      bund: 14000,
      values: [16000, 20000, 12000, 20000],
      tags: ['20 %', '25 %', 'max.', '25 %'],
      tagBund: '20 %'
    });

    // Herisau, Chur, Frauenfeld: AR and GR have no flat rate above their yield limit
    const large = await row(
      maintenance,
      { home: { rentalValue: 160000, built: 1990 } },
      [3001, 3901, 4566]
    );
    expect(large).toMatchObject({
      bund: 32000,
      values: [0, 0, 32000],
      tags: [null, null, '20 %'],
      tagBund: '20 %'
    });
    expect(large.note).toContain('AR und GR: keine Pauschale bei diesem Eigenmietwert');

    // an imputed rental value of 0: the flat rate applies everywhere and comes to 0, no canton
    // is said to have none (Zürich, Herisau, Chur, Frauenfeld; the federal value is 20'000)
    const zero = await row(
      maintenance,
      { home: { rentalValue: 0, rentalValueBund: 20000 } },
      [261, 3001, 3901, 4566]
    );
    expect(zero).toMatchObject({ bund: 4000, values: [0, 0, 0, 0], tagBund: '20 %' });
    expect(zero.note).not.toContain('keine Pauschale');
    expect(zero.note).toBe(
      'Pauschale in % des Eigenmietwerts, je nach Kanton und Alter (Gebäude angenommen 11–20 Jahre alt)'
    );
    // with actual costs entered as 0 it is the same
    const zeroCosts = await row(
      maintenance,
      { home: { rentalValue: 0, rentalValueBund: 20000, maintenance: 0 } },
      [261, 3001, 3901, 4566]
    );
    expect(zeroCosts.note).toBe(zero.note);
    expect(zeroCosts.values).toEqual(zero.values);
  });

  test('the batch of all municipalities stays fast with an own home', async () => {
    const map = await calculateTaxMap({
      year: 2026,
      income: 150000,
      relationship: 'm',
      children: 2,
      more: { wealth: 200000, home: { ...home, maintenance: 12000 } }
    });
    expect(map.total.length).toBe(locations.bfs.length);
    expect(map.total.every((total) => Number.isFinite(total) && total > 0)).toBe(true);
  });
});
