import { describe, expect, test } from 'vitest';
import { calculateTaxes } from '../..';
import { TaxInput, TaxResult } from '../../typesClient';
import { agLowIncomeRule } from '../cantons/ag';
import { frFortuneRule } from '../cantons/fr';
import { vsPensionerRule } from '../cantons/vs';
import { DeductionContext, DeductionRule } from '../rules';

/**
 * Deductions corrected by the law audit 2026 (docs/research/law-audit-2026.md, sections
 * "Gross-income and wealth deductions" and "Tax-year validity"): official examples and the statutory
 * rules, independent of the ESTV calculator (rules: lib/taxes/deduction/)
 */
const locations: Record<string, [number, number]> = {
  AG: [4001, 1],
  AR: [3001, 3],
  BE: [301, 4],
  BS: [2701, 6],
  FR: [2008, 7],
  GE: [6601, 8],
  GR: [3506, 10],
  LU: [1001, 12],
  NE: [6404, 13],
  SG: [3201, 16],
  SZ: [1301, 19],
  TG: [4401, 20],
  UR: [1201, 22],
  VD: [5401, 23],
  VS: [6002, 24],
  ZG: [1701, 25],
  ZH: [1, 26]
};

/** Single person with a net income, no insurance premiums (unless given), tax year 2026 */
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
  ...o,
  deductions: { insurancePremiumsKids: 0, ...o.deductions }
});

const married = (canton: string, net: number, o: Partial<TaxInput> = {}): TaxInput => {
  const input = netInput(canton, net, { relationship: 'm', ...o });
  input.persons.push({ ...input.persons[0], income: 0 });
  return input;
};

const withChildren = (ages: number[], o: Partial<TaxInput> = {}): Partial<TaxInput> => ({
  children: ages.length,
  childrenAges: ages,
  ...o
});

/** Cantonal amount of a deduction (all targets) */
const canton = (result: TaxResult, id: string) =>
  result.details.deductionsIncome
    .filter((d) => d.id === id)
    .reduce((acc, d) => acc + d.amountCanton, 0);

const bund = (result: TaxResult, id: string) =>
  result.details.deductionsIncome
    .filter((d) => d.id === id)
    .reduce((acc, d) => acc + d.amountBund, 0);

const perChild = (result: TaxResult, id: string) =>
  result.details.deductionsIncome
    .filter((d) => d.id === id && d.amountCanton > 0)
    .sort((a, b) => a.target.localeCompare(b.target))
    .map((d) => [d.target, d.amountCanton]);

const fortune = (result: TaxResult, id: string) =>
  result.details.deductionsFortune
    .filter((d) => d.id === id)
    .reduce((acc, d) => acc + d.amountCanton, 0);

const calc = (input: TaxInput) => calculateTaxes(input);

