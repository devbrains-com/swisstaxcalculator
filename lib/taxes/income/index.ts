import { subtract } from '../../utils/money';
import { sum, roundChfMin0, chf, Chf, roundChf, toAmount } from '../../utils/money';
import { calculateGrossNetDetails, calculateDeductions } from '../deduction';
import { getChildrenAges } from '../deduction/household';
import { calculateTaxesCantonAndCity } from '../factor';
import { preloadTaxData } from '../data/preload';
import { TaxesBase } from '../factor';
import { hasMunicipalTarif } from '../tarif/provider';
import {
  byYear,
  getChildTaxCredit,
  getTaxableAmountRounding,
  isFortuneTarifWithoutChildren
} from '../cantonRules';
import { requireCalculationType, validateTaxInput } from '../helpers';
import { calculateTaxesPersonnel } from '../personnel';
import { getTaxTarifGroup, calculateTaxesForTarif } from '../tarif';
import { calculateTaxProgression } from '../progression';
import { TaxDeductionResultItem } from '../types';
import { TaxFactors } from '../factor/types';
import { assertTaxLocation } from '../location';
import { hasFirstBuyerInterest, isOwner, netFortuneOf, rentalValueOf } from '../ownHome';
import { getChildAllocation } from '../jointChildren';
import { TaxInput, TaxResult, TaxDeductionResultItemDisplay } from '../typesClient';

/** Income and fortune taxes, loads the required data first */
export const calculateTaxesIncomeAndFortune = async (taxInput: TaxInput): Promise<TaxResult> => {
  requireCalculationType(taxInput, 'incomeAndWealth');
  await preloadTaxData(taxInput);
  return calculateTaxesIncomeAndFortuneSync(taxInput);
};

/** Income and fortune taxes, synchronous (the data must be loaded with preloadTaxData) */
export const calculateTaxesIncomeAndFortuneSync = (taxInput: TaxInput): TaxResult => {
  requireCalculationType(taxInput, 'incomeAndWealth');
  validateTaxInput(taxInput);
  return calculateIncomeAndFortune(taxInput);
};

/**
 * [FED-DEPENDENT-CHILD] The input without the children who are not dependent: an adult child who
 * is not in education is no child for the taxes. Not only the child deductions fall away (DBG
 * art. 35 al. 1 let. a) but everything that depends on living with dependent children: the
 * parent tariff and its reduction per child (DBG art. 36 al. 2bis; ESTV Kreisschreiben Nr. 30 of
 * 21.12.2010, ch. 13.4.2 and 13.4.3), and the cantonal equivalents (tariff for single parents,
 * splitting per child, child credits, deductions per child). Minors always count. Incapacity
 * for work is not modelled.
 */
export const withDependentChildren = (taxInput: TaxInput): TaxInput => {
  // the usual case (adult children are in education unless stated otherwise): nothing to do
  if (!taxInput.childrenInEducation?.includes(false)) return taxInput;
  const inEducation = taxInput.childrenInEducation;
  const ages = getChildrenAges(taxInput);
  const dependent = ages.map((age, index) => age < 18 || inEducation[index]);
  if (!dependent.includes(false)) return taxInput;
  const pick = <T>(values: T[] | undefined) => values?.filter((_, index) => dependent[index]);
  const childrenAges = pick(ages) as number[];
  return {
    ...taxInput,
    children: childrenAges.length,
    childrenAges,
    childrenInEducation: pick(inEducation),
    childrenSchoolStage: pick(taxInput.childrenSchoolStage),
    childrenChildcareCosts: pick(taxInput.childrenChildcareCosts)
  };
};

/**
 * Parts of an assessment taken from another one (e.g. a comparison of two tax years: what
 * one change between them does on its own). Everything else is the input: its year and
 * municipality (tariffs and rules), household, own home and wealth.
 */
export interface AssessmentSwap {
  /**
   * The taxable amounts as assessed for this input (the same household in another year or
   * municipality), with what the rules on the tax amount read next to them: the income before
   * the social deductions, the net wealth and the known yield of the wealth
   */
  bases?: TaxInput;
  /** The multipliers (Steuerfüsse) instead of those of the municipality and year of the input */
  factors?: TaxFactors;
}

