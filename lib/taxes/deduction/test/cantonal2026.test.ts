import { readFileSync } from 'fs';
import { describe, expect, test } from 'vitest';
import { calculateTaxes } from '../..';
import {
  EstvDetailedFixtureCase,
  EstvDetailedFixtureFile,
  getTaxInputForDetailedFixture
} from '../../estv/detailedFixtures';
import { TaxInput, TaxResult } from '../../typesClient';

/**
 * Cantonal deductions 2026: reference values of the ESTV gross income set
 * (data/fixtures/detailed/2026.json), the law applied against ESTV and examples of the law
 * (rules: lib/taxes/deduction/cantons/<canton>.ts)
 */
const fixtures: EstvDetailedFixtureFile = JSON.parse(
  readFileSync('data/fixtures/detailed/2026.json').toString()
);

const findCase = (canton: string, scenario: string): EstvDetailedFixtureCase => {
  const found = fixtures.cases.find((c) => {
    const s = c.scenario;
    return (
      c.location.Canton === canton &&
      `${s.relationship} [${s.childrenAges.join(',')}] ${s.gross1}/${s.gross2}` === scenario
    );
  });
  if (!found) throw new Error(`No ESTV case ${canton} ${scenario}`);
  return found;
};

/** Cantonal amount of our deduction (all targets) */
const ours = (result: TaxResult, id: string) =>
  result.details.deductionsIncome
    .filter((d) => d.id === id)
    .reduce((acc, d) => acc + d.amountCanton, 0);

const oursFortune = (result: TaxResult, id: string) =>
  result.details.deductionsFortune
    .filter((d) => d.id === id)
    .reduce((acc, d) => acc + d.amountCanton, 0);

/** Cantonal amount of the ESTV entries */
const estv = (c: EstvDetailedFixtureCase, ...entryIds: string[]) =>
  c.estv.entries.filter((e) => entryIds.includes(e[0])).reduce((acc, e) => acc - e[3], 0);

const calculateCase = (c: EstvDetailedFixtureCase) =>
  calculateTaxes(getTaxInputForDetailedFixture(c, 2026));

const locations: Record<string, [number, number]> = {
  AG: [4001, 1],
  FR: [2008, 7],
  SG: [3201, 16],
  UR: [1201, 22],
  VD: [5401, 23],
  VS: [6002, 24],
  ZG: [1701, 25],
  ZH: [1, 26]
};

/** Single person with a net income (insurance premiums 0 unless given) */
const netInput = (canton: string, net: number, o: Partial<TaxInput> = {}): TaxInput => ({
  calculationType: 'incomeAndWealth',
  relationship: 's',
  locationId: locations[canton][0],
  cantonId: locations[canton][1],
  year: 2026,
  children: 0,
  fortune: 0,
  persons: [
    {
      age: 40,
      confession: 'other',
      incomeType: 'net',
      income: net,
      deductions: { insurancePremiums: 0 }
    }
  ],
  ...o
});

