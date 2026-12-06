import { loadTaxDeductionTables } from '../deduction/provider';
import { loadTaxFactors } from '../factor/provider';
import { loadPersonnelTaxes } from '../personnel/provider';
import { loadTaxTarifs } from '../tarif/provider';
import { assertTaxLocation, isKnownTaxLocation, loadLocations } from '../location';
import { validateTaxInput } from '../helpers';
import { TaxInput } from '../typesClient';

/**
 * Deductions are only required if no person has a taxable income, or for joint children: the
 * child deduction of the canton and the net incomes of the parents decide who gets what
 * (jointChildren.ts)
 */
export const needsDeductions = (taxInput: TaxInput) =>
  taxInput.calculationType === 'incomeAndWealth' &&
  (taxInput.jointChildren !== undefined ||
    !taxInput.persons.some((person) => person.incomeType === 'taxable'));

const preloaded = new Set<string>();

/** Personal taxes are only part of the income and fortune taxes */
const needsPersonalTaxes = (taxInput: TaxInput) => taxInput.calculationType === 'incomeAndWealth';

/** Key of the data an input requires (identifiers validated, so keys are canonical) */
export const preloadKey = (taxInput: TaxInput) =>
  `${taxInput.year}/${taxInput.cantonId}/${needsPersonalTaxes(taxInput)}/${needsDeductions(taxInput)}`;

/** true if the data of the input is loaded (calculateTaxesSync can be used) */
export const isTaxDataPreloaded = (taxInput: TaxInput) => {
  try {
    validateTaxInput(taxInput);
  } catch {
    return false;
  }
  return isKnownTaxLocation(taxInput) && preloaded.has(preloadKey(taxInput));
};

/** Loads the data of a validated input (once per key) */
export const preloadValidatedTaxData = async (taxInput: TaxInput) => {
  const key = preloadKey(taxInput);
  if (preloaded.has(key)) return;
  const { year, cantonId } = taxInput;
  // the municipality is checked before canton specific data is required (invalid input: 400)
  await loadLocations(year);
  assertTaxLocation(taxInput);
  await Promise.all([
    loadTaxTarifs(cantonId, year),
    loadTaxTarifs(0, year),
    loadTaxFactors(year, cantonId),
    ...(needsPersonalTaxes(taxInput) ? [loadPersonnelTaxes(year)] : []),
    ...(needsDeductions(taxInput)
      ? [loadTaxDeductionTables(cantonId, year), loadTaxDeductionTables(0, year)]
      : [])
  ]);
  preloaded.add(key);
};

/** Loads all data required to calculate the taxes of the input (once per year and canton) */
export const preloadTaxData = async (taxInput: TaxInput) => {
  validateTaxInput(taxInput);
  await loadLocations(taxInput.year);
  assertTaxLocation(taxInput);
  await preloadValidatedTaxData(taxInput);
};

/** true if the data of a validated input is loaded */
export const isValidatedTaxDataPreloaded = (taxInput: TaxInput) =>
  preloaded.has(preloadKey(taxInput));
