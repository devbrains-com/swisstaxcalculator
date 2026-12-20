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
    // [GR-StG-40a] exemption indexed (Art. 4): 5'800, 5'600 (2016-2018), 6'000 (2023-2024), 6'200
    { canton: 10, year: 2015, expected: { exemptBelow: 5800 } },
    { canton: 10, year: 2016, expected: { exemptBelow: 5600 } },
    { canton: 10, year: 2022, expected: { exemptBelow: 5800 } },
    { canton: 10, year: 2023, expected: { exemptBelow: 6000 } },
    { canton: 10, year: 2024, expected: { exemptBelow: 6000 } },
    { canton: 10, year: 2025, expected: { exemptBelow: 6200 } },
    // [GR-StG-40a] limits by household until 2020
    {
      canton: 10,
      year: 2020,
      expected: {
        minimum: { percent: 2, of: 'capital' },
        maximum: { percent: 4, of: 'capital' },
        familyLimits: {
          family: 'married',
          minimum: { percent: 1.5, of: 'capital' },
          maximum: { percent: 2.6, of: 'capital' }
        }
      }
    },
    // [ZH-StG-37] annual benefit 1/10 until 2021, 1/20 from 2022
    { canton: 26, year: 2021, expected: { annuityFactor: 1 / 10 } },
    { canton: 26, year: 2022, expected: { annuityFactor: 1 / 20 } },
    // [SZ-StG-38] maximum 2 % and one tarif until 2014
    { canton: 19, year: 2014, expected: { maximum: { percent: 2, of: 'capital' } } },
    { canton: 19, year: 2015, expected: { municipalTarif: true } },
    // [NW-StG-42] two fifths, minimum 0.8 % until 2020
    {
      canton: 14,
      year: 2020,
      expected: { fraction: 2 / 5, minimum: { percent: 0.8, of: 'taxable' } }
    },
    {
      canton: 14,
      year: 2021,
      expected: { fraction: 1 / 4, minimum: { percent: 0.5, of: 'taxable' } }
    },
    // [AG-StG-45] 40 % without a minimum until 2013
    { canton: 1, year: 2013, expected: { fraction: 0.4 } },
    { canton: 1, year: 2014, expected: { fraction: 0.3, minimum: { percent: 1, of: 'taxable' } } },
    // [AI-StG-40] one third, married only in 2010
    { canton: 2, year: 2010, expected: { fraction: 1 / 3, family: 'married' } },
    { canton: 2, year: 2011, expected: { fraction: 1 / 4, family: 'marriedOrChildren' } },
    // [VD-LI-49] one third until 2021 (2010 also single parents)
    { canton: 23, year: 2010, expected: { fraction: 1 / 3, family: 'marriedOrSingleParent' } },
    { canton: 23, year: 2021, expected: { fraction: 1 / 3, family: 'married' } },
    // [NE-LCdir-42] family rate 55 % until 2020
    { canton: 13, year: 2020, expected: { familySplitting: { share: 0.55, round100: true } } },
    { canton: 13, year: 2021, expected: { familySplitting: { share: 0.52, round100: true } } },
    // [UR-StG-45] no rounding rule in the law of 2009
    { canton: 22, year: 2011, expected: { capitalRounding: true } },
    // [ZG-StG-37] indexed threshold
    {
      canton: 25,
      year: 2011,
      expected: {
        bracketShares: expect.objectContaining({
          thresholds: expect.objectContaining({ 2010: 216000, 2012: 218200, 2027: 231600 })
        })
      }
    },
    // [VD-LI-49] 2027 reduction of 12 %
    { canton: 23, year: 2027, expected: { cantonTaxReduction: 0.88 } },
    // [VD-LI-49] one fifth since 2022
    { canton: 23, year: 2022, expected: { tarif: 'EINKOMMENSSTEUER', fraction: 1 / 5 } },
    // [VS-LF-33b] indexed maximum of the family reduction (dated published amounts)
    { canton: 24, year: 2022, expected: { familyTaxReduction: { percent: 2, max: 2340 } } },
    // 2016-2023: 2'340 not indexed (art. 236 covers art. 33b al. 4 since 2024)
    { canton: 24, year: 2016, expected: { familyTaxReduction: { percent: 2, max: 2340 } } },
    { canton: 24, year: 2023, expected: { familyTaxReduction: { percent: 2, max: 2340 } } },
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

  test('history: no minimum in AG until 2013, no family reduction in VS until 2015', () => {
    expect(getPensionCapitalDefinition(1, 2013)).not.toHaveProperty('minimum');
    expect(getPensionCapitalDefinition(24, 2015)).not.toHaveProperty('familyTaxReduction');
    expect(getPensionCapitalDefinition(24, 2015)).not.toHaveProperty('family');
    expect(getPensionCapitalDefinition(22, 2010)).not.toHaveProperty('capitalRounding');
    expect(getPensionCapitalDefinition(19, 2014)).not.toHaveProperty('municipalTarif');
    expect(() => getPensionCapitalDefinition(5, 2013)).toThrowError();
  });

  test('family brackets of the law (BE 2010, JU 2012)', () => {
    const familyTarif: [number, number][] = [[Infinity, 0.5]];
    const definition = { familyTarif, family: 'marriedOrChildren' as const };
    expect(simpleTax(definition, 'm', 120000)).toBe(600);
    expect(simpleTax(definition, 's', 120000, 1)).toBe(600);
    expect(simpleTax(definition, 's', 120000)).toBe(500 + 1400);
  });

  test('[BE-StG-44] 2010 and [JU-LI-37] 2012: brackets of the law per household', () => {
    const tax = (
      cantonId: number,
      year: number,
      rel: TaxRelationship,
      capital: number,
      children = 0
    ) =>
      calculatePensionCapitalSimpleTax(
        { ...input(rel, children, capital), year, cantonId },
        cantonId,
        getPensionCapitalDefinition(cantonId, year)
      );
    // BE 2010 Abs. 3: 26'300 at 0.8 %, 26'300 at 1.05 %, rest at 1.35 %; Abs. 2: 52'500 at 0.8 %, rest 1.15 %
    expect(tax(4, 2010, 's', 100050)).toBeCloseTo(210.4 + 276.15 + 47400 * 0.0135, 6);
    expect(tax(4, 2010, 'm', 100000)).toBeCloseTo(420 + 47500 * 0.0115, 6);
    expect(tax(4, 2010, 's', 100000, 1)).toBeCloseTo(420 + 47500 * 0.0115, 6);
    // Freigrenze "unter 5000 Franken"
    expect(tax(4, 2010, 's', 4999)).toBe(0);
    expect(tax(4, 2010, 's', 5000)).toBeCloseTo(40, 6);
    // JU 2012 (ADLI: 53'300): others 1.1 / 1.3 / 1.7 %, married and single parents 0.9 / 1.1 / 1.3 %
    expect(tax(11, 2012, 's', 100000)).toBeCloseTo(586.3 + 46700 * 0.013, 6);
    expect(tax(11, 2012, 'm', 100000)).toBeCloseTo(479.7 + 46700 * 0.011, 6);
    expect(tax(11, 2012, 'c', 100000, 1)).toBeCloseTo(586.3 + 46700 * 0.013, 6);
  });

  test('limits of another group of households (GR until 2020)', () => {
    const definition: Partial<PensionCapitalDefinition> = {
      family: 'marriedOrChildren',
      minimum: { percent: 2, of: 'capital' },
      maximum: { percent: 4, of: 'capital' },
      familyLimits: {
        family: 'married',
        minimum: { percent: 1.5, of: 'capital' },
        maximum: { percent: 2.6, of: 'capital' }
      }
    };
    // 10'000 at 1 %: the minimum of the household
    expect(simpleTax(definition, 'm', 10000)).toBe(150);
    expect(simpleTax(definition, 's', 10000, 1)).toBe(200);
    expect(simpleTax(definition, 's', 10000)).toBe(200);
    // brackets 1 % / 3 %: 1'000'000 -> 29'000, capped at 2.6 % for married persons only
    expect(
      simpleTax(
        {
          ...definition,
          tarif: [
            [50000, 1],
            [Infinity, 3]
          ]
        },
        'm',
        1000000
      )
    ).toBeCloseTo(26000, 6);
    expect(
      simpleTax(
        {
          ...definition,
          tarif: [
            [50000, 1],
            [Infinity, 3]
          ]
        },
        's',
        1000000
      )
    ).toBeCloseTo(29000, 6);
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
