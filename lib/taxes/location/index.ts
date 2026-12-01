import { memoize, readDataJson } from '../data/loader';
import { TaxLocation } from '../typesClient';

/** Locations of a year, as list and by BfsID */
const getLocations = (year: number) =>
  memoize(`locations/${year}`, async () => {
    const list = await readDataJson<TaxLocation[]>(`${year}/locations.json`);
    return { list, byBfsId: new Map(list.map((location) => [location.BfsID, location])) };
  });

export const getCantonIdByCityId = async (cityId: number, year: number) => {
  const location = (await getLocations(year)).byBfsId.get(cityId);
  if (!location) throw new Error(`Location not found for ${cityId}, ${year}`);
  return location.CantonID;
};

export const getTaxLocations = async (year: number) => (await getLocations(year)).list;
