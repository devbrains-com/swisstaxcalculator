import { readdirSync } from 'fs';
import path from 'path';
import { dataParsedBasePath } from './constants';
import { TaxInput } from './typesClient';

export const isMarried = (taxInput: TaxInput) =>
  taxInput.relationship === 'm' || taxInput.relationship === 'rp';
export const isMarriedOrHasChildren = (taxInput: TaxInput) =>
  taxInput.relationship === 'm' || taxInput.relationship === 'rp' || taxInput.children > 0;
export const isSingle = (taxInput: TaxInput) =>
  taxInput.relationship === 's' || taxInput.relationship === 'c';

const isNonNegativeInteger = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const calculationTypes = ['incomeAndWealth', 'capital'];
const relationships = ['s', 'm', 'rp', 'c'];

/**
 * Validates the identifiers of an input before any data is loaded (the data caches are keyed by
 * year and canton, a string "2026" must not be accepted as the year 2026).
 */
export const validateTaxInputIdentity = (taxInput: TaxInput) => {
  if (typeof taxInput !== 'object' || taxInput === null) throw new Error('Invalid tax input');
  if (!calculationTypes.includes(taxInput.calculationType)) {
    throw new Error('Invalid calculation type');
  }
  if (!relationships.includes(taxInput.relationship)) throw new Error('Invalid relationship');
  if (!isNonNegativeInteger(taxInput.cantonId) || taxInput.cantonId < 1 || taxInput.cantonId > 26) {
    throw new Error('Invalid canton');
  }
  if (!isNonNegativeInteger(taxInput.locationId)) throw new Error('Invalid location');
  if (!isNonNegativeInteger(taxInput.year)) throw new Error('Invalid tax year');
  if (!getParsedTaxYears().includes(taxInput.year)) {
    throw new Error(`Tax year ${taxInput.year} is not supported`);
  }
  if (!Array.isArray(taxInput.persons)) throw new Error('Invalid persons');
};

export const validateTaxInput = (taxInput: TaxInput) => {
  validateTaxInputIdentity(taxInput);
  if (!isNonNegativeInteger(taxInput.children)) {
    throw new Error('Invalid number of children');
  }
  if (
    taxInput.childrenUnder18 !== undefined &&
    (!isNonNegativeInteger(taxInput.childrenUnder18) ||
      taxInput.childrenUnder18 > taxInput.children)
  ) {
    throw new Error('Invalid number of children under 18');
  }

  const personsCount = taxInput.persons.length;
  if (personsCount < 1 || personsCount > 2) {
    throw new Error('Invalid number of persons');
  }

  if (personsCount === 1 && ['m', 'rp'].includes(taxInput.relationship)) {
    throw new Error('Invalid relationship for single person');
  }

  if (personsCount === 2 && ['s', 'c'].includes(taxInput.relationship)) {
    throw new Error('Invalid relationship for two persons');
  }

  // A taxable income already contains the deductions of the household; mixed with gross / net
  // incomes the deductions of the household can not be determined
  const taxable = taxInput.persons.filter((person) => person.incomeType === 'taxable').length;
  if (taxInput.calculationType === 'incomeAndWealth' && taxable > 0 && taxable < personsCount) {
    throw new Error('Taxable incomes can not be combined with gross or net incomes');
  }
};

let parsedTaxYears: number[] | undefined;

/** Years with parsed tax data (read once) */
export const getParsedTaxYears = () => {
  if (!parsedTaxYears) {
    const resolvedPath = path.resolve(`${dataParsedBasePath}`);
    const content = readdirSync(resolvedPath, { withFileTypes: true });
    parsedTaxYears = content
      .filter((item) => item.isDirectory() && !isNaN(Number(item.name)))
      .map((item) => Number(item.name))
      .sort((a, b) => a - b);
  }
  return parsedTaxYears;
};
