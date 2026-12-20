import { beforeAll, describe, expect, test } from 'vitest';
import {
  calculateTaxes,
  calculateTaxesBatch,
  isTaxDataPreloaded,
  preloadTaxData,
  TaxInputError
} from '..';
import { EstvFixtureCase } from '../estv/fixtures';
import { calculateTaxesForTarif, getRateDeterminingIncome, getTaxTarifGroup } from '../tarif';
import { getTaxTarifTable, hasMunicipalTarif, loadTaxTarifs } from '../tarif/provider';
import { buildProgressionBrackets } from '../progression';
import { TaxTarifGroupWithFallback } from '../tarif/types';
import { TaxInput, TaxInputPerson } from '../typesClient';
import { isKnownEstvDeviation } from './estvKnownDeviations';
import { chf, floor100, roundChf, roundChfHalfEven, toAmount } from '../../utils/money';

/** Regression tests of the review of the synchronous core (PR #14) */

const person = (income: number, incomeType: TaxInputPerson['incomeType'] = 'taxable') => ({
  age: 40,
  confession: 'other' as const,
  incomeType,
  income
});

const married = (income: number): Partial<TaxInput> => ({
  relationship: 'm',
  persons: [person(income), person(0)]
});

const input = (o: Partial<TaxInput>): TaxInput => ({
  calculationType: 'incomeAndWealth',
  relationship: 's',
  locationId: 261,
  cantonId: 26,
  year: 2026,
  children: 0,
  fortune: 0,
  persons: [person(0)],
  ...o
});

describe('input validation', () => {
  test('identifiers must be numbers (the data caches are keyed by number)', async () => {
    await expect(calculateTaxes(input({ year: '2026' as unknown as number }))).rejects.toThrow(
      'Invalid tax year'
    );
    await expect(calculateTaxes(input({ cantonId: '26' as unknown as number }))).rejects.toThrow(
      'Invalid canton'
    );
    // a valid request afterwards is not affected
    expect((await calculateTaxes(input({ persons: [person(80000)] }))).taxesTotal).toBeGreaterThan(
      0
    );
  });

  test('unsupported years are rejected', async () => {
    await expect(calculateTaxes(input({ year: 2009 }))).rejects.toThrow(
      'Tax year 2009 is not supported'
    );
  });

  test('taxable incomes can not be combined with gross / net incomes', async () => {
    await expect(
      calculateTaxes(
        input({ relationship: 'm', persons: [person(100000, 'gross'), person(0, 'taxable')] })
      )
    ).rejects.toThrow('Taxable incomes can not be combined with gross or net incomes');
  });

  test('isTaxDataPreloaded is false for an unknown municipality', async () => {
    await calculateTaxes(input({ persons: [person(1000)] }));
    expect(isTaxDataPreloaded(input({}))).toBe(true);
    expect(isTaxDataPreloaded(input({ locationId: 999999 }))).toBe(false);
  });

  test('an unknown municipality is an invalid input with its batch index, cold and warm', async () => {
    const bad = input({ locationId: 999999 });
    await expect(calculateTaxesBatch([bad])).rejects.toThrow('Input 0: Municipality 999999');
    await calculateTaxes(input({ persons: [person(1000)] })); // warm cache of the canton
    await expect(calculateTaxesBatch([input({}), bad])).rejects.toThrow(
      'Input 1: Municipality 999999'
    );
    await expect(preloadTaxData(bad)).rejects.toThrow('Municipality 999999');
  });

  test('batch errors name the failing input', async () => {
    await expect(calculateTaxesBatch([input({}), input({ year: 2009 })])).rejects.toThrow(
      'Input 1: Tax year 2009 is not supported'
    );
  });

  // PR #32 review: unsupported combinations of year and calculation type are invalid inputs
  // (HTTP 400, with the batch index), checked before any data is loaded. Pension capital: defined
  // from 2010, BL from 2014 (conversion table of § 36 before 2014 not found)
  test('pension capital of an unsupported canton year is an invalid input with its batch index', async () => {
    const capital = (year: number, cantonId = 26, locationId = 261) =>
      input({
        calculationType: 'capital',
        cantonId,
        locationId,
        year,
        fortune: 100000,
        persons: [person(0)]
      });
    for (const year of [2010, 2013]) {
      await expect(calculateTaxes(capital(year, 5, 2761))).rejects.toThrow(TaxInputError);
      await expect(calculateTaxesBatch([input({}), capital(year, 5, 2761)])).rejects.toThrow(
        `Input 1: Pension capital taxes are not available for the tax year ${year} in canton 5 (supported from 2014)`
      );
    }
    expect((await calculateTaxes(capital(2014, 5, 2761))).taxesTotal).toBeGreaterThan(0);
    for (const year of [2010, 2021, 2022]) {
      expect((await calculateTaxes(capital(year))).taxesTotal).toBeGreaterThan(0);
    }
  });

  test('2027: gross incomes only where ESTV published the deductions', async () => {
    const gross2027 = (cantonId: number, locationId: number, incomeType: 'gross' | 'taxable') =>
      input({ year: 2027, cantonId, locationId, persons: [person(80000, incomeType)] });
    await expect(calculateTaxesBatch([gross2027(26, 261, 'gross')])).rejects.toThrow(
      'Input 0: Deductions for tax year 2027 (canton 26) are not available'
    );
    await expect(calculateTaxes(gross2027(26, 261, 'gross'))).rejects.toThrow(TaxInputError);
    expect((await calculateTaxes(gross2027(26, 261, 'taxable'))).taxesTotal).toBeGreaterThan(0);
    expect((await calculateTaxes(gross2027(12, 1061, 'gross'))).taxesTotal).toBeGreaterThan(0);
  });

  test('pension capital does not require personal taxes', async () => {
    const result = await calculateTaxes(
      input({ calculationType: 'capital', locationId: 66, fortune: 200000, persons: [person(0)] })
    );
    expect(result.taxesTotal).toBeGreaterThan(0);
    expect(result.taxesPersonnel).toBe(0);
  });
});

