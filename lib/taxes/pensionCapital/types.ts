/**
 * Definition of the separate taxation of pension capital (Kapitalleistungen aus Vorsorge) of a
 * canton (or the Bund) for a range of years, see provider.ts.
 *
 * The simple tax (einfache Steuer / Steuer je Einheit) is calculated as:
 *   net      = capital - deduction (families)                      (FR)
 *   x        = net, rounded down to 100 if capitalRounding is set
 *   r        = rate determining amount: x, or the annuity (capital x factor), divided by the
 *              family divisor (or multiplied by the family share)
 *   simple   = fraction x tarif(r) / r x x                           (rate of r applied to x)
 *   simple   = min(max(simple, minimum), maximum)
 * and multiplied by the Steuerfüsse (canton, municipality, church) of the location.
 */
import { TaxType } from '../types';

/** Households which get the family tarif / divisor / deduction / reduction */
export type PensionCapitalFamily =
  /** married, registered partners, single or concubinage persons living with children */
  | 'marriedOrChildren'
  /** married, registered partners, single persons living with children (not concubinage) */
  | 'marriedOrSingleParent'
  /** married and registered partners only */
  | 'married';

/** A tax amount in percent of the capital (min / max of the simple tax) */
export interface PensionCapitalLimit {
  percent: number;
  /** 'capital': the capital as paid, 'taxable': the taxable capital (rounded / net) */
  of: 'capital' | 'taxable';
}

/** Base of the church tax, multiplied by the church rate of each person (share per person) */
export type PensionCapitalChurchBase =
  /** simple tax (of the municipal tarif, if the canton has a separate one) */
  | { type: 'simple' }
  /** cantonal tax (not rounded) */
  | { type: 'cantonTax' }
  /** municipal tax (not rounded, after the family reduction) */
  | { type: 'cityTax' }
  /** capital x percent */
  | { type: 'capital'; percent: number }
  /** no church tax on pension capital */
  | { type: 'none' };

export interface PensionCapitalDefinition {
  /**
   * Tarif of the simple tax:
   * - 'ORDINARY': the ordinary income tax of the canton (all rules of the ordinary tarif,
   *   calculateTaxesForTarif) on the capital
   * - 'EINKOMMENSSTEUER' / 'VORSORGESTEUER': the tarif table of the ESTV data (the table of the
   *   family or the single group, see family), applied by the rules of this definition
   * - brackets: [width, percent] of the law (last width: Infinity)
   */
  tarif: 'ORDINARY' | Extract<TaxType, 'EINKOMMENSSTEUER' | 'VORSORGESTEUER'> | [number, number][];
  /** Share of the tarif (e.g. 1/5), default 1 */
  fraction?: number;
  /** Households with the family treatment, default: none (same tarif for everybody) */
  family?: PensionCapitalFamily;
  /** Table of the family group for everybody (VD: the quotient decides, not the table) */
  familyTableForAll?: boolean;
  /** The capital is rounded down to 100 */
  capitalRounding?: boolean;
  /** Deduction from the capital for families */
  familyDeduction?: number;
  /** No tax if the (net) capital is below the amount */
  exemptBelow?: number;
  /** Rate determining annual benefit: capital x factor, rounded down to 100 */
  annuityFactor?: number;
  /** Family divisor of the rate determining amount (or share: amount x share) */
  familySplitting?: { divisor: number; round100: boolean } | { share: number; round100: boolean };
  /** The top rate of the tarif applies to the whole amount above the last bracket (law) */
  topRateOnWholeAmount?: boolean;
  /** The first part of the taxable capital (threshold by year) with one share, the rest another */
  bracketShares?: { thresholds: Record<number, number>; below: number; above: number };
  minimum?: PensionCapitalLimit;
  maximum?: PensionCapitalLimit;
  /** VS: rate determining amount de-indexed by the indexation of the canton / municipality */
  indexed?: boolean;
  /** Separate simple tax of the municipal tarif (target GEMEINDE) for municipality and church */
  municipalTarif?: boolean;
  /**
   * Cantonal tax rate in percent of the simple tax: 'factor' the Steuerfuss of the ESTV data
   * (default), 'ordinary' the effective rate of the income tax (getCantonIncomeTaxRate), or a
   * fixed rate
   */
  cantonTaxRate?: 'factor' | 'ordinary' | number;
  /** Factor of the cantonal tax rate (reduction of the cantonal tax) */
  cantonTaxReduction?: number;
  /** Reduction of the cantonal and the municipal tax for families (VS) */
  familyTaxReduction?: { percent: number; max: number };
  /** Base of the church tax, default simple tax */
  church?: PensionCapitalChurchBase;
  /** Base of the church tax of a confession (overrides church) */
  churchByConfession?: Partial<Record<'roman' | 'protestant' | 'christ', PensionCapitalChurchBase>>;
}