describe('ESTV reference values 2026', () => {
  test.each([
    // insurance premiums: total maximum, without contributions to the 2nd pillar / 3a
    ['ZH', 's [] 20000/0', 'KKSpar_EK', ['TXT_49'], 4350],
    ['SO', 's [] 20000/0', 'KKSpar_EK', ['TXT_49'], 3900],
    ['JU', 'm [6] 45000/0', 'KKSpar_EK', ['TXT_49'], 8610],
    ['FR', 'm [19,22] 100000/60000', 'KKSpar_EK', ['TXT_466'], 18040],
    ['GE', 'm [2,8,15,17] 120000/0', 'KKSpar_EK', ['TXT_500'], 13920],
    ['VD', 'm [19,22] 100000/60000', 'KKSpar_EK', ['TXT_459'], 12500],
    ['GR', 'm [2,8,15,17] 120000/0', 'KKSpar_EK', ['TXT_49'], 13200],
    // child deductions by age, by rank, income dependent
    ['AG', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_53'], 39200],
    ['AI', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_53'], 28000],
    ['GR', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_454', 'TXT_468'], 51000],
    ['NE', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_53'], 29300],
    ['VS', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_454', 'TXT_455', 'TXT_456'], 37670],
    ['VS', 'm [2,8,15,17] 120000/0', 'SozZusKinderabzugAbAnzahl3_EK', ['TXT_453'], 2480],
    ['ZG', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_53'], 74800],
    ['ZG', 'm [2,8,15,17] 120000/0', 'EigenBetr_EK', ['TXT_58'], 24400],
    ['SZ', 'm [19,22] 100000/60000', 'SozKind_EK', ['TXT_457'], 24000],
    ['JU', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_53'], 25600],
    ['FR', 'm [2,8,15,17] 120000/0', 'SozKind_EK', ['TXT_53'], 36400],
    ['SH', 's [3] 50000/0', 'SozKleinkind_EK', ['TXT_454'], 3000],
    // personal deductions
    ['BS', 's [3] 50000/0', 'SozAlleinerzieher_EK', ['TXT_61'], 32600],
    ['BS', 'c [5] 60000/0', 'SozLedig_EK', ['TXT_464'], 19500],
    ['BE', 's [10] 70000/0', 'SozAlleinEigenemHaushalt_EK', ['TXT_69'], 2400],
    ['BE', 's [10] 70000/0', 'SozKindAlleinerzieher_EK', ['TXT_68'], 1300],
    ['BE', 'm [8,12] 90000/40000', 'SozVerheiratet_EK', ['TXT_57'], 10600],
    ['OW', 'm [6] 45000/0', 'SozVerheiratet_EK', ['TXT_57'], 7002],
    ['OW', 's [] 30000/0', 'SozZusAbzug_EK', ['TXT_67'], 10000],
    ['ZG', 'c [5] 60000/0', 'SozAlleinerzieher_EK', ['TXT_61'], 24000],
    ['UR', 'c [5] 60000/0', 'SozLedig_EK', ['TXT_60'], 15300],
    ['SZ', 'c [5] 60000/0', 'SozAlleinerzieher_EK', ['TXT_61'], 7800],
    // low income and relief deductions
    ['BE', 'm [6] 45000/0', 'SozBeschEK_EK', ['TXT_461'], 100],
    ['LU', 's [] 30000/0', 'SozBeschEK_EK', ['TXT_461'], 3812],
    ['OW', 'c [5] 60000/0', 'SozBeschEK_EK', ['TXT_461'], 5015],
    ['AG', 's [] 20000/0', 'SozBeschEK_EK', ['TXT_67'], 12000],
    ['VS', 's [] 20000/0', 'SozBeschEK_EK', ['TXT_461'], 21250],
    ['SH', 's [] 30000/0', 'SozBeschEK_EK', ['TXT_461'], 2475],
    ['SZ', 'm [2,8,15,17] 120000/0', 'SozEntlastung_EK', ['TXT_497'], 14909],
    ['VD', 'm [2,8,15,17] 120000/0', 'SozFamAbzug_EK', ['TXT_462'], 5300],
    ['VD', 'm [2,8,15,17] 120000/0', 'AbzMiete_EK', ['TXT_59'], 6800],
    // second earner deduction above a threshold
    ['UR', 'm [8,12] 90000/40000', 'ZweitVerdiener_EK', ['TXT_34'], 3700]
  ])('%s %s: %s', async (canton, scenario, id, entryIds, amount) => {
    const c = findCase(canton, scenario);
    const result = await calculateCase(c);
    expect(estv(c, ...entryIds)).toBe(amount);
    expect(ours(result, id)).toBe(amount);
  });

  test.each([
    ['NW', 'm [19,22] 100000/60000'], // minors only: no child deduction for adult children
    ['GR', 'm [19,22] 100000/60000'], // all children with a child deduction
    ['FR', 's [] 30000/0'], // degressive fortune deduction (art. 61 LICD)
    ['BL', 'c [5] 60000/0'], // single parent amount also for cohabiting persons
    ['BS', 'c [5] 60000/0'] // single parent amount not for cohabiting persons
  ])('%s %s: taxable fortune', async (canton, scenario) => {
    const c = findCase(canton, scenario);
    const result = await calculateCase(c);
    expect(result.details.taxableFortuneCanton).toBe(c.estv.taxableFortuneCanton);
  });
});

describe('law applied against ESTV', () => {
  test('[AR-StG-35] [AR-StG-38] [AR-StG-51] all 4 children, child deduction from 15', async () => {
    const c = findCase('AR', 'm [2,8,15,17] 120000/0');
    const result = await calculateCase(c);
    expect(ours(result, 'KKSpar_EK')).toBe(9400); // ESTV 8'400 (3 children)
    expect(ours(result, 'SozKind_EK')).toBe(5300 + 7400 + 11600 + 11600); // ESTV: 15 → 7'400
    expect(estv(c, 'TXT_53')).toBe(31700);
    expect(oursFortune(result, 'SozKind_VM')).toBe(100000); // ESTV 75'000
  });

  test('[SG-StG-48] school age from 5 (StB 48 Nr. 1)', async () => {
    const c = findCase('SG', 'c [5] 60000/0');
    expect(ours(await calculateCase(c), 'SozKind_EK')).toBe(10800);
    expect(estv(c, 'TXT_454')).toBe(7600);
    const four = await calculateTaxes(netInput('SG', 50000, { children: 1, childrenAges: [4] }));
    expect(ours(four, 'SozKind_EK')).toBe(7600);
  });

  test('[TG-StG-36] higher child deduction from 16 only in education', async () => {
    const c = findCase('TG', 'm [2,8,15,17] 120000/0');
    // default: the minor of 17 is not in education (base amount, as ESTV)
    expect(ours(await calculateCase(c), 'SozKind_EK')).toBe(4 * 7400);
    expect(estv(c, 'TXT_53')).toBe(4 * 7400);
    // in education: 8'500 after the 16th birthday (ESTV: from 18; not measured)
    const input = getTaxInputForDetailedFixture(c, 2026);
    input.childrenInEducation = [false, false, false, true];
    expect(ours(await calculateTaxes(input), 'SozKind_EK')).toBe(3 * 7400 + 8500);
  });

  test('[SH-StG-37-1d] low income deduction of single persons for single parents', async () => {
    const parent = findCase('SH', 's [3] 50000/0');
    expect(ours(await calculateCase(parent), 'SozBeschEK_EK')).toBe(0);
    expect(estv(parent, 'TXT_461')).toBe(4500);
    const cohabiting = findCase('SH', 'c [5] 60000/0');
    expect(ours(await calculateCase(cohabiting), 'SozBeschEK_EK')).toBe(0);
    expect(estv(cohabiting, 'TXT_461')).toBe(2850);
  });

  test('[FR-LICD-36-2] low income deduction after the child deductions', async () => {
    const c = findCase('FR', 'c [5] 60000/0');
    expect(ours(await calculateCase(c), 'SozBeschEK_EK')).toBe(2300);
    expect(estv(c, 'TXT_461')).toBe(500);
  });

  test('[NE-LCdir-38] single parents under al. 1, income after the insurance premiums', async () => {
    const c = findCase('NE', 's [3] 50000/0');
    expect(ours(await calculateCase(c), 'SozBeschEK_EK')).toBe(3800);
    expect(estv(c, 'TXT_461')).toBe(300);
  });

  test('[VD-LI-42] no single parent amount for cohabiting persons, art. 42a child amount', async () => {
    const c = findCase('VD', 'c [5] 60000/0');
    const result = await calculateCase(c);
    // art. 42a: 1'000 per child also for a cohabiting parent (code 725, example 3), as ESTV
    expect(ours(result, 'SozFamAbzug_EK')).toBe(1000);
    expect(estv(c, 'TXT_462')).toBe(1000);
    // art. 42: no + 3'200 (art. 43 al. 2 let. c), income after the rent deduction
    expect(ours(result, 'SozBeschEK_EK')).toBe(9600);
    expect(estv(c, 'TXT_461')).toBe(12300);
  });

  test('[JU-LI-34] no deduction for single persons without children', async () => {
    const c = findCase('JU', 's [] 80000/0');
    expect(ours(await calculateCase(c), 'SozLedig_EK')).toBe(0);
    expect(estv(c, 'TXT_60')).toBe(1800);
  });

  test.each([
    ['SO', 60000, 'TXT_104', 100000],
    ['GL', 77400, 'TXT_104', 154700]
  ])(
    '%s: fortune deduction of single parents not for cohabiting persons',
    async (canton, amount, entry, estvAmount) => {
      const c = findCase(canton, 'c [5] 60000/0');
      expect(oursFortune(await calculateCase(c), 'SozLedig_VM')).toBe(amount);
      expect(estv(c, entry)).toBe(estvAmount);
    }
  );
});

describe('inputs', () => {
  test('without childrenAges, children are minors of school age (10)', async () => {
    const result = await calculateTaxes(netInput('AG', 80000, { children: 2 }));
    expect(ours(result, 'SozKind_EK')).toBe(2 * 9300);
    const adult = await calculateTaxes(netInput('AG', 80000, { children: 2, childrenUnder18: 1 }));
    expect(ours(adult, 'SozKind_EK')).toBe(9300 + 12400);
  });

  test('the own childcare deduction is replaced by the childcare costs', async () => {
    const own = await calculateTaxes(netInput('ZG', 80000, { children: 1, childrenAges: [3] }));
    expect(ours(own, 'EigenBetr_EK')).toBe(12200);
    const thirdParty = await calculateTaxes(
      netInput('ZG', 80000, {
        children: 1,
        childrenAges: [3],
        deductions: { childcareCosts: 30000 }
      })
    );
    expect(ours(thirdParty, 'EigenBetr_EK')).toBe(0);
    expect(ours(thirdParty, 'FremdBetr_EK')).toBe(25400);
  });

  test('entered premiums are deducted up to the maximum', async () => {
    const input = netInput('ZH', 80000);
    input.persons[0].deductions = { insurancePremiums: 2000 };
    expect(ours(await calculateTaxes(input), 'KKSpar_EK')).toBe(2000);
    input.persons[0].deductions = { insurancePremiums: 6000 };
    expect(ours(await calculateTaxes(input), 'KKSpar_EK')).toBe(2900);
    // without pension fund (and pillar 3a): + 50 % ([ZH-StG-31])
    input.persons[0].pensionFund = false;
    expect(ours(await calculateTaxes(input), 'KKSpar_EK')).toBe(4350);
  });

  test('[ZG-StG-33-5] entered rent: 30 %, max. 10 800', async () => {
    const rent = (rentExpenses: number) =>
      calculateTaxes(netInput('ZG', 80000, { deductions: { rentExpenses } }));
    expect(ours(await rent(20000), 'AbzMiete_EK')).toBe(6000);
    expect(ours(await rent(50000), 'AbzMiete_EK')).toBe(10800);
  });

  test('[VD-LI-39] entered rent above 20 % of the net income', async () => {
    // net income 60'000 less professional expenses 2'000: 20 % = 11'600
    // single person: rent counted up to 11'100, below 20 % of the net income
    const result = await calculateTaxes(
      netInput('VD', 60000, { deductions: { rentExpenses: 15000 } })
    );
    expect(ours(result, 'AbzMiete_EK')).toBe(0);
    const family = await calculateTaxes(
      netInput('VD', 60000, {
        children: 1,
        childrenAges: [5],
        deductions: { rentExpenses: 20000, insurancePremiumsKids: 0 }
      })
    );
    // single parent: rent up to 13'700 + 3'700, excess over 11'600
    expect(ours(family, 'AbzMiete_EK')).toBe(5800);
  });
});

describe('examples of the law', () => {
  test('[FR-LICD-36-1] child deduction reduced by 100 per started 1 000 above 62 700', async () => {
    // net 74'000 - professional expenses 2'220 = 71'780 (flat insurance 4'810 + 1'140 offset by
    // premium subsidies of 5'950): 10 started steps
    const result = await calculateTaxes(
      netInput('FR', 74000, {
        children: 1,
        childrenAges: [8],
        deductions: { premiumSubsidies: 5950 }
      })
    );
    expect(ours(result, 'KKSpar_EK')).toBe(0);
    expect(ours(result, 'SozKind_EK')).toBe(7600);
    const high = await calculateTaxes(netInput('FR', 200000, { children: 1, childrenAges: [8] }));
    expect(ours(high, 'SozKind_EK')).toBe(7100); // minimum
  });

  test('[VS-LF-32-3] deduction of single persons, reduced per started 1 580', async () => {
    // net 27'000 - 2'000 = 25'000: 3 started steps above 21'250
    expect(ours(await calculateTaxes(netInput('VS', 27000)), 'SozBeschEK_EK')).toBe(14875);
    expect(ours(await calculateTaxes(netInput('VS', 38000)), 'SozBeschEK_EK')).toBe(0);
  });

  test('[AG-StG-42-1bis] additional social deduction by income steps', async () => {
    // net 22'800 - 2'000 - flat insurance 3'800 = 17'000: between 15'000 and 19'999
    expect(ours(await calculateTaxes(netInput('AG', 22800)), 'SozBeschEK_EK')).toBe(7500);
    expect(ours(await calculateTaxes(netInput('AG', 41000)), 'SozBeschEK_EK')).toBe(0);
  });

  test('[UR-StG-38-2] second earner: the part of the lower income above 15 300', async () => {
    const input = netInput('UR', 80000, { relationship: 'm' });
    input.persons.push({ ...input.persons[0], income: 19000 });
    // 19'000 - 2'000 professional expenses - 15'300 = 1'700
    expect(ours(await calculateTaxes(input), 'ZweitVerdiener_EK')).toBe(1700);
  });

  test('[SG-StV-21] professional expenses 700 + 10 %, max. 2 400', async () => {
    expect(ours(await calculateTaxes(netInput('SG', 15000)), 'HauptErw_EK')).toBe(2200);
  });
});