/** Income and fortune taxes of a validated input (data loaded) */
export const calculateIncomeAndFortune = (input: TaxInput, swap?: AssessmentSwap): TaxResult => {
  const taxInput = withDependentChildren(input);
  assertTaxLocation(taxInput);
  // the assessment the taxable amounts come from: the input itself, unless swapped
  const basesInput = swap?.bases ? withDependentChildren(swap.bases) : taxInput;
  const {
    taxableIncomeBund,
    taxableIncomeCanton,
    taxableFortuneCanton,
    grossNetDetails,
    deductionsFortune,
    deductionsIncome,
    incomeBeforeSocialDeductions,
    socialDeductionsCanton,
    rentalValueCanton,
    rentalValueBund
  } = calculateTaxableAmount(basesInput);

  const { taxesIncomeBund } = calculateTaxesBund(taxInput, taxableIncomeBund, true);

  const wealthYield = getKnownWealthYield(basesInput, deductionsIncome, rentalValueCanton);
  const taxesBase = calculateTaxesBase(
    taxInput,
    taxableIncomeCanton,
    taxableFortuneCanton,
    incomeBeforeSocialDeductions,
    wealthYield,
    netFortuneOf(basesInput)
  );

  const {
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch,
    basis
  } = calculateTaxesCantonAndCity(taxInput, taxesBase, swap?.factors);

  const taxesPersonnel = calculateTaxesPersonnel(taxInput, {
    // the yearly income before any deduction, where it is known: gross salaries (an entered net
    // or taxable income does not show it) and the rental value of the own home
    income: taxInput.persons.every((person) => person.incomeType === 'gross')
      ? taxInput.persons.reduce((total, person) => total + person.income, 0) + rentalValueCanton
      : undefined,
    // any wealth counts, before debts and allowances: also a home that is only named (housing)
    wealth: taxInput.fortune > 0 || isOwner(taxInput),
    splitting:
      taxInput.relationship === 'm' ||
      taxInput.relationship === 'rp' ||
      getChildAllocation(taxInput, 'canton').family
  });

  const progression = taxInput.includeProgression
    ? calculateTaxProgression(
        taxInput,
        taxableIncomeBund,
        taxableIncomeCanton,
        taxableFortuneCanton,
        {
          bund: (income) => calculateTaxesBund(taxInput, chf(income), true).taxesIncomeBund,
          income: (income) => {
            const t = calculateTaxesCantonAndCity(
              taxInput,
              calculateTaxesBase(
                taxInput,
                chf(income),
                taxableFortuneCanton,
                // [FR-LICD-37] the social deductions are the same for every income of the chart
                socialDeductionsCanton === undefined ? undefined : income + socialDeductionsCanton,
                wealthYield
              )
            );
            return t.taxesIncomeCanton + t.taxesIncomeCity + t.taxesIncomeChurch;
          },
          fortune: (fortune) => {
            const t = calculateTaxesCantonAndCity(
              taxInput,
              calculateTaxesBase(
                taxInput,
                taxableIncomeCanton,
                chf(fortune),
                incomeBeforeSocialDeductions,
                wealthYield
              )
            );
            return t.taxesFortuneCanton + t.taxesFortuneCity + t.taxesFortuneChurch;
          }
        }
      )
    : undefined;

  const taxesTotal = sum(
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch,
    taxesIncomeBund,
    taxesPersonnel
  );

  // [SH-StG-192a] [TG-StG-188a] tax credit per child, shown separately. SH: granted in full
  // (refundable), TG: minor children only, limited to the cantonal, municipal and church taxes
  const cantonalTaxes = sum(
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch
  );
  const childCredit = getChildTaxCredit(taxInput.cantonId, taxInput.year);
  let taxesCredit = 0;
  if (childCredit) {
    const eligibleChildren = childCredit.minorsOnly
      ? (taxInput.childrenUnder18 ??
        taxInput.childrenAges?.filter((age) => age < 18).length ??
        taxInput.children)
      : taxInput.children;
    // the credit follows the child deduction (half each for joint children in SH, with the
    // parent who has the deduction in TG: jointChildren.ts)
    taxesCredit =
      childCredit.amount * eligibleChildren * getChildAllocation(taxInput, 'canton').deduction;
    if (!childCredit.refundable) taxesCredit = Math.min(taxesCredit, cantonalTaxes);
  }

  const result: TaxResult = {
    input,
    taxesIncomeCanton: taxesIncomeCanton,
    taxesIncomeCity: taxesIncomeCity,
    taxesIncomeChurch: taxesIncomeChurch,
    taxesFortuneCanton: taxesFortuneCanton,
    taxesFortuneCity: taxesFortuneCity,
    taxesFortuneChurch: taxesFortuneChurch,
    taxesIncomeBund: taxesIncomeBund,
    taxesPersonnel: taxesPersonnel,
    taxesTotal: taxesTotal,
    taxesCredit,
    taxesTotalNet: toAmount(taxesTotal - taxesCredit),
    details: {
      basis,
      netIncomeCanton: toAmount(grossNetDetails.reduce((acc, item) => acc + item.netIncome, 0)),
      netIncomeBund: toAmount(grossNetDetails.reduce((acc, item) => acc + item.netIncome, 0)),
      grossNetDetails,
      deductionsIncome,
      deductionsFortune,
      taxableFortuneCanton: toAmount(taxableFortuneCanton),
      taxableIncomeCanton: toAmount(taxableIncomeCanton),
      taxableIncomeBund: toAmount(taxableIncomeBund)
    },
    progression
  };
  if (taxInput.ownHome) {
    result.details.rentalValueCanton = toAmount(rentalValueCanton);
    result.details.rentalValueBund = toAmount(rentalValueBund);
    result.details.netFortuneCanton = netFortuneOf(taxInput);
  }

  return result;
};

