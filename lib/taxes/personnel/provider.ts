import { PersonnelTaxItem } from './types';
import { LoadedByYearAndCanton, dataFileExists, memoize, readDataJson } from '../data/loader';
import { getParsedTaxYears } from '../helpers';

// Fall back to the nearest year with data if a year has no personal taxes
const getPersonnelTaxYear = (year: number) => {
  if (dataFileExists(`${year}/personalTaxes.json`)) return year;
  const years = getParsedTaxYears().filter((y) => dataFileExists(`${y}/personalTaxes.json`));
  if (years.length === 0) throw new Error('No personal taxes found');
  return years.reduce((best, y) => (Math.abs(y - year) < Math.abs(best - year) ? y : best));
};

const loaded = new LoadedByYearAndCanton<Map<number, PersonnelTaxItem>>();

export const loadPersonnelTaxes = (year: number) =>
  memoize(`personalTaxes/${year}`, async () => {
    const items = await readDataJson<Record<string, PersonnelTaxItem>>(
      `${getPersonnelTaxYear(year)}/personalTaxes.json`
    );
    const byLocation = new Map(Object.entries(items).map(([bfsId, item]) => [Number(bfsId), item]));
    loaded.set(year, 0, byLocation);
    return byLocation;
  });

/**
 * Returns the personal tax definition for a location (BfsID).
 * Locations without personal tax are not stored and return undefined.
 */
export const getPersonnelTax = (year: number, locationId: number) =>
  loaded.get(year, 0, 'personalTaxes').get(locationId);
