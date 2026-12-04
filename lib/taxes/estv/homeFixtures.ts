import { TaxInput, TaxRelationship } from '../typesClient';
import { estvConfession, estvPost, estvRelationship } from './client';
import { EstvDetailedPerson, EstvDetailedResult } from './detailedFixtures';
import { EstvFixtureLocation, isTwoPersonRelationship } from './fixtures';

/**
 * Reference results of the ESTV calculator for owners of their home (data/fixtures/home/<year>.json):
 * gross salaries plus the imputed rental value, debt interest and maintenance costs of the budget
 * (API_calculateTaxBudget, then API_calculateDetailedTaxes with the changed budget).
 *
 * How ESTV treats these budget entries (checked 2026-12-04):
 * - MIETERTRAG "Eigenmietwert und Mieterträge": income of the canton and the federal tax (one
 *   value for both), the cantonal reductions of the imputed rental value are not applied
 * - SCHULDZINSEN: deducted up to the imputed rental value (and the investment income) plus 50'000
 * - IMMOUNTERHALT: the higher of the entered costs and the flat rate of the jurisdiction for a
 *   building "older than 10 years" (VD: "up to 20 years"): our constructionYear = year - 15
 * - MIETAUSGABEN: the rent of the VD and ZG rent deductions. ESTV does not use the imputed rental
 *   value for the VD deduction of art. 39 LI ("la valeur locative ou le loyer net"): the VD cases
 *   pass it as the rent, the other cases pass 0 (an owner pays no rent)
 * - the tax value and the mortgage are no inputs of ESTV: the net wealth is passed as Fortune
 */
export interface EstvHomeScenario {
  relationship: Extract<TaxRelationship, 's' | 'm'>;
  childrenAges: number[];
  gross1: number;
  gross2: number;
  /** Other net wealth (without the home and its mortgage; negative: other debts) */
  fortune: number;
  rentalValue: number;
  interest: number;
  /** Actual maintenance costs (0: the flat rate) */
  maintenance: number;
  taxValue: number;
  mortgage: number;
}

export interface EstvHomeFixtureCase {
  location: EstvFixtureLocation;
  scenario: EstvHomeScenario;
  estv: EstvDetailedResult;
}

export interface EstvHomeFixtureFile {
  year: number;
  source: string;
  generatedAt: string;
  cases: EstvHomeFixtureCase[];
}

/** Municipalities of the set: the main towns of ZH, BE, LU, ZG, VD and GE */
export const estvHomeLocations = [261, 351, 1061, 1711, 5586, 6621];

/** The building age of ESTV's flat maintenance rate (see the module comment) */
export const estvHomeBuildingAge = 15;

export const getEstvHomeScenarios = (): EstvHomeScenario[] => [
  // flat maintenance, a moderate mortgage
  {
    relationship: 's',
    childrenAges: [],
    gross1: 120000,
    gross2: 0,
    fortune: 80000,
    rentalValue: 22000,
    interest: 7500,
    maintenance: 0,
    taxValue: 650000,
    mortgage: 450000
  },
  // family, actual maintenance costs above the flat rate
  {
    relationship: 'm',
    childrenAges: [6, 11],
    gross1: 140000,
    gross2: 50000,
    fortune: 40000,
    rentalValue: 30000,
    interest: 14000,
    maintenance: 15000,
    taxValue: 900000,
    mortgage: 700000
  },
  // debt interest above the limit (imputed rental value + 50'000), costs below the flat rate
  {
    relationship: 'm',
    childrenAges: [],
    gross1: 250000,
    gross2: 0,
    fortune: 500000,
    rentalValue: 36000,
    interest: 95000,
    maintenance: 2000,
    taxValue: 1600000,
    mortgage: 1200000
  },
  // low income, mortgage above the assets (net wealth 0)
  {
    relationship: 's',
    childrenAges: [],
    gross1: 45000,
    gross2: 0,
    fortune: 10000,
    rentalValue: 16000,
    interest: 6000,
    maintenance: 0,
    taxValue: 300000,
    mortgage: 360000
  },
  // the home is the only wealth, other debts above the other assets, the net wealth yield negative
  // (BE art. 66: the fortune taxes at the minimum of 2.4 per mille)
  {
    relationship: 'm',
    childrenAges: [],
    gross1: 200000,
    gross2: 0,
    fortune: -50000,
    rentalValue: 30000,
    interest: 40000,
    maintenance: 0,
    taxValue: 1550000,
    mortgage: 300000
  }
];

