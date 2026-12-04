import { describe, expect, test } from 'vitest';
import { countAdjusted, validateTaxMapMore } from '../../taxes/taxMapInput';
import type { TaxMapMoreInput } from '../../taxes/taxMapInput';
import { decodeMore, encodeMore, fitMore } from '../more';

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

  test('nothing entered, or only defaults: nothing is sent', () => {
    expect(fitMore({}, { relationship: 'm', children: 3 })).toEqual({});
    expect(
      fitMore(
        {
          persons: [
            { age: 40, confession: 'other', pillar3a: 0 },
            { income: 0, pillar3a: 5000 }
          ],
          kids: [{ age: 10, care: 0 }],
          wealth: 0
        },
        { relationship: 'm', children: 1 }
      )
    ).toEqual({});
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
});
