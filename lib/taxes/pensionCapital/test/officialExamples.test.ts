import { describe, expect, test } from 'vitest';
import {
  calculatePensionCapitalSimpleTax,
  calculatePensionCapitalTaxes,
  getPensionCapitalBeneficiaries
} from '..';
import { getPensionCapitalDefinition } from '../provider';
import { getConversionRate } from '../conversionTable';
import { preloadTaxData } from '../../data/preload';
import { validateTaxInput } from '../../helpers';
import { TaxConfession, TaxInput, TaxInputPerson, TaxRelationship } from '../../typesClient';

/**
 * Acceptance cases with the official values of the law audit (docs/research/law-audit-2026.md):
 * TI Circolare 3/2009 example, SCC Valais capital calculator (Agarn), statutory tariffs.
 * The output components are whole francs (convention); the official amounts in Rappen are compared
 * with the unrounded simple tax where the cantonal Steuerfuss is 100 %.
 */

type Person = Partial<TaxInputPerson>;

const person = (p: Person = {}): TaxInputPerson => ({
  age: 65,
  confession: 'other',
  income: 0,
  incomeType: 'taxable',
  ...p
});

const input = (
  cantonId: number,
  locationId: number,
  fortune: number,
  persons: Person[] = [{}],
  options: {
    relationship?: TaxRelationship;
    year?: number;
    children?: number;
    childrenConfessions?: TaxConfession[];
  } = {}
): TaxInput => ({
  calculationType: 'capital',
  relationship: options.relationship ?? (persons.length === 2 ? 'm' : 's'),
  children: options.children ?? options.childrenConfessions?.length ?? 0,
  ...(options.childrenConfessions && { childrenConfessions: options.childrenConfessions }),
  fortune,
  year: options.year ?? 2026,
  cantonId,
  locationId,
  persons: persons.map(person)
});

/** Rounded to CHF 0.05 (official payable amounts of VS) */
const round05 = (amount: number) => Math.round(amount * 20) / 20;

const TI = 21;
const VS = 24;
const BS = 6;
const BL = 5;
const NE = 13;
const UR = 22;
const VD = 23;
const AGARN = 6101;

describe('federal conversion table', () => {
  test.each([
    [51, 'male', 35.66],
    [44, 'female', 30.85],
    [65, 'male', 50.77],
    [65, 'female', 46.67],
    [60, 'male', 43.78],
    [60, 'female', 40.84],
    [0, 'male', 22.7],
    [104, 'female', 535.6]
  ] as const)('age %i %s: %f per 1000', (age, sex, expected) => {
    expect(getConversionRate(age, sex)).toBe(expected);
  });

  test('unknown sex: male column (assumption), ages above 104: value of 104', () => {
    expect(getConversionRate(65, undefined)).toBe(50.77);
    expect(getConversionRate(110, 'male')).toBe(451.05);
  });
});

describe('beneficiaries', () => {
  test('without amounts per person the whole capital is received by person 1', () => {
    const taxInput = input(TI, 5001, 100000, [{ age: 60 }, { age: 55, sex: 'female' }]);
    expect(getPensionCapitalBeneficiaries(taxInput)).toEqual([
      { capital: 100000, age: 60, sex: undefined, personIndex: 0 }
    ]);
  });

  test('amounts per person', () => {
    const taxInput = input(TI, 5001, 100000, [{ capital: 0 }, { capital: 100000, age: 50 }]);
    expect(getPensionCapitalBeneficiaries(taxInput)).toEqual([
      { capital: 100000, age: 50, sex: undefined, personIndex: 1 }
    ]);
  });

  test.each<[string, Person[], number]>([
    ['negative amount', [{ capital: -1 }, { capital: 101 }], 100],
    ['amounts not adding up to fortune', [{ capital: 60000 }, { capital: 30000 }], 100000],
    ['single amount not equal to fortune', [{ capital: 50000 }], 100000]
  ])('invalid: %s', async (_name, persons, fortune) => {
    await expect(calculatePensionCapitalTaxes(input(TI, 5001, fortune, persons))).rejects.toThrow(
      /capital/
    );
  });
});