describe('calculation', () => {
  test('exact splitting: the divided income is not rounded (SO, Egerkingen 2026)', async () => {
    // (23'763 / 1.9 - 12'400) * 4.5 % * 1.9 * 104 % = 9.5004 -> 10
    const result = await calculateTaxes(
      input({ locationId: 2401, cantonId: 18, ...married(23763) })
    );
    expect(result.taxesIncomeCanton).toBe(10);
  });

  describe('[FR-LICD-37] minimum tax 2022: only if below the threshold by the social deductions', () => {
    beforeAll(() => loadTaxTarifs(7, 2022));
    const simpleTax = (incomeBeforeSocialDeductions?: number) =>
      calculateTaxesForTarif(7, 2022, getTaxTarifGroup('s', 0), 'EINKOMMENSSTEUER', chf(3000), {
        incomeBeforeSocialDeductions
      });

    test('taxable income: applied as the ESTV calculator', () => expect(simpleTax()).toBe(50));
    test('below the threshold by the social deductions', () => expect(simpleTax(6000)).toBe(50));
    test('below the threshold without social deductions', () => expect(simpleTax(3000)).toBe(0));
    test('no gross income, no tax', async () => {
      const result = await calculateTaxes(
        input({ year: 2022, locationId: 2196, cantonId: 7, persons: [person(0, 'gross')] })
      );
      expect(result.taxesIncomeCanton + result.taxesIncomeCity).toBe(0);
    });
  });

  test('a modified tarif group array resolves the tarif of its content', () => {
    const group = ['LEDIG_ALLEINE'] as unknown as TaxTarifGroupWithFallback;
    const [single] = getTaxTarifTable(26, 2026, 'EINKOMMENSSTEUER', group);
    (group as unknown as string[])[0] = 'VERHEIRATET';
    const [modified] = getTaxTarifTable(26, 2026, 'EINKOMMENSSTEUER', group);
    const [marriedTarif] = getTaxTarifTable(26, 2026, 'EINKOMMENSSTEUER', ['VERHEIRATET']);
    expect(modified).toBe(marriedTarif);
    expect(modified).not.toBe(single);
    expect(Object.isFrozen(getTaxTarifGroup('m', 0))).toBe(true);
  });
});

