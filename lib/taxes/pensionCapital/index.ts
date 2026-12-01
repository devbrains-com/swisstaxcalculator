import { isZero } from '~/lib/utils/money';
import { roundChf, chf, sum, floor100, Chf, multiplyFactor } from '~/lib/utils/money';
import { getPensionCreditDefinition } from './provider';
import { preloadTaxData } from '../data/preload';
import { requireCalculationType, validateTaxInput } from '../helpers';
import {
  PensionCreditTaxDefinition,
  CalculateRentIncomeTaxesBaseParams,
  CalculateIncomeTaxParams,
  CalculateTarifAndFlattaxTaxParams
} from './types';
import { calculateTaxesCantonAndCityByFactors } from '../factor';
import { calculateTaxesForTarif, getTaxTarifGroup } from '../tarif';
import { assertTaxLocation } from '../location';
import { TaxInput, TaxResult } from '../typesClient';

/** Pension capital taxes, loads the required data first */
export const calculatePensionCapitalTaxes = async (taxInput: TaxInput): Promise<TaxResult> => {
  requireCalculationType(taxInput, 'capital');
  await preloadTaxData(taxInput);
  return calculatePensionCapitalTaxesSync(taxInput);
};

/** Pension capital taxes, synchronous (the data must be loaded with preloadTaxData) */
export const calculatePensionCapitalTaxesSync = (taxInput: TaxInput): TaxResult => {
  requireCalculationType(taxInput, 'capital');
  validateTaxInput(taxInput);
  return calculatePensionCapital(taxInput);
};

/** Pension capital taxes of a validated input (data loaded) */
export const calculatePensionCapital = (taxInput: TaxInput): TaxResult => {
  assertTaxLocation(taxInput);
  const definitionCanton = getPensionCreditDefinition(taxInput.cantonId, taxInput.year);
  const definitionBund = getPensionCreditDefinition(0, taxInput.year);

  const taxesBund = roundChf(calculateTaxesPensionCapitalByDefinition(taxInput, definitionBund));

  const taxesBaseCanton = calculateTaxesPensionCapitalByDefinition(taxInput, definitionCanton);
  const taxesBaseChurch = calculateTaxesBaseChurchByDefinition(
    taxInput,
    definitionCanton,
    taxesBaseCanton
  );
  const { taxesIncomeCanton, taxesIncomeCity, taxesIncomeChurch } =
    calculateTaxesCantonAndCityByFactors(taxInput, taxesBaseCanton, taxesBaseChurch, chf(0));

  const taxesTotal = sum(taxesBund, taxesIncomeCanton, taxesIncomeCity, taxesIncomeChurch);

  const result: TaxResult = {
    input: taxInput,
    taxesIncomeCanton: taxesIncomeCanton,
    taxesIncomeCity: taxesIncomeCity,
    taxesIncomeChurch: taxesIncomeChurch,
    taxesFortuneCanton: 0,
    taxesFortuneCity: 0,
    taxesFortuneChurch: 0,
    taxesIncomeBund: taxesBund,
    taxesPersonnel: 0,
    taxesTotal: taxesTotal,
    taxesCredit: 0,
    taxesTotalNet: taxesTotal,
    details: {
      netIncomeBund: taxInput.fortune,
      netIncomeCanton: taxInput.fortune,
      deductionsIncome: [],
      deductionsFortune: [],
      taxableFortuneCanton: 0,
      taxableIncomeCanton: taxInput.fortune,
      taxableIncomeBund: taxInput.fortune
    }
  };

  return result;
};

export const calculateTaxesBaseChurchByDefinition = (
  taxInput: TaxInput,
  definition: PensionCreditTaxDefinition,
  taxesBaseCanton: Chf
) => {
  const capital = chf(taxInput.fortune);
  if (definition.taxFactorChurch) {
    return multiplyFactor(capital, definition.taxFactorChurch, 7);
  }

  return taxesBaseCanton;
};

export const calculateTaxesPensionCapitalByDefinition = (
  taxInput: TaxInput,
  definition: PensionCreditTaxDefinition
) => {
  const taxes = calculateTaxesPensionCapitalByType(taxInput, definition);
  return calculateMinMaxTaxes(taxInput, taxes, definition);
};

