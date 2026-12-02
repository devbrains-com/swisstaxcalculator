import { taxTarifGroups } from '.';

export type TaxTarifTableType = 'ZUERICH' | 'FLATTAX' | 'BUND' | 'FREIBURG' | 'FORMEL';
export type TaxTarifTarget = 'BUND' | 'KANTON' | 'GEMEINDE' | 'KIRCHE';

// TODO: Splitting -> Bei Verheiratetentarif
export interface TaxTarifTableItem {
  formula: string;
  taxes: number;
  percent: number;
  amount: number;
}

export interface TaxTarif {
  /** GEMEINDE: separate tarif for the municipal taxes (SZ, VS), otherwise the cantonal tarif */
  target?: 'GEMEINDE';
  tableType: TaxTarifTableType;
  taxType: TaxType;
  group: string;
  splitting: number;
  table: TaxTarifTableItem[];
}

export type TaxTarifGroup = (typeof taxTarifGroups)[number];
export type TaxTarifGroupWithFallback = ReadonlyArray<(typeof taxTarifGroups)[number]>;

export interface TaxTarifRaw {
  TaxType: string;
  Group: string;
  Target: TaxTarifTarget;
  Splitting: number;
  TableType: string;
  Table: {
    Formula: string;
    Taxes: number;
    Percent: number;
    Amount: number;
  }[];
  Location: {
    TaxLocationID: number;
    ZipCode: string;
    BfsID: number;
    CantonID: number;
    BfsName: string;
    City: string;
    Canton: string;
  };
}
