import { beforeAll, describe, expect, test } from 'vitest';
import { computed, isReactive, reactive, readonly, toRaw } from 'vue';
import { calculateTaxes, TaxInputError } from '..';
import { CANTON } from '../cantonRules';
import { loadTaxDeductionTables } from '../deduction/provider';
import { getChildAllocation, jointChildrenRules, keepParentIncomes } from '../jointChildren';
import { loadLocations } from '../location';
import { marriageTaxpayers } from '../marriageMap';
import { TaxInput, TaxResult } from '../typesClient';

/**
 * Joint children of two cohabiting parents (joint custody, no maintenance payments, the children
 * live with both): what each parent gets, by the law of the jurisdiction. The expected amounts
 * are those of the laws and official instructions named in jointChildren.ts, not of the ESTV
 * calculator, which gives a child to one taxpayer.
 */
const YEAR = 2026;
const BFS = {
  zurich: 261,
  bern: 351,
  zug: 1711,
  aarau: 4001,
  geneve: 6621,
  lausanne: 5586,
  sion: 6266,
  neuchatel: 6458,
  schaffhausen: 2939,
  frauenfeld: 4566,
  luzern: 1061,
  bellinzona: 5002,
  fribourg: 2196,
  sarnen: 1407,
  altdorf: 1201,
  chur: 3901
};

