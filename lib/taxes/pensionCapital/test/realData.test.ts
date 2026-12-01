import { beforeAll, describe, test, expect } from 'vitest';
import { loadTaxTarifs } from '../../tarif/provider';
import { Chf, chf, roundChf } from '~/lib/utils/money';
import { calculatePensionCapitalIncomeTaxes } from '..';
import { TaxTarifGroupWithFallback } from '../../tarif/types';
import { getPensionCreditDefinition } from '../provider';

describe('pension capital', () => {
  beforeAll(() => loadTaxTarifs(0, 2022));

  test('get definition throws error if canton not found', () => {
    expect(() => getPensionCreditDefinition(-1, 2022)).toThrowError();
  });

  test('get definition returns a definition', () => {
    expect(getPensionCreditDefinition(0, 2022)).toBeTruthy();
  });

  test.each<{
    tarifGroup: TaxTarifGroupWithFallback;
    capital: Chf;
    cantonId: number;
    incomeTaxFactor: number;
    expected: number;
  }>([
    {
      tarifGroup: ['LEDIG_ALLEINE'],
      cantonId: 0,
      capital: chf(100000),
      incomeTaxFactor: 0.2,
      expected: 575
    },
    {
      tarifGroup: ['LEDIG_ALLEINE'],
      cantonId: 0,
      capital: chf(100100),
      incomeTaxFactor: 0.2,
      expected: 576
    },
    {
      tarifGroup: ['LEDIG_ALLEINE'],
      cantonId: 0,
      capital: chf(2000000),
      incomeTaxFactor: 0.2,
      expected: 46000
    },
    {
      tarifGroup: ['LEDIG_ALLEINE'],
      cantonId: 0,
      capital: chf(100000000),
      incomeTaxFactor: 0.2,
      expected: 2300000
    },
    {
      tarifGroup: ['LEDIG_KONKUBINAT'],
      cantonId: 0,
      capital: chf(100000),
      incomeTaxFactor: 0.2,
      expected: 575
    },
    {
      tarifGroup: ['LEDIG_MIT_KINDER'],
      cantonId: 0,
      capital: chf(100000),
      incomeTaxFactor: 0.2,
      expected: 394
    },
    {
      tarifGroup: ['VERHEIRATET'],
      cantonId: 0,
      capital: chf(100000),
      incomeTaxFactor: 0.2,
      expected: 394
    }
  ])(
    'calculate income tax for $tarifGroup, $cantonId, $amount, $incomeTaxFactor -> $expected',
    async ({ tarifGroup, cantonId, capital, incomeTaxFactor, expected }) => {
      expect(
        roundChf(
          await calculatePensionCapitalIncomeTaxes({
            tarifGroup,
            cantonId,
            year: 2022,
            capital,
            incomeTaxFactor
          })
        )
      ).toBe(expected);
    }
  );
});
