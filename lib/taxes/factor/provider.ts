import { TaxFactors } from './types';
import { LoadedByYearAndCanton, memoize, readDataJson } from '../data/loader';

const loaded = new LoadedByYearAndCanton<Map<number, TaxFactors>>();

/**
 * Corrections of the ESTV export: a multiplier that is wrong at the source, with the official
 * document that states the right one. The export itself (data/parsed) stays as ESTV publishes
 * it; the correction applies only while the export still has the wrong value, so a corrected
 * export wins by itself. The ESTV calculator uses the exported value: the difference is a known
 * deviation of the reference set (test/estvKnownDeviations.ts, docs/estv-differences.md).
 */
export interface TaxFactorCorrection {
  id: string;
  year: number;
  bfs: number;
  field: 'IncomeRateCity';
  /** The value of the export */
  estv: number;
  /** The value in force */
  value: number;
  source: string;
}

export const taxFactorCorrections: readonly TaxFactorCorrection[] = [
  {
    // [AR-HUNDWIL-2013] Hundwil AR, municipal multiplier 2013: 4.30 units (430 %), the export has
    // 43 (the wealth multiplier of the same record is 430; 2012: 430, 2014: 470)
    id: 'AR-HUNDWIL-2013',
    year: 2013,
    bfs: 3002,
    field: 'IncomeRateCity',
    estv: 43,
    value: 430,
    source:
      'Kanton Appenzell Ausserrhoden, Rechenschaftsbericht 2013, p. 75 (Steuerfüsse 2013: Hundwil 4,30): https://ar.ch/fileadmin/user_upload/Regierungsrat/Rechenschaftsberichte/RechenschaftsBericht2013.pdf'
  }
];

const corrected = (year: number, factor: TaxFactors): TaxFactors => {
  const fix = taxFactorCorrections.find(
    (entry) =>
      entry.year === year &&
      entry.bfs === factor.Location.BfsID &&
      factor[entry.field] === entry.estv
  );
  return fix ? { ...factor, [fix.field]: fix.value } : factor;
};

/** Loads the factors (Steuerfüsse) of a canton by location (BfsID), first entry per location */
export const loadTaxFactors = (year: number, cantonId: number) =>
  memoize(`factors/${year}/${cantonId}`, async () => {
    const factors = await readDataJson<TaxFactors[]>(`${year}/factors/${cantonId}.json`);
    const byLocation = new Map<number, TaxFactors>();
    factors.forEach((factor) => {
      if (!byLocation.has(factor.Location.BfsID))
        byLocation.set(factor.Location.BfsID, corrected(year, factor));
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
