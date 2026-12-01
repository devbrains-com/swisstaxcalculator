import { beforeAll, describe, expect, test } from 'vitest';
import { calculateTaxes, calculateTaxesBatch } from '..';
import { EstvFixtureCase } from '../estv/fixtures';
import { calculateTaxesForTarif, getTaxTarifGroup } from '../tarif';
import { getTaxTarifTable, loadTaxTarifs } from '../tarif/provider';
import { TaxTarifGroupWithFallback } from '../tarif/types';
import { TaxInput, TaxInputPerson } from '../typesClient';
import { isKnownEstvDeviation } from './estvKnownDeviations';
import { chf, floor100, toAmount } from '~/lib/utils/money';

/** Regression tests of the review of the synchronous core (PR #14) */

const person = (income: number, incomeType: TaxInputPerson['incomeType'] = 'taxable') => ({
  age: 40,
  confession: 'other' as const,
  incomeType,
  income
});

const married = (income: number): Partial<TaxInput> => ({
  relationship: 'm',
  persons: [person(income), person(0)]
});

const input = (o: Partial<TaxInput>): TaxInput => ({
  calculationType: 'incomeAndWealth',
  relationship: 's',
  locationId: 261,
  cantonId: 26,
  year: 2026,
  children: 0,
  fortune: 0,
  persons: [person(0)],
  ...o
});

describe('input validation', () => {
  test('identifiers must be numbers (the data caches are keyed by number)', async () => {
    await expect(calculateTaxes(input({ year: '2026' as unknown as number }))).rejects.toThrow(
      'Invalid tax year'
    );
    await expect(calculateTaxes(input({ cantonId: '26' as unknown as number }))).rejects.toThrow(
      'Invalid canton'
    );
    // a valid request afterwards is not affected
    expect((await calculateTaxes(input({ persons: [person(80000)] }))).taxesTotal).toBeGreaterThan(
      0
    );
  });

  test('unsupported years are rejected', async () => {
    await expect(calculateTaxes(input({ year: 2019 }))).rejects.toThrow(
      'Tax year 2019 is not supported'
    );
  });

  test('taxable incomes can not be combined with gross / net incomes', async () => {
    await expect(
      calculateTaxes(
        input({ relationship: 'm', persons: [person(100000, 'gross'), person(0, 'taxable')] })
      )
    ).rejects.toThrow('Taxable incomes can not be combined with gross or net incomes');
  });

  test('batch errors name the failing input', async () => {
    await expect(calculateTaxesBatch([input({}), input({ year: 2019 })])).rejects.toThrow(
      'Input 1: Tax year 2019 is not supported'
    );
  });

  test('pension capital does not require personal taxes', async () => {
    const result = await calculateTaxes(
      input({ calculationType: 'capital', locationId: 66, fortune: 200000, persons: [person(0)] })
    );
    expect(result.taxesTotal).toBeGreaterThan(0);
    expect(result.taxesPersonnel).toBe(0);
  });
});

describe('calculation', () => {
  test('exact splitting: the divided income is not rounded (SO, Egerkingen 2026)', async () => {
    // (23'763 / 1.9 - 12'400) * 4.5 % * 1.9 * 104 % = 9.5004 -> 10
    const result = await calculateTaxes(
      input({ locationId: 2401, cantonId: 18, ...married(23763) })
    );
    expect(result.taxesIncomeCanton).toBe(10);
  });

  describe('[FR-LICD-37] minimum tax 2022: only if below the threshold by the social deductions', () => {
    beforeAll(() => loadTaxTarifs(7, 2022));
    const simpleTax = (incomeBeforeSocialDeductions?: number) =>
      calculateTaxesForTarif(7, 2022, getTaxTarifGroup('s', 0), 'EINKOMMENSSTEUER', chf(3000), {
        incomeBeforeSocialDeductions
      });

    test('taxable income: applied as the ESTV calculator', () => expect(simpleTax()).toBe(50));
    test('below the threshold by the social deductions', () => expect(simpleTax(6000)).toBe(50));
    test('below the threshold without social deductions', () => expect(simpleTax(3000)).toBe(0));
    test('no gross income, no tax', async () => {
      const result = await calculateTaxes(
        input({ year: 2022, locationId: 2196, cantonId: 7, persons: [person(0, 'gross')] })
      );
      expect(result.taxesIncomeCanton + result.taxesIncomeCity).toBe(0);
    });
  });

  test('a modified tarif group array resolves the tarif of its content', () => {
    const group = ['LEDIG_ALLEINE'] as unknown as TaxTarifGroupWithFallback;
    const [single] = getTaxTarifTable(26, 2026, 'EINKOMMENSSTEUER', group);
    (group as unknown as string[])[0] = 'VERHEIRATET';
    const [modified] = getTaxTarifTable(26, 2026, 'EINKOMMENSSTEUER', group);
    const [marriedTarif] = getTaxTarifTable(26, 2026, 'EINKOMMENSSTEUER', ['VERHEIRATET']);
    expect(modified).toBe(marriedTarif);
    expect(modified).not.toBe(single);
    expect(Object.isFrozen(getTaxTarifGroup('m', 0))).toBe(true);
  });
});

