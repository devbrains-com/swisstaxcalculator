import { beforeAll, describe, test, expect } from 'vitest';
import { loadTaxTarifs } from '../../tarif/provider';
import { roundChf } from '../../../utils/money';
import { calculatePensionCapitalSimpleTax } from '..';
import { getPensionCapitalDefinition } from '../provider';
import { TaxInput, TaxRelationship } from '../../typesClient';

const input = (relationship: TaxRelationship, children: number, capital: number): TaxInput => ({
  calculationType: 'capital',
  relationship,
  children,
  fortune: capital,
  year: 2022,
  cantonId: 26,
  locationId: 261,
  persons: [{ age: 65, confession: 'other', income: 0, incomeType: 'taxable' }]
});

describe('pension capital', () => {
  beforeAll(() => loadTaxTarifs(0, 2022));

  test('get definition throws error if canton not found', () => {
    expect(() => getPensionCapitalDefinition(-1, 2022)).toThrowError();
  });

  test('get definition returns a definition', () => {
    expect(getPensionCapitalDefinition(0, 2022)).toMatchObject({ tarif: 'ORDINARY' });
  });

  // [FED-DBG-38] one fifth of the DBG Art. 36 tarif (married tarif for married persons and
  // persons living with children)
  test.each<{ relationship: TaxRelationship; children: number; capital: number; expected: number }>(
    [
      { relationship: 's', children: 0, capital: 100000, expected: 575 },
      { relationship: 's', children: 0, capital: 100100, expected: 576 },
      { relationship: 's', children: 0, capital: 2000000, expected: 46000 },
      { relationship: 's', children: 0, capital: 100000000, expected: 2300000 },
      { relationship: 'c', children: 0, capital: 100000, expected: 575 },
      { relationship: 's', children: 1, capital: 100000, expected: 394 },
      { relationship: 'm', children: 0, capital: 100000, expected: 394 }
    ]
  )(
    'calculate the federal tax for $relationship, $children children, $capital -> $expected',
    ({ relationship, children, capital, expected }) => {
      const taxes = calculatePensionCapitalSimpleTax(
        input(relationship, children, capital),
        0,
        getPensionCapitalDefinition(0, 2022)
      );
      expect(roundChf(taxes)).toBe(expected);
    }
  );
});