describe('pillar 3a', () => {
  const pillar3a = async (
    persons: TaxInputPerson[],
    relationship: TaxInput['relationship'] = 's'
  ) => {
    const result = await calculateTaxes(input({ relationship, persons }));
    return result.details.deductionsIncome
      .filter((d) => d.id === 'S3a_EK')
      .map((d) => [d.target, d.amountBund]);
  };
  const earner = (
    income: number,
    pillar: number,
    o: Partial<TaxInputPerson> = {}
  ): TaxInputPerson => ({
    ...person(income, 'net'),
    deductions: { pillar3a: pillar },
    ...o
  });

  test("with a pension fund (default): up to 7'258 (2026), also without employee contributions", async () => {
    expect(await pillar3a([earner(100000, 7258)])).toEqual([['P1', 7258]]);
    await expect(pillar3a([earner(100000, 9000, { pkDeduction: 0 })])).rejects.toThrow(
      'exceeds the maximum of 7258'
    );
  });

  test("without a pension fund: 20 % of the earned income, max. 36'288", async () => {
    expect(await pillar3a([earner(100000, 15000, { pensionFund: false })])).toEqual([
      ['P1', 15000]
    ]);
    // gross: salary less AHV/IV/EO (5.3 %) and ALV (1.1 %), not less NBU: 20 % of 93'600
    expect(
      await pillar3a([earner(100000, 18720, { incomeType: 'gross', pensionFund: false })])
    ).toEqual([['P1', 18720]]);
    // compared at Rappen: 20 % of 20'003 = 4'000.60
    expect(await pillar3a([earner(20003, 4000.5, { pensionFund: false })])).toEqual([
      ['P1', 4000.5]
    ]);
  });

  test('amounts above the maximum are rejected (e.g. catch-up payments)', async () => {
    await expect(pillar3a([earner(100000, 14516)])).rejects.toThrow('exceeds the maximum of 7258');
    await expect(pillar3a([earner(50000, 15000, { pensionFund: false })])).rejects.toThrow(
      'exceeds the maximum of 10000'
    );
  });

  test('only with earned income and until 5 years after the AHV reference age', async () => {
    await expect(pillar3a([earner(100000, 0), earner(0, 7258)], 'm')).rejects.toThrow(
      'Pillar 3a contribution of person 2 without earned income'
    );
    // men: reference age 65, contributions in the year of the 70th birthday
    expect(await pillar3a([earner(100000, 7000, { age: 70 })])).toEqual([['P1', 7000]]);
    await expect(pillar3a([earner(100000, 7000, { age: 71 })])).rejects.toThrow(
      'more than 5 years after the AHV reference age'
    );
    // woman born 1956: reference age 64 (2020), window ended in 2025
    await expect(pillar3a([earner(100000, 7000, { age: 70, sex: 'female' })])).rejects.toThrow(
      'more than 5 years after the AHV reference age'
    );
    expect(await pillar3a([earner(100000, 7000, { age: 69, sex: 'female' })])).toEqual([
      ['P1', 7000]
    ]);
  });

  test('past the reference age: no ALV, AHV allowance (net income and pillar 3a base)', async () => {
    // 68, CHF 100'000 gross, no pension fund: AHV 5.3 % of 83'200 = 4'409.60, no ALV
    // -> base 95'590.40, 20 % = 19'118.08
    const old = { incomeType: 'gross' as const, age: 68, pensionFund: false, pkDeduction: 0 };
    expect(await pillar3a([earner(100000, 18900, old)])).toEqual([['P1', 18900]]);
    await expect(pillar3a([earner(100000, 19200, old)])).rejects.toThrow(
      'exceeds the maximum of 19118.08'
    );
    const result = await calculateTaxes(
      input({ persons: [{ ...person(100000, 'gross'), age: 68 }] })
    );
    const detail = result.details.grossNetDetails![0];
    expect([detail.ahvIvEo, detail.alv]).toEqual([4410, 0]);
  });

  test('actual payroll contributions (e.g. AHV allowance waived past the reference age)', async () => {
    const waived = {
      incomeType: 'gross' as const,
      age: 68,
      pensionFund: false,
      pkDeduction: 0,
      payrollContributions: { ahvIvEo: 5300, alv: 0 }
    };
    // base 100'000 - 5'300 = 94'700, 20 % = 18'940
    await expect(pillar3a([earner(100000, 19118.08, waived)])).rejects.toThrow(
      'exceeds the maximum of 18940'
    );
    expect(await pillar3a([earner(100000, 18940, waived)])).toEqual([['P1', 18940]]);
  });

  test("2022: ALV solidarity contribution of 0.5 % above 148'200", async () => {
    const result = await calculateTaxes(
      input({ year: 2022, persons: [{ ...person(160000, 'gross'), pkDeduction: 0 }] })
    );
    // 1.1 % of 148'200 = 1'630.20 + 0.5 % of 11'800 = 59 -> 1'689
    expect(result.details.grossNetDetails![0].alv).toBe(1689);
  });

  test('conflicting inputs and ages in whole years are validated', async () => {
    await expect(
      calculateTaxes(
        input({ persons: [{ ...person(100000, 'gross'), pensionFund: false, pkDeduction: 5000 }] })
      )
    ).rejects.toThrow('without pension fund membership');
    await expect(
      calculateTaxes(input({ persons: [{ ...person(100000), age: 65.22 }] }))
    ).rejects.toThrow('Invalid age of person 1');
  });

  test('the cap uses the contributions in Rappen, the request is compared in Rappen', async () => {
    // 100'050 gross: AHV 5'302.65, ALV 1'100.55 -> 20 % of 93'646.80 = 18'729.36
    const gross = { incomeType: 'gross' as const, pensionFund: false, pkDeduction: 0 };
    expect(await pillar3a([earner(100050, 18729.36, gross)])).toEqual([['P1', 18729.36]]);
    // 20 % of 20'003 = 4'000.60; 4'000.509 -> 4'000.51
    expect(await pillar3a([earner(20003, 4000.509, { pensionFund: false })])).toEqual([
      ['P1', 4000.51]
    ]);
  });

  test('taxable incomes: no pillar 3a deduction, no eligibility check', async () => {
    const result = await calculateTaxes(
      input({ fortune: 100000, persons: [{ ...person(0), deductions: { pillar3a: 1000 } }] })
    );
    expect(result.taxesTotal).toBeGreaterThan(0);
  });

  test('a malformed contribution is an invalid input', async () => {
    await expect(
      calculateTaxes(
        input({
          persons: [{ ...person(1000, 'net'), deductions: { pillar3a: {} as unknown as number } }]
        })
      )
    ).rejects.toThrow('Invalid deductions of person 1: pillar3a');
  });
});

