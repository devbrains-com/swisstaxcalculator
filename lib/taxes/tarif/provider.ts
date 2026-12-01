import { TaxTarif, TaxTarifGroup, TaxTarifGroupWithFallback } from './types';
import { getTarifThresholdCorrection } from '../cantonRules';
import { LoadedByYearAndCanton, memoize, readDataJson } from '../data/loader';
import { TaxType } from '../types';

type TarifTarget = 'KANTON' | 'GEMEINDE';

interface CantonTarifs {
  /** Tarifs by tax type and target */
  byType: Map<string, TaxTarif[]>;
  /** Resolved tarif per tax type and target, by tarif group (instance and joined groups) */
  /** Resolved tarifs by type and group (joined by value: callers may reuse and modify arrays) */
  resolved: Map<string, Map<string, [TaxTarif, TaxTarifGroup]>>;
}

const typeKey = (taxType: TaxType, target: TarifTarget) => `${taxType}|${target}`;

const loaded = new LoadedByYearAndCanton<CantonTarifs>();

/** Loads the tarifs of a canton and year (thresholds corrected, see [TI-LT-35]) */
export const loadTaxTarifs = (cantonId: number, year: number) =>
  memoize(`tarifs/${year}/${cantonId}`, async (): Promise<CantonTarifs> => {
    const tarifs = await readDataJson<TaxTarif[]>(`${year}/tarifs/${cantonId}.json`);
    const byType = new Map<string, TaxTarif[]>();
    tarifs.forEach((tarif) => {
      const correction = getTarifThresholdCorrection(cantonId, year, tarif.taxType);
      const corrected =
        correction === 0
          ? tarif
          : {
              ...tarif,
              table: tarif.table.map((row) =>
                row.amount > 0 ? { ...row, amount: row.amount + correction } : row
              )
            };
      const key = typeKey(tarif.taxType, tarif.target ?? 'KANTON');
      byType.set(key, [...(byType.get(key) ?? []), corrected]);
    });
    const cantonTarifs: CantonTarifs = { byType, resolved: new Map() };
    loaded.set(year, cantonId, cantonTarifs);
    return cantonTarifs;
  });

/** Key of a tarif group by value; cached for the frozen (immutable) shared groups */
const frozenGroupKeys = new WeakMap<TaxTarifGroupWithFallback, string>();
const groupKeyOf = (tarifGroup: TaxTarifGroupWithFallback) => {
  if (!Object.isFrozen(tarifGroup)) return tarifGroup.join(',');
  let key = frozenGroupKeys.get(tarifGroup);
  if (key === undefined) {
    key = tarifGroup.join(',');
    frozenGroupKeys.set(tarifGroup, key);
  }
  return key;
};

export const getTaxTarifTable = (
  cantonId: number,
  year: number,
  taxType: TaxType,
  tarifGroup: TaxTarifGroupWithFallback,
  target: TarifTarget = 'KANTON'
): [TaxTarif, TaxTarifGroup] => {
  const cantonTarifs = loaded.get(year, cantonId, 'tarifs');
  const key = typeKey(taxType, target);
  let resolved = cantonTarifs.resolved.get(key);
  if (!resolved) {
    resolved = new Map();
    cantonTarifs.resolved.set(key, resolved);
  }
  const groupKey = groupKeyOf(tarifGroup);
  const cached = resolved.get(groupKey);
  if (cached) return cached;

  const tarifTables = cantonTarifs.byType.get(key);
  if (!tarifTables || tarifTables.length === 0)
    throw new Error(`No tarifs found for cantonId: ${cantonId}, tarifType: ${taxType}`);

  const found = findTarifTableForGroup(tarifTables, tarifGroup);
  if (!found) {
    throw new Error(
      `Tarif not found for cantonId: ${cantonId}, tarifType: ${taxType}, tarifGroup: ${tarifGroup}`
    );
  }
  resolved.set(groupKey, found);
  return found;
};

/** true if the canton has a separate tarif for the municipal taxes (e.g. SZ, VS) */
export const hasMunicipalTarif = (cantonId: number, year: number, taxType: TaxType) =>
  loaded.get(year, cantonId, 'tarifs').byType.has(typeKey(taxType, 'GEMEINDE'));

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
