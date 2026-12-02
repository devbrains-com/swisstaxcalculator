import { subtract, add } from '~/lib/utils/money';
import { sum, roundChfMin0, chf, Chf, roundChf, toAmount } from '~/lib/utils/money';
import {
  calculateGrossNetDetails,
  taxDeductionDefinitions,
  calculateDeductionByDefinition
} from '../deduction';
import { getTaxDecutionTable } from '../deduction/provider';
import { calculateTaxesCantonAndCity } from '../factor';
import { preloadTaxData } from '../data/preload';
import { TaxesBase } from '../factor';
import { hasMunicipalTarif } from '../tarif/provider';
import { byYear, getChildTaxCredit, getTaxableAmountRounding } from '../cantonRules';
import { requireCalculationType, validateTaxInput } from '../helpers';
import { calculateTaxesPersonnel } from '../personnel';
import { getTaxTarifGroup, calculateTaxesForTarif } from '../tarif';
import { calculateTaxProgression } from '../progression';
import { TaxDeductionResultItem } from '../types';
import { assertTaxLocation } from '../location';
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

/** Income and fortune taxes of a validated input (data loaded) */
export const calculateIncomeAndFortune = (taxInput: TaxInput): TaxResult => {
  assertTaxLocation(taxInput);
  const {
    taxableIncomeBund,
    taxableIncomeCanton,
    taxableFortuneCanton,
    grossNetDetails,
    deductionsFortune,
    deductionsIncome,
    incomeBeforeSocialDeductions,
    socialDeductionsCanton
  } = calculateTaxableAmount(taxInput);

  const { taxesIncomeBund } = calculateTaxesBund(taxInput, taxableIncomeBund, true);

  const taxesBase = calculateTaxesBase(
    taxInput,
    taxableIncomeCanton,
    taxableFortuneCanton,
    incomeBeforeSocialDeductions
  );

  const {
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch
  } = calculateTaxesCantonAndCity(taxInput, taxesBase);

  const taxesPersonnel = calculateTaxesPersonnel(taxInput);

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
                socialDeductionsCanton === undefined ? undefined : income + socialDeductionsCanton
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
                incomeBeforeSocialDeductions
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
    taxesCredit = childCredit.amount * eligibleChildren;
    if (!childCredit.refundable) taxesCredit = Math.min(taxesCredit, cantonalTaxes);
  }

  const result: TaxResult = {
    input: taxInput,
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

  return result;
};

