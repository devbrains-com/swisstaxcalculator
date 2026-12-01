import { isTaxDataPreloaded, needsDeductions, preloadTaxData } from './data/preload';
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
  taxInputs.forEach((input) => {
    const key = `${input.year}/${input.cantonId}/${needsDeductions(input)}`;
    if (!keys.has(key)) keys.set(key, input);
  });
  await Promise.all([...keys.values()].map(preloadTaxData));
  return taxInputs.map(calculateTaxesSync);
};
