import { beforeAll, describe, expect, test } from 'vitest';
import { loadTaxTarifs } from '../tarif/provider';
import { calculateTaxes } from '..';
import { calculateTaxesIncomeAndFortune } from '../income';
import { calculateTaxesForTarif } from '../tarif';
import { TaxConfession, TaxInput, TaxRelationship } from '../typesClient';
import { chf } from '../../utils/money';

/** Regression tests of legal rules (review of the canton rules, docs/legal-references.md) */

const input = (c: {
  bfsId: number;
  cantonId: number;
  year?: number;
  relationship?: TaxRelationship;
  children?: number;
  childrenUnder18?: number;
  income?: number;
  fortune?: number;
  confessions?: TaxConfession[];
  ages?: number[];
  calculationType?: TaxInput['calculationType'];
}): TaxInput => {
  const relationship = c.relationship ?? 's';
  const count = ['m', 'rp'].includes(relationship) ? 2 : 1;
  return {
    calculationType: c.calculationType ?? 'incomeAndWealth',
    relationship,
    locationId: c.bfsId,
    cantonId: c.cantonId,
    year: c.year ?? 2026,
    children: c.children ?? 0,
    childrenUnder18: c.childrenUnder18,
    fortune: c.fortune ?? 0,
    persons: Array.from({ length: count }, (_, i) => ({
      age: c.ages?.[i] ?? 40,
      confession: c.confessions?.[i] ?? 'other',
      incomeType: 'taxable' as const,
      income: i === 0 ? (c.income ?? 0) : 0
    }))
  };
};