describe('VS', () => {
  test('[VS-LF-59] cohabiting parents share the 90 000 (al. 1 let. abis, from 2025)', async () => {
    // audit: fortune 300 000, individual base 255 000 (ESTV 210 000)
    const input = netInput('VS', 60000, {
      relationship: 'c',
      ...withChildren([5]),
      fortune: 300000
    });
    const result = await calc(input);
    expect(fortune(result, 'SozLedig_VM')).toBe(45000);
    expect(result.details.taxableFortuneCanton).toBe(255000);
    // single parent living alone: the whole amount
    expect(fortune(await calc({ ...input, relationship: 's' }), 'SozLedig_VM')).toBe(90000);
    // before 2025: the former amount (60 000) without sharing
    expect(fortune(await calc({ ...input, year: 2024 }), 'SozLedig_VM')).toBe(60000);
  });

  test('[VS-LF-31] child bands under 6 / 6-15 / from 16 (SCC guide, age at year end)', async () => {
    const result = await calc(netInput('VS', 80000, withChildren([5, 6, 15, 16, 17])));
    expect(perChild(result, 'SozKind_EK')).toEqual([
      ['K1', 7860],
      ['K2', 8940],
      ['K3', 8940],
      ['K4', 11930],
      ['K5', 11930]
    ]);
  });

  test.each([
    // year, net income, expected: base - decrement per started tranche above the base
    [2022, 27000, 20000 - 2000 * 4], // 25 000: 5 000 / 1 500 -> 4 tranches
    [2023, 27000, 20750 - 2075 * 3], // 25 000: 4 250 / 1 550 -> 3
    [2024, 27000, 21100 - 2110 * 3], // 25 000: 3 900 / 1 570 -> 3
    [2025, 27000, 21250 - 2125 * 3], // 25 000: 3 750 / 1 580 -> 3
    [2022, 35600, 0], // 33 600 above the final threshold 33 500
    [2024, 37000, 21100 - 2110 * 9] // 35 000 below 35 230: 13 900 / 1 570 -> 9
  ])('[VS-LF-32-3] low income schedule %i, net %i', async (year, net, expected) => {
    // professional expenses: minimum 2 000
    expect(canton(await calc(netInput('VS', net, { year })), 'SozBeschEK_EK')).toBe(
      Math.max(0, expected)
    );
  });

  const pensioner = (year: number, net: number, age: number, fortune = 0) =>
    netInput('VS', net, { year, fortune, persons: [{ ...netInput('VS', net).persons[0], age }] });

  test.each([
    // year, net income, age, fortune, expected (net income less 2 000 professional expenses)
    [2026, 34000, 70, 0, 3000], // 32 000 - low income 6 375 = 25 625 <= 30 000
    [2026, 42000, 70, 0, 2000], // 40 000 (no low income deduction above 35 470)
    [2026, 52000, 70, 0, 1000],
    [2026, 52100, 70, 0, 0], // 50 100 above 50 000
    [2026, 42000, 70, 120000, 2000], // taxable fortune 75 000 (after 45 000)
    [2026, 42000, 70, 150000, 0], // taxable fortune 105 000
    [2026, 42000, 64, 0, 0], // below the AHV reference age
    [2025, 42000, 70, 0, 0] // in force since 2026
  ])(
    '[VS-LF-32-3d] AVS pensioners living alone %i, net %i, age %i, fortune %i',
    async (year, net, age, fortune, expected) => {
      const result = await calc(pensioner(year, net, age, fortune));
      expect(canton(result, 'SozRentnerAHV_EK') ?? 0).toBe(expected);
    }
  );

  test('[VS-LF-32-3d] not for spouses', async () => {
    const input = married('VS', 30000);
    input.persons.forEach((p) => (p.age = 70));
    expect(canton(await calc(input), 'SozRentnerAHV_EK') ?? 0).toBe(0);
  });
});

describe('VD', () => {
  test('[VD-LI-42a] cohabiting parent: 1 000 per child (code 725, example 3)', async () => {
    const result = await calc(
      netInput('VD', 90000, { relationship: 'c', ...withChildren([5, 8]) })
    );
    expect(canton(result, 'SozFamAbzug_EK')).toBe(2000);
    // single parent living alone: + 2 800
    const single = await calc(netInput('VD', 90000, withChildren([5, 8])));
    expect(canton(single, 'SozFamAbzug_EK')).toBe(2800 + 2000);
    // no children: none
    expect(canton(await calc(netInput('VD', 90000, { relationship: 'c' })), 'SozFamAbzug_EK')).toBe(
      0
    );
  });

  // net income of art. 42a: net - entered professional expenses 10 000 (rent deduction 0)
  test.each([
    // 2025 worked table: no reduction from 126 300 to 128 399, first CHF 100 at 128 400
    [2025, 128399, 3800],
    [2025, 128400, 3700],
    // above 164 100: per completed 1 000 (none from 164 100 to 165 099)
    [2025, 165099, 3800 - 1800],
    [2025, 165100, 3800 - 1900],
    // 2026: tranches of 2 100 between 126 400 and 164 200
    [2026, 128499, 3800],
    [2026, 128500, 3700],
    // 2022: tranche width 2 000 above 119 300 (single parent 2 700 + 1 000)
    [2022, 121299, 3700],
    [2022, 121300, 3600]
  ])('[VD-LI-42a] %i completed tranches, net income %i', async (year, income, expected) => {
    const input = netInput('VD', income + 10000, { year, ...withChildren([8]) });
    input.persons[0].deductions = { insurancePremiums: 0, otherProfessionalExpenses: 10000 };
    const result = await calc(input);
    expect(canton(result, 'SozFamAbzug_EK')).toBe(expected);
  });

  test('[VD-LI-39] the rent deduction is not rounded to the franc', async () => {
    // net 40 000 - professional expenses 2 000 = 38 000, 20 % = 7 600; rent 10 000.50
    const result = await calc(netInput('VD', 40000, { deductions: { rentExpenses: 10000.5 } }));
    expect(canton(result, 'AbzMiete_EK')).toBe(2400.5);
  });
});

