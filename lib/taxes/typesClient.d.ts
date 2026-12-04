export type TaxCalculationType = 'incomeAndWealth' | 'capital';
export type TaxRelationship = 's' | 'm' | 'rp' | 'c'; // Alleinstehend, Verheiratet, Eingetragene Partnerschaft, Konkubinat
export type TaxConfession = 'christ' | 'roman' | 'protestant' | 'other'; // Christkatholisch, Römisch-katholisch, Reformiert, Sonstige/Keine
export type TaxIncomeType = 'gross' | 'net' | 'taxable'; // Brutto, Netto, Steuerpflichtig
export type TaxChildSchoolStage = 'preschool' | 'kindergarten' | 'school';

export interface ValueLabelItem<T extends string> {
  value: T;
  label: { de: string };
}

export type TaxCalculationTypeList = readonly ValueLabelItem<TaxCalculationType>[];
export type TaxRelationshipList = readonly ValueLabelItem<TaxRelationship>[];
export type TaxConfessionList = readonly ValueLabelItem<TaxConfession>[];
export type TaxIncomeTypeList = readonly ValueLabelItem<TaxIncomeType>[];

export interface TaxInputPerson {
  age: number;
  confession: TaxConfession;
  incomeType: TaxIncomeType;
  income: number;
  pkDeduction?: number;
  /** Sex: AHV reference age of women born before 1964 (pillar 3a, contributions past the
   * reference age); pension capital: column of the conversion table (TI, VS); default: male */
  sex?: 'female' | 'male';
  /**
   * Pension capital received by this person (calculation type 'capital'): the beneficiary of the
   * payment. If set for any person, the amounts of all persons (missing = 0) must add up to
   * `fortune`; if no person has an amount, the whole `fortune` is received by person 1. Used for
   * the conversion into an annuity by age and sex (TI, VS) and the separate taxation of the
   * spouses (BS, BL).
   */
  capital?: number;
  /** Member of a pension fund (BVG), default true: maximum of the pillar 3a contributions */
  pensionFund?: boolean;
  /**
   * Actual employee contributions of a gross salary (default: calculated from the salary, the age
   * at the end of the year and the year), e.g. past the AHV reference age or if the AHV allowance
   * is waived
   */
  payrollContributions?: { ahvIvEo: number; alv: number; nbu?: number };
  deductions?: TaxDeductionPerPersonInput;
}

export interface TaxInput {
  calculationType: TaxCalculationType;
  relationship: TaxRelationship;
  locationId: number;
  cantonId: number;
  year: number;
  children: number;
  /** Number of the children under 18 (default: all children), e.g. for the TG child tax credit */
  childrenUnder18?: number;
  /** Ages of the children at the end of the tax year (age dependent child deductions) */
  childrenAges?: number[];
  /**
   * Per child (same order as childrenAges): the child is in education (school, apprenticeship,
   * studies) at the end of the tax year. Default: adult children are in education (else they would
   * not be entered as dependent children), minors are not (TG higher amount from 16 only with
   * education). An adult child not in education gets no child deduction.
   */
  childrenInEducation?: boolean[];
  /**
   * Per child: school stage at the end of the tax year (GR "Vorschulalter (inkl. Kindergarten)",
   * SG school age from the kindergarten). Default: approximation from the age (GR preschool under
   * 7, SG school age from 5).
   */
  childrenSchoolStage?: TaxChildSchoolStage[];
  /**
   * Per child: third-party childcare costs (instead of deductions.childcareCosts, the total which
   * is split equally between the children under 14)
   */
  childrenChildcareCosts?: number[];
  /**
   * Tenure of the own home: 'owner' gets no tenant rent deduction (ZG); default: tenant (the rent
   * deductions of VD and ZG apply, with the entered or estimated rent)
   */
  housing?: 'tenant' | 'owner';
  fortune: number;
  persons: TaxInputPerson[];
  deductions?: TaxDeductionGeneralInput;
  includeProgression?: boolean;
}

export interface ProgressionBracket {
  lowerBound: number;
  upperBound: number;
  percent: number;
  amountInBracket: number;
  taxInBracket: number;
}

export interface ProgressionResult {
  taxableIncome: number;
  brackets: ProgressionBracket[];
  currentBracketIndex: number;
  amountIntoCurrentBracket: number;
  amountToNextBracket: number | null;
  nextBracketPercent: number | null;
  previousBracketPercent: number | null;
}