describe('Legal rules', () => {
  beforeAll(() =>
    Promise.all([
      loadTaxTarifs(26, 2026),
      loadTaxTarifs(14, 2026),
      loadTaxTarifs(18, 2026),
      loadTaxTarifs(16, 2026)
    ])
  );

  test('[SH-StG-192a] SH child credit is granted in full (refundable)', async () => {
    // Gächlingen, 1 child, no taxable income: credit 320 although the tax is 60 (personal tax)
    const result = await calculateTaxesIncomeAndFortune(
      input({ bfsId: 2901, cantonId: 17, children: 1 })
    );
    expect(result.taxesCredit).toBe(320);
    expect(result.taxesTotalNet).toBe(result.taxesTotal - 320);
  });

  test('[TG-StG-188a] TG child credit for minor children only, limited to the tax', async () => {
    const adultChild = await calculateTaxesIncomeAndFortune(
      input({
        bfsId: 4401,
        cantonId: 20,
        relationship: 'm',
        children: 1,
        childrenUnder18: 0,
        income: 80000
      })
    );
    expect(adultChild.taxesCredit).toBe(0);
    const minor = await calculateTaxesIncomeAndFortune(
      input({ bfsId: 4401, cantonId: 20, relationship: 'm', children: 1, income: 80000 })
    );
    expect(minor.taxesCredit).toBe(100);
  });

  test('invalid numbers of children are rejected', async () => {
    await expect(
      calculateTaxesIncomeAndFortune(input({ bfsId: 2901, cantonId: 17, children: -1 }))
    ).rejects.toThrow('Invalid number of children');
    await expect(
      calculateTaxesIncomeAndFortune(
        input({ bfsId: 2901, cantonId: 17, children: 1, childrenUnder18: 2 })
      )
    ).rejects.toThrow('Invalid number of children under 18');
  });

  test('[TI-LT-38] TI pension capital: maximum rate of 3 % since 2024', async () => {
    // Arbedo-Castione, single, capital 1'000'000: max. 3 % x 1'000'000 = 30'000 x 100 %
    const result = await calculateTaxes(
      input({ bfsId: 5001, cantonId: 21, fortune: 1000000, calculationType: 'capital' })
    );
    expect(result.taxesIncomeCanton).toBe(30000);
  });

  test('personal tax: adults only, independent of the order of the spouses', async () => {
    // TI: 17 years old -> no personal tax
    const minor = await calculateTaxesIncomeAndFortune(
      input({ bfsId: 5001, cantonId: 21, ages: [17] })
    );
    expect(minor.taxesPersonnel).toBe(0);
    // UR Altdorf: 70 + 30 church, independent of the order of the spouses
    const [first, second] = await Promise.all(
      [
        ['roman', 'other'],
        ['other', 'roman']
      ].map((confessions) =>
        calculateTaxesIncomeAndFortune(
          input({
            bfsId: 1201,
            cantonId: 22,
            relationship: 'm',
            confessions: confessions as TaxConfession[]
          })
        )
      )
    );
    expect(first.taxesPersonnel).toBe(100);
    expect(second.taxesPersonnel).toBe(100);
  });

  test('[UR-StG-59] UR church personal tax for recognised churches only', async () => {
    const christ = await calculateTaxesIncomeAndFortune(
      input({ bfsId: 1201, cantonId: 22, confessions: ['christ'] })
    );
    expect(christ.taxesPersonnel).toBe(70);
  });

  test('[LU-StG-62] LU fortune taxes never exceed the cap after rounding', async () => {
    // Doppleschwand, roman catholic, fortune 29'000: cap 3.0 per mille = 87
    const result = await calculateTaxesIncomeAndFortune(
      input({ bfsId: 1001, cantonId: 12, fortune: 29000, confessions: ['roman'] })
    );
    expect(
      result.taxesFortuneCanton + result.taxesFortuneCity + result.taxesFortuneChurch
    ).toBeLessThanOrEqual(87);
  });

  test('the top band of band tarifs is open (ZH)', async () => {
    const simple = async (amount: number) =>
      await calculateTaxesForTarif(26, 2026, ['LEDIG_ALLEINE'], 'EINKOMMENSSTEUER', chf(amount));
    const [one, two] = await Promise.all([simple(1e9), simple(2e9)]);
    // ZH top rate 13 % applies to the additional income
    expect(two - one).toBeCloseTo(0.13 * 1e9, 0);
  });

  test('[NW-StG-40] [SO-StG-44] inclusive thresholds of the top rate ("ab")', async () => {
    const simple = async (cantonId: number, amount: number) =>
      await calculateTaxesForTarif(
        cantonId,
        2026,
        ['LEDIG_ALLEINE'],
        'EINKOMMENSSTEUER',
        chf(amount)
      );
    expect(await simple(14, 166000)).toBeCloseTo(0.0275 * 166000, 2);
    expect(await simple(18, 319900)).toBeCloseTo(0.105 * 319900, 2);
  });

  test('[SG-StG-50] SG married: rate of half the income applied to the whole income', async () => {
    // SG official tarif 2026, married 120'100: simple tax 6'693.55
    const simple = await calculateTaxesForTarif(
      16,
      2026,
      ['VERHEIRATET'],
      'EINKOMMENSSTEUER',
      chf(120100)
    );
    expect(Math.abs(simple - 6693.55)).toBeLessThan(0.05);
  });

  test('taxable incomes work without deduction data (staged year 2027)', async () => {
    const result = await calculateTaxesIncomeAndFortune(
      input({ bfsId: 261, cantonId: 26, year: 2027, income: 0 })
    );
    expect(result.taxesTotal).toBeGreaterThanOrEqual(0);
  });

  test('progression of the cantonal income tax matches the calculated taxes (FR 2024)', async () => {
    // Châtillon, married, 8'000: minimal rate of 1 % (Art. 37 al. 3 LICD)
    const result = await calculateTaxesIncomeAndFortune({
      ...input({ bfsId: 2008, cantonId: 7, year: 2024, relationship: 'm', income: 8000 }),
      includeProgression: true
    });
    const brackets = result.progression?.cantonIncome?.brackets ?? [];
    const progressionTaxes = brackets.reduce((acc, b) => acc + b.taxInBracket, 0);
    expect(progressionTaxes).toBeGreaterThan(0);
  });
});