describe('second earner deduction', () => {
  const secondEarner = async (o: Partial<TaxInput>) => {
    const result = await calculateTaxes(input({ relationship: 'm', ...o }));
    const d = result.details.deductionsIncome.find((x) => x.id === 'ZweitVerdiener_EK');
    return { canton: d?.amountCanton ?? 0, bund: d?.amountBund ?? 0 };
  };
  const net = (income: number, deductions?: TaxInputPerson['deductions']) => ({
    ...person(income, 'net'),
    deductions
  });

  test("BE official example: 200'000 / 13'000 with pillar 3a 7'000 -> 4'000 (canton and federal)", async () => {
    // taxinfo BE: qualifying income 13'000 - 2'000 professional expenses - 7'000 pillar 3a
    const both = [net(200000), net(13000, { pillar3a: 7000 })];
    expect(await secondEarner({ locationId: 351, cantonId: 4, persons: both })).toEqual({
      canton: 4000,
      bund: 4000
    });
    // independent of the order of the persons
    expect(
      await secondEarner({ locationId: 351, cantonId: 4, persons: [both[1], both[0]] })
    ).toEqual({ canton: 4000, bund: 4000 });
  });

  test('swapping the spouses with their deductions does not change the taxes', async () => {
    const lower = net(9000, { professionalExpensesSideline: 2000 });
    const a = await calculateTaxes(input({ relationship: 'm', persons: [net(90000), lower] }));
    const b = await calculateTaxes(input({ relationship: 'm', persons: [lower, net(90000)] }));
    expect(b.taxesTotal).toBe(a.taxesTotal);
    expect(b.details.taxableIncomeCanton).toBe(a.details.taxableIncomeCanton);
    expect(b.details.taxableIncomeBund).toBe(a.details.taxableIncomeBund);
  });

  test('BE: limited to the qualifying income of the second earner', async () => {
    const result = await secondEarner({
      locationId: 351,
      cantonId: 4,
      persons: [net(90000), net(1000)]
    });
    expect(result).toEqual({ canton: 0, bund: 0 });
  });

  test('ZH: travel and meal costs reduce the qualifying income', async () => {
    const result = await secondEarner({
      persons: [net(90000), net(12000, { travelExpenses: 3200, mealCosts: 1600 })]
    });
    const expenses = await calculateTaxes(
      input({
        relationship: 'm',
        persons: [net(90000), net(12000, { travelExpenses: 3200, mealCosts: 1600 })]
      })
    );
    const ofP2 = (id: string) =>
      expenses.details.deductionsIncome.find((d) => d.id === id && d.target === 'P2')?.amountBund ??
      0;
    const qualifying = 12000 - ofP2('HauptErw_EK') - ofP2('Fahrkosten_EK') - ofP2('Custom_Meal_EK');
    expect(result.bund).toBe(qualifying);
  });
});

