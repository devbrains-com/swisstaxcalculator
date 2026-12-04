import { describe, expect, test } from 'vitest';
import { calculateTaxes, TaxInputError } from '..';
import { TaxInput, TaxOwnHomeInput, TaxResult } from '../typesClient';

/**
 * Owner-occupied home (ownHome): imputed rental value, debt interest, maintenance (flat or actual),
 * tax value and mortgage. Hand calculations; the ESTV comparison is estvHomeFixtures.test.ts.
 */
const locations = {
  ZH: [261, 26],
  AR: [3001, 3],
  GR: [3901, 10],
  SH: [2939, 17],
  TG: [4566, 20],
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

  const flat = async (
    canton: keyof typeof locations,
    constructionYear: number,
    rentalValue = 20000,
    deductions: TaxInput['deductions'] = {}
  ) =>
    maintenance(await calculateTaxes(input(canton, { rentalValue, constructionYear }, deductions)));

  test('flat maintenance by the age of the building and the canton', async () => {
    // tax year 2026, up to 10 years at the start of the year: completed in 2016 or later
    // federal: 10 % up to 10 years, 20 % if older; ZH: 20 % for all ages
    expect(await flat('ZH', 2016)).toMatchObject({ amountBund: 2000, amountCanton: 4000 });
    expect(await flat('ZH', 2015)).toMatchObject({ amountBund: 4000, amountCanton: 4000 });
    // BL: 20 % / 25 %
    expect(await flat('BL', 2016)).toMatchObject({ amountCanton: 4000 });
    expect(await flat('BL', 2015)).toMatchObject({ amountCanton: 5000 });
    // VD (owner-occupied): 20 % up to 20 years, 30 % if older
    expect(await flat('VD', 2006)).toMatchObject({ amountCanton: 4000, amountBund: 4000 });
    expect(await flat('VD', 2005)).toMatchObject({ amountCanton: 6000, amountBund: 4000 });
    // NE: 20 %, at most 12'000
    expect(await flat('NE', 1996, 80000)).toMatchObject({ amountCanton: 12000, amountBund: 16000 });
    // a year after the tax year counts as new
    expect(await flat('ZH', 2027)).toMatchObject({ amountBund: 2000 });
    // default: 15 years old (the assumption of ESTV)
    expect(await flat('VD', 2011)).toEqual(
      maintenance(await calculateTaxes(input('VD', { rentalValue: 20000 })))
    );
  });

  test('AR: the age at the end of the tax period, no flat rate above 100 000', async () => {
    // Merkblatt AR (ab 2024): the cutoff of the wealth tax, 31 December. Completed in March 2016:
    // more than 10 years old at the end of 2026 (20 %), the federal tax at its start (10 %)
    expect(await flat('AR', 2016, 22000)).toMatchObject({
      amountCanton: 4400,
      source: 'flat',
      amountBund: 2200,
      sourceBund: 'flat'
    });
    expect(await flat('AR', 2017, 22000)).toMatchObject({ amountCanton: 2200, amountBund: 2200 });
    // flat rate only up to a gross yield of 100'000 (the imputed rental value counts)
    expect(await flat('AR', 2000, 100000)).toMatchObject({ amountCanton: 20000, source: 'flat' });
    expect(await flat('AR', 2000, 120000, { maintenanceCostsRealEstate: 5000 })).toMatchObject({
      amountCanton: 5000,
      source: 'input',
      amountBund: 24000,
      sourceBund: 'flat'
    });
    const none = await flat('AR', 2000, 120000);
    expect(none?.amountCanton ?? 0).toBe(0);
    expect(none?.amountBund).toBe(24000);
  });

  test('TG and SH: the age at the end of the tax period', async () => {
    // completed in March 2016: more than 10 years old at the end of 2026
    // TG § 9 Abs. 2 StV: 20 % (federal 10 %); SH § 22 Abs. 1 StV: 25 % (federal 10 %)
    expect(await flat('TG', 2016)).toMatchObject({ amountCanton: 4000, amountBund: 2000 });
    expect(await flat('SH', 2016)).toMatchObject({ amountCanton: 5000, amountBund: 2000 });
    // completed in 2017: up to 10 years (TG 10 %, SH 15 %)
    expect(await flat('TG', 2017)).toMatchObject({ amountCanton: 2000 });
    expect(await flat('SH', 2017)).toMatchObject({ amountCanton: 3000 });
  });

  test('TG: no gross yield ceiling (repealed on 1 July 2022)', async () => {
    // built 2000, imputed rental value 51'000: 20 %
    expect(await flat('TG', 2000, 51000)).toMatchObject({ amountCanton: 10200, source: 'flat' });
    for (const year of [2022, 2023, 2026]) {
      const result = await calculateTaxes({
        ...input('TG', { rentalValue: 51000, constructionYear: 2000 }),
        year
      });
      expect(maintenance(result)?.amountCanton).toBe(10200);
    }
  });

  test('SH 90 000 and GR (indexed per year): no flat rate above the gross yield', async () => {
    const atYear = async (canton: 'SH' | 'GR', year: number, rentalValue: number) =>
      maintenance(
        await calculateTaxes({ ...input(canton, { rentalValue, constructionYear: 2000 }), year })
      );
    for (const [canton, year, ceiling] of [
      ['SH', 2026, 90000],
      ['GR', 2022, 145000],
      ['GR', 2023, 149000],
      ['GR', 2024, 149000],
      ['GR', 2025, 153000],
      // 2026 not published: the latest value
      ['GR', 2026, 153000]
    ] as const) {
      expect((await atYear(canton, year, ceiling))?.amountCanton).toBeGreaterThan(0);
      expect((await atYear(canton, year, ceiling + 1000))?.amountCanton ?? 0).toBe(0);
      // the federal tax has no ceiling
      expect((await atYear(canton, year, ceiling + 1000))?.amountBund).toBe(0.2 * (ceiling + 1000));
    }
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

  test('wealth: other debts above the other assets are netted with the home', async () => {
    // home 900'000, mortgage 500'000, other net wealth -50'000: 350'000
    const owner = await calculateTaxes(
      input('ZH', { rentalValue: 20000, taxValue: 900000, mortgage: 500000 }, {}, -50000)
    );
    const same = await calculateTaxes(input('ZH', undefined, {}, 350000));
    expect(owner.details.netFortuneCanton).toBe(350000);
    expect(owner.details.taxableFortuneCanton).toBe(same.details.taxableFortuneCanton);
    expect(owner.taxesFortuneCanton).toBe(same.taxesFortuneCanton);
    // more debts than assets in total: 0
    const indebted = await calculateTaxes(
      input('ZH', { rentalValue: 20000, taxValue: 100000 }, {}, -150000)
    );
    expect(indebted.details.netFortuneCanton).toBe(0);
    // without an own home the fortune is not negative
    await expect(calculateTaxes(input('ZH', undefined, {}, -50000))).rejects.toThrow(TaxInputError);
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

  describe('BE art. 66: fortune taxes at most 25 % of the net wealth yield', () => {
    const fortuneTaxes = (result: TaxResult) =>
      result.taxesFortuneCanton + result.taxesFortuneCity + result.taxesFortuneChurch;

    test('official example 2: yield 1 500, the minimum of 2.4 per mille', async () => {
      // home 750'000, mortgage 500'000; imputed rental value 20'000 - maintenance 4'000 - debt
      // interest 14'500 = yield 1'500: 25 % = 375, minimum 2.4 per mille of 250'000 = 600
      const home = { rentalValue: 20000, taxValue: 750000, mortgage: 500000 };
      const deductions = { debtInterest: 14500, maintenanceCostsRealEstate: 4000 };
      const limited = await calculateTaxes(input('BE', home, deductions));
      expect(limited.details.taxableFortuneCanton).toBe(250000);
      expect(fortuneTaxes(limited)).toBe(600);
      // other wealth with an unknown yield: not applied
      const other = await calculateTaxes(input('BE', home, deductions, 1));
      expect(fortuneTaxes(other)).toBeGreaterThan(600);
    });

    test('the reviewer case: 1.2 million, a negative yield', async () => {
      const result = await calculateTaxes(
        input('BE', { rentalValue: 30000, taxValue: 1200000 }, { debtInterest: 40000 })
      );
      expect(result.details.taxableFortuneCanton).toBe(1200000);
      // 2.4 per mille of 1'200'000, reduced proportionally
      expect(fortuneTaxes(result)).toBe(2880);
      expect(result.taxesFortuneCity).toBeGreaterThan(0);
    });

    test('not applied when other assets may have a yield (other net wealth not 0)', async () => {
      // securities 500'000 with a yield of 20'000, other debts 600'000 (other net wealth
      // -100'000), home 1'300'000: 1'200'000 taxable like the home-only case, but the full yield
      // is unknown (25 % of 24'000 = 6'000 would be above the normal taxes)
      const homeOnly = await calculateTaxes(
        input('BE', { rentalValue: 30000, taxValue: 1200000 }, { debtInterest: 40000 })
      );
      const hidden = await calculateTaxes(
        input('BE', { rentalValue: 30000, taxValue: 1300000 }, { debtInterest: 40000 }, -100000)
      );
      expect(hidden.details.taxableFortuneCanton).toBe(1200000);
      expect(fortuneTaxes(homeOnly)).toBe(2880);
      expect(fortuneTaxes(hidden)).toBeGreaterThan(5000);
    });

    test('the limit never raises the taxes, other cantons unchanged', async () => {
      // a high yield: 25 % of 76'000 above the normal taxes
      const home = { rentalValue: 80000, taxValue: 750000, mortgage: 500000 };
      const be = await calculateTaxes(input('BE', home));
      const beOther = await calculateTaxes(input('BE', home, {}, 1));
      expect(Math.abs(fortuneTaxes(be) - fortuneTaxes(beOther))).toBeLessThan(5);
      // ZH: the same fortune taxes as the same wealth without a home
      const zh = await calculateTaxes(
        input('ZH', { rentalValue: 30000, taxValue: 1200000 }, { debtInterest: 40000 })
      );
      const zhWealth = await calculateTaxes(input('ZH', undefined, {}, 1200000));
      expect(fortuneTaxes(zh)).toBe(fortuneTaxes(zhWealth));
    });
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
    await reject(input('ZH', { rentalValue: 20000, constructionYear: 1995.5 }));
    await reject(
      input('ZH', { rentalValue: 20000, buildingAge: 15 } as unknown as TaxOwnHomeInput)
    );
    // the rent deductions of an owner follow from the home: Lausanne, 40'000, rental value
    // 10'000, an explicit rent of 0 would replace the VD deduction of art. 39 LI
    await reject({
      ...input('VD', { rentalValue: 10000 }, { rentExpenses: 0 }),
      persons: [{ age: 40, confession: 'other', incomeType: 'gross', income: 40000 }]
    });
    await reject(input('ZH', { rentalValue: 10000 }, { rentExpenses: 20000 }));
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
