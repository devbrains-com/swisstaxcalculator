import { describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import { be } from '../deduction/cantons/be';
import { DeductionContext } from '../deduction/rules';
import { TaxInput, TaxRelationship } from '../typesClient';

/** Rules of the law in force on 1.1.2027 (docs/tax-years.md, "2027: check against the law") */
const input = (
  cantonId: number,
  locationId: number,
  year: number,
  relationship: TaxRelationship,
  fortune: number,
  children = 0
): TaxInput => {
  const person = {
    age: 40,
    confession: 'other' as const,
    incomeType: 'taxable' as const,
    income: 50000
  };
  return {
    calculationType: 'incomeAndWealth',
    relationship,
    locationId,
    cantonId,
    year,
    children,
    fortune,
    persons: ['m', 'rp', 'c'].includes(relationship) ? [person, { ...person, income: 0 }] : [person]
  };
};

const fortuneTaxes = async (i: TaxInput) => {
  const r = await calculateTaxes(i);
  return r.taxesFortuneCanton + r.taxesFortuneCity + r.taxesFortuneChurch;
};

describe('[BE-StG-65] BE fortune tax threshold of the spouses from 2027', () => {
  const bern = (year: number, rel: TaxRelationship, fortune: number) =>
    input(4, 351, year, rel, fortune);

  test('spouses: no fortune tax below 200 000 from 2027', async () => {
    expect(await fortuneTaxes(bern(2027, 'm', 199900))).toBe(0);
    expect(await fortuneTaxes(bern(2027, 'rp', 150000))).toBe(0);
    expect(await fortuneTaxes(bern(2027, 'm', 200000))).toBeGreaterThan(0);
    expect(await fortuneTaxes(bern(2026, 'm', 150000))).toBeGreaterThan(0);
  });

  test('separately assessed persons: the threshold of 100 000 of the tarif', async () => {
    expect(await fortuneTaxes(bern(2027, 's', 99000))).toBe(0);
    expect(await fortuneTaxes(bern(2027, 's', 150000))).toBeGreaterThan(0);
  });
});

test('[BE-StG-64] BE fortune deduction of 9 000 per separately assessed person from 2027', () => {
  const rule = be.fortune.find((r) => r.id === 'SozLedig_VM');
  const amount = (year: number, married: boolean) => {
    const result = rule?.apply({
      year,
      input: input(4, 351, year, married ? 'm' : 's', 0),
      household: { married, children: 0, unmarriedWithChildren: false },
      previous: [],
      gross: []
    } as unknown as DeductionContext);
    return (Array.isArray(result) ? result[0] : result)?.amount;
  };
  expect(amount(2027, false)).toBe(9000);
  expect(amount(2026, false)).toBe(0);
  expect(amount(2027, true)).toBeUndefined();
});

test('[VD-LI-58] VD single parents: the fortune exemption of single persons (not doubled)', async () => {
  const lausanne = (year: number, rel: TaxRelationship, children: number) =>
    input(23, 5586, year, rel, 100000, children);
  for (const year of [2026, 2027]) {
    expect(await fortuneTaxes(lausanne(year, 'm', 0))).toBe(0);
    expect(await fortuneTaxes(lausanne(year, 's', 1))).toBe(
      await fortuneTaxes(lausanne(year, 's', 0))
    );
    expect(await fortuneTaxes(lausanne(year, 's', 1))).toBeGreaterThan(0);
  }
});