describe('[TI-CIRC-3-2009] TI conversion by beneficiary', () => {
  const circularExample = input(TI, 5001, 1000000, [
    { age: 51, sex: 'male', capital: 700000 },
    { age: 44, sex: 'female', capital: 300000 }
  ]);

  test('circular example: 700 000 man 51 + 300 000 woman 44 -> annuity 34 217', async () => {
    await preloadTaxData(circularExample);
    const definition = getPensionCapitalDefinition(TI, 2026);
    // the annuity without the tarif rounding equals the circular (24 962 + 9 255)
    const annuity = { ...definition, annuityRounding: 'none' as const, minimum: undefined };
    const annuityTaxes = calculatePensionCapitalSimpleTax(circularExample, TI, {
      ...annuity,
      maximum: undefined
    });
    const withAnnuityFactor = calculatePensionCapitalSimpleTax(circularExample, TI, {
      ...annuity,
      maximum: undefined,
      annuityFactor: 34217 / 1000000,
      annuityPerBeneficiaryFloorChf: false
    });
    expect(annuityTaxes).toBeCloseTo(withAnnuityFactor, 8);
  });

  test('the rate of the sum of the annuities (rounded once to 100) applies to the capital', async () => {
    await preloadTaxData(circularExample);
    const definition = getPensionCapitalDefinition(TI, 2026);
    expect(calculatePensionCapitalSimpleTax(circularExample, TI, definition)).toBeCloseTo(
      calculatePensionCapitalSimpleTax(circularExample, TI, {
        ...definition,
        annuityFactor: 34200 / 1000000,
        annuityPerBeneficiaryFloorChf: false,
        annuityRounding: 'none'
      }),
      8
    );
  });

  test('a woman of the same age has a lower annuity and rate', async () => {
    // single, 500 000 at 65: man 25 385 -> 25 300, woman 23 335 -> 23 300 (between 2 % and 3 %)
    const man = await calculatePensionCapitalTaxes(input(TI, 5001, 500000, [{ sex: 'male' }]));
    const woman = await calculatePensionCapitalTaxes(input(TI, 5001, 500000, [{ sex: 'female' }]));
    expect(man.taxesIncomeCanton).toBe(12948);
    expect(woman.taxesIncomeCanton).toBeLessThan(man.taxesIncomeCanton);
  });
});

describe('[VS-SCC] VS Agarn, SCC capital calculator 2026', () => {
  test.each<[number, 'male' | 'female', number]>([
    [65, 'male', 16402.4],
    [65, 'female', 15459.95],
    [60, 'male', 14831.8],
    [60, 'female', 14159.15]
  ])('500 567, canton, age %i %s: %f', async (age, sex, official) => {
    const taxInput = input(VS, AGARN, 500567, [{ age, sex }]);
    await preloadTaxData(taxInput);
    // cantonal Steuerfuss 100 %: the simple tax is the cantonal tax
    const simple = calculatePensionCapitalSimpleTax(
      taxInput,
      VS,
      getPensionCapitalDefinition(VS, 2026)
    );
    expect(round05(simple)).toBe(official);
    const result = await calculatePensionCapitalTaxes(taxInput);
    expect(result.taxesIncomeCanton).toBe(Math.round(official));
  });

  test.each([
    [500567, 20020],
    [1234567, 49380]
  ])('municipal maximum 4 %% after the coefficient 1.30: %i -> city %i', async (capital, city) => {
    const result = await calculatePensionCapitalTaxes(input(VS, AGARN, capital));
    expect(result.taxesIncomeCity).toBe(city);
  });

  test('minimum rate 2 % of the simple tax: 10 099 -> canton 200, city 260', async () => {
    const result = await calculatePensionCapitalTaxes(input(VS, AGARN, 10099));
    expect(result.taxesIncomeCanton).toBe(200);
    expect(result.taxesIncomeCity).toBe(260);
  });
});

