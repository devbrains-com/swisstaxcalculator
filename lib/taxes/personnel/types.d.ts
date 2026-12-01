import { TaxConfession } from '../typesClient';

export type PersonnelTaxChurchConfession = Exclude<TaxConfession, 'other'>;

/** Personal tax (Personal-/Kopfsteuer) of a location, derived from the ESTV calculator */
export interface PersonnelTaxItem {
  /** Amount per taxpayer without church affiliation */
  base: number;
  /** Additional church personal tax by confession */
  church?: Partial<Record<PersonnelTaxChurchConfession, number>>;
  /**
   * true: married couples pay the personal tax per spouse (each with their own confession)
   * false: married couples pay it once (the church part follows the first person, as ESTV does)
   */
  perPerson?: boolean;
}

/** Raw probe result of the ESTV calculator for a single location */
export interface PersonnelTaxRaw {
  TaxLocationID: number;
  BfsID: number;
  CantonID: number;
  Single: Record<TaxConfession, number>;
  /** Married couple, both roman catholic */
  MarriedRoman: number;
}