describe('progression matches the calculated taxes', () => {
  const total = (values: number[]) => values.reduce((acc, v) => acc + v, 0);
  const net = (income: number) => [person(income, 'net')];

  test.each([
    {
      name: 'SZ municipal tarif (Einsiedeln)',
      locationId: 1301,
      cantonId: 19,
      ...married(1200000)
    },
    { name: 'AG splitting, odd income (Aarau)', locationId: 4001, cantonId: 1, ...married(25100) },
    { name: 'ZH (Zürich)', locationId: 261, cantonId: 26, ...married(150000) },
    {
      name: 'ZH, 2 children (federal child reduction)',
      locationId: 261,
      cantonId: 26,
      children: 2,
      ...married(100000)
    },
    {
      name: 'ZH, open top band (2 billion)',
      locationId: 261,
      cantonId: 26,
      ...married(2000000000)
    },
    {
      name: 'BL formula, church (Aesch)',
      locationId: 2761,
      cantonId: 5,
      persons: [{ ...person(125000), confession: 'roman' as const }]
    },
    {
      name: 'VD, 2 children (quotient 2.8)',
      locationId: 5401,
      cantonId: 23,
      children: 2,
      ...married(2800)
    },
    { name: 'VS minimum tax (Brig-Glis)', locationId: 6002, cantonId: 24, persons: [person(3000)] },
    {
      name: 'FR 2022 net income, minimum rules',
      year: 2022,
      locationId: 2196,
      cantonId: 7,
      persons: net(15000)
    },
    {
      name: 'FR 2022 net income, 1 child',
      year: 2022,
      locationId: 2196,
      cantonId: 7,
      children: 1,
      persons: net(9000)
    }
  ] as (Partial<TaxInput> & { name: string })[])('$name', async ({ name: _, ...o }) => {
    const result = await calculateTaxes(input({ fortune: 800000, includeProgression: true, ...o }));
    const p = result.progression!;
    const incomeTaxes =
      result.taxesIncomeCanton + result.taxesIncomeCity + result.taxesIncomeChurch;
    expect(total(p.cantonIncome!.brackets.map((b) => b.taxInBracket))).toBeCloseTo(incomeTaxes, 6);
    expect(total(p.cantonIncome!.brackets.map((b) => b.amountInBracket))).toBeCloseTo(
      result.details.taxableIncomeCanton,
      6
    );
    expect(total(p.cantonFortune!.brackets.map((b) => b.taxInBracket))).toBeCloseTo(
      result.taxesFortuneCanton + result.taxesFortuneCity + result.taxesFortuneChurch,
      6
    );
    expect(total(p.bund!.brackets.map((b) => b.taxInBracket))).toBeCloseTo(
      result.taxesIncomeBund,
      6
    );
    expect(total(p.overall!.brackets.map((b) => b.taxInBracket))).toBeCloseTo(
      incomeTaxes + result.taxesIncomeBund,
      6
    );
  });

  test.each([
    {
      name: 'VS indexation, single (Brig-Glis)',
      locationId: 6002,
      cantonId: 24,
      persons: [person(100000)]
    },
    {
      name: 'VS indexation, married (Brig-Glis)',
      locationId: 6002,
      cantonId: 24,
      ...married(100000)
    },
    {
      name: 'VD child cap, 4 children',
      locationId: 5401,
      cantonId: 23,
      children: 4,
      ...married(300000)
    },
    { name: 'SZ municipal tarif', locationId: 1301, cantonId: 19, ...married(250000) },
    { name: 'ZH', locationId: 261, cantonId: 26, persons: [person(100000)] }
  ] as (Partial<TaxInput> & { name: string })[])(
    'bracket bounds are the taxable incomes where a tarif row starts: $name',
    async ({ name: _, ...o }) => {
      const taxInput = input({ includeProgression: true, ...o });
      const result = await calculateTaxes(taxInput);
      const p = result.progression!.cantonIncome!;
      const group = getTaxTarifGroup(taxInput.relationship, taxInput.children);
      const targets = hasMunicipalTarif(taxInput.cantonId, 2026, 'EINKOMMENSSTEUER')
        ? (['KANTON', 'GEMEINDE'] as const)
        : (['KANTON'] as const);
      const rowStarts = targets.map((target) => {
        const [tarif] = getTaxTarifTable(
          taxInput.cantonId,
          2026,
          'EINKOMMENSSTEUER',
          group,
          target
        );
        const starts = buildProgressionBrackets(0, tarif).map((b) => b.lowerBound);
        const rateIncome = (x: number) =>
          getRateDeterminingIncome(taxInput.cantonId, 2026, group, 'EINKOMMENSSTEUER', x, {
            children: taxInput.children,
            locationId: taxInput.locationId,
            target
          });
        return { starts, rateIncome };
      });
      for (const b of p.brackets.filter((b) => b.lowerBound > 0)) {
        const crossesARow = rowStarts.some(({ starts, rateIncome }) =>
          starts.some(
            (start) =>
              (rateIncome(b.lowerBound) >= start && rateIncome(b.lowerBound - 1) < start) ||
              // uniform top rates: above the threshold
              (rateIncome(b.lowerBound) > start && rateIncome(b.lowerBound - 1) <= start)
          )
        );
        expect(crossesARow, `bound ${b.lowerBound}`).toBe(true);
      }
      // the next bound is the next row start above the income
      const next = p.brackets[p.currentBracketIndex + 1];
      if (next)
        expect(p.amountToNextBracket).toBe(next.lowerBound - result.details.taxableIncomeCanton);
    }
  );

  test.each([
    { name: 'FR married', locationId: 2196, cantonId: 7, ...married(50000) },
    { name: 'BL single', locationId: 2761, cantonId: 5, persons: [person(50000)] },
    { name: 'BL married', locationId: 2761, cantonId: 5, ...married(50000) },
    {
      name: 'VD married, 2 children',
      locationId: 5401,
      cantonId: 23,
      children: 2,
      ...married(50000)
    }
  ] as (Partial<TaxInput> & { name: string })[])(
    'rate tarifs: the first positive bound is the first income with a simple tax: $name',
    async ({ name: _, ...o }) => {
      const taxInput = input({ includeProgression: true, ...o });
      const result = await calculateTaxes(taxInput);
      const group = getTaxTarifGroup(taxInput.relationship, taxInput.children);
      const tax = (x: number) =>
        calculateTaxesForTarif(taxInput.cantonId, 2026, group, 'EINKOMMENSSTEUER', chf(x), {
          children: taxInput.children,
          locationId: taxInput.locationId
        });
      let first = 1;
      while (tax(first) <= 0) first += 1;
      const bounds = result.progression!.cantonIncome!.brackets.map((b) => b.lowerBound);
      expect(tax(first - 1)).toBe(0);
      expect(bounds).toContain(first);
      expect(bounds.filter((b) => b > 0 && b < first)).toEqual([]);
    }
  );

  test("SZ: the uniform top rate starts above the threshold (single: 433'600 / 258'900)", async () => {
    const result = await calculateTaxes(
      input({ locationId: 1301, cantonId: 19, persons: [person(500000)], includeProgression: true })
    );
    const bounds = result.progression!.cantonIncome!.brackets.map((b) => b.lowerBound);
    expect(bounds).toContain(433600);
    expect(bounds).toContain(258900);
    // 433'500: start of the cantonal top band (not a bound); 258'800 is the start of a regular
    // cantonal row (7 %), the municipal uniform top rate starts above it
    expect(bounds).not.toContain(433500);
  });

  test('VD: bracket bounds after the rounding of the divided income (married, 2 children)', async () => {
    const result = await calculateTaxes(
      input({
        locationId: 5401,
        cantonId: 23,
        children: 2,
        ...married(2800),
        includeProgression: true
      })
    );
    const bounds = result.progression!.cantonIncome!.brackets.map((b) => b.lowerBound);
    // tarif row 1'600: 4'500 / 2.8 = 1'607 -> 1'600 (4'480 / 2.8 = 1'600, but 4'400 after rounding)
    expect(bounds).toContain(4500);
    expect(bounds).not.toContain(4480);
  });
});

