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
   * Per child: its confession. Only where the church tax of a family is shared with the children
   * (BL: one third for the children of a couple, half for those of a single parent) and only for
   * calculationType 'capital'. Default: the children follow the parents (the children of a couple
   * of two confessions half each), which is the same as no share of the children.
   */
  childrenConfessions?: TaxConfession[];
  /**
   * The children are joint children of this taxpayer and the partner the taxpayer lives with
   * (relationship 'c' only): joint parental custody, no maintenance payments between the parents,
   * the children live with both. Both parents are calculated with all the children; what each of
   * them gets (tariff of parents, child deductions in halves or with one parent) follows the law
   * of the jurisdiction: lib/taxes/jointChildren.ts.
   * - partner: the other parent as a person of the engine (salary, pension fund). The parent who
   *   bears most of the maintenance is the one with the higher net income of the jurisdiction
   *   (isMainParent); some cantons give the whole child deduction to one parent where the other
   *   has no income to bear its half (BE, FR, OW, TI, GE)
   * - role: who of the two is that parent if both have the same net income ('main': this
   *   taxpayer, 'other': the partner)
   * Minor children and the tax years of jointChildrenYears only (validateTaxInput).
   * Without this field the children of a cohabiting person are all its own (as the ESTV
   * calculator).
   */
  jointChildren?: { role: 'main' | 'other'; partner: TaxInputPerson };
  /**
   * Tenure of the own home: 'owner' gets no tenant rent deduction (ZG); default: tenant (the rent
   * deductions of VD and ZG apply, with the entered or estimated rent)
   */
  housing?: 'tenant' | 'owner';
  /**
   * Owner-occupied home at the place of residence (Wohneigentum): the imputed rental value is
   * income, the flat or actual maintenance costs (deductions.maintenanceCostsRealEstate) and the
   * debt interest (deductions.debtInterest) are deducted, the tax value and the mortgage are part
   * of the wealth. Implies housing 'owner'. The system of the imputed rental value applies until
   * the tax year 2028 (its abolition, accepted on 28.9.2025, takes effect on 1.1.2029).
   */
  ownHome?: TaxOwnHomeInput;
  /**
   * Net wealth without the own home and its mortgage (see ownHome). With an own home it may be
   * negative (other debts above the other assets): the total net wealth is not below 0.
   */
  fortune: number;
  persons: TaxInputPerson[];
  deductions?: TaxDeductionGeneralInput;
  includeProgression?: boolean;
}

