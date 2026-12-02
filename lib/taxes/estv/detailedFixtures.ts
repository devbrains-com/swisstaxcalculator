import { TaxInput, TaxRelationship } from '../typesClient';
import { estvConfession, estvPost, estvRelationship } from './client';
import { EstvFixtureLocation, isTwoPersonRelationship } from './fixtures';

/**
 * Reference results of the ESTV calculator for gross incomes (API_calculateDetailedTaxes):
 * social security contributions, deductions and taxable amounts calculated by ESTV
 * (data/fixtures/detailed/<year>.json).
 */
export interface EstvDetailedScenario {
  relationship: TaxRelationship;
  childrenAges: number[];
  gross1: number;
  gross2: number;
  fortune: number;
  confession1: keyof typeof estvConfession;
  confession2: keyof typeof estvConfession;
}

export interface EstvDetailedPerson {
  gross: number;
  ahv: number;
  alv: number;
  nbu: number;
  bvg: number;
  net: number;
}

export interface EstvDetailedResult {
  taxableIncomeCanton: number;
  taxableIncomeBund: number;
  taxableFortuneCanton: number;
  taxesIncomeBund: number;
  taxesIncomeCanton: number;
  taxesIncomeCity: number;
  taxesIncomeChurch: number;
  taxesFortuneCanton: number;
  taxesFortuneCity: number;
  taxesFortuneChurch: number;
  taxesPersonnel: number;
  persons: EstvDetailedPerson[];
  /** Deductions and amounts of ESTV: [entry id, name, federal, cantonal] */
  entries: [string, string, number, number][];
}

export interface EstvDetailedFixtureCase {
  location: EstvFixtureLocation;
  scenario: EstvDetailedScenario;
  estv: EstvDetailedResult;
}

export interface EstvDetailedFixtureFile {
  year: number;
  source: string;
  generatedAt: string;
  cases: EstvDetailedFixtureCase[];
}

/** Scenarios per location: employed persons with gross salaries */
export const getEstvDetailedScenarios = (): EstvDetailedScenario[] => {
  const scenario = (
    relationship: TaxRelationship,
    gross1: number,
    gross2 = 0,
    childrenAges: number[] = [],
    confession: keyof typeof estvConfession = 'other'
  ): EstvDetailedScenario => ({
    relationship,
    childrenAges,
    gross1,
    gross2,
    fortune: 300000,
    confession1: confession,
    confession2: isTwoPersonRelationship(relationship) ? confession : 'other'
  });
  return [
    scenario('s', 30000),
    scenario('s', 80000, 0, [], 'roman'),
    scenario('s', 200000),
    scenario('s', 70000, 0, [10]),
    scenario('m', 90000, 40000, [8, 12]),
    scenario('m', 250000, 0, [], 'protestant'),
    scenario('c', 60000, 0, [5]),
    // age dependent child deductions, children in education, low incomes
    scenario('s', 50000, 0, [3]),
    scenario('m', 120000, 0, [2, 8, 15, 17]),
    scenario('m', 100000, 60000, [19, 22], 'roman'),
    scenario('s', 20000),
    scenario('m', 45000, 0, [6]),
    scenario('rp', 90000, 40000),
    scenario('c', 60000, 0, [12], 'roman')
  ];
};

export const detailedCaseName = (c: {
  location: EstvFixtureLocation;
  scenario: EstvDetailedScenario;
}) => {
  const s = c.scenario;
  return (
    `${c.location.BfsName} (${c.location.Canton}) ${s.relationship} children=${s.childrenAges.length}` +
    ` gross=${s.gross1}/${s.gross2} fortune=${s.fortune} confession=${s.confession1}/${s.confession2}`
  );
};

/**
 * Our input for the case; the pension fund contributions (BVG) of ESTV are given as input (a person
 * without contributions is not a member of a pension fund), the ages of the children as well
 */