describe('[BS-StG-39] [BL-StG-36] payments of the spouses are not added up', () => {
  test.each([
    [BS, 2701, 'BS'],
    [BL, 2829, 'BL']
  ])(
    '%s: two withdrawals of 100 000 are taxed like two single withdrawals',
    async (cantonId, locationId) => {
      const couple = await calculatePensionCapitalTaxes(
        input(cantonId, locationId, 200000, [{ capital: 100000 }, { capital: 100000 }])
      );
      const single = await calculatePensionCapitalTaxes(input(cantonId, locationId, 100000));
      const joint = await calculatePensionCapitalTaxes(
        input(cantonId, locationId, 200000, [{}, {}])
      );
      expect(couple.taxesIncomeCanton).toBe(2 * single.taxesIncomeCanton);
      expect(couple.taxesIncomeCity).toBe(2 * single.taxesIncomeCity);
      if (cantonId === BS) {
        // § 39: each payment starts in the 3 % band; 200 000 to one spouse reaches the 4 % band
        expect(couple.taxesIncomeCanton).toBeLessThan(joint.taxesIncomeCanton);
      } else {
        // § 36: 2 % for the first 400 000 of each payment
        expect(couple.taxesIncomeCanton).toBe(joint.taxesIncomeCanton);
      }
      expect(couple.taxesIncomeBund).toBe(joint.taxesIncomeBund);
    }
  );

  test('BS church tax in percent of the cantonal tax, shared by the couple', async () => {
    const church = (confessions: [TaxConfession, TaxConfession], capital: [number, number]) =>
      calculatePensionCapitalTaxes(
        input(BS, 2701, capital[0] + capital[1], [
          { confession: confessions[0], capital: capital[0] },
          { confession: confessions[1], capital: capital[1] }
        ])
      );
    const both = await church(['roman', 'roman'], [250000, 0]);
    // Basel: canton 50 % + city 50 % of the simple tax, church 8 % of the simple tax
    expect(both.taxesIncomeChurch).toBe(
      Math.round(((both.taxesIncomeCanton + both.taxesIncomeCity) * 8) / 100)
    );
    // a mixed couple pays half of it, whoever receives the payment
    const member = await church(['roman', 'other'], [250000, 0]);
    const nonMember = await church(['roman', 'other'], [0, 250000]);
    expect(member.taxesIncomeChurch).toBe(both.taxesIncomeChurch / 2);
    expect(nonMember.taxesIncomeChurch).toBe(both.taxesIncomeChurch / 2);
    expect((await church(['other', 'other'], [250000, 0])).taxesIncomeChurch).toBe(0);
  });

  // ESTV capital payment calculator (API_calculateManyCapitalTaxes), 2026, married, no children,
  // CHF 500'000, queried live on 2026-12-05: the church tax of a couple is half per spouse
  test.each<[TaxConfession, TaxConfession, number]>([
    ['protestant', 'other', 350],
    ['other', 'protestant', 350],
    ['christ', 'other', 350],
    ['roman', 'other', 574],
    ['other', 'roman', 574],
    ['roman', 'protestant', 924],
    ['protestant', 'protestant', 700],
    ['roman', 'roman', 1148],
    ['other', 'other', 0]
  ])('BL Aesch, couple %s / %s: church tax %i (ESTV)', async (first, second, estv) => {
    const taxes = (capital: [number, number]) =>
      calculatePensionCapitalTaxes(
        input(BL, 2761, 500000, [
          { confession: first, capital: capital[0] },
          { confession: second, capital: capital[1] }
        ])
      );
    // ESTV knows one payment of the household: whoever receives it, the church tax is the same
    const one = await taxes([500000, 0]);
    expect(one.taxesIncomeChurch).toBe(estv);
    expect(one.taxesIncomeCanton).toBe(14000);
    expect(one.taxesIncomeCity).toBe(7840);
    expect(one.taxesIncomeBund).toBe(10176);
    expect((await taxes([0, 500000])).taxesIncomeChurch).toBe(estv);
  });

  test('BL: two payments are taxed separately, their church tax is shared all the same', async () => {
    const taxes = (confessions: [TaxConfession, TaxConfession]) =>
      calculatePensionCapitalTaxes(
        input(BL, 2761, 500000, [
          { confession: confessions[0], capital: 300000 },
          { confession: confessions[1], capital: 200000 }
        ])
      );
    const both = await taxes(['protestant', 'protestant']);
    expect((await taxes(['protestant', 'other'])).taxesIncomeChurch).toBe(
      both.taxesIncomeChurch / 2
    );
    expect((await taxes(['other', 'protestant'])).taxesIncomeChurch).toBe(
      both.taxesIncomeChurch / 2
    );
  });

  // [BL-KirchG-8a] agreement of the churches of 23 May 2000 § 1 (https://www.ref-bl.ch/rechtstext/5.16):
  // a couple and its children one third each, a single parent and the children half each, the
  // children's share by the number of children of each confession. Aesch, CHF 500'000: the whole
  // church tax is 700 (reformed, christ catholic) or 1148 (roman catholic).
  // ESTV (queried live on 2026-12-05) has no confession of the children: with 2 children it
  // returns what it returns without (350 / 574 / 924 for a couple, 700 / 1148 for a single
  // parent), which is the tax of children who follow their parents.
  test.each<[TaxConfession[], TaxConfession[], number, number]>([
    // the example of the review: reformed spouse, spouse and children without confession
    [['protestant', 'other'], ['other', 'other'], 233, 350],
    [['other', 'protestant'], ['other'], 233, 350],
    [['protestant', 'other'], ['protestant', 'protestant'], 467, 350],
    [['protestant', 'other'], ['protestant', 'other'], 350, 350],
    [['protestant', 'other'], ['protestant', 'other', 'other'], 311, 350],
    [['christ', 'other'], ['other'], 233, 350],
    [['roman', 'other'], ['other', 'other'], 383, 574],
    [['roman', 'protestant'], ['other'], 616, 924],
    [['roman', 'protestant'], ['roman', 'protestant'], 924, 924],
    [['other', 'other'], ['protestant'], 233, 0],
    // one confession in the whole family: the whole tax
    [['protestant', 'protestant'], ['protestant', 'protestant'], 700, 700],
    // a single parent and the children: half each
    [['protestant'], ['other', 'other'], 350, 700],
    [['protestant'], ['protestant'], 700, 700],
    [['other'], ['roman', 'roman'], 574, 0],
    [['roman'], ['protestant', 'other'], 749, 1148]
  ])(
    'BL Aesch, family %j with children %j: church tax %i (ESTV: %i)',
    async (confessions, childrenConfessions, expected, estv) => {
      const persons = confessions.map((confession) => ({ confession }));
      const shared = await calculatePensionCapitalTaxes(
        input(BL, 2761, 500000, persons, { childrenConfessions })
      );
      expect(shared.taxesIncomeChurch).toBe(expected);
      expect(shared.taxesIncomeCanton).toBe(14000);
      expect(shared.taxesIncomeCity).toBe(7840);
      // without the confessions of the children: they follow the parents, as ESTV
      const followed = await calculatePensionCapitalTaxes(
        input(BL, 2761, 500000, persons, { children: childrenConfessions.length })
      );
      expect(followed.taxesIncomeChurch).toBe(estv);
    }
  );

  test('BL: the family shares do not depend on who receives the payments', async () => {
    const taxes = (capital: [number, number]) =>
      calculatePensionCapitalTaxes(
        input(
          BL,
          2761,
          500000,
          [
            { confession: 'protestant', capital: capital[0] },
            { confession: 'other', capital: capital[1] }
          ],
          { childrenConfessions: ['other', 'other'] }
        )
      );
    expect((await taxes([500000, 0])).taxesIncomeChurch).toBe(233);
    expect((await taxes([0, 500000])).taxesIncomeChurch).toBe(233);
    // 300'000 + 200'000 taxed separately: 2 % of each, the reformed tax of the same 500'000
    expect((await taxes([300000, 200000])).taxesIncomeChurch).toBe(233);
  });

  // Basel-Stadt has no share of the children: "Gehört nur ein Ehegatte der Kirche an, wird die
  // Hälfte der vollen Steuer erhoben" (ERK Steuerordnung IV D 1 § 3 Abs. 1, RKK Steuerordnung § 3);
  // a child outside the church can only claim back the tax on its own income (§ 2)
  test('BS: the confessions of the children do not change the church tax', async () => {
    const church = async (childrenConfessions?: TaxConfession[]) =>
      (
        await calculatePensionCapitalTaxes(
          input(BS, 2701, 500000, [{ confession: 'protestant' }, { confession: 'other' }], {
            children: 2,
            childrenConfessions
          })
        )
      ).taxesIncomeChurch;
    expect(await church()).toBeGreaterThan(0);
    expect(await church(['other', 'other'])).toBe(await church());
    expect(await church(['protestant', 'protestant'])).toBe(await church());
  });

  test('childrenConfessions: one value per child, pension capital only', async () => {
    const family = [{ confession: 'protestant' as const }, {}];
    await expect(
      calculatePensionCapitalTaxes(
        input(BL, 2761, 500000, family, { children: 2, childrenConfessions: ['other'] })
      )
    ).rejects.toThrow('Invalid childrenConfessions (one value per child)');
    await expect(
      calculatePensionCapitalTaxes(
        input(BL, 2761, 500000, family, {
          childrenConfessions: ['none' as unknown as TaxConfession]
        })
      )
    ).rejects.toThrow('Invalid childrenConfessions (one value per child)');
    expect(() =>
      validateTaxInput({
        ...input(BL, 2761, 500000, family, { childrenConfessions: ['other'] }),
        calculationType: 'incomeAndWealth'
      })
    ).toThrow('childrenConfessions requires the calculation type capital');
  });
});