describe('money: exact decimal rounding on both sides of a boundary', () => {
  test.each([
    ['chf(10000000.07499999)', () => chf(10000000.07499999), 10000000.07],
    ['chf(10000000.075)', () => chf(10000000.075), 10000000.08],
    ['chf(-10000000.07500001)', () => chf(-10000000.07500001), -10000000.08],
    ['chf(-10000000.075) half up', () => chf(-10000000.075), -10000000.07],
    ['chf(1.005)', () => chf(1.005), 1.01],
    ['roundChf(-2.5)', () => roundChf(-2.5), -2],
    ['roundChf(652.4999999999999) noise', () => roundChf(652.4999999999999), 653],
    ['halfEven(10000000.08500001)', () => roundChfHalfEven(10000000.08500001, 2), 10000000.09],
    ['halfEven(2.5)', () => roundChfHalfEven(2.5), 2],
    ['halfEven(3.5)', () => roundChfHalfEven(3.5), 4],
    ['halfEven(-2.5)', () => roundChfHalfEven(-2.5), -2],
    ['toAmount(10000000.075)', () => toAmount(10000000.075), 10000000.08],
    ['toAmount(652.4999999999999)', () => toAmount(652.4999999999999), 652.5],
    ['toAmount(0.1 + 0.2)', () => toAmount(0.1 + 0.2), 0.3],
    ['floor100(99.999999)', () => floor100(99.999999), 0],
    ['floor100(299.99999999999994) noise', () => floor100(299.99999999999994), 300],
    ['floor100(-0.000001)', () => floor100(-0.000001), -100],
    ['floor100(-1e-12) noise', () => floor100(-1e-12), 0],
    ['floor100(-12345)', () => floor100(-12345), -12400],
    ['chf(500000000000001) large integer', () => chf(500000000000001), 500000000000001],
    ['chf(-500000000000001)', () => chf(-500000000000001), -500000000000001],
    ['halfEven(4.999999999999994e-8, 7)', () => roundChfHalfEven(4.999999999999994e-8, 7), 0],
    ['halfEven(5e-8, 7) tie', () => roundChfHalfEven(5e-8, 7), 0],
    ['roundChf(1.5e-7, 7)', () => roundChf(1.5e-7, 7), 2e-7],
    [
      'halfEven(2.8891047642907353e-7, 22) exponent notation',
      () => roundChfHalfEven(2.8891047642907353e-7, 22),
      2.889104764290735e-7
    ]
  ])('%s', (_, f, expected) => expect(f()).toBe(expected));
});

