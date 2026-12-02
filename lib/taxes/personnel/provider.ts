import { PersonnelTaxItem } from './types';
import { LoadedByYearAndCanton, dataFileExists, memoize, readDataJson } from '../data/loader';

const loaded = new LoadedByYearAndCanton<Map<number, PersonnelTaxItem>>();

export const loadPersonnelTaxes = (year: number) =>
  memoize(`personalTaxes/${year}`, async () => {
    const file = `${year}/personalTaxes.json`;
    if (!dataFileExists(file)) throw new Error(`No personal taxes found for ${year}`);
    const items = await readDataJson<Record<string, PersonnelTaxItem>>(file);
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