describe('statutory flat insurance amounts (not limited by the premiums)', () => {
  test('[FR-OPAMA-1] flat amounts less premium subsidies (code 4.110)', async () => {
    // single adult: 4 810, also with low or no premiums
    expect(canton(await calc(netInput('FR', 80000)), 'KKSpar_EK')).toBe(4810);
    const low = netInput('FR', 80000);
    low.persons[0].deductions = { insurancePremiums: 1000 };
    expect(canton(await calc(low), 'KKSpar_EK')).toBe(4810);
    // without entered premiums (ESTV assumption 4 560): still the flat amount
    const noEntry = netInput('FR', 80000);
    noEntry.persons[0].deductions = {};
    expect(canton(await calc(noEntry), 'KKSpar_EK')).toBe(4810);
    // spouses 9 620, minors 1 140, young adult in training 4 210
    const family = await calc(married('FR', 120000, withChildren([4, 12, 20])));
    expect(canton(family, 'KKSpar_EK')).toBe(9620 + 2 * 1140 + 4210);
    // an adult child not in education is not a dependant
    const notInEducation = await calc(
      married('FR', 120000, withChildren([20], { childrenInEducation: [false] }))
    );
    expect(canton(notInEducation, 'KKSpar_EK')).toBe(9620);
    // less premium subsidies
    const subsidies = await calc(netInput('FR', 30000, { deductions: { premiumSubsidies: 1500 } }));
    expect(canton(subsidies, 'KKSpar_EK')).toBe(4810 - 1500);
    // the federal deduction is unchanged (actual premiums)
    expect(bund(await calc(low), 'KKSpar_EK')).toBe(1000);
  });

  test.each([
    ['AG', 3800, 7600],
    ['BS', 4200, 8400]
  ])('%s: flat amount also with low premiums', async (c, single, couple) => {
    const low = netInput(c, 80000);
    low.persons[0].deductions = { insurancePremiums: 1000 };
    expect(canton(await calc(low), 'KKSpar_EK')).toBe(single);
    expect(canton(await calc(married(c, 80000)), 'KKSpar_EK')).toBe(couple);
  });
});

describe('GE', () => {
  test('[GE-LIPP-39] 10 536 per child with childcare costs, 13 698 otherwise (2026)', async () => {
    const result = await calc(
      netInput('GE', 90000, { ...withChildren([3, 10]), childrenChildcareCosts: [8000, 0] })
    );
    expect(perChild(result, 'SozKind_EK')).toEqual([
      ['K1', 10536],
      ['K2', 13698]
    ]);
  });

  test('[GE-LIPP-58] only adult children: base 87 872 plus the charge', async () => {
    const adult = await calc(netInput('GE', 90000, { ...withChildren([20]), fortune: 500000 }));
    expect(fortune(adult, 'SozLedig_VM')).toBe(87872);
    expect(fortune(adult, 'SozKind_VM')).toBe(43936);
    const minor = await calc(netInput('GE', 90000, { ...withChildren([12]), fortune: 500000 }));
    expect(fortune(minor, 'SozLedig_VM')).toBe(175743);
  });
});