const calculateTaxableAmount = (taxInput: TaxInput) => {
  const grossNetDetails = calculateGrossNetDetails(taxInput);

  const deductionsIncome: TaxDeductionResultItem[] = [];
  const deductionsFortune: TaxDeductionResultItem[] = [];

  const hasDeductions = !taxInput.persons.some((p) => p.incomeType === 'taxable');
  if (hasDeductions) {
    // Deductions are only required for gross / net incomes
    const deductionsIncomeCanton = getTaxDecutionTable(
      taxInput.cantonId,
      taxInput.year,
      'EINKOMMENSSTEUER'
    );
    const deductionsFortuneCanton = getTaxDecutionTable(
      taxInput.cantonId,
      taxInput.year,
      'VERMOEGENSSTEUER'
    );
    const deductionsIncomeBund = getTaxDecutionTable(0, taxInput.year, 'EINKOMMENSSTEUER');

    taxDeductionDefinitions.forEach((definition) => {
      const deductionResultIncome = calculateDeductionByDefinition(
        definition,
        taxInput,
        'EINKOMMENSSTEUER',
        grossNetDetails,
        deductionsIncomeCanton,
        deductionsIncomeBund,
        deductionsIncome
      );
      deductionsIncome.push(...deductionResultIncome);

      const deductionResultFortune = calculateDeductionByDefinition(
        definition,
        taxInput,
        'VERMOEGENSSTEUER',
        grossNetDetails,
        deductionsFortuneCanton
      );

      deductionsFortune.push(...deductionResultFortune);
    });
  }

  const taxableFortuneCanton = roundChfMin0(
    subtract(
      chf(taxInput.fortune),
      deductionsFortune.reduce((acc, item) => add(acc, item.amountCanton), chf(0))
    )
  );

  // Sums of the net incomes and deductions (one pass)
  let netIncome = 0;
  for (const item of grossNetDetails) netIncome += chf(item.netIncome);
  let deductionsCanton = 0;
  let deductionsBund = 0;
  let socialCanton = 0;
  for (const item of deductionsIncome) {
    deductionsCanton += item.amountCanton;
    deductionsBund += item.amountBund;
    if (item.id.startsWith('Soz')) socialCanton += item.amountCanton;
  }

  const taxableIncomeCanton = roundChfMin0(netIncome - deductionsCanton);
  const taxableIncomeBund = roundChfMin0(netIncome - deductionsBund);

  // [FR-LICD-37] minimum tax: income without the social deductions (only known for gross / net
  // incomes): net income less the other deductions, not limited to 0 by the social deductions
  const socialDeductionsCanton = hasDeductions ? socialCanton : undefined;
  const incomeBeforeSocialDeductions = hasDeductions
    ? roundChfMin0(netIncome - (deductionsCanton - socialCanton))
    : undefined;

  return {
    incomeBeforeSocialDeductions,
    socialDeductionsCanton,
    grossNetDetails,
    deductionsIncome: deductionsIncome.map(
      (item): TaxDeductionResultItemDisplay => ({
        id: item.id,
        amountCanton: toAmount(item.amountCanton),
        amountBund: toAmount(item.amountBund),
        name: item.name,
        target: item.target
      })
    ),
    deductionsFortune: deductionsFortune.map(
      (item): TaxDeductionResultItemDisplay => ({
        id: item.id,
        amountCanton: toAmount(item.amountCanton),
        amountBund: toAmount(item.amountBund),
        name: item.name,
        target: item.target
      })
    ),
    taxableFortuneCanton,
    taxableIncomeCanton,
    taxableIncomeBund
  };
};

const calculateTaxesBase = (
  taxInput: TaxInput,
  taxableIncomeCanton: Chf,
  taxableFortuneCanton: Chf,
  incomeBeforeSocialDeductions: number | undefined
): TaxesBase => {
  const tarifGroup = getTaxTarifGroup(taxInput.relationship, taxInput.children);
  const calculate = (
    taxType: 'EINKOMMENSSTEUER' | 'VERMOEGENSSTEUER',
    amount: Chf,
    target: 'KANTON' | 'GEMEINDE'
  ) =>
    calculateTaxesForTarif(taxInput.cantonId, taxInput.year, tarifGroup, taxType, amount, {
      children: taxInput.children,
      target,
      locationId: taxInput.locationId,
      incomeBeforeSocialDeductions
    });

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
    taxableFortuneExact
  };
};

// [FED-DBG-36-2BIS] Federal tax reduction per child (art. 36 para. 2bis DBG), indexed by the
// ordinances on the compensation of the cold progression (2023: AS 2022 575, 2024: AS 2023 493,
// 2025: AS 2024 479, 2027: ordinance of 11.9.2026). 2022: ESTV Kreisschreiben Nr. 30.
const bundTaxReductionPerChild: Record<number, number> = {
  2022: 251,
  2023: 255,
  2024: 259,
  2025: 263,
  2027: 264
};

export const getBundTaxReductionPerChild = (year: number) =>
  byYear(bundTaxReductionPerChild, year) ?? bundTaxReductionPerChild[2022];

const calculateTaxesBund = (
  taxInput: TaxInput,
  taxableIncomeBund: Chf,
  includeChildrenDeduction: boolean
) => {
  const tarifGroup = getTaxTarifGroup(taxInput.relationship, taxInput.children);
  let taxesIncomeBund = roundChf(
    calculateTaxesForTarif(0, taxInput.year, tarifGroup, 'EINKOMMENSSTEUER', taxableIncomeBund)
  );

  if (includeChildrenDeduction && taxInput.children > 0) {
    // Elterntarif: reduction of the tax amount per child (art. 36 para. 2bis DBG),
    // the tax cannot become negative
    taxesIncomeBund = roundChfMin0(
      subtract(taxesIncomeBund, chf(getBundTaxReductionPerChild(taxInput.year) * taxInput.children))
    );
  }

  return { taxesIncomeBund };
};
