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
   * Target municipalities with several predecessors in Y: an example predecessor (the largest
   * population, a number; else [number, 'area' | 'number']). For a value of the whole target
   * weight the predecessors by `population`.
   */
  representative: Record<string, number | [number, Exclude<ContinuityBasis, 'single'>]>;
  /**
   * Permanent residents of the predecessors of the targets with several predecessors (BFS STATPOP
   * «Bilanz der ständigen Wohnbevölkerung nach Bezirken und Gemeinden»: 1 January of Y in the
   * municipality state of Y; ended or territory changed during Y: 31 December of Y - 1)
   */
  population?: Record<string, number>;
  /**
   * Targets that received part of the territory of another municipality after 1 January of Y
   * (BFS territory exchanges): [ceding BFS number, date]. The predecessors do not cover the whole
   * target (e.g. Verzasca 2020: parts of Lavertezzo and Cugnasco-Gerra).
   */
  territory?: Record<string, [number, string][]>;
  /**
   * Numbers the tax data of Y lists although the BFS ended them before or on 1 January of Y
   * (stale ESTV lists) -> date of the end. The tax values are those of the old record, e.g. ESTV
   * 2027 lists Moutier as BE 700 (ended 1.1.2026): Bern taxes on the JU municipality 6831.
   */
  stale?: Record<string, string>;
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
  /**
   * An example municipality of Y whose taxes stand for a municipality of G (undefined if none);
   * aggregate the predecessors with `weights` for a value of the whole municipality
   */
  representative: (targetId: number) => number | undefined;
  /** How the representative was chosen ('single': the only predecessor) */
  representativeBasis: (targetId: number) => ContinuityBasis | undefined;
  /** All municipalities of G with a predecessor in Y */
  targetIds: () => number[];
  /**
   * Population weights of the predecessors of a municipality of G (shares summing to 1, ascending
   * by number; a single predecessor: 1), undefined without predecessors or populations
   */
  weights: (targetId: number) => [number, number][] | undefined;
  /** Residents of a predecessor (targets with several predecessors only) */
  population: (bfsId: number) => number | undefined;
  /** Partial territory received after Y: [ceding BFS number, date] (empty: complete coverage) */
  partialTerritory: (targetId: number) => [number, string][];
  /** Date the BFS ended a number the tax data of Y still lists (a stale record), else undefined */
  staleSince: (bfsId: number) => string | undefined;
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
    targetIds: () => [...predecessors.keys()].sort((a, b) => a - b),
    weights: (targetId) => {
      const from = predecessors.get(targetId);
      if (!from) return undefined;
      if (from.length === 1) return [[from[0], 1]];
      const residents = from.map((id) => data.population?.[String(id)]);
      if (residents.some((value) => value === undefined)) return undefined;
      const total = (residents as number[]).reduce((acc, value) => acc + value, 0);
      if (total === 0) return undefined;
      return from.map((id, i) => [id, (residents[i] as number) / total]);
    },
    population: (bfsId) => data.population?.[String(bfsId)],
    partialTerritory: (targetId) => [...(data.territory?.[String(targetId)] ?? [])],
    staleSince: (bfsId) => data.stale?.[String(bfsId)]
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
  memoize(`continuity/${target}`, () => readDataJson<ContinuityFile>(`continuity/${target}.json`));

/** Continuity of the municipalities of the tax year `year` to the geometry year `target` */
export const loadMunicipalityContinuity = async (year: number, target: number) => {
  const [file, locations] = await Promise.all([loadContinuityFile(target), getTaxLocations(year)]);
  return createMunicipalityContinuity(
    file,
    year,
    locations.map((location) => location.BfsID)
  );
};
