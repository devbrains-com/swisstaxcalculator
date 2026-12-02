import { TaxInput, TaxRelationship, TaxResult } from '../typesClient';
import { estvConfession, estvPost, estvRelationship } from './client';
import { EstvFixtureLocation, isTwoPersonRelationship } from './fixtures';

/**
 * Reference results of the ESTV capital payment calculator (API_calculateManyCapitalTaxes) for
 * the taxes on pension capital withdrawals (data/fixtures/capital/<year>.json).
 */
export interface EstvCapitalScenario {
  relationship: TaxRelationship;
  children: number;
  capital: number;
  confession1: keyof typeof estvConfession;
  confession2: keyof typeof estvConfession;
}

export interface EstvCapitalTaxes {
  taxesIncomeBund: number;
  taxesIncomeCanton: number;
  taxesIncomeCity: number;
  taxesIncomeChurch: number;
}

export interface EstvCapitalFixtureCase {
  location: EstvFixtureLocation;
  scenario: EstvCapitalScenario;
  estv: EstvCapitalTaxes;
}

export interface EstvCapitalFixtureFile {
  year: number;
  source: string;
  generatedAt: string;
  cases: EstvCapitalFixtureCase[];
}

export const estvCapitalComponents: (keyof EstvCapitalTaxes)[] = [
  'taxesIncomeBund',
  'taxesIncomeCanton',
  'taxesIncomeCity',
  'taxesIncomeChurch'
];

/** Scenarios per location: single / married, small to large capitals, church, children */
export const getEstvCapitalScenarios = (): EstvCapitalScenario[] => {
  const scenario = (
    relationship: TaxRelationship,
    capital: number,
    confession: keyof typeof estvConfession = 'other',
    children = 0
  ): EstvCapitalScenario => ({
    relationship,
    children,
    capital,
    confession1: confession,
    confession2: isTwoPersonRelationship(relationship) ? confession : 'other'
  });
  return [
    ...[10000, 50000, 100000, 250000, 500000, 1234567, 3000000, 5000000].flatMap((capital) => [
      scenario('s', capital),
      scenario('m', capital)
    ]),
    scenario('s', 250000, 'roman'),
    scenario('s', 500000, 'christ'),
    scenario('m', 1234567, 'protestant'),
    scenario('m', 250000, 'other', 2),
    scenario('rp', 500000),
    scenario('c', 123456, 'other', 1)
  ];
};

export const capitalCaseName = (c: {
  location: EstvFixtureLocation;
  scenario: EstvCapitalScenario;
}) =>
  `${c.location.BfsName} (${c.location.Canton}) ${c.scenario.relationship} children=${c.scenario.children}` +
  ` capital=${c.scenario.capital} confession=${c.scenario.confession1}/${c.scenario.confession2}`;

export const getTaxInputForCapitalFixture = (
  fixture: EstvCapitalFixtureCase,
  year: number
): TaxInput => {
  const s = fixture.scenario;
  const person = (confession: keyof typeof estvConfession) => ({
    age: 65,
    confession,
    incomeType: 'taxable' as const,
    income: 0
  });
  return {
    calculationType: 'capital',
    relationship: s.relationship,
    locationId: fixture.location.BfsID,
    cantonId: fixture.location.CantonID,
    year,
    children: s.children,
    fortune: s.capital,
    persons: isTwoPersonRelationship(s.relationship)
      ? [person(s.confession1), person(s.confession2)]
      : [person(s.confession1)]
  };
};

export const getCapitalTaxesFromResult = (result: TaxResult): EstvCapitalTaxes => ({
  taxesIncomeBund: result.taxesIncomeBund,
  taxesIncomeCanton: result.taxesIncomeCanton,
  taxesIncomeCity: result.taxesIncomeCity,
  taxesIncomeChurch: result.taxesIncomeChurch
});

export const queryEstvCapital = async (
  year: number,
  location: EstvFixtureLocation,
  scenario: EstvCapitalScenario
): Promise<EstvCapitalFixtureCase> => {
  const data = await estvPost('/API_calculateManyCapitalTaxes', {
    SimKey: null,
    TaxYear: year,
    TaxGroupID: location.TaxLocationID,
    Relationship: estvRelationship[scenario.relationship],
    Confession1: estvConfession[scenario.confession1],
    Confession2: isTwoPersonRelationship(scenario.relationship)
      ? estvConfession[scenario.confession2]
      : 0,
    NumberOfChildren: scenario.children,
    Gender: 1,
    AgeAtPayment: 65,
    Capital: scenario.capital
  });
  const parsed = JSON.parse(data) as {
    response?: { TaxFed: number; TaxCanton: number; TaxCity: number; TaxChurch: number }[];
  };
  const r = parsed.response?.[0];
  if (!r) throw new Error(`Invalid ESTV response: ${data.slice(0, 200)}`);
  return {
    location,
    scenario,
    estv: {
      taxesIncomeBund: r.TaxFed,
      taxesIncomeCanton: r.TaxCanton,
      taxesIncomeCity: r.TaxCity,
      taxesIncomeChurch: r.TaxChurch
    }
  };
};