export const calculateTaxesPensionCapitalByType = (
  taxInput: TaxInput,
  definition: PensionCreditTaxDefinition
) => {
  const tarifGroup = getTaxTarifGroup(taxInput.relationship, taxInput.children);
  const capital = chf(taxInput.fortune);

  switch (definition.type) {
    case 'IncomeTaxFactor':
      if (!definition.incomeTaxFactor) throw new Error('IncomeTaxFactor must be defined');
      return calculatePensionCapitalIncomeTaxes({
        tarifGroup,
        cantonId: definition.cantonId,
        year: taxInput.year,
        capital,
        incomeTaxFactor: definition.incomeTaxFactor
      });
    case 'RentIncomeFactor':
      if (!definition.rentIncomeFactor) throw new Error('RentIncomeFactor must be defined');
      return calculatePensionCapitalRentIncomeTaxes({
        tarifGroup,
        tarifType: 'EINKOMMENSSTEUER',
        cantonId: definition.cantonId,
        year: taxInput.year,
        capital,
        rentIncomeFactor: definition.rentIncomeFactor
      });
    case 'RentIncomeFactorOwn':
      if (!definition.rentIncomeFactor) throw new Error('RentIncomeFactor must be defined');
      return calculatePensionCapitalRentIncomeTaxes({
        tarifGroup,
        tarifType: 'VORSORGESTEUER',
        cantonId: definition.cantonId,
        year: taxInput.year,
        capital,
        rentIncomeFactor: definition.rentIncomeFactor
      });
    case 'Flattax':
    case 'Tarif':
      return calculatePensionCapitalTarifOrFlatTaxes({
        tarifGroup,
        cantonId: definition.cantonId,
        year: taxInput.year,
        capital
      });
  }
};

export const calculateMinMaxTaxes = (
  taxInput: TaxInput,
  taxes: Chf,
  definition: PensionCreditTaxDefinition
) => {
  if (definition.minTaxFactor) {
    taxes = Math.max(taxes, multiplyFactor(chf(taxInput.fortune), definition.minTaxFactor, 7));
  }

  if (definition.maxTaxFactor) {
    taxes = Math.min(taxes, multiplyFactor(chf(taxInput.fortune), definition.maxTaxFactor, 7));
  }

  return taxes;
};

const calculatePensionCapitalRentIncomeTaxes = ({
  tarifGroup,
  tarifType,
  cantonId,
  year,
  capital,
  rentIncomeFactor
}: CalculateRentIncomeTaxesBaseParams) => {
  // Round down to 100 CHF already here to have get the correct percentage
  const capitalReduced = floor100(multiplyFactor(capital, rentIncomeFactor, 7));

  if (isZero(capitalReduced)) {
    return chf(0);
  }

  const taxesReduced = calculateTaxesForTarif(
    cantonId,
    year,
    tarifGroup,
    tarifType,
    capitalReduced
  );

  const percentFactor = taxesReduced / capitalReduced;
  const taxes = multiplyFactor(capital, percentFactor, 7);

  // console.log(
  //   'rent income own',
  //   tarifGroup,
  //   (capital),
  //   (capitalReduced),
  //   (taxesReduced),
  //   percentFactor,
  //   (taxes)
  // );

  return taxes;
};

export const calculatePensionCapitalIncomeTaxes = ({
  tarifGroup,
  cantonId,
  year,
  capital,
  incomeTaxFactor
}: CalculateIncomeTaxParams) => {
  const taxesIncomeBase = calculateTaxesForTarif(
    cantonId,
    year,
    tarifGroup,
    'EINKOMMENSSTEUER',
    capital
  );
  const taxesIncome = multiplyFactor(taxesIncomeBase, incomeTaxFactor, 7);
  return taxesIncome;
};

const calculatePensionCapitalTarifOrFlatTaxes = ({
  tarifGroup,
  cantonId,
  year,
  capital
}: CalculateTarifAndFlattaxTaxParams) => {
  const taxes = calculateTaxesForTarif(cantonId, year, tarifGroup, 'VORSORGESTEUER', capital);
  return taxes;
};