describe('statutory rules', () => {
  test('[FR-LICD-39] 2022 tariff: 40k 2 %, 40k 3 %, 50k 4 %, ... fixed cantonal rate', async () => {
    const taxes = async (capital: number, relationship: TaxRelationship = 's') =>
      (
        await calculatePensionCapitalTaxes(
          input(7, 2196, capital, relationship === 'm' ? [{}, {}] : [{}], {
            relationship,
            year: 2022
          })
        )
      ).taxesIncomeCanton;
    expect(await taxes(100000)).toBe(800 + 1200 + 800);
    expect(await taxes(4900)).toBe(0);
    expect(await taxes(5000)).toBe(100);
    // family deduction 5 000
    expect(await taxes(100000, 'm')).toBe(800 + 1200 + 600);
    expect(await taxes(250000)).toBe(800 + 1200 + 2000 + 3000 + 60000 * 0.06);
  });

  test('[VD-LI-49] one fifth of the rates with the quotient of the spouses since 2022', async () => {
    expect(getPensionCapitalDefinition(VD, 2022)).toEqual(getPensionCapitalDefinition(VD, 2026));
    const result = await calculatePensionCapitalTaxes(
      input(VD, 5586, 500000, [{}], { year: 2022 })
    );
    expect(result.taxesIncomeCanton).toBeGreaterThan(0);
  });

  test('[UR-StG-40] the capital is rounded down to 100 for canton, municipality and church', async () => {
    const rounded = await calculatePensionCapitalTaxes(
      input(UR, 1201, 250000, [{ confession: 'roman' }])
    );
    const raw = await calculatePensionCapitalTaxes(
      input(UR, 1201, 250099, [{ confession: 'roman' }])
    );
    expect(raw.taxesIncomeCanton).toBe(rounded.taxesIncomeCanton);
    expect(raw.taxesIncomeCity).toBe(rounded.taxesIncomeCity);
    expect(raw.taxesIncomeChurch).toBe(rounded.taxesIncomeChurch);
  });

  test('[NE-SCCO] no rounding of the capital: positive amounts below 100 pay the minimum', async () => {
    const taxInput = input(NE, 6458, 50);
    await preloadTaxData(taxInput);
    const simple = calculatePensionCapitalSimpleTax(
      taxInput,
      NE,
      getPensionCapitalDefinition(NE, 2026)
    );
    expect(simple).toBeCloseTo(1.25, 8);
  });
});
