import { readdirSync } from 'fs';
import { dataPath, memoize, readDataJson } from './data/loader';
import { getTaxLocations } from './location';

/**
 * Municipality continuity: which municipality of a target geometry year G a municipality of a tax
 * year Y continues in (BFS mutations: mergers, incorporations, change of canton), so the taxes of Y
 * can be shown on the map geometry of G. Data: data/parsed/continuity/<G>.json, built with
 * scripts/geo/build-continuity.mjs from the BFS «Amtliches Gemeindeverzeichnis» (rules and
 * refresh: docs/tax-years.md).
 *
 * Keys are BFS numbers (`BfsID` of data/parsed/<Y>/locations.json). The ESTV `TaxLocationID` is
 * not suitable: it is the postal code of a locality with a suffix, changes between years and is
 * reused for other municipalities after mergers.
 */

/** Basis of the choice of the representative predecessor (see representative) */
export type ContinuityBasis = 'single' | 'population' | 'area' | 'number';

export interface ContinuityYear {
  /** BFS number of Y -> BFS number of G, only numbers that change (others continue as they are) */
  moved: Record<string, number>;
  /**
   * Target municipalities with several predecessors in Y: the predecessor whose taxes represent
   * it, chosen by the largest population (a number), else [number, 'area' | 'number']
   */
  representative: Record<string, number | [number, Exclude<ContinuityBasis, 'single'>]>;
}

export interface ContinuityFile {
  target: number;
  generatedAt: string;
  sources: string[];
  /** Mutations in force on 1 January of the target year that were not yet in force at the build */
  pending: string[];
  notes: string[];
  years: Record<string, ContinuityYear>;
}

export interface MunicipalityContinuity {
  /** Tax year Y */
  year: number;
  /** Geometry year G */
  target: number;
  /** BFS number in G of a municipality of Y (undefined: not a municipality of Y) */
  toTarget: (bfsId: number) => number | undefined;
  /** Municipalities of Y that continue in a municipality of G (ascending, empty if none) */
  predecessors: (targetId: number) => number[];
  /** The municipality of Y whose taxes stand for a municipality of G (undefined if none) */
  representative: (targetId: number) => number | undefined;
  /** How the representative was chosen ('single': the only predecessor) */
  representativeBasis: (targetId: number) => ContinuityBasis | undefined;
  /** All municipalities of G with a predecessor in Y */
  targetIds: () => number[];
}

/**
 * Continuity of the municipalities `yearIds` of tax year `year` (the BFS numbers of its
 * locations) to the target year of `file`.
 */
export const createMunicipalityContinuity = (
  file: ContinuityFile,
  year: number,
  yearIds: readonly number[]
): MunicipalityContinuity => {
  const data = file.years[String(year)];
  if (!data) throw new Error(`No continuity of the tax year ${year} to ${file.target}`);
  const toTarget = new Map(yearIds.map((id) => [id, data.moved[String(id)] ?? id]));
  const predecessors = new Map<number, number[]>();
  for (const [id, target] of toTarget) {
    predecessors.set(target, [...(predecessors.get(target) ?? []), id]);
  }
  predecessors.forEach((ids) => ids.sort((a, b) => a - b));

  const representativeOf = (targetId: number): [number, ContinuityBasis] | undefined => {
    const from = predecessors.get(targetId);
    if (!from) return undefined;
    if (from.length === 1) return [from[0], 'single'];
    const chosen = data.representative[String(targetId)];
    if (chosen === undefined) {
      throw new Error(`No representative of ${targetId} (${year} -> ${file.target})`);
    }
    return Array.isArray(chosen) ? chosen : [chosen, 'population'];
  };

  return {
    year,
    target: file.target,
    toTarget: (bfsId) => toTarget.get(bfsId),
    predecessors: (targetId) => [...(predecessors.get(targetId) ?? [])],
    representative: (targetId) => representativeOf(targetId)?.[0],
    representativeBasis: (targetId) => representativeOf(targetId)?.[1],
    targetIds: () => [...predecessors.keys()].sort((a, b) => a - b)
  };
};

/** Target years with a continuity file (data/parsed/continuity/<G>.json), ascending */
export const getContinuityTargets = () =>
  readdirSync(dataPath('continuity'))
    .map((name) => /^(\d{4})\.json$/.exec(name)?.[1])
    .filter((year): year is string => year !== undefined)
    .map(Number)
    .sort((a, b) => a - b);

export const loadContinuityFile = (target: number) =>
  memoize(`continuity/${target}`, () =>
    readDataJson<ContinuityFile>(`continuity/${target}.json`)
  );

/** Continuity of the municipalities of the tax year `year` to the geometry year `target` */
export const loadMunicipalityContinuity = async (year: number, target: number) => {
  const [file, locations] = await Promise.all([
    loadContinuityFile(target),
    getTaxLocations(year)
  ]);
  return createMunicipalityContinuity(
    file,
    year,
    locations.map((location) => location.BfsID)
  );
};
