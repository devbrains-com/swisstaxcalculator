import { readdirSync } from 'fs';
import path from 'path';
import { dataParsedBasePath } from './constants';
import { dataFileExists } from './data/loader';
import { isPensionCapitalSupported, pensionCapitalFirstYear } from './pensionCapital/provider';
import { jointChildrenYears } from './cantonRules';
import { TaxInput, TaxInputPerson } from './typesClient';

export const isMarried = (taxInput: TaxInput) =>
  taxInput.relationship === 'm' || taxInput.relationship === 'rp';
export const isMarriedOrHasChildren = (taxInput: TaxInput) =>
  taxInput.relationship === 'm' || taxInput.relationship === 'rp' || taxInput.children > 0;
export const isSingle = (taxInput: TaxInput) =>
  taxInput.relationship === 's' || taxInput.relationship === 'c';

const isNonNegativeInteger = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Invalid input of a calculation (HTTP 400); other errors are internal (HTTP 500) */
export class TaxInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaxInputError';
  }
}

const fail = (message: string): never => {
  throw new TaxInputError(message);
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const calculationTypes = ['incomeAndWealth', 'capital'];
const relationships = ['s', 'm', 'rp', 'c'];
const confessions = ['protestant', 'roman', 'christ', 'other'];
const incomeTypes = ['gross', 'net', 'taxable'];

/** Specialized entry points: the input must be of their calculation type */
export const requireCalculationType = (taxInput: TaxInput, type: TaxInput['calculationType']) => {
  if (taxInput?.calculationType !== type) fail(`Calculation type must be ${type}`);
};

/** Optional deduction amounts: an object of non-negative numbers */
const validateAmounts = (amounts: unknown, name: string) => {
  if (amounts === undefined) return;
  if (typeof amounts !== 'object' || amounts === null || Array.isArray(amounts)) {
    fail(`Invalid ${name}`);
  }
  Object.entries(amounts as Record<string, unknown>).forEach(([key, value]) => {
    if (value !== undefined && (!isFiniteNumber(value) || value < 0))
      fail(`Invalid ${name}: ${key}`);
  });
};

/**
 * Validates an input before any data is read: the data caches are keyed by year and canton (a
 * string "2026" must not be accepted as the year 2026), the household must be consistent and all
 * amounts numbers. Throws a TaxInputError.
 */
export const validateTaxInput = (taxInput: TaxInput) => {
  if (typeof taxInput !== 'object' || taxInput === null) fail('Invalid tax input');
  if (!calculationTypes.includes(taxInput.calculationType)) fail('Invalid calculation type');
  if (!relationships.includes(taxInput.relationship)) fail('Invalid relationship');
  if (!isNonNegativeInteger(taxInput.cantonId) || taxInput.cantonId < 1 || taxInput.cantonId > 26) {
    fail('Invalid canton');
  }
  if (!isNonNegativeInteger(taxInput.locationId)) fail('Invalid location');
  if (!isNonNegativeInteger(taxInput.year)) fail('Invalid tax year');
  if (!getParsedTaxYears().includes(taxInput.year)) {
    fail(`Tax year ${taxInput.year} is not supported`);
  }
  // negative only with an own home: other debts above the other assets, netted with the home
  if (
    !isFiniteNumber(taxInput.fortune) ||
    (taxInput.fortune < 0 && taxInput.ownHome === undefined)
  ) {
    fail('Invalid fortune');
  }
  if (!isNonNegativeInteger(taxInput.children)) fail('Invalid number of children');
  if (
    taxInput.childrenUnder18 !== undefined &&
    (!isNonNegativeInteger(taxInput.childrenUnder18) ||
      taxInput.childrenUnder18 > taxInput.children)
  ) {
    fail('Invalid number of children under 18');
  }

  if (
    taxInput.childrenAges !== undefined &&
    (!Array.isArray(taxInput.childrenAges) ||
      taxInput.childrenAges.length !== taxInput.children ||
      !taxInput.childrenAges.every(isNonNegativeInteger))
  ) {
    fail('Invalid childrenAges (one age per child)');
  }
  if (
    taxInput.childrenAges !== undefined &&
    taxInput.childrenUnder18 !== undefined &&
    taxInput.childrenAges.filter((age) => age < 18).length !== taxInput.childrenUnder18
  ) {
    fail('childrenUnder18 does not match childrenAges');
  }
  const perChild = <T>(values: T[] | undefined, name: string, valid: (value: T) => boolean) => {
    if (
      values !== undefined &&
      (!Array.isArray(values) || values.length !== taxInput.children || !values.every(valid))
    ) {
      fail(`Invalid ${name} (one value per child)`);
    }
  };
  perChild(taxInput.childrenInEducation, 'childrenInEducation', (v) => typeof v === 'boolean');
  perChild(taxInput.childrenSchoolStage, 'childrenSchoolStage', (v) =>
    ['preschool', 'kindergarten', 'school'].includes(v)
  );
  perChild(taxInput.childrenConfessions, 'childrenConfessions', (v) => confessions.includes(v));
  // the income and wealth tax shares the church tax between the persons only
  if (taxInput.childrenConfessions !== undefined && taxInput.calculationType !== 'capital') {
    fail('childrenConfessions requires the calculation type capital');
  }
  perChild(
    taxInput.childrenChildcareCosts,
    'childrenChildcareCosts',
    (v) => isFiniteNumber(v) && v >= 0
  );
  if (
    taxInput.childrenChildcareCosts !== undefined &&
    taxInput.deductions?.childcareCosts !== undefined
  ) {
    fail('childrenChildcareCosts can not be combined with deductions.childcareCosts');
  }
  if (taxInput.jointChildren !== undefined) {
    const joint = taxInput.jointChildren as unknown;
    if (typeof joint !== 'object' || joint === null || Array.isArray(joint)) {
      fail('Invalid jointChildren');
    }
    const j = joint as Record<string, unknown>;
    if (j.role !== 'main' && j.role !== 'other') fail('Invalid jointChildren.role');
    if (taxInput.relationship !== 'c') fail('jointChildren requires the relationship c');
    if (taxInput.calculationType !== 'incomeAndWealth') {
      fail('jointChildren requires the calculation type incomeAndWealth');
    }
    // the rules of jointChildren.ts: read for these tax years and for minor children
    if (!jointChildrenYears.includes(taxInput.year)) {
      fail(`jointChildren is not supported for the tax year ${taxInput.year}`);
    }
    if (
      taxInput.childrenAges?.some((age) => age >= 18) ||
      (taxInput.childrenUnder18 !== undefined && taxInput.childrenUnder18 < taxInput.children)
    ) {
      fail('jointChildren requires minor children');
    }
  }
  if (taxInput.housing !== undefined && !['tenant', 'owner'].includes(taxInput.housing)) {
    fail('Invalid housing');
  }
  if (taxInput.ownHome !== undefined) {
    const home = taxInput.ownHome as unknown;
    if (typeof home !== 'object' || home === null || Array.isArray(home)) fail('Invalid ownHome');
    const h = home as Record<string, unknown>;
    const allowed = [
      'rentalValue',
      'rentalValueBund',
      'constructionYear',
      'taxValue',
      'mortgage',
      'firstBuyerInterest'
    ];
    for (const key of Object.keys(h)) {
      if (!allowed.includes(key)) fail(`Unknown field ownHome.${key}`);
    }
    if (!isFiniteNumber(h.rentalValue) || h.rentalValue < 0) fail('Invalid ownHome.rentalValue');
    for (const key of ['rentalValueBund', 'taxValue', 'mortgage']) {
      const value = h[key];
      if (value !== undefined && (!isFiniteNumber(value) || value < 0)) {
        fail(`Invalid ownHome.${key}`);
      }
    }
    if (h.firstBuyerInterest !== undefined && typeof h.firstBuyerInterest !== 'boolean') {
      fail('Invalid ownHome.firstBuyerInterest');
    }
    // a year after the tax year counts as new
    if (h.constructionYear !== undefined && !isNonNegativeInteger(h.constructionYear)) {
      fail('Invalid ownHome.constructionYear');
    }
    // the rent deductions of an owner follow from the home (VD: the imputed rental value)
    if (taxInput.deductions?.rentExpenses !== undefined) {
      fail('ownHome can not be combined with deductions.rentExpenses');
    }
    if (taxInput.housing === 'tenant') fail('ownHome can not be combined with housing tenant');
    if (taxInput.calculationType !== 'incomeAndWealth') {
      fail('ownHome requires the calculation type incomeAndWealth');
    }
  }
  if (!Array.isArray(taxInput.persons)) fail('Invalid persons');
  const personsCount = taxInput.persons.length;
  if (personsCount < 1 || personsCount > 2) fail('Invalid number of persons');
  if (personsCount === 1 && ['m', 'rp'].includes(taxInput.relationship)) {
    fail('Invalid relationship for single person');
  }
  if (personsCount === 2 && ['s', 'c'].includes(taxInput.relationship)) {
    fail('Invalid relationship for two persons');
  }
  const validatePerson = (person: TaxInputPerson, name: string) => {
    if (typeof person !== 'object' || person === null || Array.isArray(person)) {
      fail(`Invalid ${name}`);
    }
    // age in completed years at the end of the tax year
    if (!isNonNegativeInteger(person.age)) fail(`Invalid age of ${name}`);
    if (!confessions.includes(person.confession)) fail(`Invalid confession of ${name}`);
    if (!incomeTypes.includes(person.incomeType)) fail(`Invalid income type of ${name}`);
    if (!isFiniteNumber(person.income) || person.income < 0) fail(`Invalid income of ${name}`);
    validateAmounts(person.payrollContributions, `payroll contributions of ${name}`);
    if (
      person.payrollContributions !== undefined &&
      (!isFiniteNumber(person.payrollContributions.ahvIvEo) ||
        !isFiniteNumber(person.payrollContributions.alv))
    ) {
      fail(`Payroll contributions of ${name} require ahvIvEo and alv`);
    }
    if (person.pensionFund === false && (person.pkDeduction ?? 0) > 0) {
      fail(`Pension fund contribution of ${name} without pension fund membership`);
    }
    if (person.sex !== undefined && !['female', 'male'].includes(person.sex)) {
      fail(`Invalid sex of ${name}`);
    }
    if (person.pensionFund !== undefined && typeof person.pensionFund !== 'boolean') {
      fail(`Invalid pensionFund of ${name}`);
    }
    if (person.capital !== undefined && (!isFiniteNumber(person.capital) || person.capital < 0)) {
      fail(`Invalid capital of ${name}`);
    }
    if (
      person.pkDeduction !== undefined &&
      (!isFiniteNumber(person.pkDeduction) || person.pkDeduction < 0)
    ) {
      fail(`Invalid pension fund deduction of ${name}`);
    }
  };
  taxInput.persons.forEach((person, index) => validatePerson(person, `person ${index + 1}`));
  if (taxInput.jointChildren !== undefined) {
    validatePerson(taxInput.jointChildren.partner, 'the partner of jointChildren');
    validateAmounts(taxInput.jointChildren.partner.deductions, 'deductions of the partner');
  }

  // Pension capital per beneficiary: the amounts of the persons add up to the total (fortune)
  if (
    taxInput.calculationType === 'capital' &&
    taxInput.persons.some((person) => person.capital !== undefined)
  ) {
    const total = taxInput.persons.reduce((total, person) => total + (person.capital ?? 0), 0);
    if (Math.abs(total - taxInput.fortune) > 0.005) {
      fail('The capital of the persons must add up to fortune');
    }
  }

  validateAmounts(taxInput.deductions, 'deductions');
  taxInput.persons.forEach((person, index) =>
    validateAmounts(person.deductions, `deductions of person ${index + 1}`)
  );
  if (
    taxInput.includeProgression !== undefined &&
    typeof taxInput.includeProgression !== 'boolean'
  ) {
    fail('Invalid includeProgression');
  }

  // A taxable income already contains the deductions of the household; mixed with gross / net
  // incomes the deductions of the household can not be determined
  const taxable = taxInput.persons.filter((person) => person.incomeType === 'taxable').length;
  if (taxInput.calculationType === 'incomeAndWealth' && taxable > 0 && taxable < personsCount) {
    fail('Taxable incomes can not be combined with gross or net incomes');
  }
  // the imputed rental value and the deductions of the home are part of a taxable income
  if (taxable > 0 && taxInput.ownHome !== undefined) {
    fail('ownHome requires gross or net incomes');
  }

  // Combinations of year, canton and calculation type without data (checked before any data is
  // loaded): pension capital taxes are defined from 2022; gross / net incomes need the deductions
  // of the confederation and the canton (2027: published by ESTV for a few cantons only)
  if (
    taxInput.calculationType === 'capital' &&
    !isPensionCapitalSupported(taxInput.cantonId, taxInput.year)
  ) {
    fail(
      `Pension capital taxes are not available for the tax year ${taxInput.year} ` +
        `(supported from ${pensionCapitalFirstYear})`
    );
  }
  if (
    taxInput.calculationType === 'incomeAndWealth' &&
    taxable === 0 &&
    [0, taxInput.cantonId].some((id) => !dataFileExists(`${taxInput.year}/deductions/${id}.json`))
  ) {
    fail(
      `Deductions for tax year ${taxInput.year} (canton ${taxInput.cantonId}) are not available. ` +
        'Use incomeType "taxable" or a tax year released by ESTV.'
    );
  }
};

let parsedTaxYears: number[] | undefined;

/** Years with parsed tax data (read once) */
export const getParsedTaxYears = () => {
  if (!parsedTaxYears) {
    const resolvedPath = path.resolve(`${dataParsedBasePath}`);
    const content = readdirSync(resolvedPath, { withFileTypes: true });
    parsedTaxYears = content
      .filter((item) => item.isDirectory() && !isNaN(Number(item.name)))
      .map((item) => Number(item.name))
      .sort((a, b) => a - b);
  }
  return parsedTaxYears;
};
