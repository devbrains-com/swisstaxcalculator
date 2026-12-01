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

export const validateTaxInput = (taxInput: TaxInput) => {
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
};

export const getParsedTaxYears = () => {
  const resolvedPath = path.resolve(`${dataParsedBasePath}`);
  const content = readdirSync(resolvedPath, { withFileTypes: true });
  return content
    .filter((item) => item.isDirectory() && !isNaN(Number(item.name)))
    .map((item) => Number(item.name));
};
