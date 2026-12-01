import { TaxFactors } from './types';
import { LoadedByYearAndCanton, memoize, readDataJson } from '../data/loader';

const loaded = new LoadedByYearAndCanton<Map<number, TaxFactors>>();

/** Loads the factors (Steuerfüsse) of a canton by location (BfsID), first entry per location */
export const loadTaxFactors = (year: number, cantonId: number) =>
  memoize(`factors/${year}/${cantonId}`, async () => {
    const factors = await readDataJson<TaxFactors[]>(`${year}/factors/${cantonId}.json`);
    const byLocation = new Map<number, TaxFactors>();
    factors.forEach((factor) => {
      if (!byLocation.has(factor.Location.BfsID)) byLocation.set(factor.Location.BfsID, factor);
    });
    loaded.set(year, cantonId, byLocation);
    return byLocation;
  });

export const getTaxFactors = (taxInput: { year: number; cantonId: number; locationId: number }) => {
  const factor = loaded.get(taxInput.year, taxInput.cantonId, 'factors').get(taxInput.locationId);
  if (!factor)
    throw new Error(
      `Factor not found for canton: ${taxInput.cantonId}, year: ${taxInput.year}, city: ${taxInput.locationId}`
    );
  return factor;
};