const calculateTaxableAmount = (taxInput: TaxInput) => {
  const grossNetDetails = calculateGrossNetDetails(taxInput);

  const hasDeductions = !taxInput.persons.some((p) => p.incomeType === 'taxable');
  // Deductions are only calculated for gross / net incomes
  const deductions = hasDeductions ? calculateDeductions(taxInput, grossNetDetails) : undefined;
  const deductionsIncome: TaxDeductionResultItem[] = deductions?.deductionsIncome ?? [];
  const deductionsFortune: TaxDeductionResultItem[] = deductions?.deductionsFortune ?? [];
  const taxableFortuneCanton = deductions?.taxableFortune ?? roundChfMin0(chf(taxInput.fortune));

  // Sums of the net incomes and deductions (one pass)
  let netIncome = 0;
  for (const item of grossNetDetails) netIncome += chf(item.netIncome);
  // the imputed rental value of the own home (ownHome requires gross / net incomes)
  const rentalValueCanton = chf(rentalValueOf(taxInput, 'canton'));
  const rentalValueBund = chf(rentalValueOf(taxInput, 'bund'));
  let deductionsCanton = 0;
  let deductionsBund = 0;
  let socialCanton = 0;
  for (const item of deductionsIncome) {
    deductionsCanton += item.amountCanton;
    deductionsBund += item.amountBund;
    if (item.id.startsWith('Soz')) socialCanton += item.amountCanton;
  }

  const taxableIncomeCanton = roundChfMin0(netIncome + rentalValueCanton - deductionsCanton);
  const taxableIncomeBund = roundChfMin0(netIncome + rentalValueBund - deductionsBund);

  // [FR-LICD-37] minimum tax: income without the social deductions (only known for gross / net
  // incomes): net income less the other deductions, not limited to 0 by the social deductions
  const incomeBeforeSocialDeductions = hasDeductions
    ? roundChfMin0(netIncome + rentalValueCanton - (deductionsCanton - socialCanton))
    : undefined;
  // social deductions actually used (not more than the income before them, the taxable income is
  // not negative), the same for every income of the progression chart
  const socialDeductionsCanton =
    incomeBeforeSocialDeductions === undefined
      ? undefined
      : incomeBeforeSocialDeductions - taxableIncomeCanton;

  return {
    incomeBeforeSocialDeductions,
    socialDeductionsCanton,
    rentalValueCanton,
    rentalValueBund,
    grossNetDetails,
    deductionsIncome: deductionsIncome.map(
      (item): TaxDeductionResultItemDisplay => ({
        id: item.id,
        amountCanton: toAmount(item.amountCanton),
        amountBund: toAmount(item.amountBund),
        name: item.name,
        target: item.target,
        source: item.source,
        sourceBund: item.sourceBund
      })
    ),
    deductionsFortune: deductionsFortune.map(
      (item): TaxDeductionResultItemDisplay => ({
        id: item.id,
        amountCanton: toAmount(item.amountCanton),
        amountBund: toAmount(item.amountBund),
        name: item.name,
        target: item.target,
        source: item.source,
        sourceBund: item.sourceBund
      })
    ),
    taxableFortuneCanton,
    taxableIncomeCanton,
    taxableIncomeBund
  };
};