export const getTaxInputForDetailedFixture = (
  fixture: EstvDetailedFixtureCase,
  year: number
): TaxInput => {
  const s = fixture.scenario;
  const person = (
    confession: keyof typeof estvConfession,
    income: number,
    estvPerson?: EstvDetailedPerson
  ) => ({
    age: 40,
    confession,
    incomeType: 'gross' as const,
    income,
    pkDeduction: estvPerson?.bvg ?? 0,
    // without pension fund contributions (salary below the BVG threshold) the higher insurance
    // deductions "without contributions to the 2nd pillar / 3a" apply
    pensionFund: (estvPerson?.bvg ?? 0) > 0
  });
  const twoPersons = isTwoPersonRelationship(s.relationship);
  return {
    calculationType: 'incomeAndWealth',
    relationship: s.relationship,
    locationId: fixture.location.BfsID,
    cantonId: fixture.location.CantonID,
    year,
    children: s.childrenAges.length,
    childrenUnder18: s.childrenAges.filter((age) => age < 18).length,
    childrenAges: s.childrenAges,
    fortune: s.fortune,
    persons: twoPersons
      ? [
          person(s.confession1, s.gross1, fixture.estv.persons[0]),
          person(s.confession2, s.gross2, fixture.estv.persons[1])
        ]
      : [person(s.confession1, s.gross1, fixture.estv.persons[0])]
  };
};

interface EstvDetailedResponse {
  IncomeTaxFed: number;
  IncomeTaxCanton: number;
  IncomeTaxCity: number;
  IncomeTaxChurch: number;
  FortuneTaxCanton: number;
  FortuneTaxCity: number;
  FortuneTaxChurch: number;
  PersonalTax: number;
  TaxableIncomeFed: number;
  TaxableIncomeCanton: number;
  TaxableFortuneCanton: number;
  IncomeP1: Record<string, number>;
  IncomeP2: Record<string, number>;
  InfoBoth: { Entry: { ID: string; DE: string }; Fed: number; Canton: number }[];
}

const toPerson = (p: Record<string, number>): EstvDetailedPerson => ({
  gross: p.GrossIncome,
  ahv: p.AIOContribution,
  alv: p.ALVContribution,
  nbu: p.NBUContribution,
  bvg: p.BVGContribution,
  net: p.NetIncome
});

export const queryEstvDetailed = async (
  year: number,
  location: EstvFixtureLocation,
  scenario: EstvDetailedScenario
): Promise<EstvDetailedFixtureCase> => {
  const twoPersons = isTwoPersonRelationship(scenario.relationship);
  const data = await estvPost('/API_calculateDetailedTaxes', {
    SimKey: null,
    TaxYear: year,
    TaxLocationID: location.TaxLocationID,
    Relationship: estvRelationship[scenario.relationship],
    Confession1: estvConfession[scenario.confession1],
    Confession2: twoPersons ? estvConfession[scenario.confession2] : 0,
    Children: scenario.childrenAges.map((Age) => ({ Age })),
    Age1: 40,
    RevenueType1: 1,
    Revenue1: scenario.gross1,
    Fortune: scenario.fortune,
    Age2: twoPersons ? 40 : 0,
    RevenueType2: twoPersons ? 1 : 0,
    Revenue2: twoPersons ? scenario.gross2 : 0,
    Budget: []
  });
  const r = (JSON.parse(data) as { response?: EstvDetailedResponse }).response;
  if (!r) throw new Error(`Invalid ESTV response: ${data.slice(0, 200)}`);
  return {
    location,
    scenario,
    estv: {
      taxableIncomeCanton: r.TaxableIncomeCanton,
      taxableIncomeBund: r.TaxableIncomeFed,
      taxableFortuneCanton: r.TaxableFortuneCanton,
      taxesIncomeBund: r.IncomeTaxFed,
      taxesIncomeCanton: r.IncomeTaxCanton,
      taxesIncomeCity: r.IncomeTaxCity,
      taxesIncomeChurch: r.IncomeTaxChurch,
      taxesFortuneCanton: r.FortuneTaxCanton,
      taxesFortuneCity: r.FortuneTaxCity,
      taxesFortuneChurch: r.FortuneTaxChurch,
      taxesPersonnel: r.PersonalTax,
      persons: twoPersons ? [toPerson(r.IncomeP1), toPerson(r.IncomeP2)] : [toPerson(r.IncomeP1)],
      entries: r.InfoBoth.map((e) => [e.Entry.ID, e.Entry.DE, e.Fed, e.Canton])
    }
  };
};
