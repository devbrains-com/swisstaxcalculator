import { subtract, add } from 'dinero.js';
import {
  dineroAddMany,
  dineroToNumber,
  dineroRoundMin0,
  dineroChf,
  DineroChf,
  dineroRound
} from '~/lib/utils/dinero';
import {
  calculateGrossNetDetails,
  taxDeductionDefinitions,
  calculateDeductionByDefinition
} from '../deduction';
import { getTaxDecutionTable } from '../deduction/provider';
import {
  calculateTaxesCantonAndCity,
  getChurchIncomeFactor,
  getChurchFortuneFactor
} from '../factor';
import { getTaxFactors } from '../factor/provider';
import { TaxesBase } from '../factor';
import { hasMunicipalTarif } from '../tarif/provider';
import { getChildTaxCredit, getTaxableAmountRounding } from '../cantonRules';
import { validateTaxInput } from '../helpers';
import { calculateTaxesPersonnel } from '../personnel';
import {
  getTaxTarifGroup,
  calculateTaxesForTarif,
  calculateProgressionForTarif,
  scaleProgression,
  combineOverallProgression
} from '../tarif';
import { TaxDeductionResultItem } from '../types';
import {
  TaxInput,
  TaxResult,
  TaxDeductionResultItemDisplay,
  TaxProgressionResult
} from '../typesClient';