export interface TaxOwnHomeInput {
  /** Imputed rental value (Eigenmietwert) of the canton per year, as assessed by the canton */
  rentalValue: number;
  /**
   * Imputed rental value of the federal tax (default: rentalValue). Some cantons assess a higher
   * federal value (the federal tax requires at least 70 % of the market rent, the cantons 60 %).
   */
  rentalValueBund?: number;
  /**
   * Year of completion of the building (flat maintenance rate: up to 10 years old or older; VD up
   * to 20 years or older). The age is taken at the start of the tax period for the federal tax and
   * most cantons, at its end in AR. Default: the tax year less 15, the assumption of the ESTV
   * calculator (the rate "older than 10 years", VD "up to 20 years").
   */
  constructionYear?: number;
  /** Tax value (Steuerwert) of the home for the wealth tax, as assessed by the canton */
  taxValue?: number;
  /** Mortgage and other debts secured by the home at the end of the year */
  mortgage?: number;
  /**
   * The deducted debt interest is the first-time buyer deduction of the rules from 2029
   * ([DBG-33a-REFORM]): no cost of a wealth yield ([BE-StG-66-REFORM]). Set by the map of the
   * imputed rental value (lib/taxes/reformMap.ts); it only changes the wealth tax limit of Bern.
   */
  firstBuyerInterest?: boolean;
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

/**
 * A rule of the canton that changes a tax after base x multiplier:
 * - familyRebate (VS), childReduction (NE, VS: an amount per child off the cantonal tax),
 *   minimum (VS: minimum cantonal tax), maximumBurden (LU, VD: income; LU: wealth)
 * - lowIncomeReduction (BS), supplement (GE: additional wealth tax), yieldLimit (BE): wealth
 */
export type TaxBasisRule =
  | 'familyRebate'
  | 'childReduction'
  | 'minimum'
  | 'maximumBurden'
  | 'lowIncomeReduction'
  | 'supplement'
  | 'yieldLimit';

/** How one level taxes the income or the wealth: tax = base x rate, unless a rule applies */
export interface TaxBasisPart {
  /** What the multiplier applies to, not rounded (0 with rate 0: no tax, or no single formula) */
  base: number;
  /** Multiplier in percent of the base, as applied */
  rate: number;
  /** Rules that changed the amount afterwards (empty: the tax is base x rate, rounded) */
  rules: TaxBasisRule[];
}

/**
 * What a church taxes: the simple tax, the cantonal tax (JU), the municipal tax (VS) or a share
 * of the taxable income and wealth itself (UR, BL by confession)
 */
export type TaxBasisChurchOf = 'simple' | 'cantonTax' | 'cityTax' | 'taxable';

/**
 * The church tax of one person that pays one: its share of the base x the multiplier of its
 * church. The church tax of the household is the sum over the persons, rounded to the franc
 * (before a rule of the canton applies).
 */
export interface TaxBasisChurchPerson {
  /** Index of the person in the input */
  person: number;
  confession: 'christ' | 'roman' | 'protestant';
  of: TaxBasisChurchOf;
  /** Part of the base that is taxed for this person (1 / number of persons) */
  share: number;
  /** The whole base (not yet the share) and the multiplier of the church in percent */
  income: { base: number; rate: number };
  fortune: { base: number; rate: number };
}

export interface TaxBasisLevel {
  income: TaxBasisPart;
  fortune: TaxBasisPart;
}

/**
 * What the cantonal, municipal and church taxes were calculated from (display only), per level:
 * - canton: the simple tax (einfache Steuer) of the cantonal tariff x the cantonal multiplier
 *   (incl. cantonal surcharges and reductions, e.g. GE, VD)
 * - city: the simple tax of the municipal tariff (the cantonal one unless the canton has an own
 *   one, e.g. VS) x the municipal multiplier
 * - church: the base named by `of` x the church multiplier of the household (the rate of each
 *   person on its share). `of` undefined: no church tax, or the persons have different bases
 *   (then base and rate are 0). `persons` always holds the calculation of every person
 */
export interface TaxBasis {
  canton: TaxBasisLevel;
  city: TaxBasisLevel;
  church: TaxBasisLevel & {
    of?: TaxBasisChurchOf;
    persons: TaxBasisChurchPerson[];
  };
  /** Published income multipliers (Steuerfuss) of the canton and the municipality in percent */
  published: { canton: number; city: number };
}

export interface TaxDeductionResult {
  /** Simple tax and multipliers of the cantonal taxes (income and wealth calculation only) */
  basis?: TaxBasis;
  grossNetDetails?: TaxGrossNetDetail[];
  /** Sum of the net salaries (without the imputed rental value) */
  netIncomeCanton: number;
  netIncomeBund: number;
  /** Imputed rental value of the own home (only with ownHome) */
  rentalValueCanton?: number;
  rentalValueBund?: number;
  /** Net wealth before the wealth deductions: fortune + tax value of the home - mortgage, min. 0 */
  netFortuneCanton?: number;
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
  /**
   * Private debt interest, e.g. mortgage interest (deductible up to the imputed rental value plus
   * 50'000 francs: the investment income is not an input)
   */
  debtInterest?: number;
  /**
   * Maintenance costs of real estate. With ownHome: the actual costs of the home (maintenance,
   * insurance, administration); the flat rate of the canton applies if it is higher. Without
   * ownHome: deducted as entered.
   */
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
