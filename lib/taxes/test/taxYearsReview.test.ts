import { describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import { TaxChildSchoolStage, TaxInput } from '../typesClient';

/** Regression tests of the review of the tax years 2010-2021 (PR #32) */

const input = (o: Partial<TaxInput>): TaxInput => ({
  calculationType: 'incomeAndWealth',
  relationship: 's',
  locationId: 261,
  cantonId: 26,
  year: 2026,
  children: 0,
  fortune: 0,
  persons: [{ age: 40, confession: 'other', incomeType: 'taxable', income: 50000 }],
  ...o
});

describe('[TI-LT-290] TI personal tax by year', () => {
  const lugano = (year: number, ages: number[]) =>
    input({
      year,
      cantonId: 21,
      locationId: 5192,
      relationship: ages.length > 1 ? 'm' : 's',
      persons: ages.map((age) => ({
        age,
        confession: 'other' as const,
        incomeType: 'taxable' as const,
        income: 0
      }))
    });

  test.each([
    // until 2015: 20 CHF from the age of 20
    [2015, [19], 0],
    [2015, [20], 20],
    [2015, [40, 19], 20],
    [2015, [40, 40], 40],
    // from 2016: 40 CHF from the age of 18
    [2016, [18], 40],
    [2016, [17], 0],
    [2016, [40, 40], 80]
  ])('%i, ages %j: %i', async (year, ages, expected) => {
    expect((await calculateTaxes(lugano(year, ages))).taxesPersonnel).toBe(expected);
  });
});

describe('ZG childcare and rent share until 2011 / 2020', () => {
  const baar = (year: number, gross: number, childrenAges: number[], pkDeduction = 0) =>
    input({
      year,
      cantonId: 25,
      locationId: 1701,
      relationship: 's',
      children: childrenAges.length,
      childrenAges,
      persons: [
        {
          age: 40,
          confession: 'other',
          incomeType: 'gross',
          income: gross,
          pensionFund: pkDeduction > 0,
          pkDeduction
        }
      ]
    });
  const deduction = async (i: TaxInput, id: string) =>
    (await calculateTaxes(i)).details.deductionsIncome
      .filter((d) => d.id === id)
      .reduce((acc, d) => acc + d.amountCanton, 0);

  test('2010: own childcare for a child of 15 (under 16), 2012: not (under 15)', async () => {
    expect(await deduction(baar(2010, 50000, [15]), 'EigenBetr_EK')).toBe(3300);
    expect(await deduction(baar(2012, 50000, [15]), 'EigenBetr_EK')).toBe(0);
    expect(await deduction(baar(2012, 50000, [14]), 'EigenBetr_EK')).toBe(6000);
  });

  test('2010: own childcare only up to a Reineinkommen of 76000', async () => {
    expect(await deduction(baar(2010, 60000, [5]), 'EigenBetr_EK')).toBe(3300);
    expect(await deduction(baar(2010, 110000, [5]), 'EigenBetr_EK')).toBe(0);
  });

  // ESTV calculator, Baar, single without children: the rent share up to a gross salary of
  // 90'800 (2010, Reineinkommen 75'981) / 91'400 (2012, 76'326), not from 90'900 / 91'500
  // (pension fund contributions: ESTV's net salaries 81'732, 81'821, 82'088, 82'177)
  test.each([
    [2010, 90800, 3212, true],
    [2010, 90900, 3216, false],
    [2012, 91400, 3234, true],
    [2012, 91500, 3238, false]
  ])('%i, gross %i (pension fund %i): rent share %s', async (year, gross, pk, share) => {
    const amount = await deduction(baar(year, gross, [], pk), 'AbzMiete_EK');
    if (share) expect(amount).toBeGreaterThan(4000);
    else expect(amount).toBeLessThanOrEqual(2000);
  });
});

describe('[LU-StG-62] Luzern 2010: 3.3 per mille cap and relief of the combined burden', () => {
  const hasle = (
    year: number,
    fortune: number,
    income: number,
    incomeType: 'taxable' | 'gross',
    confession: 'roman' | 'other' = 'other'
  ) =>
    input({
      year,
      cantonId: 12,
      locationId: 1005,
      fortune,
      persons: [{ age: 40, confession, incomeType, income }]
    });
  const fortuneTaxes = (r: Awaited<ReturnType<typeof calculateTaxes>>) =>
    r.taxesFortuneCanton + r.taxesFortuneCity + r.taxesFortuneChurch;
  const cantonalTaxes = (r: Awaited<ReturnType<typeof calculateTaxes>>) =>
    fortuneTaxes(r) + r.taxesIncomeCanton + r.taxesIncomeCity + r.taxesIncomeChurch;

  // Hasle, roman catholic, taxable fortune 1 Mio: published rates 2.6 + 0.45 units of 1.125
  // per mille = 3'263, below 3.3 per mille (2010); 3.0 per mille from 2011. ESTV (gross fortune
  // 1 Mio, taxable 950'000): 2010 3'064 (not capped), 2011 2'850 (= 3.0 per mille)
  test.each([
    [2010, 3263],
    [2011, 3000]
  ])('%i: fortune taxes of 1 Mio %i', async (year, expected) => {
    const r = await calculateTaxes(hasle(year, 1000000, 100000, 'taxable', 'roman'));
    expect(fortuneTaxes(r)).toBe(expected);
  });

  // gross 60'000 (Reineinkommen 51'730), fortune 3 Mio (taxable 2'950'000): canton, municipality
  // 7'119 income + 8'628 fortune = 15'748 > 30 % of 51'730 = 15'519: half the excess is relieved
  // (15'633, above the minimum of 4.5 per mille = 13'275). ESTV 2010 applies the same relief
  // (3 Mio: 15'396 -> 15'188 with its Reineinkommen 49'927)
  test('2010: relief of half the burden above 30 % of the Reineinkommen', async () => {
    expect(cantonalTaxes(await calculateTaxes(hasle(2010, 3000000, 60000, 'gross')))).toBe(15633);
  });

  test('2010: no relief below the minimum of 4.5 per mille of the taxable fortune', async () => {
    const r = await calculateTaxes(hasle(2010, 5000000, 60000, 'gross'));
    expect(r.taxesIncomeCanton).toBe(2738);
    expect(r.taxesIncomeCity).toBe(4381);
  });

  test('2010: no relief for taxable incomes (Reineinkommen unknown)', async () => {
    const r = await calculateTaxes(hasle(2010, 3000000, 51730, 'taxable'));
    expect(r.taxesIncomeCanton + r.taxesIncomeCity).toBe(7119);
  });
});

describe('[AR-StG-38] AR child deduction until 2019: school stage, age as fallback', () => {
  const herisau = (year: number, age: number, stage?: TaxChildSchoolStage): TaxInput =>
    input({
      year,
      cantonId: 3,
      locationId: 3001,
      children: 1,
      childrenAges: [age],
      ...(stage ? { childrenSchoolStage: [stage] } : {}),
      persons: [{ age: 40, confession: 'other', incomeType: 'gross', income: 80000 }]
    });
  const childDeduction = async (i: TaxInput) =>
    (await calculateTaxes(i)).details.deductionsIncome
      .filter((d) => d.id.startsWith('SozKind'))
      .reduce((acc, d) => acc + d.amountCanton, 0);

  test.each([
    // "in der schulischen Ausbildung" from the kindergarten (Weisung 2010 § 2.5): the entered
    // school stage
    [2015, 6, 'school', 6000],
    [2015, 5, 'kindergarten', 6000],
    [2015, 4, 'kindergarten', 6000],
    [2015, 7, 'preschool', 5000],
    // without a school stage: ESTV's ages (under 7: 5'000)
    [2015, 6, undefined, 5000],
    [2015, 7, undefined, 6000],
    // adult children in education
    [2019, 20, undefined, 6000]
  ] as [number, number, TaxChildSchoolStage | undefined, number][])(
    '%i, age %i, stage %s: %i',
    async (year, age, stage, expected) => {
      expect(await childDeduction(herisau(year, age, stage))).toBe(expected);
    }
  );
});

describe('[ZG-StG-33-5] ZG rent lump sums: indexed income limits per year', () => {
  const household = (
    year: number,
    gross: number,
    married: boolean,
    childrenAges: number[] = []
  ): TaxInput =>
    input({
      year,
      cantonId: 25,
      locationId: 1701,
      relationship: married ? 'm' : 's',
      children: childrenAges.length,
      childrenAges,
      persons: [
        { age: 40, confession: 'other', incomeType: 'gross', income: gross },
        ...(married
          ? [{ age: 40, confession: 'other' as const, incomeType: 'gross' as const, income: 0 }]
          : [])
      ]
    });
  // rent deduction and Reineinkommen (net income less the deductions before the social ones)
  const rentAndReine = async (i: TaxInput) => {
    const { details } = await calculateTaxes(i);
    const rent = details.deductionsIncome
      .filter((d) => d.id === 'AbzMiete_EK')
      .reduce((acc, d) => acc + d.amountCanton, 0);
    const other = details.deductionsIncome
      .filter((d) => !d.id.startsWith('Soz') && !['AbzMiete_EK', 'EigenBetr_EK'].includes(d.id))
      .reduce((acc, d) => acc + d.amountCanton, 0);
    const ownChildcare = details.deductionsIncome
      .filter((d) => d.id === 'EigenBetr_EK')
      .reduce((acc, d) => acc + d.amountCanton, 0);
    return { rent, ownChildcare, reine: details.netIncomeCanton - other };
  };

  // ESTV calculator, Baar: the lump sum up to exactly the limit (Reineinkommen), 0 one franc above;
  // 2013-2019: Formular SV 2019 p. 4, 2020: Wegleitung 2020 code 407
  const limits: [number, number, number][] = [
    [2012, 90000, 180000],
    [2013, 90200, 180400],
    [2014, 90200, 180400],
    [2015, 90200, 180400],
    [2016, 90200, 180400],
    [2017, 90200, 180400],
    [2018, 90200, 180400],
    [2019, 90200, 180400],
    [2020, 90500, 181000]
  ];
  test.each(limits)(
    '%i: 2000 up to %i (single), 4000 up to %i (married)',
    async (year, single, family) => {
      for (const [married, limit, amount] of [
        [false, single, 2000],
        [true, family, 4000]
      ] as [boolean, number, number][]) {
        // the gross salary where the lump sum ends
        let lo = married ? 190000 : 95000;
        let hi = married ? 240000 : 120000;
        expect((await rentAndReine(household(year, lo, married))).rent).toBe(amount);
        expect((await rentAndReine(household(year, hi, married))).rent).toBe(0);
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if ((await rentAndReine(household(year, mid, married))).rent === amount) lo = mid;
          else hi = mid;
        }
        const below = await rentAndReine(household(year, lo, married));
        const above = await rentAndReine(household(year, hi, married));
        expect(below.reine).toBeLessThanOrEqual(limit);
        expect(below.reine).toBeGreaterThan(limit - 2);
        expect(above.reine).toBeGreaterThan(limit);
      }
    }
  );

  // ESTV 2020, Baar, single parent with a child of 8, gross 211'000: Reineinkommen 181'512 >
  // 181'000, no rent deduction although the own childcare (6'000) would bring it below the limit:
  // the limit applies to the Reineinkommen before the social deductions (Wegleitung code 407)
  test('2020: single parent with own childcare: the limit before the own childcare', async () => {
    const parent = (gross: number) => household(2020, gross, false, [8]);
    let lo = 190000;
    let hi = 240000;
    expect((await rentAndReine(parent(lo))).rent).toBe(4000);
    expect((await rentAndReine(parent(hi))).rent).toBe(0);
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if ((await rentAndReine(parent(mid))).rent === 4000) lo = mid;
      else hi = mid;
    }
    const below = await rentAndReine(parent(lo));
    const above = await rentAndReine(parent(hi));
    expect([below.ownChildcare, above.ownChildcare]).toEqual([6000, 6000]);
    expect(below.reine).toBeLessThanOrEqual(181000);
    expect(below.reine).toBeGreaterThan(181000 - 2);
    expect(above.reine).toBeGreaterThan(181000);
    // the review case: Reineinkommen about 181'500, after the own childcare about 175'500
    let gross = hi;
    while ((await rentAndReine(parent(gross))).reine < 181500) gross += 100;
    const r = await rentAndReine(parent(gross));
    expect(r.reine - r.ownChildcare).toBeLessThan(181000);
    expect(r.rent).toBe(0);
  });

  test('2020: single with a Reineinkommen of 90485 gets the lump sum (review example)', async () => {
    let lo = 95000;
    let hi = 120000;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if ((await rentAndReine(household(2020, mid, false))).reine <= 90485) lo = mid;
      else hi = mid;
    }
    const r = await rentAndReine(household(2020, lo, false));
    expect(r.reine).toBeGreaterThan(90480);
    expect(r.rent).toBe(2000);
  });
});
