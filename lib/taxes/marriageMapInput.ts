/**
 * Input of the marriage map (/heirat: what the same two people pay married and unmarried, in
 * every municipality): the wire format, its defaults and limits. A module without dependencies:
 * the page builds the same object the server validates.
 */

/** Confession of both partners: 'other' = none (no church tax) */
export type MarriageMapConfession = 'other' | 'protestant' | 'roman' | 'christ';

/** Input of the marriage map: only what the user entered */
export interface MarriageMapInput {
  year?: number;
  /** BFS number of the municipality of residence (optional: the taxes do not depend on it) */
  bfs?: number | null;
  /** Yearly gross salary of each partner (default 90'000 and 60'000) */
  income1?: number;
  income2?: number;
  /** Children of the couple living in the household */
  children?: number;
  /** Net wealth of the couple in total (unmarried: half each) */
  wealth?: number;
  /** Confession of both partners */
  confession?: MarriageMapConfession;
}

export const marriageMapDefaults = {
  income1: 90_000,
  income2: 60_000,
  children: 0,
  wealth: 0,
  confession: 'other'
} as const;

export const marriageMapLimits = {
  /** Per partner */
  income: 50_000_000,
  children: 9,
  wealth: 1_000_000_000
} as const;

export const marriageMapConfessions: readonly MarriageMapConfession[] = [
  'other',
  'protestant',
  'roman',
  'christ'
];

/**
 * Number of the inputs behind "Mehr Angaben" that differ from the simple case (no wealth, no
 * confession). The only thing the usage log keeps of them.
 */
export const countMarriageAdjusted = (input: {
  wealth?: number;
  confession?: MarriageMapConfession;
}) =>
  ((input.wealth ?? 0) > 0 ? 1 : 0) +
  ((input.confession ?? marriageMapDefaults.confession) !== marriageMapDefaults.confession ? 1 : 0);
