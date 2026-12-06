import { describe, expect, test } from 'vitest';
import { countAdjusted, validateTaxMapMore } from '../../taxes/taxMapInput';
import type { TaxMapHomeInput, TaxMapMoreInput } from '../../taxes/taxMapInput';
import { calculateTaxMap } from '../../taxes/taxMap';
import {
  builtYear,
  decodeMore,
  encodeMore,
  fitBuilt,
  fitMore,
  waitingHomeFields,
  latestBuilt,
  patchHome,
  removeHome,
  sanitizeHome,
  sanitizeMore,
  switchHome
} from '../more';
import type { MoreState } from '../more';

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

    test('fits: only with an imputed rental value, every entered amount, instead of the rent', () => {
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
      ).toEqual({
        home: { rentalValue: 24000, interest: 9000, maintenance: 0, built: 1995, mortgage: 0 }
      });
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

    test('the switch is on before anything is sent: no home without its imputed rental value', () => {
      // switched on, nothing entered: the tenant is calculated, the rent stays
      let more: MoreState = switchHome({ more: { rent: 20000, wealth: 30000 } }, true).more;
      expect(more.home).toEqual({});
      expect(fitMore(more, household)).toEqual({ rent: 20000, wealth: 30000 });
      expect(encodeMore(fitMore(more, household))).toBe('w30000.r20000');
      // the other amounts first: still nothing of the home is sent
      more = patchHome(more, { interest: 9000, value: 700000, mortgage: 500000 });
      expect(fitMore(more, household)).toEqual({ rent: 20000, wealth: 30000 });
      // with the imputed rental value the home counts and the rent falls away
      more = patchHome(more, { rentalValue: 24000 });
      expect(fitMore(more, household)).toEqual({
        wealth: 30000,
        home: { rentalValue: 24000, interest: 9000, value: 700000, mortgage: 500000 }
      });
      expect(encodeMore(fitMore(more, household))).toBe('w30000.hm24000.hz9000.hs700000.hy500000');
      // the field cleared: nothing is sent again, the other amounts stay in the state
      more = patchHome(more, { rentalValue: undefined });
      expect(more.home).toEqual({ interest: 9000, value: 700000, mortgage: 500000 });
      expect('rentalValue' in more.home!).toBe(false);
      expect(fitMore(more, household)).toEqual({ rent: 20000, wealth: 30000 });
      // an entered 0 is a value: the home counts (hm0), also the federal value (hf0)
      more = patchHome(more, { rentalValue: 0, rentalValueBund: 0 });
      expect(encodeMore(fitMore(more, household))).toBe('w30000.hm0.hf0.hz9000.hs700000.hy500000');
      // an entered 0 of the other amounts stays too: the link shows the fields as filled in
      more = patchHome(more, { interest: 0, maintenance: 0 });
      expect(encodeMore(fitMore(more, household))).toBe('w30000.hm0.hf0.hz0.hu0.hs700000.hy500000');
      // an emptied field is gone
      more = patchHome(more, { interest: undefined, maintenance: undefined });
      expect(encodeMore(fitMore(more, household))).toBe('w30000.hm0.hf0.hs700000.hy500000');
    });

    test('address: an explicit 0 of every amount of the home round-trips', async () => {
      const text = 'hm0.hf0.hz0.hu0.hs0.hy0';
      const zeros = {
        rentalValue: 0,
        rentalValueBund: 0,
        interest: 0,
        maintenance: 0,
        value: 0,
        mortgage: 0
      };
      const more = fitMore(decodeMore(text), household);
      expect(more).toEqual({ home: zeros });
      // the address the page writes for the link is the link
      expect(encodeMore(more)).toBe(text);
      expect(encodeMore(fitMore(sanitizeMore(JSON.parse(JSON.stringify(more))), household))).toBe(
        text
      );
      expect(validateTaxMapMore(more, { income: 100000, ...household }, fail)).toEqual(more);
      // a 0 that is not an imputed rental value changes nothing: not an adjusted input, the
      // same taxes as without it
      expect(countAdjusted(more)).toBe(countAdjusted(decodeMore('hm0.hf0')));
      const totals = async (code: string) =>
        (await calculateTaxMap({ year: 2026, income: 120000, more: decodeMore(code) })).total;
      expect(await totals(text)).toEqual(await totals('hm0.hf0'));
    });

    test('year of construction: not after the tax year, in links and stored inputs', () => {
      // before the page knows the tax year: the latest year of the map
      expect(latestBuilt()).toBe(2026);
      expect(latestBuilt(2025)).toBe(2025);
      expect(builtYear(2026)).toBe(2026);
      expect(builtYear(2027)).toBeUndefined();
      expect(builtYear(2026, 2025)).toBeUndefined();
      expect(builtYear(999)).toBeUndefined();
      expect(builtYear(1995.5)).toBeUndefined();
      expect(builtYear('1995')).toBeUndefined();

      // a link: the year is dropped, the rest of the home stays
      expect(decodeMore('hm24000.hj2090.hz9000')).toEqual({
        home: { rentalValue: 24000, interest: 9000 }
      });
      expect(decodeMore('hm24000.hj2027')).toEqual({ home: { rentalValue: 24000 } });
      expect(decodeMore('hm24000.hj2026')).toEqual({ home: { rentalValue: 24000, built: 2026 } });
      expect(decodeMore('hm24000.hj2026', 2025)).toEqual({ home: { rentalValue: 24000 } });
      // stored inputs: the home, and the home kept while its switch is off
      expect(sanitizeHome({ rentalValue: 24000, built: 2090 })).toEqual({ rentalValue: 24000 });
      expect(sanitizeHome({ rentalValue: 24000, built: 2026 }, 2025)).toEqual({
        rentalValue: 24000
      });
      expect(sanitizeMore({ home: { rentalValue: 24000, built: 2090 } })).toEqual({
        home: { rentalValue: 24000 }
      });
      expect(sanitizeMore({ home: { built: 2026 } }, false, 2025)).toEqual({ home: {} });

      // what is sent follows the tax year of the calculation (the server refuses a later year)
      const state: MoreState = { home: { rentalValue: 24000, built: 2026 } };
      expect(fitMore(state, { ...household, year: 2026 })).toEqual(state);
      expect(fitMore(state, { ...household, year: 2025 })).toEqual({
        home: { rentalValue: 24000 }
      });
      expect(encodeMore(fitMore(state, { ...household, year: 2025 }))).toBe('hm24000');
      // the state once the tax year is known: only a later year goes
      expect(fitBuilt(state.home, 2026)).toBe(state.home);
      expect(fitBuilt(state.home, 2025)).toEqual({ rentalValue: 24000 });
      expect(fitBuilt(undefined, 2025)).toBeUndefined();
      expect(() =>
        validateTaxMapMore(
          { home: { rentalValue: 24000, built: 2026 } },
          { income: 100000, ...household, year: 2025 },
          fail
        )
      ).toThrow('Invalid more.home.built');
    });

    test('the switch off and on again: the amounts are back, also the other debts', () => {
      const home = { rentalValue: 24000, interest: 9000, built: 1995, value: 700000 };
      const on = { more: { home, wealth: -50000, rent: 20000 } as MoreState };
      expect(encodeMore(fitMore(on.more, household))).toBe('d50000.hm24000.hz9000.hj1995.hs700000');

      const off = switchHome(on, false);
      expect(off).toEqual({ more: { wealth: -50000, rent: 20000 }, homeKept: home });
      // off: a tenant with the rent again, the other debts are not sent (they need a home)
      expect(fitMore(off.more, household)).toEqual({ rent: 20000 });
      expect(encodeMore(fitMore(off.more, household))).toBe('r20000');

      const back = switchHome(off, true);
      expect(back).toEqual(on);
      expect(back.homeKept).toBeUndefined();
      // switching to the state it is in changes nothing
      expect(switchHome(on, true)).toEqual(on);
      expect(switchHome(off, false)).toEqual(off);
      // an empty home leaves nothing to keep
      expect(switchHome({ more: { home: {} } }, false)).toEqual({ more: {}, homeKept: undefined });
    });

    test('the switch off with an emptied home: the other debts still wait for it', () => {
      // other debts entered, then the last amount of the home cleared
      const on = { more: patchHome({ home: { rentalValue: 24000 }, wealth: -50000 }, {}) };
      on.more = patchHome(on.more, { rentalValue: undefined });
      expect(on.more).toEqual({ home: {}, wealth: -50000 });

      const off = switchHome(on, false);
      // an empty home is kept as the marker of the debts
      expect(off).toEqual({ more: { wealth: -50000 }, homeKept: {} });
      expect(fitMore(off.more, household)).toEqual({});
      // the reload keeps the debts because of it (sanitizeMore with keepDebts, see parseStored)
      const kept = sanitizeHome(JSON.parse(JSON.stringify(off.homeKept)));
      expect(kept).toEqual({});
      const reloaded = {
        more: sanitizeMore(JSON.parse(JSON.stringify(off.more)), kept !== undefined),
        homeKept: kept
      };
      expect(reloaded).toEqual(off);
      // back on: the field «Übriges Reinvermögen» holds the debts again
      expect(switchHome(reloaded, true)).toEqual({ more: { home: {}, wealth: -50000 } });
      // positive other wealth needs no marker
      expect(switchHome({ more: { home: {}, wealth: 50000 } }, false)).toEqual({
        more: { wealth: 50000 },
        homeKept: undefined
      });
    });

    test('«Angabe entfernen»: the home and the other debts are gone, the rest stays', () => {
      expect(removeHome({ home: { rentalValue: 24000 }, wealth: -50000, rent: 20000 })).toEqual({
        rent: 20000
      });
      expect(removeHome({ home: {}, wealth: 80000 })).toEqual({ wealth: 80000 });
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
    // an own home is kept, also without its imputed rental value (the switch is on, the amount is
    // not entered yet); negative other wealth only with a home
    const home = { rentalValue: 24000, interest: 9000, built: 1995, value: 700000 };
    expect(sanitizeMore({ home, wealth: -50000 })).toEqual({ home, wealth: -50000 });
    expect(sanitizeMore({ home: { interest: 9000 }, wealth: -50000 })).toEqual({
      home: { interest: 9000 },
      wealth: -50000
    });
    expect(sanitizeMore({ home: {} })).toEqual({ home: {} });
    expect(sanitizeMore({ wealth: -50000 })).toEqual({});
    expect(sanitizeMore({ home: [], wealth: -50000 })).toEqual({});
    expect(sanitizeMore({ home: { rentalValue: 24000, built: 999, mortgage: -1 } })).toEqual({
      home: { rentalValue: 24000 }
    });
    // an entered 0 survives the storage: the imputed rental values and every other amount
    expect(sanitizeMore({ home: { rentalValue: 0, rentalValueBund: 0, interest: 0 } })).toEqual({
      home: { rentalValue: 0, rentalValueBund: 0, interest: 0 }
    });
    // the home is switched off and kept: the other debts stay for when it is back
    expect(sanitizeMore({ wealth: -50000 }, true)).toEqual({ wealth: -50000 });
    expect(sanitizeMore({ wealth: -2e9 }, true)).toEqual({});
    expect(sanitizeHome({ rentalValue: 1e9, built: 2101, value: 1.5, roof: 1 })).toEqual({});
    expect(sanitizeHome('home')).toBeUndefined();
    expect(sanitizeHome(null)).toBeUndefined();
  });

  test('amounts of a home without its imputed rental value wait: exactly what is not sent', () => {
    expect([...waitingHomeFields(undefined)]).toEqual([]);
    expect([...waitingHomeFields({})]).toEqual([]);
    const partial = {
      interest: 15_000,
      value: 900_000,
      mortgage: 500_000,
      maintenance: 6_000,
      built: 2015,
      rentalValueBund: 26_000
    };
    // every amount of the group, the ones behind «Unterhalt, Baujahr, Bund» too
    expect([...waitingHomeFields(partial)].sort()).toEqual(Object.keys(partial).sort());
    expect([...waitingHomeFields({ interest: 15_000, value: undefined })]).toEqual(['interest']);
    // they wait because no home is sent without an imputed rental value
    const household = { relationship: 's', children: 0 } as const;
    expect(fitMore({ home: partial }, household).home).toBeUndefined();
    // with one (0 too) the home is sent as entered and nothing waits
    for (const rentalValue of [0, 24_000]) {
      const home = { ...partial, rentalValue };
      expect([...waitingHomeFields(home)]).toEqual([]);
      expect(fitMore({ home }, household).home).toEqual(home);
    }
  });
});
