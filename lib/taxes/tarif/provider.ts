import { readFile } from 'fs/promises';
import path from 'path';
import { TaxTarif, TaxTarifGroup, TaxTarifGroupWithFallback } from './types';
import { dataParsedBasePath } from '../constants';
import { getTarifThresholdCorrection } from '../cantonRules';
import { TaxType } from '../types';

const taxTarifsByYearAndCanton = new Map<number, Map<number, Map<TaxType, TaxTarif[]>>>();

const loadTarifsIfRequired = async (cantonId: number, year: number) => {
  if (taxTarifsByYearAndCanton.get(year)?.has(cantonId)) return;

  // Load tarifs from file
  const resolvedPath = path.resolve(`${dataParsedBasePath}${year}/tarifs/${cantonId}.json`);
  const tarifs: TaxTarif[] = JSON.parse(
    (await readFile(new URL(resolvedPath, import.meta.url))).toString()
  );

  let taxTarifsByCanton = taxTarifsByYearAndCanton.get(year);

  if (!taxTarifsByCanton) {
    taxTarifsByCanton = new Map();
    taxTarifsByYearAndCanton.set(year, taxTarifsByCanton);
  }

  tarifs.forEach((tarifRaw) => {
    if (!taxTarifsByCanton) throw new Error('taxTarifsByCanton is undefined');

    let tarifsByTaxType = taxTarifsByCanton.get(cantonId);

    if (!tarifsByTaxType) {
      tarifsByTaxType = new Map();
      taxTarifsByCanton.set(cantonId, tarifsByTaxType);
    }

    let tarifs = tarifsByTaxType.get(tarifRaw.taxType);

    if (!tarifs) {
      tarifs = [];
      tarifsByTaxType.set(tarifRaw.taxType, tarifs);
    }
    tarifs.push(tarifRaw);
  });
};

export const getTaxTarifTable = async (
  cantonId: number,
  year: number,
  taxType: TaxType,
  tarifGroup: TaxTarifGroupWithFallback,
  target: 'KANTON' | 'GEMEINDE' = 'KANTON'
): Promise<[TaxTarif, TaxTarifGroup]> => {
  await loadTarifsIfRequired(cantonId, year);

  const tarifTables = taxTarifsByYearAndCanton
    .get(year)
    ?.get(cantonId)
    ?.get(taxType)
    ?.filter((tarif) => (tarif.target ?? 'KANTON') === target);
  if (!tarifTables || tarifTables.length === 0)
    throw new Error(`No tarifs found for cantonId: ${cantonId}, tarifType: ${taxType}`);

  const found = findTarifTableForGroup(tarifTables, tarifGroup);
  if (found) {
    // [TI-LT-35] correction of the tarif thresholds of the ESTV export
    const correction = getTarifThresholdCorrection(cantonId, year, taxType);
    if (correction === 0) return found;
    const [tarif, group] = found;
    return [
      {
        ...tarif,
        table: tarif.table.map((row) =>
          row.amount > 0 ? { ...row, amount: row.amount + correction } : row
        )
      },
      group
    ];
  }

  throw new Error(
    `Tarif not found for cantonId: ${cantonId}, tarifType: ${taxType}, tarifGroup: ${tarifGroup}`
  );
};

/** true if the canton has a separate tarif for the municipal taxes (e.g. SZ, VS) */
export const hasMunicipalTarif = async (cantonId: number, year: number, taxType: TaxType) => {
  await loadTarifsIfRequired(cantonId, year);
  return !!taxTarifsByYearAndCanton
    .get(year)
    ?.get(cantonId)
    ?.get(taxType)
    ?.some((tarif) => tarif.target === 'GEMEINDE');
};

const childrenTokens = ['LEDIG_MIT_KINDER', 'LEDIG_OHNE_KINDER'];

/**
 * The ESTV group of a tarif is a list of conditions, e.g.
 * - "LEDIG_ALLEINE,LEDIG_KONKUBINAT,LEDIG_OHNE_KINDER": single (alone or concubinage) without children
 * - "LEDIG_ALLEINE,LEDIG_KONKUBINAT,VERHEIRATET,LEDIG_MIT_KINDER": married, or single with children
 * - "LEDIG_KONKUBINAT,LEDIG_MIT_KINDER": concubinage with children (JU, VD)
 * VERHEIRATET applies regardless of children, the single groups are restricted by the
 * children condition if the group contains one.
 */
export const findTarifTableForGroup = (
  tarifTables: TaxTarif[],
  tarifGroup: TaxTarifGroupWithFallback
): [TaxTarif, TaxTarifGroup] | undefined => {
  const hasChildren = tarifGroup.includes('LEDIG_MIT_KINDER');
  const marital = tarifGroup.find((g) => g !== 'LEDIG_MIT_KINDER') ?? 'LEDIG_ALLEINE';
  const childrenToken = hasChildren ? 'LEDIG_MIT_KINDER' : 'LEDIG_OHNE_KINDER';
  // Group used for splitting: married or single with children
  const groupUsed: TaxTarifGroup =
    marital === 'VERHEIRATET' ? 'VERHEIRATET' : hasChildren ? 'LEDIG_MIT_KINDER' : marital;

  const tokensOf = (tarif: TaxTarif) => tarif.group.split(',').map((t) => t.trim());

  const exact = tarifTables.find((tarif) => {
    if (tarif.group === 'ALLE') return true;
    const tokens = tokensOf(tarif);
    if (!tokens.includes(marital)) return false;
    if (marital === 'VERHEIRATET') return true;
    const tarifChildrenTokens = tokens.filter((t) => childrenTokens.includes(t));
    return tarifChildrenTokens.length === 0 || tarifChildrenTokens.includes(childrenToken);
  });
  if (exact) return [exact, groupUsed];

  // Fallback (e.g. VD has no explicit table for singles without children):
  // use a table of the same marital status, without splitting
  const fallback =
    tarifTables.find((tarif) => tokensOf(tarif).includes(marital)) ??
    tarifTables.find((tarif) => tokensOf(tarif).includes('LEDIG_ALLEINE'));
  if (fallback) return [fallback, marital];

  return undefined;
};
