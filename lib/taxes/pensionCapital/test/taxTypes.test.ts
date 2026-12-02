import { describe, test, expect } from 'vitest';
import { calculatePensionCapitalSimpleTax, isPensionCapitalFamily } from '..';
import { getPensionCapitalDefinition } from '../provider';
import { PensionCapitalDefinition } from '../types';
import { TaxInput, TaxRelationship } from '../../typesClient';

const input = (relationship: TaxRelationship, children: number, capital: number): TaxInput => ({
  calculationType: 'capital',
  relationship,
  children,
  fortune: capital,
  year: 2026,
  cantonId: 7,
  locationId: 2008,
  persons: [{ age: 65, confession: 'other', income: 0, incomeType: 'taxable' }]
});

// tarif of the law as brackets: no tarif data required
const brackets: [number, number][] = [
  [50000, 1],
  [Infinity, 2]
];
const simpleTax = (
  definition: Partial<PensionCapitalDefinition>,
  relationship: TaxRelationship,
  capital: number,
  children = 0
) =>
  calculatePensionCapitalSimpleTax(input(relationship, children, capital), 7, {
    tarif: brackets,
    ...definition
  });

describe('taxes pension capital', () => {
  test.each<{
    family: PensionCapitalDefinition['family'];
    rel: TaxRelationship;
    children: number;
    expected: boolean;
  }>([
    { family: undefined, rel: 'm', children: 0, expected: false },
    { family: 'marriedOrChildren', rel: 'm', children: 0, expected: true },
    { family: 'marriedOrChildren', rel: 'rp', children: 0, expected: true },
    { family: 'marriedOrChildren', rel: 's', children: 0, expected: false },
    { family: 'marriedOrChildren', rel: 's', children: 1, expected: true },
    { family: 'marriedOrChildren', rel: 'c', children: 1, expected: true },
    { family: 'marriedOrSingleParent', rel: 's', children: 1, expected: true },
    { family: 'marriedOrSingleParent', rel: 'c', children: 1, expected: false },
    { family: 'married', rel: 's', children: 1, expected: false },
    { family: 'married', rel: 'm', children: 0, expected: true }
  ])(
    'family $family, $rel with $children children -> $expected',
    ({ family, rel, children, expected }) => {
      expect(isPensionCapitalFamily(family, rel, children)).toBe(expected);
    }
  );

  test('get definition for unknown canton -> throws', () => {
    expect(() => getPensionCapitalDefinition(-1, 2026)).toThrowError();
  });

  test.each<{ canton: number; year: number; expected: Partial<PensionCapitalDefinition> }>([
    // [SZ-StG-38] maximum 2.5 % until 2025, 1.5 % from 2026
    { canton: 19, year: 2025, expected: { maximum: { percent: 2.5, of: 'capital' } } },
    { canton: 19, year: 2026, expected: { maximum: { percent: 1.5, of: 'capital' } } },
    // [TI-LT-38] maximum 3 % since 2024
    { canton: 21, year: 2024, expected: { maximum: { percent: 3, of: 'capital' } } },
    // [LU-StG-58] § 259f from 2025
    { canton: 12, year: 2024, expected: { tarif: 'ORDINARY' } },
    { canton: 12, year: 2025, expected: { tarif: 'VORSORGESTEUER' } },
    // [FR-LICD-39] version 2022 and version since 2023
    {
      canton: 7,
      year: 2022,
      expected: { familyDeduction: 5000, exemptBelow: 5000, cantonTaxRate: 100 }
    },
    { canton: 7, year: 2023, expected: { familyDeduction: 10000, exemptBelow: 10000 } },
    // [GR-StG-40a] exemption indexed from 2025
    { canton: 10, year: 2024, expected: { exemptBelow: 5600 } },
    { canton: 10, year: 2025, expected: { exemptBelow: 6200 } },
    // [VD-LI-49] 2027 reduction of 12 %
    { canton: 23, year: 2027, expected: { cantonTaxReduction: 0.88 } },
    // [VD-LI-49] one fifth since 2022
    { canton: 23, year: 2022, expected: { tarif: 'EINKOMMENSSTEUER', fraction: 1 / 5 } },
    // [VS-LF-33b] indexed maximum of the family reduction (dated published amounts)
    { canton: 24, year: 2022, expected: { familyTaxReduction: { percent: 2, max: 2340 } } },
    { canton: 24, year: 2023, expected: { familyTaxReduction: { percent: 2, max: 2395 } } },
    { canton: 24, year: 2024, expected: { familyTaxReduction: { percent: 2, max: 2430 } } },
    { canton: 24, year: 2025, expected: { familyTaxReduction: { percent: 2, max: 2450 } } },
    { canton: 24, year: 2026, expected: { familyTaxReduction: { percent: 2, max: 2450 } } },
    { canton: 24, year: 2027, expected: { familyTaxReduction: { percent: 2, max: 2485 } } }
  ])('definition of canton $canton in $year', ({ canton, year, expected }) => {
    expect(getPensionCapitalDefinition(canton, year)).toMatchObject(expected);
  });

  test('no maximum in TI before 2024, no reduction in VD 2026', () => {
    expect(getPensionCapitalDefinition(21, 2023)).not.toHaveProperty('maximum');
    expect(getPensionCapitalDefinition(23, 2026)).not.toHaveProperty('cantonTaxReduction');
  });

  test('brackets of the law', () => {
    expect(simpleTax({}, 's', 120000)).toBe(500 + 1400);
  });

  test('fraction of the tarif', () => {
    expect(simpleTax({ fraction: 1 / 4 }, 's', 120000)).toBe(475);
  });

  test('capital rounded down to 100', () => {
    expect(simpleTax({ capitalRounding: true }, 's', 120099)).toBe(1900);
    expect(simpleTax({}, 's', 120099)).toBeCloseTo(1901.98, 6);
  });

  test('family deduction and exemption of the net capital', () => {
    const definition = {
      family: 'marriedOrChildren' as const,
      familyDeduction: 10000,
      exemptBelow: 10000
    };
    expect(simpleTax(definition, 's', 9999)).toBe(0);
    expect(simpleTax(definition, 's', 10000)).toBe(100);
    expect(simpleTax(definition, 'm', 19999)).toBe(0);
    expect(simpleTax(definition, 'm', 20000)).toBe(100);
    expect(simpleTax(definition, 's', 20000, 1)).toBe(100);
  });

  test('minimum and maximum of the capital or of the taxable capital', () => {
    expect(simpleTax({ minimum: { percent: 1.5, of: 'capital' } }, 's', 40000)).toBe(600);
    expect(simpleTax({ maximum: { percent: 1.2, of: 'capital' } }, 's', 120000)).toBe(1440);
    expect(
      simpleTax({ capitalRounding: true, minimum: { percent: 1.5, of: 'taxable' } }, 's', 40050)
    ).toBe(600);
    expect(
      simpleTax({ capitalRounding: true, minimum: { percent: 1.5, of: 'capital' } }, 's', 40050)
    ).toBeCloseTo(600.75, 6);
  });

  test('rate of the annual benefit applied to the capital', () => {
    // annual benefit 1/20 of 1'200'000 = 60'000: rate (500 + 200) / 60'000
    expect(simpleTax({ annuityFactor: 1 / 20 }, 's', 1200000)).toBeCloseTo(14000, 6);
  });

  test('family divisor and share of the rate determining amount', () => {
    // rate of 120'000 / 2 = 60'000
    const divisor = {
      family: 'marriedOrChildren' as const,
      familySplitting: { divisor: 2, round100: false }
    };
    expect(simpleTax(divisor, 'm', 120000)).toBeCloseTo(1400, 6);
    expect(simpleTax(divisor, 's', 120000)).toBe(1900);
    // rate of 52 % of 120'000 = 62'400
    const share = {
      family: 'marriedOrChildren' as const,
      familySplitting: { share: 0.52, round100: true }
    };
    expect(simpleTax(share, 'm', 120000)).toBeCloseTo((120000 * 748) / 62400, 6);
  });

  test('shares of the tarif below and above a threshold', () => {
    const definition = { bracketShares: { thresholds: { 2022: 50000 }, below: 0.3, above: 0.4 } };
    expect(simpleTax(definition, 's', 120000)).toBeCloseTo(0.3 * 500 + 0.4 * 1400, 6);
    expect(simpleTax(definition, 's', 40000)).toBeCloseTo(0.3 * 400, 6);
  });
});