/** Net wealth of the scenario (the Fortune of ESTV) */
export const homeNetFortune = (s: EstvHomeScenario) =>
  Math.max(0, s.fortune + s.taxValue - s.mortgage);

export const homeCaseName = (c: { location: EstvFixtureLocation; scenario: EstvHomeScenario }) => {
  const s = c.scenario;
  return (
    `${c.location.BfsName} (${c.location.Canton}) ${s.relationship} children=${s.childrenAges.length}` +
    ` gross=${s.gross1}/${s.gross2} rentalValue=${s.rentalValue} interest=${s.interest}` +
    ` maintenance=${s.maintenance} wealth=${s.fortune}+${s.taxValue}-${s.mortgage}`
  );
};

/** Our input for the case: the pension fund contributions of ESTV are given as input */
export const getTaxInputForHomeFixture = (fixture: EstvHomeFixtureCase, year: number): TaxInput => {
  const s = fixture.scenario;
  const person = (income: number, estvPerson?: EstvDetailedPerson) => ({
    age: 40,
    confession: 'other' as const,
    incomeType: 'gross' as const,
    income,
    pkDeduction: estvPerson?.bvg ?? 0,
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
    childrenAges: s.childrenAges,
    fortune: s.fortune,
    ownHome: {
      rentalValue: s.rentalValue,
      constructionYear: year - estvHomeBuildingAge,
      taxValue: s.taxValue,
      mortgage: s.mortgage
    },
    deductions: {
      debtInterest: s.interest,
      ...(s.maintenance > 0 ? { maintenanceCostsRealEstate: s.maintenance } : {})
    },
    persons: twoPersons
      ? [person(s.gross1, fixture.estv.persons[0]), person(s.gross2, fixture.estv.persons[1])]
      : [person(s.gross1, fixture.estv.persons[0])]
  };
};

interface EstvBudgetItem {
  Main: number;
  Ident: string;
  Value: number;
  Show: boolean;
}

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

export const queryEstvHome = async (
  year: number,
  location: EstvFixtureLocation,
  scenario: EstvHomeScenario
): Promise<EstvHomeFixtureCase> => {
  const twoPersons = isTwoPersonRelationship(scenario.relationship);
  const request = {
    SimKey: null,
    TaxYear: year,
    TaxLocationID: location.TaxLocationID,
    Relationship: estvRelationship[scenario.relationship],
    Confession1: estvConfession.other,
    Confession2: twoPersons ? estvConfession.other : 0,
    Children: scenario.childrenAges.map((Age) => ({ Age })),
    Age1: 40,
    RevenueType1: 1,
    Revenue1: scenario.gross1,
    Fortune: homeNetFortune(scenario),
    Age2: twoPersons ? 40 : 0,
    RevenueType2: twoPersons ? 1 : 0,
    Revenue2: twoPersons ? scenario.gross2 : 0
  };
  const budgetData = await estvPost('/API_calculateTaxBudget', request);
  const budget = (JSON.parse(budgetData) as { response?: EstvBudgetItem[] }).response;
  if (!Array.isArray(budget)) throw new Error(`Invalid ESTV budget: ${budgetData.slice(0, 200)}`);
  const values: Record<string, number> = {
    MIETERTRAG: scenario.rentalValue,
    SCHULDZINSEN: scenario.interest,
    IMMOUNTERHALT: scenario.maintenance,
    MIETAUSGABEN: location.Canton === 'VD' ? scenario.rentalValue : 0
  };
  for (const item of budget) {
    if (item.Ident in values) item.Value = values[item.Ident];
  }
  const data = await estvPost('/API_calculateDetailedTaxes', { ...request, Budget: budget });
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
