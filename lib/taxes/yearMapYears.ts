/**
 * The tax years of the year comparison (/jahresvergleich: taxes of year B minus taxes of year A in
 * every municipality, on the map of year B). A module without dependencies: the rules are tested
 * with years that do not exist yet (yearMap.test.ts).
 *
 * - B (`to`): a year with map geometry, complete tax data and the municipalities of its geometry
 *   in them (`current`: no stale and no missing records of the source) that has at least one
 *   year A. The default is the **latest** one, also if it is the coming year: once the tax data
 *   of 2027 are complete and 2027 is added to `taxMapGeometryYears`, the page compares 2027 with
 *   2026 without any other change. (The other maps show the latest year up to the current
 *   calendar year.)
 * - A (`from`): a complete year before B whose municipalities the continuity of B maps onto the
 *   municipalities of B (data/parsed/continuity/<B>.json). The default is the latest one, the
 *   year before B.
 */
/**
 * The first tax year with data: what the page offers until the first response names the years
 * (lib/steuerkarte/years.ts). Not a rule: the data decide (yearMap.test.ts compares the two).
 */
export const YEAR_MAP_FIRST_YEAR = 2010;

export interface YearMapYearSource {
  /** Years with map geometry (taxMapGeometryYears) */
  geometry: readonly number[];
  /** Years with complete tax data (every canton: tarifs, deductions, factors; personal taxes) */
  complete: readonly number[];
  /** Tax years the continuity of a geometry year covers (empty: no continuity file) */
  continuity: (to: number) => readonly number[];
  /**
   * The municipalities in the tax data of a geometry year are exactly the ones of its geometry:
   * no record of a municipality that has ended or changed its number (a stale ESTV list, as for
   * the year in preparation) and none missing (listsTargetMunicipalities, continuity.ts).
   * Absent: every year
   */
  current?: (to: number) => boolean;
}

export interface YearMapYears {
  /** The years B can be, ascending (empty: nothing to compare) */
  to: number[];
  /** The default of B: the latest (undefined: nothing to compare) */
  latest: number | undefined;
  /** The years A can be for a year B, ascending */
  fromOf: (to: number) => number[];
  /** The default of A for a year B: the latest year before it (undefined: `to` is not offered) */
  defaultFromOf: (to: number) => number | undefined;
}

export const yearMapYearsOf = (source: YearMapYearSource): YearMapYears => {
  const complete = new Set(source.complete);
  const fromOf = (to: number) => {
    if (!source.geometry.includes(to) || !complete.has(to)) return [];
    // complete files are not enough: the list of municipalities has to be the one of the map
    if (source.current && !source.current(to)) return [];
    const mapped = new Set(source.continuity(to));
    return [...complete].filter((year) => year < to && mapped.has(year)).sort((a, b) => a - b);
  };
  const to = [...new Set(source.geometry)]
    .filter((year) => fromOf(year).length > 0)
    .sort((a, b) => a - b);
  return {
    to,
    latest: to[to.length - 1],
    fromOf,
    defaultFromOf: (year) => fromOf(year).at(-1)
  };
};

/**
 * The years offered as shortcuts next to the year before: every fifth year and the first one
 * («Seit 2010»), the latest first. The year before itself is not repeated.
 */
export const yearMapPresets = (fromYears: readonly number[]): number[] => {
  if (!fromYears.length) return [];
  const sorted = [...fromYears].sort((a, b) => a - b);
  const previous = sorted[sorted.length - 1];
  const first = sorted[0];
  return sorted.filter((year) => year !== previous && (year % 5 === 0 || year === first)).reverse();
};
