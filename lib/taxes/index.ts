import { isTaxDataPreloaded, preloadKey, preloadTaxData } from './data/preload';
import { validateTaxInputIdentity } from './helpers';
import { calculateTaxesIncomeAndFortuneSync } from './income';
import { calculatePensionCapitalTaxesSync } from './pensionCapital';
import { TaxInput, TaxResult } from './typesClient';

export { isTaxDataPreloaded, preloadTaxData };

/** Calculates the taxes synchronously (the data must be loaded with preloadTaxData) */
export const calculateTaxesSync = (taxInput: TaxInput): TaxResult => {
  switch (taxInput.calculationType) {
    case 'incomeAndWealth':
      return calculateTaxesIncomeAndFortuneSync(taxInput);
    case 'capital':
      return calculatePensionCapitalTaxesSync(taxInput);
  }

  throw new Error('Tax type not supported');
};

/** Calculates the taxes, loads the required data first */
export const calculateTaxes = async (taxInput: TaxInput): Promise<TaxResult> => {
  if (!isTaxDataPreloaded(taxInput)) await preloadTaxData(taxInput);
  return calculateTaxesSync(taxInput);
};

/**
 * Calculates the taxes of many inputs: the data of all years and cantons is loaded once, the
 * calculations run synchronously afterwards (fastest way for batch processing).
 */
export const calculateTaxesBatch = async (taxInputs: TaxInput[]): Promise<TaxResult[]> => {
  const keys = new Map<string, TaxInput>();
  taxInputs.forEach((input, index) => {
    try {
      validateTaxInputIdentity(input);
    } catch (err) {
      throw new Error(`Input ${index}: ${(err as Error).message}`);
    }
    const key = preloadKey(input);
    if (!keys.has(key)) keys.set(key, input);
  });
  await Promise.all([...keys.values()].map(preloadTaxData));
  return taxInputs.map((input, index) => {
    try {
      return calculateTaxesSync(input);
    } catch (err) {
      throw new Error(`Input ${index}: ${(err as Error).message}`);
    }
  });
};
