import { loadTaxDeductionTables } from '../deduction/provider';
import { loadTaxFactors } from '../factor/provider';
import { loadPersonnelTaxes } from '../personnel/provider';
import { loadTaxTarifs } from '../tarif/provider';
import { TaxInput } from '../typesClient';

/** Deductions are only required if no person has a taxable income */
export const needsDeductions = (taxInput: TaxInput) =>
  taxInput.calculationType === 'incomeAndWealth' &&
  !taxInput.persons.some((person) => person.incomeType === 'taxable');

const preloaded = new Set<string>();

const preloadKey = (taxInput: TaxInput) =>
  `${taxInput.year}/${taxInput.cantonId}/${needsDeductions(taxInput)}`;

/** true if the data of the input is loaded (calculateTaxesSync can be used) */
export const isTaxDataPreloaded = (taxInput: TaxInput) => preloaded.has(preloadKey(taxInput));

/** Loads all data required to calculate the taxes of the input (once per year and canton) */
export const preloadTaxData = async (taxInput: TaxInput) => {
  const key = preloadKey(taxInput);
  if (preloaded.has(key)) return;
  const { year, cantonId } = taxInput;
  await Promise.all([
    loadTaxTarifs(cantonId, year),
    loadTaxTarifs(0, year),
    loadTaxFactors(year, cantonId),
    loadPersonnelTaxes(year),
    ...(needsDeductions(taxInput)
      ? [loadTaxDeductionTables(cantonId, year), loadTaxDeductionTables(0, year)]
      : [])
  ]);
  preloaded.add(key);
};