export const calculateTaxesIncomeAndFortune = async (taxInput: TaxInput): Promise<TaxResult> => {
  validateTaxInput(taxInput);

  const {
    taxableIncomeBund,
    taxableIncomeCanton,
    taxableFortuneCanton,
    grossNetDetails,
    deductionsFortune,
    deductionsIncome
  } = await calculateTaxableAmount(taxInput);

  const { taxesIncomeBund } = await calculateTaxesBund(taxInput, taxableIncomeBund, true);

  const taxesBase = await calculateTaxesBase(taxInput, taxableIncomeCanton, taxableFortuneCanton);

  const {
    taxesIncomeCanton,
    taxesIncomeCity,
    taxesIncomeChurch,
    taxesFortuneCanton,
    taxesFortuneCity,
    taxesFortuneChurch
  } = await calculateTaxesCantonAndCity(taxInput, taxesBase);

  const taxesPersonnel = await calculateTaxesPersonnel(taxInput);

  let progression: TaxProgressionResult | undefined;
  if (taxInput.includeProgression) {
    const tarifGroup = getTaxTarifGroup(taxInput.relationship, taxInput.children);
    const factors = await getTaxFactors(taxInput);

    // Average church factor across persons (mirrors calculateTaxesCantonAndCity)
    const avgChurchIncome =
      taxInput.persons.reduce((acc, p) => acc + getChurchIncomeFactor(p.confession, factors), 0) /
      taxInput.persons.length;
    const avgChurchFortune =
      taxInput.persons.reduce((acc, p) => acc + getChurchFortuneFactor(p.confession, factors), 0) /
      taxInput.persons.length;

    // Steuerfuss as a multiplier (factors are expressed as percent of base tarif)
    const cantonIncomeFactor =
      (factors.IncomeRateCanton + factors.IncomeRateCity + avgChurchIncome) / 100;
    const cantonFortuneFactor =
      (factors.FortuneRateCanton + factors.FortuneRateCity + avgChurchFortune) / 100;

    const [bund, cantonIncomeBase, cantonFortuneBase] = await Promise.all([
      calculateProgressionForTarif(
        0,
        taxInput.year,
        tarifGroup,
        'EINKOMMENSSTEUER',
        taxableIncomeBund
      ),
      calculateProgressionForTarif(
        taxInput.cantonId,
        taxInput.year,
        tarifGroup,
        'EINKOMMENSSTEUER',
        taxableIncomeCanton,
        { children: taxInput.children, locationId: taxInput.locationId }
      ),
      calculateProgressionForTarif(
        taxInput.cantonId,
        taxInput.year,
        tarifGroup,
        'VERMOEGENSSTEUER',
        taxableFortuneCanton,
        { children: taxInput.children, locationId: taxInput.locationId }
      )
    ]);

    const cantonIncome = scaleProgression(cantonIncomeBase, cantonIncomeFactor);
    const cantonFortune = scaleProgression(cantonFortuneBase, cantonFortuneFactor);
    const overall = combineOverallProgression(
      bund,
      cantonIncome,
      dineroToNumber(taxableIncomeBund),
      dineroToNumber(taxableIncomeCanton)
    );

    progression = { bund, cantonIncome, cantonFortune, overall };
  }

  const taxesTotal = dineroAddMany(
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
  const cantonalTaxes = dineroToNumber(
    dineroAddMany(
      taxesIncomeCanton,
      taxesIncomeCity,
      taxesIncomeChurch,
      taxesFortuneCanton,
      taxesFortuneCity,
      taxesFortuneChurch
    )
  );
  const childCredit = getChildTaxCredit(taxInput.cantonId, taxInput.year);
  let taxesCredit = 0;
  if (childCredit) {
    const eligibleChildren = childCredit.minorsOnly
      ? (taxInput.childrenUnder18 ?? taxInput.children)
      : taxInput.children;
    taxesCredit = childCredit.amount * eligibleChildren;
    if (!childCredit.refundable) taxesCredit = Math.min(taxesCredit, cantonalTaxes);
  }

  const result: TaxResult = {
    input: taxInput,
    taxesIncomeCanton: dineroToNumber(taxesIncomeCanton),
    taxesIncomeCity: dineroToNumber(taxesIncomeCity),
    taxesIncomeChurch: dineroToNumber(taxesIncomeChurch),
    taxesFortuneCanton: dineroToNumber(taxesFortuneCanton),
    taxesFortuneCity: dineroToNumber(taxesFortuneCity),
    taxesFortuneChurch: dineroToNumber(taxesFortuneChurch),
    taxesIncomeBund: dineroToNumber(taxesIncomeBund),
    taxesPersonnel: dineroToNumber(taxesPersonnel),
    taxesTotal: dineroToNumber(taxesTotal),
    taxesCredit,
    taxesTotalNet: dineroToNumber(taxesTotal) - taxesCredit,
    details: {
      netIncomeCanton: grossNetDetails.reduce((acc, item) => acc + item.netIncome, 0),
      netIncomeBund: grossNetDetails.reduce((acc, item) => acc + item.netIncome, 0),
      grossNetDetails,
      deductionsIncome,
      deductionsFortune,
      taxableFortuneCanton: dineroToNumber(taxableFortuneCanton),
      taxableIncomeCanton: dineroToNumber(taxableIncomeCanton),
      taxableIncomeBund: dineroToNumber(taxableIncomeBund)
    },
    progression
  };

  return result;
};

const calculateTaxableAmount = async (taxInput: TaxInput) => {
  const grossNetDetails = calculateGrossNetDetails(taxInput);

  const deductionsIncome: TaxDeductionResultItem[] = [];
  const deductionsFortune: TaxDeductionResultItem[] = [];

  if (!taxInput.persons.find((p) => p.incomeType === 'taxable')) {
    // Deductions are only required for gross / net incomes
    const deductionsIncomeCanton = await getTaxDecutionTable(
      taxInput.cantonId,
      taxInput.year,
      'EINKOMMENSSTEUER'
    );
    const deductionsFortuneCanton = await getTaxDecutionTable(
      taxInput.cantonId,
      taxInput.year,
      'VERMOEGENSSTEUER'
    );
    const deductionsIncomeBund = await getTaxDecutionTable(0, taxInput.year, 'EINKOMMENSSTEUER');

    taxDeductionDefinitions.forEach((definition) => {
      const deductionResultIncome = calculateDeductionByDefinition(
        definition,
        taxInput,
        'EINKOMMENSSTEUER',
        grossNetDetails,
        deductionsIncomeCanton,
        deductionsIncomeBund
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

  const taxableFortuneCanton = dineroRoundMin0(
    subtract(
      dineroChf(taxInput.fortune),
      deductionsFortune.reduce((acc, item) => add(acc, item.amountCanton), dineroChf(0))
    )
  );

  const taxableIncomeCanton = dineroRoundMin0(
    subtract(
      grossNetDetails.reduce(
        (acc, item) => dineroAddMany(acc, dineroChf(item.netIncome)),
        dineroChf(0)
      ),
      deductionsIncome.reduce((acc, item) => dineroAddMany(acc, item.amountCanton), dineroChf(0))
    )
  );

  const taxableIncomeBund = dineroRoundMin0(
    subtract(
      grossNetDetails.reduce(
        (acc, item) => dineroAddMany(acc, dineroChf(item.netIncome)),
        dineroChf(0)
      ),
      deductionsIncome.reduce((acc, item) => dineroAddMany(acc, item.amountBund), dineroChf(0))
    )
  );
  return {
    grossNetDetails,
    deductionsIncome: deductionsIncome.map(
      (item): TaxDeductionResultItemDisplay => ({
        id: item.id,
        amountCanton: dineroToNumber(item.amountCanton),
        amountBund: dineroToNumber(item.amountBund),
        name: item.name,
        target: item.target
      })
    ),
    deductionsFortune: deductionsFortune.map(
      (item): TaxDeductionResultItemDisplay => ({
        id: item.id,
        amountCanton: dineroToNumber(item.amountCanton),
        amountBund: dineroToNumber(item.amountBund),
        name: item.name,
        target: item.target
      })
    ),
    taxableFortuneCanton,
    taxableIncomeCanton,
    taxableIncomeBund
  };
};

const calculateTaxesBase = async (
  taxInput: TaxInput,
  taxableIncomeCanton: DineroChf,
  taxableFortuneCanton: DineroChf
): Promise<TaxesBase> => {
  const tarifGroup = getTaxTarifGroup(taxInput.relationship, taxInput.children);
  const calculate = (
    taxType: 'EINKOMMENSSTEUER' | 'VERMOEGENSSTEUER',
    amount: DineroChf,
    target: 'KANTON' | 'GEMEINDE'
  ) =>
    calculateTaxesForTarif(taxInput.cantonId, taxInput.year, tarifGroup, taxType, amount, {
      children: taxInput.children,
      target,
      locationId: taxInput.locationId
    });

  // Rounding of the taxable fortune (used for the tarif, church and additional fortune taxes)
  const fortuneRounding = getTaxableAmountRounding(taxInput.cantonId, 'VERMOEGENSSTEUER');
  taxableFortuneCanton = dineroChf(
    Math.floor(dineroToNumber(taxableFortuneCanton) / fortuneRounding) * fortuneRounding
  );

  const incomeBase = await calculate('EINKOMMENSSTEUER', taxableIncomeCanton, 'KANTON');
  const fortuneBase = await calculate('VERMOEGENSSTEUER', taxableFortuneCanton, 'KANTON');

  // Some cantons (SZ, VS) have a separate tarif for the municipal taxes
  const incomeBaseCity = (await hasMunicipalTarif(
    taxInput.cantonId,
    taxInput.year,
    'EINKOMMENSSTEUER'
  ))
    ? await calculate('EINKOMMENSSTEUER', taxableIncomeCanton, 'GEMEINDE')
    : incomeBase;
  const fortuneBaseCity = (await hasMunicipalTarif(
    taxInput.cantonId,
    taxInput.year,
    'VERMOEGENSSTEUER'
  ))
    ? await calculate('VERMOEGENSSTEUER', taxableFortuneCanton, 'GEMEINDE')
    : fortuneBase;

  return {
    incomeBase,
    incomeBaseCity,
    fortuneBase,
    fortuneBaseCity,
    taxableIncome: taxableIncomeCanton,
    taxableFortune: taxableFortuneCanton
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

export const getBundTaxReductionPerChild = (year: number) => {
  const knownYears = Object.keys(bundTaxReductionPerChild).map(Number);
  const applicableYear = Math.max(...knownYears.filter((y) => y <= year));
  return bundTaxReductionPerChild[applicableYear] ?? bundTaxReductionPerChild[2022];
};

const calculateTaxesBund = async (
  taxInput: TaxInput,
  taxableIncomeBund: DineroChf,
  includeChildrenDeduction: boolean
) => {
  const tarifGroup = getTaxTarifGroup(taxInput.relationship, taxInput.children);
  let taxesIncomeBund = dineroRound(
    await calculateTaxesForTarif(
      0,
      taxInput.year,
      tarifGroup,
      'EINKOMMENSSTEUER',
      taxableIncomeBund
    )
  );

  if (includeChildrenDeduction && taxInput.children > 0) {
    // Elterntarif: reduction of the tax amount per child (art. 36 para. 2bis DBG),
    // the tax cannot become negative
    taxesIncomeBund = dineroRoundMin0(
      subtract(
        taxesIncomeBund,
        dineroChf(getBundTaxReductionPerChild(taxInput.year) * taxInput.children)
      )
    );
  }

  return { taxesIncomeBund };
};