/**
 * [BE-StG-66] Net wealth yield of the canton where it is known: the own home is the only wealth
 * (other net wealth exactly 0: no other assets and no other debts). The imputed rental value less
 * the deducted maintenance costs and debt interest of the canton. Otherwise undefined: the yield
 * of other wealth is not an input, and a negative other net wealth can hide assets with a yield
 * behind larger debts.
 *
 * [BE-StG-66-REFORM] Under the rules from 2029 the first-time buyer deduction is no cost of the
 * yield (proposal of the Regierungsrat for art. 66 al. 3, Steuergesetzrevision 2029, chapter
 * 3.5: "Explizit nicht berücksichtigt ... Der Ersterwerberabzug"): it is not subtracted. Only
 * for a home a caller marked (ownHome.ts): no input field, a request can not ask for it.
 */
const getKnownWealthYield = (
  taxInput: TaxInput,
  deductionsIncome: { id: string; amountCanton: number }[],
  rentalValueCanton: number | undefined
) => {
  if (!taxInput.ownHome || taxInput.fortune !== 0) return undefined;
  const deducted = (id: string) =>
    deductionsIncome.find((item) => item.id === id)?.amountCanton ?? 0;
  return (
    (rentalValueCanton ?? 0) -
    deducted('Custom_MaintenanceCostsRealEstate_EK') -
    (hasFirstBuyerInterest(taxInput.ownHome) ? 0 : deducted('Custom_DeptInterest_EK'))
  );
};

const calculateTaxesBase = (
  taxInput: TaxInput,
  taxableIncomeCanton: Chf,
  taxableFortuneCanton: Chf,
  incomeBeforeSocialDeductions: number | undefined,
  wealthYield?: number,
  netFortune: number = netFortuneOf(taxInput)
): TaxesBase => {
  // the tariff of parents and its children: all the children of the taxpayer, or what the
  // canton gives a cohabiting parent of joint children (jointChildren.ts)
  const allocation = getChildAllocation(taxInput, 'canton');
  const tarifGroup = getTaxTarifGroup(taxInput.relationship, allocation.family ? 1 : 0);
  // [VD-LI-58] single parents: the fortune tarif of the single persons
  const fortuneTarifGroup = isFortuneTarifWithoutChildren(taxInput.cantonId)
    ? getTaxTarifGroup(taxInput.relationship, 0)
    : tarifGroup;
  const calculate = (
    taxType: 'EINKOMMENSSTEUER' | 'VERMOEGENSSTEUER',
    amount: Chf,
    target: 'KANTON' | 'GEMEINDE'
  ) =>
    calculateTaxesForTarif(
      taxInput.cantonId,
      taxInput.year,
      taxType === 'VERMOEGENSSTEUER' ? fortuneTarifGroup : tarifGroup,
      taxType,
      amount,
      {
        children: allocation.tariffChildren,
        target,
        locationId: taxInput.locationId,
        incomeBeforeSocialDeductions
      }
    );

  // Rounding of the taxable fortune (used for the tarif, church and additional fortune taxes)
  const fortuneRounding = getTaxableAmountRounding(taxInput.cantonId, 'VERMOEGENSSTEUER');
  const taxableFortuneExact = taxableFortuneCanton;
  taxableFortuneCanton = chf(Math.floor(taxableFortuneCanton / fortuneRounding) * fortuneRounding);

  const incomeBase = calculate('EINKOMMENSSTEUER', taxableIncomeCanton, 'KANTON');
  const fortuneBase = calculate('VERMOEGENSSTEUER', taxableFortuneCanton, 'KANTON');

  // Some cantons (SZ, VS) have a separate tarif for the municipal taxes
  const incomeBaseCity = hasMunicipalTarif(taxInput.cantonId, taxInput.year, 'EINKOMMENSSTEUER')
    ? calculate('EINKOMMENSSTEUER', taxableIncomeCanton, 'GEMEINDE')
    : incomeBase;
  const fortuneBaseCity = hasMunicipalTarif(taxInput.cantonId, taxInput.year, 'VERMOEGENSSTEUER')
    ? calculate('VERMOEGENSSTEUER', taxableFortuneCanton, 'GEMEINDE')
    : fortuneBase;

  return {
    incomeBase,
    incomeBaseCity,
    fortuneBase,
    fortuneBaseCity,
    taxableIncome: taxableIncomeCanton,
    taxableFortune: taxableFortuneCanton,
    taxableFortuneExact,
    wealthYield,
    netFortune,
    incomeBeforeSocialDeductions
  };
};

