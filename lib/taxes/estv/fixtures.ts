import { TaxConfession, TaxInput, TaxRelationship, TaxResult } from '../typesClient';

/**
 * ESTV reference results (API_calculateSimpleTaxes of the official calculator,
 * swisstaxcalculator.estv.admin.ch) used as E2E fixtures. All amounts are taxable amounts,
 * canton taxable income = federal taxable income.
 */
export interface EstvFixtureScenario {
  relationship: TaxRelationship;
  children: number;
  income: number;
  fortune: number;
  confession1: TaxConfession;
  confession2: TaxConfession;
}

export interface EstvFixtureLocation {
  TaxLocationID: number;
  BfsID: number;
  CantonID: number;
  Canton: string;
  BfsName: string;
}

/** Tax amounts per component, named like the fields of our TaxResult */
export interface EstvFixtureTaxes {
  taxesIncomeBund: number;
  taxesIncomeCanton: number;
  taxesIncomeCity: number;
  taxesIncomeChurch: number;
  taxesFortuneCanton: number;
  taxesFortuneCity: number;
  taxesFortuneChurch: number;
  taxesPersonnel: number;
  taxesTotal: number;
  /** Tax credit as a positive amount (ESTV: negative TaxCredit) */
  taxesCredit?: number;
}

export interface EstvFixtureCase {
  /** Tax year of the case, if different from the year of the fixture file */
  year?: number;
  location: EstvFixtureLocation;
  scenario: EstvFixtureScenario;
  estv: EstvFixtureTaxes & { taxCredit: number };
}

export interface EstvFixtureFile {
  year: number;
  source: string;
  generatedAt: string;
  cases: EstvFixtureCase[];
}

export const estvFixtureComponents: (keyof EstvFixtureTaxes)[] = [
  'taxesIncomeBund',
  'taxesIncomeCanton',
  'taxesIncomeCity',
  'taxesIncomeChurch',
  'taxesFortuneCanton',
  'taxesFortuneCity',
  'taxesFortuneChurch',
  'taxesPersonnel',
  'taxesTotal',
  'taxesCredit'
];

const incomeFortuneLevels: [number, number][] = [
  [0, 0],
  [25000, 30000],
  [80000, 200000],
  [120000, 500000],
  [250000, 1500000],
  [1200000, 12000000]
];

/** The scenarios queried for every fixture location */
export const getEstvFixtureScenarios = (): EstvFixtureScenario[] => {
  const scenarios: EstvFixtureScenario[] = [];
  for (const relationship of ['s', 'm', 'c', 'rp'] as TaxRelationship[]) {
    for (const [income, fortune] of incomeFortuneLevels) {
      for (const children of relationship === 'rp' ? [0] : [0, 2]) {
        const confessions: [TaxConfession, TaxConfession][] =
          relationship === 'm'
            ? [
                ['other', 'other'],
                ['roman', 'protestant'],
                ['christ', 'other']
              ]
            : [
                ['other', 'other'],
                ['roman', 'other']
              ];
        for (const [confession1, confession2] of confessions) {
          scenarios.push({ relationship, children, income, fortune, confession1, confession2 });
        }
      }
    }
  }
  return scenarios;
};

/** Additional reference cases, e.g. cases reported by users */
export const estvFixtureExtraCases: { BfsName: string; scenario: EstvFixtureScenario }[] = [
  ...['Bern', 'Luzern'].flatMap((BfsName) => [
    {
      BfsName,
      scenario: {
        relationship: 'm' as const,
        children: 0,
        income: 120000,
        fortune: 500000,
        confession1: 'other' as const,
        confession2: 'other' as const
      }
    },
    {
      BfsName,
      scenario: {
        relationship: 's' as const,
        children: 0,
        income: 80000,
        fortune: 200000,
        confession1: 'other' as const,
        confession2: 'other' as const
      }
    }
  ])
];

export const isTwoPersonRelationship = (relationship: TaxRelationship) =>
  relationship === 'm' || relationship === 'rp';

/** Builds our tax input for a fixture case (taxable income, second person with income 0) */
export const getTaxInputForFixture = (fixture: EstvFixtureCase, year: number): TaxInput => {
  const { scenario, location } = fixture;
  return {
    calculationType: 'incomeAndWealth',
    relationship: scenario.relationship,
    locationId: location.BfsID,
    cantonId: location.CantonID,
    year,
    children: scenario.children,
    fortune: scenario.fortune,
    persons: [
      { age: 40, confession: scenario.confession1, incomeType: 'taxable', income: scenario.income },
      ...(isTwoPersonRelationship(scenario.relationship)
        ? [
            {
              age: 40,
              confession: scenario.confession2,
              incomeType: 'taxable' as const,
              income: 0
            }
          ]
        : [])
    ]
  };
};

export const getTaxesFromResult = (result: TaxResult): EstvFixtureTaxes => ({
  taxesIncomeBund: result.taxesIncomeBund,
  taxesIncomeCanton: result.taxesIncomeCanton,
  taxesIncomeCity: result.taxesIncomeCity,
  taxesIncomeChurch: result.taxesIncomeChurch,
  taxesFortuneCanton: result.taxesFortuneCanton,
  taxesFortuneCity: result.taxesFortuneCity,
  taxesFortuneChurch: result.taxesFortuneChurch,
  taxesPersonnel: result.taxesPersonnel,
  taxesTotal: result.taxesTotal,
  taxesCredit: result.taxesCredit
});

export const fixtureCaseName = (fixture: EstvFixtureCase) => {
  const s = fixture.scenario;
  return (
    `${fixture.location.BfsName} (${fixture.location.Canton}) ${s.relationship}` +
    ` children=${s.children} income=${s.income} fortune=${s.fortune}` +
    ` confession=${s.confession1}${isTwoPersonRelationship(s.relationship) ? `/${s.confession2}` : ''}`
  );
};