export interface TaxProgressionResult {
  bund?: ProgressionResult;
  cantonIncome?: ProgressionResult;
  cantonFortune?: ProgressionResult;
  overall?: ProgressionResult;
}

export interface TaxGrossNetDetail {
  person: TaxInputPerson;
  grossIncome: number;
  ahvIvEo: number;
  alv: number;
  nbu: number;
  pk: number;
  netIncome: number;
}

/**
 * Where the amount of a deduction comes from (display only): 'input' = entered by the user,
 * 'estimate' = an assumption used because nothing was entered, 'flat' = a statutory flat rate
 * instead of the actual costs, 'law' = a fixed deduction of the law
 */
export type TaxDeductionSource = 'input' | 'estimate' | 'flat' | 'law';

export interface TaxDeductionResultItemDisplay {
  id: string;
  name: string;
  target: string;
  amountCanton: number;
  amountBund: number;
  /** Origin of the cantonal amount (undefined: no cantonal deduction) */
  source?: TaxDeductionSource;
  /** Origin of the federal amount (undefined: no federal deduction) */
  sourceBund?: TaxDeductionSource;
}

export interface TaxDeductionResult {
  grossNetDetails?: TaxGrossNetDetail[];
  netIncomeCanton: number;
  netIncomeBund: number;
  deductionsIncome: TaxDeductionResultItemDisplay[];
  deductionsFortune: TaxDeductionResultItemDisplay[];
  taxableFortuneCanton: number;
  taxableIncomeCanton: number;
  taxableIncomeBund: number;
}

export interface TaxResult {
  input: TaxInput;
  taxesIncomeCanton: number;
  taxesIncomeCity: number;
  taxesIncomeChurch: number;
  taxesFortuneCanton: number;
  taxesFortuneCity: number;
  taxesFortuneChurch: number;
  taxesIncomeBund: number;
  taxesPersonnel: number;
  /** Sum of all taxes (before tax credits) */
  taxesTotal: number;
  /** Tax credits deducted from the tax amount (e.g. per child in SH and TG) */
  taxesCredit: number;
  /** Taxes to pay: taxesTotal - taxesCredit */
  taxesTotalNet: number;
  details: TaxDeductionResult;
  progression?: TaxProgressionResult;
}

export interface TaxLocation {
  TaxLocationID: number;
  BfsID: number;
  CantonID: number;
  BfsName: string;
  Canton: string;
}

export interface TaxDeductionPerPersonInput {
  insurancePremiums?: number;
  pillar3a?: number;
  mealCosts?: number;
  travelExpenses?: number;
  otherProfessionalExpenses?: number;
  professionalExpensesSideline?: number;
  otherDeductions?: number;
}

export interface TaxDeductionGeneralInput {
  insurancePremiumsKids?: number;
  /**
   * Individual premium subsidies of the household (FR: deducted from the statutory flat amounts of
   * art. 34 LICD; other cantons: enter the premiums net of subsidies)
   */
  premiumSubsidies?: number;
  childcareCosts?: number;
  /** Net rent of the own home (VD, ZG rent deductions; default: ESTV assumption) */
  rentExpenses?: number;
  debtInterest?: number;
  maintenanceCostsRealEstate?: number;
  otherDeductions?: number;
}

interface TaxDeductionFieldConfig {
  label: { de: string };
  hint?: { de: string };
  default?: number;
  suggestion?: number;
  defaultPerson?: number;
  withChildrenOnly?: boolean;
  defaultPerChild?: number;
  dependsOnWorkloadFactor?: boolean;
  defaultFlatRate?: boolean;
  defaultFactor?: number;
}

export type TaxDeductionFieldConfigs = Record<string, TaxDeductionFieldConfig>;

export type TaxDeductionPersonFieldConfigs = Record<
  keyof TaxDeductionPerPersonInput,
  TaxDeductionFieldConfig
>;

export type TaxDeductionGeneralFieldConfigs = Record<
  keyof TaxDeductionGeneralInput,
  TaxDeductionFieldConfig
>;

export interface TaxInputData {
  calculationTypes: TaxCalculationTypeList;
  years: number[];
  relationships: TaxRelationshipList;
  confessions: TaxConfessionList;
  incomeTypes: TaxIncomeTypeList;
  deductionsGeneral: TaxDeductionGeneralFieldConfigs;
  deductionsPerson: TaxDeductionPersonFieldConfigs;
}