// [FED-DBG-36-2BIS] Federal tax reduction per child (art. 36 para. 2bis DBG), indexed by the
// ordinances on the compensation of the cold progression (2023: AS 2022 575, 2024: AS 2023 493,
// 2025: AS 2024 479, 2027: ordinance of 11.9.2026). 2022: ESTV Kreisschreiben Nr. 30. Introduced
// 2011 with 250 (Bundesgesetz über die steuerliche Entlastung von Familien mit Kindern, AS 2010
// 455), 251 from 2012 (AS 2011 4503); none in 2010.
const bundTaxReductionPerChild: Record<number, number> = {
  2010: 0,
  2011: 250,
  2012: 251,
  2023: 255,
  2024: 259,
  2025: 263,
  2027: 264
};

export const getBundTaxReductionPerChild = (year: number) =>
  byYear(bundTaxReductionPerChild, year) ?? 0;

const federalMinimumTax = 25;

const calculateTaxesBund = (
  taxInput: TaxInput,
  taxableIncomeBund: Chf,
  includeChildrenDeduction: boolean
) => {
  // the parent tariff (art. 36 al. 2bis) and its reduction per child: all the children of the
  // taxpayer, or of the cohabiting parent who bears most of their maintenance (jointChildren.ts)
  const allocation = getChildAllocation(taxInput, 'bund');
  const tarifGroup = getTaxTarifGroup(taxInput.relationship, allocation.family ? 1 : 0);
  // the tarif amount in francs and cents (rounded to the franc only at the end)
  let taxesIncomeBund = calculateTaxesForTarif(
    0,
    taxInput.year,
    tarifGroup,
    'EINKOMMENSSTEUER',
    taxableIncomeBund
  );

  if (includeChildrenDeduction && allocation.tariffChildren > 0) {
    // Elterntarif: reduction of the tax amount per child (art. 36 para. 2bis DBG),
    // the tax cannot become negative
    taxesIncomeBund = chf(
      Math.max(
        subtract(
          taxesIncomeBund,
          chf(getBundTaxReductionPerChild(taxInput.year) * allocation.tariffChildren)
        ),
        0
      )
    );
  }
  // [FED-DBG-36-3] art. 36 para. 3 DBG: "Steuerbeträge unter 25 Franken werden nicht erhoben":
  // applied to the final amount before rounding (24.64 is not levied, ESTV: 0)
  if (taxesIncomeBund < federalMinimumTax) taxesIncomeBund = chf(0);

  return { taxesIncomeBund: roundChf(taxesIncomeBund) };
};
