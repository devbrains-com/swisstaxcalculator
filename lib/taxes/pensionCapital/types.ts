/**
 * Definition of the separate taxation of pension capital (Kapitalleistungen aus Vorsorge) of a
 * canton (or the Bund) for a range of years, see provider.ts.
 *
 * The simple tax (einfache Steuer / Steuer je Einheit) is calculated per group of beneficiaries
 * (all beneficiaries of the household together, or each beneficiary alone if
 * separateBeneficiaries is set) as:
 *   capital  = sum of the payments of the beneficiaries of the group
 *   net      = capital - deduction (families)                      (FR)
 *   x        = net, rounded down to 100 if capitalRounding is set
 *   r        = rate determining amount: x, or the annuity (capital x factor, or the sum of the
 *              annuities of the beneficiaries by the conversion table), divided by the family
 *              divisor (or multiplied by the family share), de-indexed (VS)
 *   rate     = tarif(r) / r (rounded / truncated if rateDecimals is set)
 *   simple   = fraction x rate x x
 *   simple   = min(max(simple, minimum), maximum), floored to the franc if simpleTaxFloorChf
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
  /** taxable capital (rounded if capitalRounding is set) x percent */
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
  /**
   * Brackets [width, percent] of the law for the households with the family treatment (with
   * brackets as tarif, which then apply to the others): where the ESTV data lack a correct table
   * (BE 2010, JU 2012)
   */
  familyTarif?: [number, number][];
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
  /**
   * Rate determining annual benefit: capital x factor, or 'conversionTable': the sum of the
   * annuities of the beneficiaries by the federal conversion table (age, sex), see
   * conversionTable.ts
   */
  annuityFactor?: number | 'conversionTable';
  /** Rounding of the annual benefit (default 'floor100': rounded down to 100) */
  annuityRounding?: 'floor100' | 'none';
  /** The annuity of each beneficiary is truncated to the franc before the sum (TI) */
  annuityPerBeneficiaryFloorChf?: boolean;
  /** Rate (percent of the rate determining amount) rounded / truncated to decimals */
  rateDecimals?: { decimals: number; mode: 'round' | 'truncate' };
  /** The simple tax (after fraction, minimum and maximum) is rounded down to the franc */
  simpleTaxFloorChf?: boolean;
  /**
   * The payments of the beneficiaries are not added up: the tax of each beneficiary is calculated
   * separately and the taxes are added (BS § 39, BL § 36)
   */
  separateBeneficiaries?: boolean;
  /**
   * The church tax of a family is shared with the children: the spouses and the children as a
   * group one third each, a single parent and the children half each (BL)
   */
  churchFamilyShares?: boolean;
  /** The last (partial) tranche of the tarif is rounded down to the amount (NE: 0.05) */
  trancheRounding?: number;
  /** Family divisor of the rate determining amount (or share: amount x share) */
  familySplitting?: { divisor: number; round100: boolean } | { share: number; round100: boolean };
  /** The top rate of the tarif applies to the whole amount above the last bracket (law) */
  topRateOnWholeAmount?: boolean;
  /** The first part of the taxable capital (threshold by year) with one share, the rest another */
  bracketShares?: { thresholds: Record<number, number>; below: number; above: number };
  minimum?: PensionCapitalLimit;
  maximum?: PensionCapitalLimit;
  /**
   * Minimum / maximum of another group of households than the family treatment (GR 2010-2020:
   * married persons only, while single parents have the divisor of the family); replaces minimum
   * and maximum for that group
   */
  familyLimits?: {
    family: PensionCapitalFamily;
    minimum?: PensionCapitalLimit;
    maximum?: PensionCapitalLimit;
  };
  /**
   * The maximum limits the effective cantonal and municipal tax (after the Steuerfuss / municipal
   * coefficient) instead of the simple tax (VS art. 33b al. 1)
   */
  maximumOnEffectiveTax?: boolean;
  /**
   * VS: rate determining amount de-indexed by the indexation of the canton / municipality with the
   * official SCC method (steps of 10 %, truncated to the franc after each division)
   */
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
