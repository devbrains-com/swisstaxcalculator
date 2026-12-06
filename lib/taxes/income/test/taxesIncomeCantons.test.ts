import { describe, expect, test } from 'vitest';
import { calculateTaxesIncomeAndFortune } from '..';
import { getTaxInputForTest } from '../../test/helpers';
import { TaxRelationship, TaxConfession, TaxInput } from '../../typesClient';

describe('taxes', () => {
  test.each<{ relationship: TaxRelationship; income: number; expected: number }>([
    { relationship: 's', income: 14500, expected: 0 },
    // DBG Art. 36 Abs. 3: amounts under 25 CHF are not levied (17'700: 24.64, ESTV 0)
    { relationship: 's', income: 14600, expected: 0 },
    { relationship: 's', income: 17600, expected: 0 },
    { relationship: 's', income: 17700, expected: 0 },
    { relationship: 's', income: 17800, expected: 25 },
    { relationship: 's', income: 17899, expected: 25 },
    { relationship: 's', income: 17900, expected: 26 },
    { relationship: 's', income: 23000, expected: 65 },
    { relationship: 's', income: 31700, expected: 133 },
    { relationship: 's', income: 145100, expected: 6995 },
    { relationship: 's', income: 1000000, expected: 115000 },
    { relationship: 'm', income: 28300, expected: 0 },
    { relationship: 'm', income: 30800, expected: 25 },
    { relationship: 'm', income: 2000000, expected: 230000 }
  ])(
    'for Direkte Bundessteuer, $relationship, $income -> $expected',
    async ({ relationship, income, expected }) => {
      const result = await calculateTaxesIncomeAndFortune(
        await getTaxInputForTest({ cityId: 66, relationship, income, incomeType: 'taxable' })
      );

      expect(result.taxesIncomeBund).toEqual(expected);
    }
  );

  // [FED-DBG-36-3] the cutoff applies to the exact amount after the child reduction, before the
  // rounding to the franc; values: ESTV calculator (API_calculateSimpleTaxes, Zürich)
  test.each<{
    year: number;
    relationship: TaxRelationship;
    children: number;
    income: number;
    expected: number;
  }>([
    { year: 2022, relationship: 's', children: 0, income: 17700, expected: 0 },
    { year: 2022, relationship: 's', children: 0, income: 17800, expected: 25 },
    { year: 2023, relationship: 's', children: 0, income: 18000, expected: 0 },
    { year: 2023, relationship: 's', children: 0, income: 18100, expected: 25 },
    { year: 2024, relationship: 's', children: 0, income: 18200, expected: 0 },
    { year: 2024, relationship: 's', children: 0, income: 18300, expected: 25 },
    { year: 2025, relationship: 's', children: 0, income: 18400, expected: 0 },
    { year: 2025, relationship: 's', children: 0, income: 18500, expected: 25 },
    { year: 2026, relationship: 's', children: 0, income: 18400, expected: 0 },
    { year: 2026, relationship: 's', children: 0, income: 18500, expected: 25 },
    // parents: tarif less 263 per child (2026: 55'900 → 24.x, not levied; 56'000 → 289 − 263)
    { year: 2026, relationship: 'm', children: 1, income: 55900, expected: 0 },
    { year: 2026, relationship: 'm', children: 1, income: 56000, expected: 26 }
  ])(
    'federal minimum: $year $relationship children=$children $income -> $expected',
    async ({ year, relationship, children, income, expected }) => {
      const input = await getTaxInputForTest({
        cityId: 261,
        relationship,
        children,
        income,
        incomeType: 'taxable'
      });
      const result = await calculateTaxesIncomeAndFortune({
        ...input,
        year,
        childrenAges: Array(children).fill(10)
      } as TaxInput);
      expect(result.taxesIncomeBund).toEqual(expected);
    }
  );

  test.each<{
    cityId: number;
    cityName: string;
    relationship: TaxRelationship;
    confession: TaxConfession;
    confession2?: TaxConfession;
    children: number;
    fortune: number;
    income: number;
    taxesIncomeCanton: number;
    taxesIncomeCity: number;
    taxesIncomeChurch: number;
    taxesFortuneCanton: number;
    taxesFortuneCity: number;
    taxesFortuneChurch: number;
    taxesPersonnel: number;
  }>([
    {
      cityId: 66,
      cityName: 'Opfikon (ZH)',
      relationship: 's',
      confession: 'protestant',
      children: 0,
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 6233,
      taxesIncomeCity: 5918,
      taxesIncomeChurch: 504,
      taxesFortuneCanton: 304,
      taxesFortuneCity: 289,
      taxesFortuneChurch: 25,
      taxesPersonnel: 24
    },
    {
      cityId: 66,
      cityName: 'Opfikon (ZH)',
      relationship: 'm',
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      children: 0,
      taxesIncomeCanton: 4837,
      taxesIncomeCity: 4593,
      taxesIncomeChurch: 391,
      taxesFortuneCanton: 228,
      taxesFortuneCity: 217,
      taxesFortuneChurch: 18,
      taxesPersonnel: 48
    },
    {
      cityId: 66,
      cityName: 'Opfikon (ZH)',
      relationship: 'm',
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      children: 1,
      taxesIncomeCanton: 4837,
      taxesIncomeCity: 4593,
      taxesIncomeChurch: 391,
      taxesFortuneCanton: 228,
      taxesFortuneCity: 217,
      taxesFortuneChurch: 18,
      taxesPersonnel: 48
    },
    {
      cityId: 66,
      cityName: 'Opfikon (ZH)',
      relationship: 'm',
      confession: 'protestant',
      confession2: 'other',
      children: 0,
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 4837,
      taxesIncomeCity: 4593,
      taxesIncomeChurch: 195,
      taxesFortuneCanton: 228,
      taxesFortuneCity: 217,
      taxesFortuneChurch: 9,
      taxesPersonnel: 48
    },
    {
      cityId: 66,
      cityName: 'Opfikon (ZH)',
      relationship: 's',
      children: 1,
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 4837,
      taxesIncomeCity: 4593,
      taxesIncomeChurch: 391,
      taxesFortuneCanton: 228,
      taxesFortuneCity: 217,
      taxesFortuneChurch: 18,
      taxesPersonnel: 24
    }
  ])(
    'for $cityName, $relationship, $confession, $income, $fortune ',
    async ({
      cityId,
      relationship,
      confession,
      confession2,
      fortune,
      income,
      children,
      taxesIncomeCanton,
      taxesIncomeCity,
      taxesIncomeChurch,
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch,
      taxesPersonnel
    }) => {
      const result = await calculateTaxesIncomeAndFortune(
        await getTaxInputForTest({
          cityId,
          relationship,
          confession,
          confession2: confession2 ?? confession,
          children,
          income,
          incomeType: 'taxable',
          fortune
        })
      );

      expect({
        taxesIncomeCanton: result.taxesIncomeCanton,
        taxesIncomeCity: result.taxesIncomeCity,
        taxesIncomeChurch: result.taxesIncomeChurch,
        taxesFortuneCanton: result.taxesFortuneCanton,
        taxesFortuneCity: result.taxesFortuneCity,
        taxesFortuneChurch: result.taxesFortuneChurch,
        taxesPersonnel: result.taxesPersonnel
      }).toMatchObject({
        taxesIncomeCanton,
        taxesIncomeChurch,
        taxesIncomeCity,
        taxesFortuneCanton,
        taxesFortuneCity,
        taxesFortuneChurch,
        taxesPersonnel
      });
    }
  );

  test.each<{
    cityId: number;
    cityName: string;
    relationship: TaxRelationship;
    confession: TaxConfession;
    confession2?: TaxConfession;
    fortune: number;
    income: number;
    taxesIncomeCanton: number;
    taxesIncomeCity: number;
    taxesIncomeChurch: number;
    taxesFortuneCanton: number;
    taxesFortuneCity: number;
    taxesFortuneChurch: number;
  }>([
    {
      cityId: 66,
      cityName: 'Opfikon (ZH)',
      relationship: 's',
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 6233,
      taxesIncomeCity: 5918,
      taxesIncomeChurch: 504,
      taxesFortuneCanton: 304,
      taxesFortuneCity: 289,
      taxesFortuneChurch: 25
    },
    {
      cityId: 351,
      cityName: 'Bern (BE)',
      relationship: 's',
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 13740,
      taxesIncomeCity: 6995,
      taxesIncomeChurch: 836,
      taxesFortuneCanton: 1081,
      taxesFortuneCity: 551,
      taxesFortuneChurch: 66
    },
    // City of Basel: no municipal tax is levied (StG BS § 2 Abs. 3), the canton levies 100 % of the
    // cantonal tax. Like the ESTV data (factors 50 / 50) and calculator, the engine shows it as a
    // canton and a city half (docs/estv-differences.md); the sums 21'750 / 2'800 are the full tax.
    {
      cityId: 2701,
      cityName: 'Basel (BS)',
      relationship: 's',
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 10875,
      taxesIncomeCity: 10875,
      taxesIncomeChurch: 1740,
      taxesFortuneCanton: 1400,
      taxesFortuneCity: 1400,
      taxesFortuneChurch: 0
    },
    {
      cityId: 2196,
      cityName: 'Fribourg (FR)',
      relationship: 's',
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 10392,
      taxesIncomeCity: 8660,
      taxesIncomeChurch: 974,
      taxesFortuneCanton: 1070,
      taxesFortuneCity: 856,
      taxesFortuneChurch: 107
    },
    {
      cityId: 2196,
      cityName: 'Fribourg (FR)',
      relationship: 'm',
      confession: 'protestant',
      fortune: 500000,
      income: 100000,
      taxesIncomeCanton: 7874,
      taxesIncomeCity: 6562,
      taxesIncomeChurch: 738,
      taxesFortuneCanton: 1070,
      taxesFortuneCity: 856,
      taxesFortuneChurch: 107
    }
  ])(
    'for $cityName, $relationship, $confession, $income, $fortune ',
    async ({
      cityId,
      relationship,
      confession,
      confession2,
      fortune,
      income,
      taxesIncomeCanton,
      taxesIncomeCity,
      taxesIncomeChurch,
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch
    }) => {
      const result = await calculateTaxesIncomeAndFortune(
        await getTaxInputForTest({
          cityId,
          relationship,
          confession,
          confession2: confession2 ?? confession,
          income,
          incomeType: 'taxable',
          fortune
        })
      );

      expect({
        taxesIncomeCanton: result.taxesIncomeCanton,
        taxesIncomeCity: result.taxesIncomeCity,
        taxesIncomeChurch: result.taxesIncomeChurch,
        taxesFortuneCanton: result.taxesFortuneCanton,
        taxesFortuneCity: result.taxesFortuneCity,
        taxesFortuneChurch: result.taxesFortuneChurch
      }).toMatchObject({
        taxesIncomeCanton,
        taxesIncomeChurch,
        taxesIncomeCity,
        taxesFortuneCanton,
        taxesFortuneCity,
        taxesFortuneChurch
      });
    }
  );

  test.each<{
    cityId: number;
    cityName: string;
    relationship: TaxRelationship;
    confession: TaxConfession;
    confession2?: TaxConfession;
    fortune: number;
    income: number;
    children: number;
    taxesIncomeCanton: number;
    taxesIncomeCity: number;
    taxesIncomeChurch: number;
    taxesFortuneCanton: number;
    taxesFortuneCity: number;
    taxesFortuneChurch: number;
  }>([
    {
      cityId: 1322,
      cityName: 'Freienbach (SZ)',
      relationship: 's',
      children: 1,
      confession: 'protestant',
      fortune: 25000,
      income: 100000,
      taxesIncomeCanton: 3989,
      taxesIncomeCity: 2626,
      taxesIncomeChurch: 266,
      taxesFortuneCanton: 18,
      taxesFortuneCity: 12,
      taxesFortuneChurch: 1
    },
    {
      cityId: 1322,
      cityName: 'Freienbach (SZ)',
      relationship: 'c',
      children: 1,
      confession: 'protestant',
      fortune: 25000,
      income: 100000,
      taxesIncomeCanton: 3989,
      taxesIncomeCity: 2626,
      taxesIncomeChurch: 266,
      taxesFortuneCanton: 18,
      taxesFortuneCity: 12,
      taxesFortuneChurch: 1
    }
  ])(
    'for $cityName, $relationship, $confession, $income, $fortune ',
    async ({
      cityId,
      relationship,
      confession,
      confession2,
      fortune,
      income,
      children,
      taxesIncomeCanton,
      taxesIncomeCity,
      taxesIncomeChurch,
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch
    }) => {
      const result = await calculateTaxesIncomeAndFortune(
        await getTaxInputForTest({
          cityId,
          relationship,
          confession,
          confession2: confession2 ?? confession,
          children,
          income,
          incomeType: 'taxable',
          fortune
        })
      );

      expect({
        taxesIncomeCanton: result.taxesIncomeCanton,
        taxesIncomeCity: result.taxesIncomeCity,
        taxesIncomeChurch: result.taxesIncomeChurch,
        taxesFortuneCanton: result.taxesFortuneCanton,
        taxesFortuneCity: result.taxesFortuneCity,
        taxesFortuneChurch: result.taxesFortuneChurch
      }).toMatchObject({
        taxesIncomeCanton,
        taxesIncomeChurch,
        taxesIncomeCity,
        taxesFortuneCanton,
        taxesFortuneCity,
        taxesFortuneChurch
      });
    }
  );
});
