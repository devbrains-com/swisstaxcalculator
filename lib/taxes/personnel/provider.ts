import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import { PersonnelTaxItem } from './types';
import { dataParsedBasePath } from '../constants';
import { getParsedTaxYears } from '../helpers';

const personnelTaxesByYear = new Map<number, Map<number, PersonnelTaxItem>>();

// Personal taxes are probed from the ESTV calculator and may not exist for every year:
// fall back to the nearest year with data
const getPersonnelTaxYear = (year: number) => {
  if (existsSync(path.resolve(`${dataParsedBasePath}${year}/personalTaxes.json`))) return year;
  const years = getParsedTaxYears().filter((y) =>
    existsSync(path.resolve(`${dataParsedBasePath}${y}/personalTaxes.json`))
  );
  if (years.length === 0) throw new Error('No personal taxes found');
  return years.reduce((best, y) => (Math.abs(y - year) < Math.abs(best - year) ? y : best));
};

const loadPersonnelTaxesIfRequired = async (year: number) => {
  if (personnelTaxesByYear.has(year)) return;

  const resolvedPath = path.resolve(
    `${dataParsedBasePath}${getPersonnelTaxYear(year)}/personalTaxes.json`
  );
  const personnelTaxes: Record<string, PersonnelTaxItem> = JSON.parse(
    (await readFile(new URL(resolvedPath, import.meta.url))).toString()
  );

  personnelTaxesByYear.set(
    year,
    new Map(Object.entries(personnelTaxes).map(([bfsId, item]) => [Number(bfsId), item]))
  );
};

/**
 * Returns the personal tax definition for a location (BfsID).
 * Locations without personal tax are not stored and return undefined.
 */
export const getPersonnelTax = async (year: number, locationId: number) => {
  await loadPersonnelTaxesIfRequired(year);
  return personnelTaxesByYear.get(year)?.get(locationId);
};