describe('children: age limits, education, school stage', () => {
  test('[SZ-StG-35] adult children only until the 28th birthday', async () => {
    const result = await calc(married('SZ', 150000, withChildren([27, 28])));
    expect(perChild(result, 'SozKind_EK')).toEqual([['K1', 12000]]);
    expect(fortune(result, 'SozKind_VM')).toBe(30000);
  });

  test('[AR-StG-38] adult children in education until the 26th birthday', async () => {
    const result = await calc(married('AR', 150000, withChildren([25, 26])));
    expect(perChild(result, 'SozKind_EK')).toEqual([['K1', 11600]]);
    // insurance + 1 000 only for the child with a child deduction (premiums 0: limit not reached)
    const premiums = married('AR', 150000, withChildren([25, 26]));
    premiums.persons.forEach((p) => (p.deductions = { insurancePremiums: 5000 }));
    premiums.deductions = { insurancePremiumsKids: 10000 };
    expect(canton(await calc(premiums), 'KKSpar_EK')).toBe(5400 + 1000);
  });

  test('[TG-StG-36] higher amounts only in education, 10 600 until 26', async () => {
    const result = await calc(
      married('TG', 150000, {
        ...withChildren([16, 17, 22, 26, 22]),
        childrenInEducation: [false, true, true, true, false]
      })
    );
    expect(perChild(result, 'SozKind_EK')).toEqual([
      ['K1', 7400],
      ['K2', 8500],
      ['K3', 10600],
      ['K4', 7400]
    ]);
  });

  test('adult child not in education: no child deduction', async () => {
    const result = await calc(
      married('AG', 150000, withChildren([19, 19], { childrenInEducation: [true, false] }))
    );
    expect(perChild(result, 'SozKind_EK')).toEqual([['K1', 12400]]);
    expect(bund(result, 'SozKind_EK')).toBeGreaterThan(0);
  });

  test('[GR-StG-38] preschool including kindergarten (practice 038-01)', async () => {
    const result = await calc(
      netInput('GR', 80000, {
        ...withChildren([6, 6, 7]),
        childrenSchoolStage: ['school', 'kindergarten', 'kindergarten']
      })
    );
    expect(perChild(result, 'SozKind_EK')).toEqual([
      ['K1', 13700],
      ['K2', 9900],
      ['K3', 9900]
    ]);
    // approximation without the stage: under 7
    const approx = await calc(netInput('GR', 80000, withChildren([6, 7])));
    expect(perChild(approx, 'SozKind_EK')).toEqual([
      ['K1', 9900],
      ['K2', 13700]
    ]);
  });

  test('[SG-StG-48] school age from the kindergarten (StB 48 Nr. 1)', async () => {
    const result = await calc(
      netInput('SG', 80000, {
        ...withChildren([4, 5]),
        childrenSchoolStage: ['kindergarten', 'preschool']
      })
    );
    expect(perChild(result, 'SozKind_EK')).toEqual([
      ['K1', 10800],
      ['K2', 7600]
    ]);
  });

  test('[LU-StG-42] 2022-2024: the lower amount until the 6th birthday', async () => {
    const result = await calc(netInput('LU', 80000, { year: 2024, ...withChildren([5, 6]) }));
    const amounts = perChild(result, 'SozKind_EK').map(([, amount]) => amount);
    expect(amounts[0]).toBeLessThan(amounts[1] as number);
  });
});

describe('childcare costs', () => {
  test('[DBG-33-3] only children under 14, per child', async () => {
    const result = await calc(
      netInput('ZH', 120000, { ...withChildren([3, 15]), deductions: { childcareCosts: 20000 } })
    );
    expect(perChild(result, 'FremdBetr_EK')).toEqual([['K1', 20000]]);
    expect(bund(result, 'FremdBetr_EK')).toBe(20000);
    // costs per child, each up to the maximum (ZH 25 300)
    const each = await calc(
      netInput('ZH', 120000, { ...withChildren([3, 5]), childrenChildcareCosts: [30000, 1000] })
    );
    expect(perChild(each, 'FremdBetr_EK')).toEqual([
      ['K1', 25300],
      ['K2', 1000]
    ]);
    // no child under 14: nothing deductible
    const older = await calc(
      netInput('ZH', 120000, { ...withChildren([15]), deductions: { childcareCosts: 5000 } })
    );
    expect(canton(older, 'FremdBetr_EK')).toBe(0);
  });

  test('[LU-StG-40] maximum 20 200 per child (2026)', async () => {
    const result = await calc(
      netInput('LU', 150000, { ...withChildren([3]), deductions: { childcareCosts: 25000 } })
    );
    expect(canton(result, 'FremdBetr_EK')).toBe(20200);
  });

  test('[LU-StG-40] maximum 20 300 per child (2027)', async () => {
    const result = await calc(
      netInput('LU', 150000, {
        ...withChildren([3]),
        year: 2027,
        deductions: { childcareCosts: 25000 }
      })
    );
    expect(canton(result, 'FremdBetr_EK')).toBe(20300);
  });

  test('own care per child: only for children without third-party costs', async () => {
    // ZG: own care for children under 15; the 14-year-old has no deductible third-party costs
    const zg = await calc(
      netInput('ZG', 120000, { ...withChildren([3, 14]), deductions: { childcareCosts: 10000 } })
    );
    expect(perChild(zg, 'FremdBetr_EK')).toEqual([['K1', 10000]]);
    expect(perChild(zg, 'EigenBetr_EK')).toEqual([['K2', 12200]]);
    // VS: costs for one child only
    const vs = await calc(
      netInput('VS', 120000, { ...withChildren([3, 5]), childrenChildcareCosts: [4000, 0] })
    );
    expect(perChild(vs, 'EigenBetr_EK')).toEqual([['K2', 3130]]);
  });
});

