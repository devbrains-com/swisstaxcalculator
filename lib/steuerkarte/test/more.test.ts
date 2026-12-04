import { describe, expect, test } from 'vitest';
import { countAdjusted, validateTaxMapMore } from '../../taxes/taxMapInput';
import type { TaxMapHomeInput, TaxMapMoreInput } from '../../taxes/taxMapInput';
import { calculateTaxMap } from '../../taxes/taxMap';
import { decodeMore, encodeMore, fitMore, sanitizeMore } from '../more';

const fail = (message: string): never => {
  throw new Error(message);
};

describe('Mehr Angaben: state, household and address', () => {
  const state: TaxMapMoreInput = {
    persons: [
      { age: 45, confession: 'roman', pillar3a: 7258, travel: 2500, meals: 1600, expenses: 0 },
      { income: 60000, age: 38, confession: 'protestant', pension: 'none', pillar3a: 3000 }
    ],
    kids: [{ age: 3, care: 12000 }, { age: 19, education: false, care: 500 }, { age: 10 }],
    wealth: 500000,
    premiums: 9000,
    premiumsKids: 2600,
    rent: 24000,
    other: 0
  };

  test('fits to the household: only what applies, without the values of the simple case', () => {
    const couple = fitMore(state, { relationship: 'm', children: 2 });
    expect(couple).toEqual({
      persons: [
        { age: 45, confession: 'roman', pillar3a: 7258, travel: 2500, meals: 1600 },
        { income: 60000, age: 38, confession: 'protestant', pension: 'none', pillar3a: 3000 }
      ],
      // childcare only under 14, "in education" only from 16
      kids: [
        { age: 3, care: 12000 },
        { age: 19, education: false }
      ],
      wealth: 500000,
      premiums: 9000,
      premiumsKids: 2600,
      rent: 24000
    });
    // what is sent is what the server accepts
    expect(
      validateTaxMapMore(couple, { income: 150000, relationship: 'm', children: 2 }, fail)
    ).toEqual(couple);

    const single = fitMore(state, { relationship: 's', children: 0 });
    expect(single).toEqual({
      persons: [{ age: 45, confession: 'roman', pillar3a: 7258, travel: 2500, meals: 1600 }],
      wealth: 500000,
      premiums: 9000,
      rent: 24000
    });
    expect(
      validateTaxMapMore(single, { income: 150000, relationship: 's', children: 0 }, fail)
    ).toEqual(single);
  });

  test('nothing entered: nothing is sent; a value the user set stays, also at the assumption', () => {
    expect(fitMore({}, { relationship: 'm', children: 3 })).toEqual({});
    // amounts of zero are nothing entered
    expect(
      fitMore(
        {
          persons: [{ pillar3a: 0 }, { income: 0, pillar3a: 5000 }],
          kids: [{ care: 0 }],
          wealth: 0
        },
        { relationship: 'm', children: 1 }
      )
    ).toEqual({});
    // age 40, no confession, no meals away from home and a child aged 10 are the assumptions:
    // once set they are entered
    const touched = fitMore(
      { persons: [{ age: 40, confession: 'other', meals: 0 }], kids: [{ age: 10 }, {}] },
      { relationship: 's', children: 2 }
    );
    expect(touched).toEqual({
      persons: [{ age: 40, confession: 'other', meals: 0 }],
      kids: [{ age: 10 }, {}]
    });
    // they do not count as adjusted (the calculation is the simple case) and survive the address
    expect(countAdjusted(touched)).toBe(0);
    expect(encodeMore(touched)).toBe('a40.cn.e0.k0a10');
    expect(decodeMore('a40.cn.e0.k0a10')).toEqual({
      persons: [{ age: 40, confession: 'other', meals: 0 }],
      kids: [{ age: 10 }]
    });
    expect(
      validateTaxMapMore(touched, { income: 90000, relationship: 's', children: 2 }, fail)
    ).toEqual(touched);
    // a person 2 without a salary has no pension fund or pillar 3a inputs, but age and confession
    expect(
      fitMore(
        { persons: [{}, { age: 30, confession: 'christ', pension: 4000, travel: 900 }] },
        { relationship: 'm', children: 0 }
      )
    ).toEqual({ persons: [{}, { age: 30, confession: 'christ' }] });
  });

  test('address: compact and lossless', () => {
    const fitted = fitMore(state, { relationship: 'm', children: 2 });
    const text = encodeMore(fitted);
    expect(text).toBe(
      'a45.cr.s7258.t2500.e1600.2i60000.2a38.2cp.2pn.2s3000.k0a3.k0c12000.k1a19.k1u0.w500000.v9000.q2600.r24000'
    );
    expect(text).toMatch(/^[a-z0-9.]+$/);
    expect(decodeMore(text)).toEqual(fitted);
    expect(countAdjusted(decodeMore(text))).toBe(countAdjusted(fitted));
    expect(encodeMore({})).toBe('');
    expect(decodeMore('')).toEqual({});
    expect(decodeMore(null)).toEqual({});
    // an own pension fund amount and premiums of zero survive
    const own = { persons: [{ pension: 6840 }], premiums: 0 };
    expect(decodeMore(encodeMore(own))).toEqual(own);
  });

  test('address: unknown tokens and values out of range are ignored', () => {
    expect(decodeMore('a17.a101.cx.s99999.e3201.zz.w-5.k99a3.k0a26.2i.<script>')).toEqual({});
    expect(decodeMore('a17.s7000.k0a26.k1a4.x1')).toEqual({
      persons: [{ pillar3a: 7000 }],
      kids: [{}, { age: 4 }]
    });
    // the salary of person 1 is not an input
    expect(decodeMore('i50000')).toEqual({});
  });

  describe('own home', () => {
    const household = { relationship: 's' as const, children: 0 };

    test('fits: only with an imputed rental value, without empty amounts, instead of the rent', () => {
      expect(
        fitMore({ home: { interest: 9000 } as TaxMapHomeInput, rent: 20000 }, household)
      ).toEqual({ rent: 20000 });
      // an explicit 0 is a value of the tax bill: the home stays
      expect(fitMore({ home: { rentalValue: 0, interest: 9000 }, rent: 20000 }, household)).toEqual(
        { home: { rentalValue: 0, interest: 9000 } }
      );
      expect(
        fitMore(
          {
            home: { rentalValue: 24000, interest: 9000, maintenance: 0, built: 1995, mortgage: 0 },
            rent: 20000
          },
          household
        )
      ).toEqual({ home: { rentalValue: 24000, interest: 9000, built: 1995 } });
    });

    test('address: lossless, the server accepts what the page sends', () => {
      const more = fitMore(
        {
          wealth: 80000,
          home: {
            rentalValue: 24000,
            rentalValueBund: 26000,
            interest: 9000,
            maintenance: 7000,
            built: 1995,
            value: 700000,
            mortgage: 500000
          }
        },
        household
      );
      const text = encodeMore(more);
      expect(text).toBe('w80000.hm24000.hf26000.hz9000.hu7000.hj1995.hs700000.hy500000');
      expect(decodeMore(text)).toEqual(more);
      expect(validateTaxMapMore(more, { income: 100000, ...household }, fail)).toEqual(more);
      expect(countAdjusted(more)).toBe(8);
    });

    test('address: an explicit 0 of the imputed rental values round-trips', async () => {
      for (const home of [
        { rentalValue: 0 },
        { rentalValue: 24000, rentalValueBund: 0 },
        { rentalValue: 0, rentalValueBund: 0, interest: 9000 }
      ]) {
        const more = fitMore({ home }, household);
        expect(more).toEqual({ home });
        expect(decodeMore(encodeMore(more))).toEqual(more);
        expect(validateTaxMapMore(more, { income: 100000, ...household }, fail)).toEqual(more);
      }
      expect(encodeMore({ home: { rentalValue: 0 } })).toBe('hm0');
      expect(encodeMore({ home: { rentalValue: 24000, rentalValueBund: 0 } })).toBe('hm24000.hf0');
      // the federal value 0 reaches the calculation: less federal tax than the default (24'000)
      const bund = async (text: string) =>
        (
          await calculateTaxMap({
            year: 2026,
            income: 120000,
            more: fitMore(decodeMore(text), household)
          })
        ).bund;
      expect(await bund('hm24000.hf0')).toBeLessThan(await bund('hm24000'));
      expect(await bund('hm24000.hf0')).toBe(
        (await calculateTaxMap({ year: 2026, income: 120000, more: { home: { rentalValue: 0 } } }))
          .bund
      );
    });

    test('address: negative other wealth with an own home (other debts)', () => {
      const more = fitMore(
        { wealth: -50000, home: { rentalValue: 24000, value: 900000, mortgage: 500000 } },
        household
      );
      expect(more.wealth).toBe(-50000);
      const text = encodeMore(more);
      expect(text).toBe('d50000.hm24000.hs900000.hy500000');
      expect(decodeMore(text)).toEqual(more);
      expect(validateTaxMapMore(more, { income: 100000, ...household }, fail)).toEqual(more);
      expect(countAdjusted(more)).toBe(4);
      // without a home: no negative wealth
      expect(fitMore({ wealth: -50000 }, household)).toEqual({});
      expect(decodeMore('d50000')).toEqual({});
    });

    test('address: a home without its imputed rental value, values out of range', () => {
      expect(decodeMore('hz9000.hj1995')).toEqual({});
      expect(decodeMore('hm24000.hj999.hx5.hs-1')).toEqual({ home: { rentalValue: 24000 } });
    });
  });

  test('browser storage: keeps what does not apply right now, drops what is invalid', () => {
    // person 2 and a third child stay in the stored state of a single person without children
    expect(sanitizeMore(state)).toEqual(state);
    expect(sanitizeMore(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(sanitizeMore(undefined)).toEqual({});
    expect(sanitizeMore('a40')).toEqual({});
    expect(sanitizeMore([1, 2])).toEqual({});
    expect(
      sanitizeMore({
        persons: [
          { income: 50000, age: 17, confession: 'jedi', pension: -1, pillar3a: 1.5, meals: 9999 },
          { income: 50000, age: 41, pension: 'none', hacked: true },
          { age: 50 }
        ],
        kids: ['x', { age: 26, education: 'yes', care: 300 }],
        wealth: '100',
        premiums: 0,
        rent: 1e12,
        unknown: 1
      })
    ).toEqual({
      persons: [{}, { income: 50000, age: 41, pension: 'none' }],
      kids: [{}, { care: 300 }],
      premiums: 0
    });
    // an own home is kept with its imputed rental value, negative other wealth only with it
    const home = { rentalValue: 24000, interest: 9000, built: 1995, value: 700000 };
    expect(sanitizeMore({ home, wealth: -50000 })).toEqual({ home, wealth: -50000 });
    expect(sanitizeMore({ home: { interest: 9000 }, wealth: -50000 })).toEqual({});
    expect(sanitizeMore({ home: { rentalValue: 24000, built: 999, mortgage: -1 } })).toEqual({
      home: { rentalValue: 24000 }
    });
  });
});