describe('known ESTV deviations are not too broad', () => {
  // [LU-StG-62] 2022 Entlebuch, 250'000 fortune: ESTV 349 / 458 / 68 (= the 3.5 per mille cap)
  const fixture = {
    location: { TaxLocationID: 0, BfsID: 1002, CantonID: 12, Canton: 'LU', BfsName: 'Entlebuch' },
    scenario: {
      relationship: 's',
      children: 0,
      income: 123456,
      fortune: 250000,
      confession1: 'roman',
      confession2: 'other'
    },
    estv: { taxesFortuneCanton: 349, taxesFortuneCity: 458, taxesFortuneChurch: 68 }
  } as unknown as EstvFixtureCase;

  test('LU fortune tax cap: zero fortune taxes are not accepted', () => {
    const ours = { taxesFortuneCanton: 0, taxesFortuneCity: 0, taxesFortuneChurch: 0 };
    expect(isKnownEstvDeviation(2022, fixture, 'taxesFortuneCanton', -349, ours)).toBe(false);
    expect(isKnownEstvDeviation(2024, fixture, 'taxesFortuneCanton', -349, ours)).toBe(false);
  });

  test('LU fortune tax cap: a wrong allocation of the cap is not accepted', () => {
    // sum 750 = cap 2024, but not the proportional shares (299 / 393 / 58)
    const ours = { taxesFortuneCanton: 349, taxesFortuneCity: 401, taxesFortuneChurch: 0 };
    expect(isKnownEstvDeviation(2024, fixture, 'taxesFortuneChurch', -68, ours)).toBe(false);
    expect(isKnownEstvDeviation(2024, fixture, 'taxesFortuneCity', -57, ours)).toBe(false);
  });

  test('VS cohabiting: only the rebate is accepted', () => {
    const vs = {
      location: { TaxLocationID: 0, BfsID: 6191, CantonID: 24, Canton: 'VS', BfsName: 'Eggerberg' },
      scenario: {
        relationship: 'c',
        children: 3,
        income: 123456,
        fortune: 0,
        confession1: 'other',
        confession2: 'other'
      },
      estv: { taxesIncomeCity: 9801 }
    } as unknown as EstvFixtureCase;
    expect(
      isKnownEstvDeviation(2022, vs, 'taxesIncomeCity', 4680, { taxesIncomeCity: 14481 })
    ).toBe(true);
    expect(
      isKnownEstvDeviation(2022, vs, 'taxesIncomeCity', 9801, { taxesIncomeCity: 19602 })
    ).toBe(false);
  });

  test('no church tax deviation for households without church members', () => {
    const nw = {
      location: {
        TaxLocationID: 0,
        BfsID: 1501,
        CantonID: 14,
        Canton: 'NW',
        BfsName: 'Beckenried'
      },
      scenario: {
        relationship: 's',
        children: 0,
        income: 1250000,
        fortune: 0,
        confession1: 'other',
        confession2: 'other'
      },
      estv: { taxesIncomeChurch: 0 }
    } as unknown as EstvFixtureCase;
    expect(isKnownEstvDeviation(2026, nw, 'taxesIncomeChurch', 40, { taxesIncomeChurch: 40 })).toBe(
      false
    );
  });

  test('rules use their year and household thresholds', async () => {
    await loadTaxTarifs(14, 2026);
    const fixture = (canton: string, scenario: object, estv: object) =>
      ({
        location: { TaxLocationID: 0, BfsID: 0, CantonID: 0, Canton: canton, BfsName: 'x' },
        scenario: {
          children: 0,
          fortune: 0,
          confession1: 'other',
          confession2: 'other',
          ...scenario
        },
        estv
      }) as unknown as EstvFixtureCase;
    // VS: church tax without a municipal rebate
    const vs = fixture(
      'VS',
      { relationship: 'c', children: 2, income: 0, confession1: 'roman' },
      { taxesIncomeCity: 0, taxesIncomeCanton: 0, taxesIncomeChurch: 0 }
    );
    expect(
      isKnownEstvDeviation(2026, vs, 'taxesIncomeChurch', 3000, {
        taxesIncomeChurch: 3000,
        taxesIncomeCity: 0,
        taxesIncomeCanton: 0
      })
    ).toBe(false);
    // VD: below both child cap thresholds (4 children, 210'000)
    const vd = fixture('VD', { relationship: 'm', children: 4, income: 210000 }, {});
    expect(isKnownEstvDeviation(2026, vd, 'taxesIncomeCity', -1900, {})).toBe(false);
    // NW 2026: below the threshold of 166'000 (single)
    const nw = fixture('NW', { relationship: 's', income: 163000 }, {});
    expect(isKnownEstvDeviation(2026, nw, 'taxesIncomeCanton', 40, {})).toBe(false);
  });

  test('LU fortune tax cap: the capped amount is accepted', () => {
    // 2024: 3.0 per mille = 750
    const ours = { taxesFortuneCanton: 299, taxesFortuneCity: 393, taxesFortuneChurch: 58 };
    expect(isKnownEstvDeviation(2024, fixture, 'taxesFortuneCanton', -50, ours)).toBe(true);
  });
});
