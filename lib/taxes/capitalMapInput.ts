/**
 * Input of the capital map (taxes on a withdrawal of pension capital in every municipality): the
 * wire format, its defaults and limits and the number of adjusted fields. A module without
 * dependencies: the page builds and counts the same object the server validates.
 */

/** Confession of a person: 'other' = none (no church tax) */
export type CapitalMapConfession = 'other' | 'protestant' | 'roman' | 'christ';
/** Sex of a beneficiary: column of the conversion table of capital into an annuity (TI, VS) */
export type CapitalMapSex = 'm' | 'f';

/** The spouse of a married couple */
export interface CapitalMapPartnerInput {
  /** Part of `amount` the spouse receives (default 0: one person receives everything) */
  capital?: number;
  /** Age at the first withdrawal (default: the age of person 1) */
  age?: number;
  sex?: CapitalMapSex;
  confession?: CapitalMapConfession;
}

/** Input of the capital map: only what the user entered */
export interface CapitalMapInput {
  year?: number;
  /** BFS number of the municipality of residence (optional: the taxes do not depend on it) */
  bfs?: number | null;
  /** Capital withdrawn in total, of both spouses, in francs (default 500'000) */
  amount?: number;
  relationship?: 's' | 'm';
  /** Children living in the household (family tarif of most cantons) */
  children?: number;
  /** Staggering shown on the map: the capital is withdrawn in this many yearly parts (1 to 5) */
  years?: number;
  /** Age at the first withdrawal (default 65) */
  age?: number;
  sex?: CapitalMapSex;
  confession?: CapitalMapConfession;
  /** Married couples only */
  partner?: CapitalMapPartnerInput;
}

export const capitalMapDefaults = {
  amount: 500_000,
  years: 1,
  age: 65,
  /** The male column of the conversion table, as the engine and the ESTV calculator assume */
  sex: 'm',
  confession: 'other'
} as const;

/** Largest staggering: withdrawals in up to five tax years */
export const capitalMapMaxYears = 5;

export const capitalMapLimits = {
  amount: 100_000_000,
  /** The last withdrawal is at age + 4: the conversion table ends at 104 */
  age: [18, 100],
  children: 20
} as const;

/**
 * Number of the inputs behind "Mehr Angaben" that differ from the simple case (age 65, male
 * column, no confession, one beneficiary, the spouse of the same age and without confession).
 * The only thing the usage log keeps of them.
 */
export const countCapitalAdjusted = (input: {
  relationship?: 's' | 'm';
  age?: number;
  sex?: CapitalMapSex;
  confession?: CapitalMapConfession;
  partner?: CapitalMapPartnerInput;
}) => {
  const age = input.age ?? capitalMapDefaults.age;
  let count = 0;
  if (age !== capitalMapDefaults.age) count++;
  if ((input.sex ?? capitalMapDefaults.sex) !== capitalMapDefaults.sex) count++;
  if ((input.confession ?? capitalMapDefaults.confession) !== capitalMapDefaults.confession)
    count++;
  const partner = input.relationship === 'm' ? input.partner : undefined;
  if (partner) {
    const capital = partner.capital ?? 0;
    if (capital > 0) count++;
    if ((partner.confession ?? capitalMapDefaults.confession) !== capitalMapDefaults.confession)
      count++;
    // the age of the spouse only counts while the spouse receives capital; the sex of the spouse
    // has no simple case to differ from
    if (capital > 0 && (partner.age ?? age) !== age) count++;
  }
  return count;
};