describe('SZ single parent', () => {
  // Merkblatt Kinderdrittbetreuung / erwerbstätige Alleinerziehende, N 45 (2023): earned income
  // less professional expenses 50 000 (net 56 900 - 6 900) / 2 500 (net 3 125 - 625)
  test.each([
    [56900, 2000, 6300 + 1200], // Fall 1
    [56900, 6000, 6300], // Fall 2
    [56900, 0, 6300 + 3200], // Fall 3
    [3125, 0, 6300 + 2500] // Fall 4
  ])('[SZ-StG-35] 2023 increase, net %i, childcare %i', async (net, costs, expected) => {
    const result = await calc(
      netInput('SZ', net, {
        year: 2023,
        ...withChildren([12]),
        deductions: costs > 0 ? { childcareCosts: costs } : {}
      })
    );
    expect(canton(result, 'SozAlleinerzieher_EK')).toBe(expected);
  });

  test('[SZ-StG-35] no increase for a child of 14, none from 2026', async () => {
    const fourteen = await calc(netInput('SZ', 56900, { year: 2024, ...withChildren([14]) }));
    expect(canton(fourteen, 'SozAlleinerzieher_EK')).toBe(6300);
    const y2026 = await calc(netInput('SZ', 56900, withChildren([12])));
    expect(canton(y2026, 'SozAlleinerzieher_EK')).toBe(7800);
    // cohabiting parent receiving the child deduction: the deduction applies as well
    const cohabiting = await calc(
      netInput('SZ', 56900, { relationship: 'c', ...withChildren([12]) })
    );
    expect(canton(cohabiting, 'SozAlleinerzieher_EK')).toBe(7800);
  });
});

describe('dated parameters', () => {
  /** countable income of BE art. 40 abs. 7: income after the other deductions (fortune 0) */
  const beCountable = (result: TaxResult) =>
    result.details.netIncomeCanton -
    result.details.deductionsIncome
      .filter((d) => d.id !== 'SozBeschEK_EK')
      .reduce((acc, d) => acc + d.amountCanton, 0);

  test.each([
    [2023, 15000],
    [2024, 16700]
  ])('[BE-StG-40-6] %i low income limit of single persons %i', async (year, limit) => {
    const result = await calc(netInput('BE', 26000, { year }));
    const countable = beCountable(result);
    const base = year < 2024 ? 1000 : 1100;
    const steps = countable > limit ? Math.floor((countable - limit) / 2000) : 0;
    expect(countable).toBeGreaterThan(15000);
    expect(canton(result, 'SozBeschEK_EK')).toBe(Math.max(0, base - 150 * steps));
  });

  test('[NE-LCdir-38] 2022 amounts 3 600 / 2 000', async () => {
    expect(canton(await calc(netInput('NE', 20000, { year: 2022 })), 'SozBeschEK_EK')).toBe(2000);
    const family = await calc(netInput('NE', 30000, { year: 2022, ...withChildren([8]) }));
    expect(canton(family, 'SozBeschEK_EK')).toBe(3600);
  });

  test('[UR-StG-38-2] 2022 threshold 14 500', async () => {
    const input = married('UR', 80000, { year: 2022 });
    input.persons[1].income = 19000;
    // 19 000 - 2 000 professional expenses - 14 500
    expect(canton(await calc(input), 'ZweitVerdiener_EK')).toBe(2500);
  });

  test('[FR-LICD-36] 2022 child income limit 62 000, low income 4 000 / 20 000', async () => {
    // net 74 000 - 2 220 - flat insurance (4 810 + 1 140, offset by subsidies) = 71 780:
    // 10 started steps above 62 000 (2026: 9 above 62 700)
    const result = await calc(
      netInput('FR', 74000, {
        year: 2022,
        ...withChildren([8]),
        deductions: { premiumSubsidies: 5950 }
      })
    );
    expect(canton(result, 'SozKind_EK')).toBe(8500 - 1000);
    // single 21 000 - 2 000 - (4 810 - 4 810) = 19 000: below 20 000
    const low = await calc(
      netInput('FR', 21000, { year: 2022, deductions: { premiumSubsidies: 4810 } })
    );
    expect(canton(low, 'SozBeschEK_EK')).toBe(4000);
  });
});