describe('joint children of cohabiting parents', () => {
  let cantonOf: (bfs: number) => number;

  beforeAll(async () => {
    await loadTaxDeductionTables(0, YEAR);
    const list = (await loadLocations(YEAR)).list;
    cantonOf = (bfs) => list.find((location) => location.BfsID === bfs)!.CantonID;
  });

  /** The two unmarried partners of the marriage map in a municipality */
  const partners = async (bfs: number, incomes: [number, number], children: number, wealth = 0) => {
    const inputs = marriageTaxpayers({
      year: YEAR,
      incomes,
      children,
      wealth,
      confession: 'other'
    });
    const run = (input: (typeof inputs)['married']) =>
      calculateTaxes({ ...input, locationId: bfs, cantonId: cantonOf(bfs) } as TaxInput);
    return {
      married: await run(inputs.married),
      main: await run(inputs.partners[0]),
      other: await run(inputs.partners[1])
    };
  };

  /**
   * One of the two partners with `children` children of its own alone (no joint children), the
   * rest of the input unchanged
   */
  const withOwnChildren = async (
    bfs: number,
    incomes: [number, number],
    index: 0 | 1,
    children: number
  ) => {
    const { partners } = marriageTaxpayers({
      year: YEAR,
      incomes,
      children: Math.max(children, 1),
      wealth: 0,
      confession: 'other'
    });
    const { jointChildren: _joint, ...own } = partners[index];
    return calculateTaxes({
      ...own,
      children,
      locationId: bfs,
      cantonId: cantonOf(bfs)
    } as TaxInput);
  };

  /** Deduction of a result: [canton, bund], summed over the children */
  const deduction = (result: TaxResult, id: string) =>
    result.details.deductionsIncome
      .filter((item) => item.id === id)
      .reduce(
        ([canton, bund], item) => [canton + item.amountCanton, bund + item.amountBund],
        [0, 0]
      );

  /** A cohabiting person with a taxable income: the tariff and the amounts of the tax alone */
  const taxable = (
    bfs: number,
    income: number,
    children: number,
    joint?: TaxInput['jointChildren'],
    relationship: TaxInput['relationship'] = 'c'
  ) =>
    calculateTaxes({
      calculationType: 'incomeAndWealth',
      relationship,
      locationId: bfs,
      cantonId: cantonOf(bfs),
      year: YEAR,
      children,
      fortune: 0,
      persons: [{ age: 40, confession: 'other', incomeType: 'taxable', income }],
      ...(joint ? { jointChildren: joint } : {})
    });
  /**
   * The other parent: also with an income. The one with the higher net income bears most of the
   * maintenance; the role of the input only decides between equal incomes
   */
  const partner = { age: 40, confession: 'other', incomeType: 'taxable', income: 50000 } as const;
  const asMain = { role: 'other', partner } as const;
  const asOther = { role: 'main', partner: { ...partner, income: 90000 } } as const;

  test('every jurisdiction has a rule with its source', () => {
    for (const key of ['bund', ...Object.values(CANTON)] as const) {
      const rule = jointChildrenRules[key];
      expect(rule, String(key)).toBeDefined();
      expect(rule.source.length).toBeGreaterThan(20);
    }
    expect(Object.keys(jointChildrenRules)).toHaveLength(27);
  });

  test('the input: only for a cohabiting taxpayer', async () => {
    await expect(taxable(BFS.zurich, 80000, 2, asMain, 's')).rejects.toThrow(TaxInputError);
    await expect(
      taxable(BFS.zurich, 80000, 2, { role: 'both' } as unknown as TaxInput['jointChildren'])
    ).rejects.toThrow(TaxInputError);
    // the other parent is a person of the input: needed where a canton looks at its income
    for (const invalid of [
      { role: 'main' },
      { role: 'main', partner: null },
      { role: 'main', partner: [partner] },
      { role: 'main', partner: { ...partner, income: -1 } },
      { role: 'main', partner: { ...partner, income: '50000' } },
      { role: 'main', partner: { ...partner, incomeType: 'salary' } }
    ]) {
      await expect(
        taxable(BFS.geneve, 80000, 2, invalid as unknown as TaxInput['jointChildren']),
        JSON.stringify(invalid)
      ).rejects.toThrow(TaxInputError);
    }
    // without children the field changes nothing
    const plain = await taxable(BFS.zurich, 80000, 0);
    expect((await taxable(BFS.zurich, 80000, 0, asMain)).taxesTotalNet).toBe(plain.taxesTotalNet);
  });

  describe('federal tax (ESTV Kreisschreiben Nr. 30, ch. 14.8)', () => {
    test('half of the child deduction and of the child’s insurance deduction each', async () => {
      const { married, main, other } = await partners(BFS.zurich, [90000, 60000], 2);
      // child deduction 6'800 per child, insurance 1'800 + 700 per child (married 3'700)
      expect(deduction(married, 'SozKind_EK')[1]).toBe(13600);
      expect(deduction(main, 'SozKind_EK')[1]).toBe(6800);
      expect(deduction(other, 'SozKind_EK')[1]).toBe(6800);
      expect(deduction(main, 'KKSpar_EK')[1]).toBe(1800 + 700);
      expect(deduction(other, 'KKSpar_EK')[1]).toBe(1800 + 700);
    });

    test('the parent tariff and its CHF 263 per child for the parent who earns more', async () => {
      const single = await taxable(BFS.zurich, 80000, 0);
      const parent = await taxable(BFS.zurich, 80000, 2, asMain);
      const second = await taxable(BFS.zurich, 80000, 2, asOther);
      // as a cohabiting person with two children of its own / without children
      expect(parent.taxesIncomeBund).toBe((await taxable(BFS.zurich, 80000, 2)).taxesIncomeBund);
      expect(second.taxesIncomeBund).toBe(single.taxesIncomeBund);
      expect(parent.taxesIncomeBund).toBeLessThan(single.taxesIncomeBund - 2 * 263);
    });

    test('75’000 each, two children: a federal penalty of CHF 488', async () => {
      const { married, main, other } = await partners(BFS.zurich, [75000, 75000], 2);
      expect([married.taxesIncomeBund, main.taxesIncomeBund, other.taxesIncomeBund]).toEqual([
        1050, 0, 562
      ]);
    });

    test('100’000 and nothing, two children: a federal bonus of CHF 367', async () => {
      const { married, main, other } = await partners(BFS.zurich, [100000, 0], 2);
      // the half deduction of the partner without income is lost
      expect([main.taxesIncomeBund, other.taxesIncomeBund]).toEqual([367, 0]);
      // married: CHF 1 after the reduction per child, which is not levied (DBG art. 36 al. 3:
      // amounts under CHF 25; that rule is added to the engine with the tax years of PR #32)
      expect(married.taxesIncomeBund).toBeLessThan(25);
    });
  });

  describe('cantons', () => {
    test('ZH: half each (child deduction 9’400, insurance 1’300 per child)', async () => {
      const { main, other } = await partners(BFS.zurich, [90000, 60000], 2);
      for (const partner of [main, other]) {
        expect(deduction(partner, 'SozKind_EK')[0]).toBe(9400);
        expect(deduction(partner, 'KKSpar_EK')[0]).toBe(2900 + 1300);
      }
      // the tariff of married persons for one of them
      const single = await taxable(BFS.zurich, 80000, 0);
      expect((await taxable(BFS.zurich, 80000, 2, asOther)).taxesIncomeCanton).toBe(
        single.taxesIncomeCanton
      );
      expect((await taxable(BFS.zurich, 80000, 2, asMain)).taxesIncomeCanton).toBeLessThan(
        single.taxesIncomeCanton
      );
    });

    test('AG: the child deduction of the canton with one parent, the federal one in halves', async () => {
      const { main, other } = await partners(BFS.aarau, [90000, 60000], 2);
      expect(deduction(main, 'SozKind_EK')[0]).toBeGreaterThan(0);
      expect(deduction(other, 'SozKind_EK')).toEqual([0, 6800]);
      expect(deduction(main, 'SozKind_EK')[1]).toBe(6800);
    });

    test('ZG: the child deduction with one parent, the insurance deduction of the children in halves', async () => {
      const { main, other } = await partners(BFS.zug, [90000, 60000], 2);
      expect(deduction(main, 'SozKind_EK')[0]).toBeGreaterThan(0);
      expect(deduction(other, 'SozKind_EK')[0]).toBe(0);
      const without = await partners(BFS.zug, [90000, 60000], 0);
      const child = (with_: TaxResult, without_: TaxResult) =>
        deduction(with_, 'KKSpar_EK')[0] - deduction(without_, 'KKSpar_EK')[0];
      expect(child(main, without.main)).toBeGreaterThan(0);
      expect(child(main, without.main)).toBe(child(other, without.other));
    });

    test('BE: half each; the whole deduction where the other parent has no taxable income', async () => {
      const two = await partners(BFS.bern, [90000, 60000], 2);
      expect(deduction(two.main, 'SozKind_EK')[0]).toBe(8300);
      expect(deduction(two.other, 'SozKind_EK')[0]).toBe(8300);
      // Merkblatt 12 ch. 3: "Verfügt allerdings nur ein Elternteil über ein steuerbares
      // Einkommen, kann dieser den ganzen Kinderabzug vornehmen": a salary of 5'000 leaves no
      // taxable income, one of 15'000 does
      for (const incomes of [
        [100000, 0],
        [95000, 5000]
      ] as [number, number][]) {
        const one = await partners(BFS.bern, incomes, 2);
        expect(deduction(one.main, 'SozKind_EK')).toEqual([16600, 6800]);
        expect(deduction(one.other, 'SozKind_EK')).toEqual([0, 6800]);
        // ch. 4: the insurance deduction per child (700) follows the child deduction
        const without = await partners(BFS.bern, incomes, 0);
        expect(deduction(one.main, 'KKSpar_EK')[0] - deduction(without.main, 'KKSpar_EK')[0]).toBe(
          1400
        );
        expect(one.other.details.taxableIncomeCanton).toBe(0);
      }
      const both = await partners(BFS.bern, [85000, 15000], 2);
      expect(deduction(both.main, 'SozKind_EK')[0]).toBe(8300);
      expect(deduction(both.other, 'SozKind_EK')[0]).toBe(8300);
    });

    test('BE: the low income deduction with half of the amount per child (Merkblatt 12 ch. 6)', async () => {
      // 1'100 + 2 × 300, less 150 per 2'000 of income above 16'700: inside the reduction, not a
      // share of the finished deduction
      const { other } = await partners(BFS.bern, [90000, 60000], 2);
      expect(deduction(other, 'SozBeschEK_EK')[0]).toBe(350);
      // two children shared by halves count like one child of its own, at any income
      for (const incomes of [
        [90000, 60000],
        [60000, 40000],
        [45000, 30000],
        [150000, 28000]
      ] as [number, number][]) {
        const joint = await partners(BFS.bern, incomes, 2);
        for (const [index, partner] of [joint.main, joint.other].entries()) {
          const own = await withOwnChildren(BFS.bern, incomes, index as 0 | 1, 1);
          expect(deduction(partner, 'SozBeschEK_EK')[0]).toBe(deduction(own, 'SozBeschEK_EK')[0]);
          expect(partner.details.taxableIncomeCanton).toBe(own.details.taxableIncomeCanton);
        }
      }
    });

    test('LU: the low income deduction follows the tariff (StG § 42 al. 1 let. e / f)', async () => {
      const { main, other } = await partners(BFS.luzern, [90000, 60000], 2);
      // own care 2'000 per child in halves; the family limit of 80'700 only with the family tariff
      expect(deduction(main, 'EigenBetr_EK')[0]).toBe(2000);
      expect(deduction(other, 'EigenBetr_EK')[0]).toBe(2000);
      expect(deduction(main, 'SozBeschEK_EK')[0]).toBe(800);
      expect(deduction(other, 'SozBeschEK_EK')[0]).toBeLessThan(800);
    });

    test('GE: the splitting for the parent who bears most of the maintenance (LIPP art. 41 al. 3)', async () => {
      const single = await taxable(BFS.geneve, 80000, 0);
      const alone = await taxable(BFS.geneve, 80000, 2, undefined, 's');
      expect(alone.taxesIncomeCanton).toBeLessThan(single.taxesIncomeCanton);
      // the parent with the higher income: as a parent living alone with the children
      const main = await taxable(BFS.geneve, 80000, 2, asMain);
      expect(main.taxesIncomeCanton).toBe(alone.taxesIncomeCanton);
      expect(main.taxesIncomeCity).toBe(alone.taxesIncomeCity);
      // the other parent: as a single person
      const other = await taxable(BFS.geneve, 80000, 2, asOther);
      expect(other.taxesIncomeCanton).toBe(single.taxesIncomeCanton);
      expect(other.taxesIncomeCity).toBe(single.taxesIncomeCity);
      // a cohabiting person with children of its own (the parent who qualifies): the splitting
      const own = await taxable(BFS.geneve, 80000, 2);
      expect(own.taxesIncomeCanton).toBe(alone.taxesIncomeCanton);
    });

    test('GE: half of the charge de famille each, the whole one for the only parent who provides', async () => {
      // 2026: 13'698 per charge (LIPP art. 39 al. 1 let. a, indexed)
      const two = await partners(BFS.geneve, [90000, 60000], 2);
      expect(deduction(two.main, 'SozKind_EK')[0]).toBe(13698);
      expect(deduction(two.other, 'SozKind_EK')[0]).toBe(13698);
      // guide 2025 p. 46: "qu'un seul des parents assure l'entretien de l'enfant, c'est lui qui
      // bénéficiera de la déduction"
      const one = await partners(BFS.geneve, [100000, 0], 2);
      expect(deduction(one.main, 'SozKind_EK')[0]).toBe(2 * 13698);
      expect(deduction(one.other, 'SozKind_EK')[0]).toBe(0);
      // both provide, however little: shared
      const both = await partners(BFS.geneve, [95000, 5000], 2);
      expect(deduction(both.main, 'SozKind_EK')[0]).toBe(13698);
    });

    test('GE: wealth allowance of a single person plus half of each child’s (LIPP art. 58)', async () => {
      // 2026: 87'872 single, 175'743 married or alone with a minor child, 43'936 per child
      const { married, main, other } = await partners(BFS.geneve, [90000, 60000], 1, 600000);
      expect(married.details.taxableFortuneCanton).toBe(600000 - 175743 - 43936);
      expect(main.details.taxableFortuneCanton).toBe(300000 - 87872 - 43936 / 2);
      expect(other.details.taxableFortuneCanton).toBe(300000 - 87872 - 43936 / 2);
      const own = (relationship: 's' | 'c') =>
        calculateTaxes({
          calculationType: 'incomeAndWealth',
          relationship,
          locationId: BFS.geneve,
          cantonId: cantonOf(BFS.geneve),
          year: YEAR,
          children: 1,
          fortune: 300000,
          persons: [{ age: 40, confession: 'other', incomeType: 'gross', income: 60000 }]
        });
      // a cohabiting parent with a child of its own: the base of a single person, the whole
      // charge (the ESTV calculator: 175'743, as for a parent living alone)
      expect((await own('c')).details.taxableFortuneCanton).toBe(300000 - 87872 - 43936);
      expect((await own('s')).details.taxableFortuneCanton).toBe(300000 - 175743 - 43936);
    });

    test('GE: no personal tax without wealth and with a yearly income up to CHF 3’400 (LCP art. 377)', async () => {
      /** A taxpayer in Genève with gross salaries (the income before deductions is known) */
      const gross = (
        incomes: number[],
        relationship: TaxInput['relationship'],
        children = 0,
        fortune = 0,
        home: Pick<TaxInput, 'housing' | 'ownHome'> = {}
      ) =>
        calculateTaxes({
          calculationType: 'incomeAndWealth',
          relationship,
          locationId: BFS.geneve,
          cantonId: cantonOf(BFS.geneve),
          year: YEAR,
          children,
          fortune,
          ...home,
          persons: incomes.map((income) => ({
            age: 40,
            confession: 'other' as const,
            incomeType: 'gross' as const,
            income
          }))
        });
      const tax = async (...args: Parameters<typeof gross>) =>
        (await gross(...args)).taxesPersonnel;
      // the income is the one before deductions ("vos revenus annuels"), not the taxable income:
      // a salary of 5'000 leaves no taxable income, the tax is due
      expect(await tax([3400], 's')).toBe(0);
      expect(await tax([3401], 's')).toBe(25);
      expect(await tax([5000], 'c')).toBe(25);
      expect((await gross([5000], 'c')).details.taxableIncomeCanton).toBe(0);
      // with the splitting (art. 41 al. 2, 3: a couple, a parent living with a child): 5'000
      expect(await tax([5000], 's', 1)).toBe(0);
      expect(await tax([5001], 's', 1)).toBe(25);
      const couple = await tax([40000, 0], 'm');
      expect(couple).toBeGreaterThan(0);
      expect(await tax([3000, 2000], 'm')).toBe(0);
      expect(await tax([3000, 2001], 'm')).toBe(couple);
      // any wealth: due
      expect(await tax([0], 's', 0, 1)).toBe(25);
      // a home of one's own is wealth, also where it is only named (housing) or mortgaged to
      // its value; a tenant has none
      expect(await tax([3400], 's', 0, 0, { housing: 'tenant' })).toBe(0);
      expect(await tax([3400], 's', 0, 0, { housing: 'owner' })).toBe(25);
      expect(
        await tax([0], 's', 0, 0, {
          ownHome: { rentalValue: 3000, taxValue: 500000, mortgage: 500000 }
        })
      ).toBe(25);
      // an entered net or taxable income does not show the income before deductions: due, as in
      // the ESTV calculator
      expect((await taxable(BFS.geneve, 0, 0, undefined, 's')).taxesPersonnel).toBe(25);
      // the partner without a salary and without wealth
      const { married, main, other } = await partners(BFS.geneve, [100000, 0], 0);
      expect([married.taxesPersonnel, main.taxesPersonnel, other.taxesPersonnel]).toEqual([
        25, 25, 0
      ]);
    });

    test('VD: a quarter part of the quotient per child for each parent', async () => {
      // two children: 1 + 2 × 0.25, the quotient of a cohabiting parent with one child of its own
      const oneChild = await taxable(BFS.lausanne, 80000, 1);
      for (const joint of [asMain, asOther]) {
        const parent = await taxable(BFS.lausanne, 80000, 2, joint);
        expect(parent.taxesIncomeCanton).toBe(oneChild.taxesIncomeCanton);
        expect(parent.taxesIncomeCity).toBe(oneChild.taxesIncomeCity);
      }
    });

    test('VD: no child supplement of the rent ceiling, the deductions per child by halves', async () => {
      // LI art. 39 al. 2: the rent up to 11'100, + 3'700 only "pour chaque enfant … dont le
      // contribuable assume l'entretien complet"; RIFam art. 12 shares the insurance deduction
      // and the deductions of art. 42 and 42a between the parents, not this supplement
      const { main, other } = await partners(BFS.lausanne, [90000, 60000], 2);
      expect(deduction(main, 'AbzMiete_EK')[0]).toBe(0);
      expect(deduction(other, 'AbzMiete_EK')[0]).toBeCloseTo(1803.4, 2);
      for (const incomes of [
        [90000, 60000],
        [60000, 45000],
        [42000, 30000],
        [36000, 24000],
        [150000, 20000],
        [160000, 140000]
      ] as [number, number][]) {
        const joint = await partners(BFS.lausanne, incomes, 2);
        for (const [index, partner] of [joint.main, joint.other].entries()) {
          const name = `${incomes} ${index}`;
          const rent = deduction(partner, 'AbzMiete_EK')[0];
          // net income before the social deductions (code 650)
          const net =
            partner.details.netIncomeCanton -
            partner.details.deductionsIncome
              .filter((item) => !item.id.startsWith('Soz') && item.id !== 'AbzMiete_EK')
              .reduce((total, item) => total + item.amountCanton, 0);
          // art. 39: the rent (25 % of the net salaries of both, by the salary) up to the ceiling
          // of a single person, less 20 % of the net income, at most 6'800
          const share =
            (0.25 *
              (joint.main.details.netIncomeCanton + joint.other.details.netIncomeCanton) *
              partner.details.netIncomeCanton) /
            (joint.main.details.netIncomeCanton + joint.other.details.netIncomeCanton);
          expect(rent, name).toBeCloseTo(
            Math.min(6800, Math.max(0, Math.min(share, 11100) - 0.2 * net)),
            2
          );
          // art. 42: 17'000 + 3'500 per child (two halves), less 100 per started 200 above the
          // limit, the income after the rent deduction
          const modest = 17000 + 3500;
          const steps = Math.max(0, Math.ceil((net - rent - (modest + 99)) / 200));
          expect(deduction(partner, 'SozBeschEK_EK')[0], name).toBe(
            Math.max(0, modest - 100 * steps)
          );
          // art. 42a (the net income before the rent deduction): as with one child of its own
          const own = await withOwnChildren(BFS.lausanne, incomes, index as 0 | 1, 1);
          expect(deduction(partner, 'SozFamAbzug_EK')[0], name).toBe(
            deduction(own, 'SozFamAbzug_EK')[0]
          );
          expect(deduction(partner, 'KKSpar_EK')[0], name).toBe(deduction(own, 'KKSpar_EK')[0]);
        }
      }
    });

    test('VS: half of the family rebate and CHF 150 per child for each parent', async () => {
      const single = await taxable(BFS.sion, 80000, 0);
      // 2026: rebate 35 % with a minimum of 680 and a maximum of 4'900, halved
      const half = (tax: number) => tax - Math.min(Math.max(tax * 0.175, 340), 2450);
      for (const joint of [asMain, asOther]) {
        const parent = await taxable(BFS.sion, 80000, 2, joint);
        expect(
          Math.abs(parent.taxesIncomeCanton - (half(single.taxesIncomeCanton) - 300))
        ).toBeLessThan(1);
        expect(Math.abs(parent.taxesIncomeCity - half(single.taxesIncomeCity))).toBeLessThan(1);
      }
      // a cohabiting person with children of its own: no rebate (art. 32 al. 3 let. c)
      const own = await taxable(BFS.sion, 80000, 2);
      expect(own.taxesIncomeCanton).toBe(single.taxesIncomeCanton - 600);
      expect(own.taxesIncomeCity).toBe(single.taxesIncomeCity);
    });

    test('NE: the CHF 200 per child follow the half child deduction', async () => {
      const single = await taxable(BFS.neuchatel, 80000, 0);
      const second = await taxable(BFS.neuchatel, 80000, 2, asOther);
      expect(second.taxesIncomeCanton).toBe(single.taxesIncomeCanton - 200);
      // the parent with the tariff of married persons: 200 less than with both children
      const parent = await taxable(BFS.neuchatel, 80000, 2, asMain);
      expect(parent.taxesIncomeCanton).toBe(
        (await taxable(BFS.neuchatel, 80000, 2)).taxesIncomeCanton + 200
      );
    });

    test('SH and TG: the credit per child follows the child deduction', async () => {
      const sh = await partners(BFS.schaffhausen, [90000, 60000], 2);
      expect([sh.married.taxesCredit, sh.main.taxesCredit, sh.other.taxesCredit]).toEqual([
        640, 320, 320
      ]);
      const tg = await partners(BFS.frauenfeld, [90000, 60000], 2);
      expect([tg.married.taxesCredit, tg.main.taxesCredit, tg.other.taxesCredit]).toEqual([
        200, 200, 0
      ]);
    });

    test('TI: the whole deduction where the net income of the other parent is below its half', async () => {
      // Circolare 18/2020 ch. 8.4.3: half each if the other parent has a "reddito netto
      // intermedio (prima delle deduzioni sociali), superiore o uguale alla metà della deduzione"
      const two = await partners(BFS.bellinzona, [90000, 60000], 2);
      const whole = 2 * deduction(two.main, 'SozKind_EK')[0];
      expect(deduction(two.other, 'SozKind_EK')[0]).toBe(whole / 2);
      for (const incomes of [
        [100000, 0],
        [95000, 5000],
        [85000, 15000]
      ] as [number, number][]) {
        const one = await partners(BFS.bellinzona, incomes, 2);
        expect(deduction(one.main, 'SozKind_EK')[0]).toBe(whole);
        expect(deduction(one.other, 'SozKind_EK')[0]).toBe(0);
      }
      const both = await partners(BFS.bellinzona, [70000, 30000], 2);
      expect(deduction(both.main, 'SozKind_EK')[0]).toBe(whole / 2);
      expect(deduction(both.other, 'SozKind_EK')[0]).toBe(whole / 2);
    });

    test('FR: half each, the whole deduction beside a parent without taxable income, the splitting for the higher income', async () => {
      // LICD art. 36 al. 3, SCC «Imposition de la famille» p. 8: each parent has half of the
      // deduction its own income gives (the deduction falls with the income, art. 36 al. 1 let. a)
      for (const incomes of [
        [90000, 60000],
        [75000, 75000],
        [120000, 30000],
        [130000, 20000]
      ] as [number, number][]) {
        const joint = await partners(BFS.fribourg, incomes, 2);
        for (const [index, partner] of [joint.main, joint.other].entries()) {
          const own = await withOwnChildren(BFS.fribourg, incomes, index as 0 | 1, 2);
          const [canton, bund] = deduction(partner, 'SozKind_EK');
          expect(canton, `${incomes} ${index}`).toBeGreaterThan(0);
          expect(canton).toBe(deduction(own, 'SozKind_EK')[0] / 2);
          expect(bund).toBe(6800);
        }
      }
      // SCC p. 2: "Si l'un des parents n'a pas de revenu imposable, l'autre a droit à la pleine
      // déduction sociale pour enfant": a salary of 10'000 leaves no taxable income
      for (const incomes of [
        [100000, 0],
        [140000, 10000]
      ] as [number, number][]) {
        const one = await partners(BFS.fribourg, incomes, 2);
        const own = await withOwnChildren(BFS.fribourg, incomes, 0, 2);
        expect(deduction(one.main, 'SozKind_EK')).toEqual([deduction(own, 'SozKind_EK')[0], 6800]);
        expect(deduction(one.other, 'SozKind_EK')).toEqual([0, 6800]);
        expect(one.other.details.taxableIncomeCanton).toBe(0);
      }
      const single = await taxable(BFS.fribourg, 80000, 0);
      expect((await taxable(BFS.fribourg, 80000, 2, asOther)).taxesIncomeCanton).toBe(
        single.taxesIncomeCanton
      );
      expect((await taxable(BFS.fribourg, 80000, 2, asMain)).taxesIncomeCanton).toBe(
        (await taxable(BFS.fribourg, 80000, 2)).taxesIncomeCanton
      );
    });

    test('OW: half each, the Sonderabzug halved, the Einelternabzug for one parent (DA 21/2025)', async () => {
      const { main, other } = await partners(BFS.sarnen, [90000, 60000], 2);
      // ½ KA | ½ KA (6'200 per child)
      expect(deduction(main, 'SozKind_EK')[0]).toBe(6200);
      expect(deduction(other, 'SozKind_EK')[0]).toBe(6200);
      // EA | kein EA: 20 % of the Reineinkommen, at most 10'000
      expect(deduction(main, 'SozAlleinerzieher_EK')[0]).toBe(10000);
      expect(deduction(other, 'SozAlleinerzieher_EK')[0]).toBe(0);
      // ½ SAK | ½ SAK: 10 % of 100'000 less the own Reineinkommen, then halved (ch. 1.6)
      const whole = async (index: 0 | 1) =>
        deduction(await withOwnChildren(BFS.sarnen, [90000, 60000], index, 1), 'SozBeschEK_EK')[0];
      expect(deduction(main, 'SozBeschEK_EK')[0]).toBe(1205.5);
      expect(deduction(other, 'SozBeschEK_EK')[0]).toBe(2507.5);
      expect(await whole(1)).toBeGreaterThan(2 * 2507.5 - 100);
      // a parent without a Reineinkommen: everything to the other one (ch. 1.4)
      const one = await partners(BFS.sarnen, [100000, 0], 2);
      expect(deduction(one.main, 'SozKind_EK')[0]).toBe(12400);
      expect(deduction(one.other, 'SozKind_EK')[0]).toBe(0);
    });
  });

  describe('the shares of a jurisdiction', () => {
    const cantons = [
      CANTON.ZH,
      CANTON.BE,
      CANTON.SG,
      CANTON.ZG,
      CANTON.NW,
      CANTON.GE,
      CANTON.UR,
      CANTON.JU,
      CANTON.VD,
      CANTON.TI,
      CANTON.FR
    ];
    beforeAll(async () => {
      await Promise.all(cantons.map((canton) => loadTaxDeductionTables(canton, YEAR)));
    });

    const person = (income: number, incomeType: 'taxable' | 'gross' = 'taxable') => ({
      age: 40,
      confession: 'other' as const,
      incomeType,
      income
    });
    /** A parent with a taxable income and the other parent: the first of the two on a tie */
    const input = (
      cantonId: number,
      income = 50000,
      partner = 40000,
      role: 'main' | 'other' = 'main'
    ): TaxInput => ({
      calculationType: 'incomeAndWealth',
      relationship: 'c',
      locationId: 0,
      cantonId,
      year: YEAR,
      children: 2,
      fortune: 0,
      persons: [person(income)],
      jointChildren: { role, partner: person(partner) }
    });
    const main = (cantonId: number) => input(cantonId, 50000, 40000);
    const other = (cantonId: number) => input(cantonId, 40000, 50000);

    test('tariff and deductions by the rule of the jurisdiction', () => {
      expect(getChildAllocation(main(CANTON.ZH), 'bund')).toMatchObject({
        family: true,
        tariffChildren: 2,
        deduction: 0.5,
        insurance: 0.5
      });
      expect(getChildAllocation(other(CANTON.ZH), 'bund')).toMatchObject({
        family: false,
        tariffChildren: 0,
        deduction: 0.5
      });
      expect(getChildAllocation(other(CANTON.SG), 'canton')).toMatchObject({
        family: false,
        deduction: 0,
        insurance: 0
      });
      expect(getChildAllocation(other(CANTON.ZG), 'canton')).toMatchObject({
        deduction: 0,
        insurance: 0.5
      });
      expect(getChildAllocation(other(CANTON.NW), 'canton')).toMatchObject({
        family: false,
        deduction: 0.5,
        insurance: 0.5
      });
      expect(getChildAllocation(main(CANTON.GE), 'canton')).toMatchObject({
        family: true,
        tariffChildren: 2,
        deduction: 0.5
      });
      // no cohabiting parent has the family instrument in UR and JU
      for (const canton of [CANTON.UR, CANTON.JU]) {
        expect(getChildAllocation(main(canton), 'canton')).toMatchObject({
          family: false,
          tariffChildren: 0,
          deduction: 0.5
        });
      }
      expect(getChildAllocation(other(CANTON.VD), 'canton')).toMatchObject({
        family: true,
        tariffChildren: 1,
        deduction: 0.5
      });
    });

    test('the parent with the higher net income bears most of the maintenance', () => {
      // whatever the input names
      expect(getChildAllocation(input(CANTON.ZH, 50000, 40000, 'other'), 'bund').family).toBe(true);
      expect(getChildAllocation(input(CANTON.ZH, 40000, 50000, 'main'), 'canton').family).toBe(
        false
      );
      // the same net income: the parent the input names
      expect(getChildAllocation(input(CANTON.ZH, 50000, 50000, 'main'), 'bund').family).toBe(true);
      expect(getChildAllocation(input(CANTON.ZH, 50000, 50000, 'other'), 'bund').family).toBe(
        false
      );
    });

    test('GE: the only parent with a salary; the federal tax keeps the halves', () => {
      expect(getChildAllocation(input(CANTON.GE, 50000, 0), 'canton').deduction).toBe(1);
      expect(getChildAllocation(input(CANTON.GE, 0, 50000), 'canton').deduction).toBe(0);
      expect(getChildAllocation(input(CANTON.GE, 0, 0), 'canton').deduction).toBe(0.5);
      expect(getChildAllocation(input(CANTON.GE, 50000, 0), 'bund').deduction).toBe(0.5);
    });

    test('TI: the practice of the canton for the cantonal and the federal tax', () => {
      // Circolare 18/2020 ch. 8.4.3: a parent without an income, or with a net income under
      // half of the deductions (federal 2 × 6'800 / 2, cantonal 2 × 11'500 / 2)
      for (const jurisdiction of ['canton', 'bund'] as const) {
        expect(getChildAllocation(input(CANTON.TI, 50000, 0), jurisdiction)).toMatchObject({
          family: true,
          deduction: 1,
          insurance: 1
        });
        expect(getChildAllocation(input(CANTON.TI, 0, 50000), jurisdiction).deduction).toBe(0);
        expect(getChildAllocation(input(CANTON.TI, 50000, 6799), jurisdiction).deduction).toBe(1);
        expect(getChildAllocation(input(CANTON.TI, 50000, 11500), jurisdiction).deduction).toBe(
          0.5
        );
      }
      // between the two halves: enough for the federal deduction, not for the cantonal one
      expect(getChildAllocation(input(CANTON.TI, 50000, 6800), 'bund').deduction).toBe(0.5);
      expect(getChildAllocation(input(CANTON.TI, 50000, 6800), 'canton').deduction).toBe(1);
      expect(getChildAllocation(input(CANTON.TI, 50000, 11499), 'canton').deduction).toBe(1);
      // the practice of TI is not the one of the other cantons
      expect(getChildAllocation(input(CANTON.ZH, 50000, 0), 'bund').deduction).toBe(0.5);
    });

    test('nothing is kept between calculations, unless a request hands its inputs over', () => {
      // BE: the whole deduction beside a parent without a taxable income
      const partner = person(5000, 'gross');
      const bern = {
        ...input(CANTON.BE, 80000),
        jointChildren: { role: 'main' as const, partner }
      };
      expect(getChildAllocation(bern, 'canton').deduction).toBe(1);
      partner.income = 40000;
      expect(getChildAllocation(bern, 'canton').deduction).toBe(0.5);
      // a frozen person with deductions that can still change is judged again as well
      const deductions = { otherDeductions: 0 };
      const frozen = Object.freeze({ ...person(20000, 'gross'), deductions });
      const ticino = {
        ...input(CANTON.TI, 80000),
        children: 1,
        childrenAges: [10],
        jointChildren: { role: 'main' as const, partner: frozen }
      };
      expect(getChildAllocation(ticino, 'canton').deduction).toBe(0.5);
      deductions.otherDeductions = 7000;
      expect(getChildAllocation(ticino, 'canton').deduction).toBe(1);

      // a request that hands its inputs over: they are frozen with everything in them
      const { partners } = marriageTaxpayers({
        year: YEAR,
        incomes: [95000, 5000],
        children: 2,
        wealth: 0,
        confession: 'other'
      });
      expect(Object.isFrozen(partners[0].persons[0])).toBe(false);
      keepParentIncomes(partners);
      for (const kept of [partners[0].persons[0], partners[0].jointChildren!.partner]) {
        expect(Object.isFrozen(kept)).toBe(true);
        expect(Object.isFrozen(kept.deductions ?? {})).toBe(kept.deductions !== undefined);
        expect(() => ((kept as { income: number }).income = 1)).toThrow(TypeError);
      }
      const first = { ...partners[0], locationId: 0, cantonId: CANTON.BE } as TaxInput;
      expect(getChildAllocation(first, 'canton').deduction).toBe(1);
      expect(getChildAllocation(first, 'canton').deduction).toBe(1);
    });

    test('inputs handed over are frozen with everything in them, also inside a frozen object', () => {
      // a partner frozen at the surface only: its deductions could still change behind the cache
      const shared = { otherDeductions: 0 };
      const own: { otherDeductions: number; self?: unknown } = { otherDeductions: 0 };
      // an object that contains itself ends the walk
      own.self = own;
      const partner = Object.freeze({ ...person(20000, 'gross'), deductions: shared });
      const kept = {
        ...input(CANTON.TI, 80000),
        children: 1,
        childrenAges: [10],
        persons: Object.freeze([Object.freeze({ ...person(80000, 'gross'), deductions: own })]),
        jointChildren: Object.freeze({ role: 'main' as const, partner })
      } as unknown as TaxInput;
      // the other side of the couple: the same two persons, reached through frozen objects only
      const second = {
        persons: Object.freeze([partner]) as unknown as TaxInput['persons'],
        jointChildren: { role: 'other' as const, partner: kept.persons[0] }
      };
      expect(Object.isFrozen(shared)).toBe(false);
      expect(Object.isFrozen(own)).toBe(false);
      keepParentIncomes([kept, second]);
      for (const inside of [shared, own, second.jointChildren]) {
        expect(Object.isFrozen(inside)).toBe(true);
      }
      expect(() => (shared.otherDeductions = 7000)).toThrow(TypeError);
      expect(() => (own.otherDeductions = 7000)).toThrow(TypeError);
      // so what is kept for the request is what the inputs say
      expect(getChildAllocation(kept, 'canton').deduction).toBe(0.5);
      expect(getChildAllocation(kept, 'canton').deduction).toBe(0.5);
    });

    test('reactive state in the inputs is never frozen: such inputs are not kept', () => {
      // the state of a page, inside a partner that is frozen at the surface
      const state = reactive({ otherDeductions: 0 });
      const shown = computed(() => state.otherDeductions);
      const partner = Object.freeze({ ...person(20000, 'gross'), deductions: state });
      const first = { ...person(80000, 'gross'), deductions: { otherDeductions: 0 } };
      const ticino = {
        ...input(CANTON.TI, 80000),
        children: 1,
        childrenAges: [10],
        persons: [first],
        jointChildren: { role: 'main' as const, partner }
      } as TaxInput;
      // plain inputs of the same request, listed before the reactive one
      const plain = {
        persons: [{ ...person(50000, 'gross'), deductions: { otherDeductions: 0 } }],
        jointChildren: { role: 'other' as const, partner: first }
      };
      expect(keepParentIncomes([plain, ticino])).toBe(false);
      // nothing of the request was frozen, at any depth: not the state, not the plain parts
      expect(isReactive(state)).toBe(true);
      for (const inside of [
        toRaw(state),
        first,
        first.deductions,
        ticino.persons,
        ticino.jointChildren,
        plain.persons,
        plain.persons[0],
        plain.persons[0].deductions,
        plain.jointChildren
      ]) {
        expect(Object.isFrozen(inside)).toBe(false);
      }
      // the page still owns its state, and the engine follows it (nothing is kept)
      expect(getChildAllocation(ticino, 'canton').deduction).toBe(0.5);
      state.otherDeductions = 7000;
      expect(shown.value).toBe(7000);
      expect(getChildAllocation(ticino, 'canton').deduction).toBe(1);

      // the same for state at the top, for a read-only view of it and for objects that are
      // not plain data
      const persons = reactive([person(80000, 'gross')]);
      const others: unknown[] = [
        { persons, jointChildren: { role: 'main', partner: person(20000, 'gross') } },
        {
          persons: [person(80000, 'gross')],
          jointChildren: readonly(reactive({ role: 'main', partner: person(20000, 'gross') }))
        },
        {
          persons: [person(80000, 'gross')],
          jointChildren: {
            role: 'main',
            partner: { ...person(20000, 'gross'), since: new Date(0) }
          }
        }
      ];
      for (const other of others) {
        const given = other as Pick<TaxInput, 'persons' | 'jointChildren'>;
        expect(keepParentIncomes([given])).toBe(false);
        expect(Object.isFrozen(toRaw(given.persons))).toBe(false);
        expect(Object.isFrozen(toRaw(given.persons)[0])).toBe(false);
        expect(Object.isFrozen(toRaw(given.jointChildren!).partner)).toBe(false);
      }
      persons[0].income = 90000;
      expect(toRaw(persons)[0].income).toBe(90000);
      // plain inputs are kept
      const { partners } = marriageTaxpayers({
        year: YEAR,
        incomes: [95000, 5000],
        children: 2,
        wealth: 0,
        confession: 'other'
      });
      expect(keepParentIncomes(partners)).toBe(true);
    });
  });
});
