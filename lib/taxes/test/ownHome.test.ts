import { describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { TaxInput, TaxOwnHomeInput, TaxResult } from '../typesClient';

/**
 * Owner-occupied home (ownHome): imputed rental value, debt interest, maintenance (flat or actual),
 * tax value and mortgage. Hand calculations; the ESTV comparison is estvHomeFixtures.test.ts.
 */
const locations = {
  ZH: [261, 26],
  BE: [351, 4],
  BL: [2829, 5],
  NE: [6458, 13],
  VD: [5586, 23],
  ZG: [1711, 25]
} as const;

const input = (
  canton: keyof typeof locations,
  ownHome?: TaxOwnHomeInput,
  deductions: TaxInput['deductions'] = {},
  fortune = 0
): TaxInput => ({
  calculationType: 'incomeAndWealth',
  relationship: 's',
  locationId: locations[canton][0],
  cantonId: locations[canton][1],
  year: 2026,
  children: 0,
  fortune,
  persons: [{ age: 40, confession: 'other', incomeType: 'gross', income: 120000 }],
  deductions,
  ...(ownHome ? { ownHome } : {})
});

const deduction = (result: TaxResult, id: string) =>
  result.details.deductionsIncome.find((item) => item.id === id);

const maintenance = (result: TaxResult) =>
  deduction(result, 'Custom_MaintenanceCostsRealEstate_EK');

describe('own home', () => {
  test('ZH: imputed rental value less the flat maintenance and the debt interest', async () => {
    const tenant = await calculateTaxes(input('ZH', undefined, { rentExpenses: 0 }));
    const owner = await calculateTaxes(input('ZH', { rentalValue: 22000 }, { debtInterest: 7500 }));
    // 22'000 - 20 % flat (4'400) - 7'500 = 10'100 more taxable income
    expect(owner.details.taxableIncomeCanton - tenant.details.taxableIncomeCanton).toBe(10100);
    expect(owner.details.taxableIncomeBund - tenant.details.taxableIncomeBund).toBe(10100);
    expect(owner.details.rentalValueCanton).toBe(22000);
    expect(owner.details.rentalValueBund).toBe(22000);
    expect(maintenance(owner)).toMatchObject({
      amountCanton: 4400,
      amountBund: 4400,
      source: 'flat',
      sourceBund: 'flat'
    });
    // the net salaries are unchanged (the imputed rental value is shown separately)
    expect(owner.details.netIncomeCanton).toBe(tenant.details.netIncomeCanton);
  });

  test('flat maintenance by the age of the building and the canton', async () => {
    const flat = async (canton: keyof typeof locations, buildingAge: number, rentalValue = 20000) =>
      maintenance(await calculateTaxes(input(canton, { rentalValue, buildingAge })));
    // federal: 10 % up to 10 years, 20 % if older; ZH: 20 % for all ages
    expect(await flat('ZH', 10)).toMatchObject({ amountBund: 2000, amountCanton: 4000 });
    expect(await flat('ZH', 11)).toMatchObject({ amountBund: 4000, amountCanton: 4000 });
    // BL: 20 % / 25 %
    expect(await flat('BL', 10)).toMatchObject({ amountCanton: 4000 });
    expect(await flat('BL', 11)).toMatchObject({ amountCanton: 5000 });
    // VD (owner-occupied): 20 % up to 20 years, 30 % if older
    expect(await flat('VD', 20)).toMatchObject({ amountCanton: 4000, amountBund: 4000 });
    expect(await flat('VD', 21)).toMatchObject({ amountCanton: 6000, amountBund: 4000 });
    // NE: 20 %, at most 12'000
    expect(await flat('NE', 30, 80000)).toMatchObject({ amountCanton: 12000, amountBund: 16000 });
    // default: 15 years (the assumption of ESTV)
    expect(await flat('VD', 15)).toEqual(
      maintenance(await calculateTaxes(input('VD', { rentalValue: 20000 })))
    );
  });

  test('actual maintenance costs where they are higher than the flat rate', async () => {
    const result = (costs: number) =>
      calculateTaxes(
        input('BL', { rentalValue: 20000 }, { maintenanceCostsRealEstate: costs })
      ).then(maintenance);
    // BL flat 25 % = 5'000, federal 20 % = 4'000
    expect(await result(4500)).toMatchObject({
      amountCanton: 5000,
      source: 'flat',
      amountBund: 4500,
      sourceBund: 'input'
    });
    expect(await result(12000)).toMatchObject({
      amountCanton: 12000,
      source: 'input',
      amountBund: 12000,
      sourceBund: 'input'
    });
    // without an own home the entered costs are deducted as before
    const other = await calculateTaxes(
      input('BL', undefined, { maintenanceCostsRealEstate: 3000 })
    );
    expect(maintenance(other)).toMatchObject({ amountCanton: 3000, amountBund: 3000 });
  });

  test('debt interest up to the imputed rental value of the jurisdiction plus 50 000', async () => {
    const result = await calculateTaxes(
      input('ZH', { rentalValue: 30000, rentalValueBund: 36000 }, { debtInterest: 100000 })
    );
    expect(deduction(result, 'Custom_DeptInterest_EK')).toMatchObject({
      amountCanton: 80000,
      amountBund: 86000
    });
    expect(result.details.rentalValueBund).toBe(36000);
    // without an own home: 50'000
    const none = await calculateTaxes(input('ZH', undefined, { debtInterest: 100000 }));
    expect(deduction(none, 'Custom_DeptInterest_EK')).toMatchObject({
      amountCanton: 50000,
      amountBund: 50000
    });
  });

  test('wealth: the tax value of the home less the mortgage, not below zero', async () => {
    const home = { rentalValue: 20000, taxValue: 600000, mortgage: 500000 };
    const owner = await calculateTaxes(input('ZH', home, {}, 50000));
    const same = await calculateTaxes(input('ZH', undefined, {}, 150000));
    expect(owner.details.netFortuneCanton).toBe(150000);
    expect(owner.details.taxableFortuneCanton).toBe(same.details.taxableFortuneCanton);
    expect(owner.taxesFortuneCanton).toBe(same.taxesFortuneCanton);
    const indebted = await calculateTaxes(input('ZH', { ...home, mortgage: 800000 }, {}, 50000));
    expect(indebted.details.netFortuneCanton).toBe(0);
    expect(indebted.details.taxableFortuneCanton).toBe(0);
  });

  test('rent deductions: none for an owner in ZG, VD with the imputed rental value', async () => {
    const zgTenant = await calculateTaxes(input('ZG', undefined, { rentExpenses: 24000 }));
    const zgOwner = await calculateTaxes(input('ZG', { rentalValue: 24000 }));
    expect(deduction(zgTenant, 'AbzMiete_EK')?.amountCanton).toBe(7200);
    expect(deduction(zgOwner, 'AbzMiete_EK')).toBeUndefined();

    // VD art. 39 LI: the part of the rental value above 20 % of the net income (low income)
    const low = (ownHome?: TaxOwnHomeInput, rentExpenses?: number) =>
      calculateTaxes({
        ...input('VD', ownHome, rentExpenses === undefined ? {} : { rentExpenses }),
        persons: [{ age: 40, confession: 'other', incomeType: 'gross', income: 40000 }]
      });
    const owner = await low({ rentalValue: 16000 });
    const rent = deduction(owner, 'AbzMiete_EK');
    expect(rent?.source).toBe('input');
    expect(rent?.amountCanton).toBeGreaterThan(0);
    // the same as a tenant's rent of the same amount with the same income
    const tenant = await low(undefined, 16000);
    const reineinkommen = (result: TaxResult) =>
      result.details.netIncomeCanton +
      (result.details.rentalValueCanton ?? 0) -
      result.details.deductionsIncome
        .filter((d) => !d.id.startsWith('Soz') && d.id !== 'AbzMiete_EK')
        .reduce((total, d) => total + d.amountCanton, 0);
    // 11'100 (maximum rent of a single person) - 20 % of the net income
    expect(rent?.amountCanton).toBeCloseTo(11100 - 0.2 * reineinkommen(owner), 6);
    expect(deduction(tenant, 'AbzMiete_EK')?.amountCanton).toBeCloseTo(
      Math.min(6800, 11100 - 0.2 * reineinkommen(tenant)),
      6
    );
  });

  test('BE: the imputed rental value counts for the income dependent deductions', async () => {
    // the low income deduction of BE falls with the net income including the rental value
    const base = { ...input('BE'), persons: [{ ...input('BE').persons[0], income: 45000 }] };
    const without = await calculateTaxes(base);
    const withHome = await calculateTaxes({ ...base, ownHome: { rentalValue: 16000 } });
    const low = (result: TaxResult) =>
      result.details.deductionsIncome
        .filter((d) => d.id.startsWith('Soz'))
        .reduce((total, d) => total + d.amountCanton, 0);
    expect(low(withHome)).toBeLessThan(low(without));
  });

  test('invalid inputs', async () => {
    const reject = (value: TaxInput) =>
      expect(calculateTaxes(value)).rejects.toThrow(TaxInputError);
    await reject(input('ZH', { rentalValue: -1 }));
    await reject(input('ZH', { rentalValue: 20000, mortgage: Number.NaN }));
    await reject(input('ZH', { rentalValue: 20000, buildingAge: 1.5 }));
    await reject(input('ZH', { rentalValue: 20000, extra: 1 } as unknown as TaxOwnHomeInput));
    await reject({ ...input('ZH', { rentalValue: 20000 }), housing: 'tenant' });
    await reject({
      ...input('ZH', { rentalValue: 20000 }),
      persons: [{ age: 40, confession: 'other', incomeType: 'taxable', income: 80000 }]
    });
    await reject({ ...input('ZH', { rentalValue: 20000 }), calculationType: 'capital' });
    // housing 'owner' is the same as the own home for the rent deductions
    const owner = await calculateTaxes({
      ...input('ZH', { rentalValue: 20000 }),
      housing: 'owner'
    });
    expect(owner.details.rentalValueCanton).toBe(20000);
  });
});
