import { memoize, readDataJson } from '../data/loader';
import { TaxInputError } from '../helpers';
import { TaxInput, TaxLocation } from '../typesClient';

interface Locations {
  list: TaxLocation[];
  byBfsId: Map<number, TaxLocation>;
}

const loaded = new Map<number, Locations>();

/** Locations of a year, as list and by BfsID (loaded once) */
export const loadLocations = (year: number) =>
  memoize(`locations/${year}`, async () => {
    const list = await readDataJson<TaxLocation[]>(`${year}/locations.json`);
    const locations = {
      list,
      byBfsId: new Map(list.map((location) => [location.BfsID, location]))
    };
    loaded.set(year, locations);
    return locations;
  });

export const getCantonIdByCityId = async (cityId: number, year: number) => {
  const location = (await loadLocations(year)).byBfsId.get(cityId);
  if (!location) throw new Error(`Location not found for ${cityId}, ${year}`);
  return location.CantonID;
};

export const getTaxLocations = async (year: number) => (await loadLocations(year)).list;

/** true if the municipality exists in the year and canton (false if the year is not loaded) */
export const isKnownTaxLocation = (taxInput: TaxInput) => {
  const location = loaded.get(taxInput.year)?.byBfsId.get(taxInput.locationId);
  return location !== undefined && location.CantonID === taxInput.cantonId;
};

/**
 * The municipality must exist in the tax year and belong to the canton (data loaded with
 * preloadTaxData); a municipality of another year is an invalid input, not an internal error
 */
export const assertTaxLocation = (taxInput: TaxInput) => {
  const locations = loaded.get(taxInput.year);
  if (!locations)
    throw new Error(`Locations ${taxInput.year} are not loaded, call preloadTaxData() first`);
  const location = locations.byBfsId.get(taxInput.locationId);
  if (!location || location.CantonID !== taxInput.cantonId) {
    throw new TaxInputError(
      `Municipality ${taxInput.locationId} of canton ${taxInput.cantonId} does not exist in ${taxInput.year}`
    );
  }
};
