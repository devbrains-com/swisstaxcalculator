import {
  isTaxDataPreloaded,
  isValidatedTaxDataPreloaded,
  preloadKey,
  preloadTaxData,
  preloadValidatedTaxData
} from './data/preload';
import { TaxInputError, validateTaxInput } from './helpers';
import { assertTaxLocation, loadLocations } from './location';
import { calculateIncomeAndFortune } from './income';
import { calculatePensionCapital } from './pensionCapital';
import { TaxInput, TaxResult } from './typesClient';

export { isTaxDataPreloaded, preloadTaxData, TaxInputError };

/** Calculation of a validated input with loaded data */
const calculateValidated = (taxInput: TaxInput): TaxResult =>
  taxInput.calculationType === 'capital'
    ? calculatePensionCapital(taxInput)
    : calculateIncomeAndFortune(taxInput);

/** Calculates the taxes synchronously (the data must be loaded with preloadTaxData) */
export const calculateTaxesSync = (taxInput: TaxInput): TaxResult => {
  validateTaxInput(taxInput);
  return calculateValidated(taxInput);
};

/** Calculates the taxes, loads the required data first */
export const calculateTaxes = async (taxInput: TaxInput): Promise<TaxResult> => {
  validateTaxInput(taxInput);
  await loadLocations(taxInput.year);
  assertTaxLocation(taxInput);
  if (!isValidatedTaxDataPreloaded(taxInput)) await preloadValidatedTaxData(taxInput);
  return calculateValidated(taxInput);
};

/** Prefixes the error of a batch input with its index (keeps the error class) */
const withIndex = (index: number, err: unknown) => {
  const message = `Input ${index}: ${(err as Error)?.message}`;
  return err instanceof TaxInputError ? new TaxInputError(message) : new Error(message);
};

/**
 * Calculates the taxes of many inputs: the data of all years and cantons is loaded once, the
 * calculations run synchronously afterwards (fastest way for batch processing).
 */
export const calculateTaxesBatch = async (taxInputs: TaxInput[]): Promise<TaxResult[]> => {
  const keys = new Map<string, TaxInput>();
  taxInputs.forEach((input, index) => {
    try {
      validateTaxInput(input);
    } catch (err) {
      throw withIndex(index, err);
    }
    const key = preloadKey(input);
    if (!keys.has(key)) keys.set(key, input);
  });
  // the municipality of every input is checked (independent of the data already loaded)
  await Promise.all([...new Set(taxInputs.map((input) => input.year))].map(loadLocations));
  taxInputs.forEach((input, index) => {
    try {
      assertTaxLocation(input);
    } catch (err) {
      throw withIndex(index, err);
    }
  });
  await Promise.all([...keys.values()].map(preloadValidatedTaxData));
  return taxInputs.map((input, index) => {
    try {
      return calculateValidated(input);
    } catch (err) {
      throw withIndex(index, err);
    }
  });
};