describe('progression matches the calculated taxes', () => {
  test.each([
    { name: 'SZ municipal tarif (Einsiedeln)', locationId: 1301, cantonId: 19, income: 1200000 },
    { name: 'AG splitting, odd income (Aarau)', locationId: 4001, cantonId: 1, income: 25100 },
    { name: 'ZH (Zürich)', locationId: 261, cantonId: 26, income: 150000 }
  ])('$name', async ({ locationId, cantonId, income }) => {
    const result = await calculateTaxes(
      input({ locationId, cantonId, ...married(income), fortune: 800000, includeProgression: true })
    );
    const income_ = result.progression!.cantonIncome!.brackets;
    const fortune = result.progression!.cantonFortune!.brackets;
    const total = (values: number[]) => values.reduce((acc, v) => acc + v, 0);
    expect(total(income_.map((b) => b.taxInBracket))).toBeCloseTo(
      result.taxesIncomeCanton + result.taxesIncomeCity + result.taxesIncomeChurch,
      6
    );
    expect(total(income_.map((b) => b.amountInBracket))).toBeCloseTo(income, 6);
    expect(total(fortune.map((b) => b.taxInBracket))).toBeCloseTo(
      result.taxesFortuneCanton + result.taxesFortuneCity + result.taxesFortuneChurch,
      6
    );
  });
});

describe('money', () => {
  test.each([
    [10000000.075, 10000000.08],
    [1.005, 1.01],
    [652.4999999999999, 652.5],
    [0.125, 0.13]
  ])('toAmount(%d) = %d', (value, expected) => expect(toAmount(value)).toBe(expected));

  test('chf rounds half up like toAmount', () => {
    expect(chf(1.005)).toBe(1.01);
    expect(chf(10000000.075)).toBe(10000000.08);
  });

  test.each([
    [99.999999, 0],
    [299.99999999999994, 300],
    [-0.000001, -100],
    [-1e-12, 0],
    [12345, 12300]
  ])('floor100(%d) = %d', (value, expected) => expect(floor100(value)).toBe(expected));
});

describe('known ESTV deviations are not too broad', () => {
  // [LU-StG-62] 2022 Entlebuch, 250'000 fortune: ESTV 349 / 458 / 68 (= the 3.5 per mille cap)
  const fixture = {
    location: { TaxLocationID: 0, BfsID: 1002, CantonID: 12, Canton: 'LU', BfsName: 'Entlebuch' },
    scenario: {
      relationship: 's',
      children: 0,
      income: 123456,
      fortune: 250000,
      confession1: 'roman',
      confession2: 'other'
    },
    estv: { taxesFortuneCanton: 349, taxesFortuneCity: 458, taxesFortuneChurch: 68 }
  } as unknown as EstvFixtureCase;

  test('LU fortune tax cap: zero fortune taxes are not accepted', () => {
    const ours = { taxesFortuneCanton: 0, taxesFortuneCity: 0, taxesFortuneChurch: 0 };
    expect(isKnownEstvDeviation(2022, fixture, 'taxesFortuneCanton', -349, ours)).toBe(false);
    expect(isKnownEstvDeviation(2024, fixture, 'taxesFortuneCanton', -349, ours)).toBe(false);
  });

  test('LU fortune tax cap: the capped amount is accepted', () => {
    // 2024: 3.0 per mille = 750
    const ours = { taxesFortuneCanton: 299, taxesFortuneCity: 393, taxesFortuneChurch: 58 };
    expect(isKnownEstvDeviation(2024, fixture, 'taxesFortuneCanton', -50, ours)).toBe(true);
  });
});