describe('housing', () => {
  test('[ZG-StG-33-5] owners get no tenant rent deduction', async () => {
    const tenant = await calc(netInput('ZG', 80000, { deductions: { rentExpenses: 20000 } }));
    expect(canton(tenant, 'AbzMiete_EK')).toBe(6000);
    const owner = await calc(netInput('ZG', 80000, { housing: 'owner' }));
    expect(canton(owner, 'AbzMiete_EK')).toBe(0);
  });
});

describe('validation of the new inputs', () => {
  test.each([
    [{ childrenInEducation: [true] }],
    [{ childrenSchoolStage: ['school', 'college'] }],
    [{ childrenChildcareCosts: [1000, -1] }],
    [{ childrenChildcareCosts: [1000, 0], deductions: { childcareCosts: 1000 } }],
    [{ housing: 'rented' }]
  ])('rejects %j', async (o) => {
    const input = netInput('ZH', 80000, withChildren([3, 5]));
    await expect(calc({ ...input, ...(o as Partial<TaxInput>) })).rejects.toThrow();
  });
});

// 2027 law amounts of cantons without ESTV deductions 2027 (gross incomes are rejected): the rules
describe('2027 law amounts (rules)', () => {
  const amountOf = (rule: DeductionRule, context: DeductionContext) => {
    const result = rule.apply(context);
    return (Array.isArray(result) ? result[0] : result)?.amount;
  };
  const ctx = (year: number, o: Partial<DeductionContext>): DeductionContext =>
    ({
      year,
      input: netInput('FR', 0, { year }),
      household: { married: false, children: 0 },
      gross: [],
      previous: [],
      taxableFortune: 0,
      ...o
    }) as unknown as DeductionContext;

  test('[FR-LICD-61] 2027: family 110 600 / 131 600 -21 100 per 36 900, others 57 800 / 79 000 -10 500 per 26 300', () => {
    const amount = (year: number, fortune: number, married: boolean) =>
      amountOf(
        frFortuneRule,
        ctx(year, {
          input: netInput('FR', 0, { year, fortune }),
          household: { married, children: 0 } as DeductionContext['household']
        })
      );
    expect(amount(2027, 79000, false)).toBe(57800);
    expect(amount(2027, 79001, false)).toBe(57800 - 10500);
    expect(amount(2027, 79000 + 26301, false)).toBe(57800 - 2 * 10500);
    expect(amount(2027, 131600, true)).toBe(110600);
    expect(amount(2027, 131601, true)).toBe(110600 - 21100);
    expect(amount(2026, 75001, false)).toBe(55000 - 10000);
  });

  test('[AG-StG-42-1bis] low income deduction repealed from 2027', () => {
    const amount = (year: number) =>
      amountOf(
        agLowIncomeRule,
        ctx(year, { household: { netIncome: 10000 } as DeductionContext['household'] })
      );
    expect(amount(2026)).toBe(12000);
    expect(amount(2027)).toBe(0);
  });

  test('[VS-LF-32-3d] 2027: 3 040 / 2 020 / 1 010 up to 30 440 / 40 590 / 50 730', () => {
    const amount = (netIncome: number) =>
      amountOf(
        vsPensionerRule,
        ctx(2027, {
          input: netInput('VS', 0, {
            year: 2027,
            persons: [{ ...netInput('VS', 0).persons[0], age: 70 }]
          }),
          household: { single: true, children: 0, netIncome } as DeductionContext['household']
        })
      );
    expect(amount(30440)).toBe(3040);
    expect(amount(40590)).toBe(2020);
    expect(amount(50730)).toBe(1010);
    expect(amount(50731)).toBeUndefined();
  });
});
