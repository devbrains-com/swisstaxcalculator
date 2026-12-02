import { TaxDeductionResultItem } from '../types';
import { TaxLocationRaw, TaxType } from '../types';
import { TaxInput, TaxGrossNetDetail } from '../typesClient';

export interface TaxDeductionDefinitionInput {
  target?: string;
  amount?: number;
  /** Amounts differing between canton and federal tax (default: amount) */
  amountCanton?: number;
  amountBund?: number;
  /** Item of the ESTV deduction table for this input (default: tableId / id of the definition) */
  tableId?: string;
  /** Reject an amount above the resulting deduction (TaxInputError) */
  rejectAbove?: boolean;
  /** Upper limit of the resulting deduction */
  maxCanton?: number;
  maxBund?: number;
  multiplier?: number;
  min?: number;
}

export interface TaxDeductionDefinition {
  id: string;
  /** Id of the item in the ESTV deduction table (default: id) */
  tableId?: string;
  rule: (taxInput: TaxInput, taxType: TaxType) => boolean;
  input: (
    taxInput: TaxInput,
    grossDeductions: TaxGrossNetDetail[],
    /** Deductions calculated before (definitions are calculated in order) */
    previous: TaxDeductionResultItem[]
  ) => TaxDeductionDefinitionInput[];
  applyAlways?: boolean;
  name?: string;
}

export interface TaxDeductionTableItem {
  id: string;
  minimum: number;
  maximum: number;
  format: TaxDeductionTableItemFormat;
  percent: number;
  amount: number;
  name: {
    de: string;
    en: string;
    it: string;
    fr: string;
  };
}

export interface TaxDeductionTable {
  type: TaxDeductionTableType;
  target: TaxDeductionTableTarget;
  items: TaxDeductionTableItem[];
}

export interface TaxDeductionTableExtended extends TaxDeductionTable {
  itemsById: Map<string, TaxDeductionTableItem>;
}

export type TaxDeductionTableType = 'EINKOMMENSSTEUER' | 'VERMOEGENSSTEUER';
export type TaxDeductionTableTarget = 'BUND' | 'KANTON' | 'GEMEINDE';
export type TaxDeductionTableItemFormat =
  | 'PERCENT'
  | 'STANDARDIZED'
  | 'MAXIMUM'
  | 'PERCENT,MINIMUM,MAXIMUM'
  | 'PERCENT,MAXIMUM'
  | 'STANDARDIZED,PERCENT,MAXIMUM'
  | 'MINIMUM,MAXIMUM'
  | '';

export interface TaxDeductionTableRaw {
  TaxType: string;
  Target: string;
  Table: {
    Minimum: number;
    Maximum: number;
    Format: string;
    Percent: number;
    Amount: number;
    Name: {
      DE: string;
      EN: string;
      ID: string;
      IT: string;
      FR: string;
    };
  }[];
  Location: TaxLocationRaw;
}
