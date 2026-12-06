import { describe, expect, test } from 'vitest';
import {
  activeAmounts,
  isDeletedOwnAddress,
  parseStored,
  rememberedAmount,
  restoredRemembered,
  storageVerdict,
  summaryTokens
} from '../storage';
import { summaryBootScript } from '../boot';
import type { StoredState } from '../storage';

const limits = {
  maxIncome: 100_000_000,
  maxChildren: 9,
  extraFields: ['eigentum', 'essen', 'beruf', 'miete', 'kkkinder', 'uebrige']
};

describe('stored inputs of the browser', () => {
  const state: StoredState = {
    v: 1,
    id: 'mf3k2a-9xq1',
    home: 66,
    income: 160000,
    relationship: 'm',
    children: 2,
    more: {
      persons: [
        { age: 40, confession: 'other' },
        { income: 60000, pension: 'none' }
      ],
      kids: [{ age: 4, care: 9000 }, {}],
      premiums: 8000
    },
    remembered: { pension0: 7200, premiums: 8000 },
    extraFields: ['essen'],
    compare: [261, 1711],
    view: 'k',
    search: 'bfs=66&income=160000&status=m&kids=2'
  };

  test('reads back what was written', () => {
    expect(parseStored(JSON.stringify(state), limits)).toEqual(state);
  });

  test('ignores what is not this format', () => {
    expect(parseStored(null, limits)).toBeUndefined();
    expect(parseStored('', limits)).toBeUndefined();
    expect(parseStored('{broken', limits)).toBeUndefined();
    expect(parseStored('[1,2]', limits)).toBeUndefined();
    expect(parseStored('"text"', limits)).toBeUndefined();
    // another version of the format
    expect(parseStored(JSON.stringify({ ...state, v: 2 }), limits)).toBeUndefined();
  });

  test('invalid fields fall back to their default, valid ones stay', () => {
    const parsed = parseStored(
      JSON.stringify({
        v: 1,
        home: 'Zürich',
        income: -5,
        relationship: 'x',
        children: 40,
        more: { persons: [{ age: 200, pillar3a: 7000 }], wealth: 'viel' },
        id: '<b>',
        remembered: { pension0: 5000, pension1: -1, other: 3, premiums: 2e9 },
        extraFields: ['essen', 'essen', '<script>', 7],
        compare: [261, 261, 'x', -4, 1711, 2, 3],
        view: 'z',
        search: 5
      }),
      limits
    );
    expect(parsed).toEqual({
      v: 1,
      id: '0',
      home: null,
      income: null,
      relationship: 's',
      children: 0,
      more: { persons: [{ pillar3a: 7000 }] },
      remembered: { pension0: 5000 },
      extraFields: ['essen'],
      compare: [261, 1711, 2],
      view: null,
      search: ''
    });
  });

  test('a remembered amount must fit the field it goes back into (the limit of the API)', () => {
    // a premium of 500’000 is above the 100’000 the API takes, a rent of 500’000 is not
    const parsed = parseStored(
      JSON.stringify({
        ...state,
        remembered: {
          pension0: 500_000,
          pension1: 500_001,
          premiums: 500_000,
          premiumsKids: 100_000,
          rent: 500_000
        }
      }),
      limits
    );
    expect(parsed!.remembered).toEqual({ pension0: 500_000, premiumsKids: 100_000, rent: 500_000 });
    expect(rememberedAmount('premiums', 100_001)).toBeUndefined();
    expect(rememberedAmount('premiums', 4500.5)).toBeUndefined();
    expect(rememberedAmount('rent', undefined)).toBeUndefined();
    expect(rememberedAmount('rent', 0)).toBe(0);
  });

  test('inputs deleted elsewhere are not written back', () => {
    // nothing known, nothing stored: a first input is written
    expect(storageVerdict(undefined, undefined)).toBe('write');
    // the stored inputs are the ones of this page
    expect(storageVerdict('a', 'a')).toBe('write');
    // a page without inputs of its own takes over what another tab stored
    expect(storageVerdict(undefined, 'a')).toBe('write');
    // the inputs of this page were stored and are gone: deleted in another tab
    expect(storageVerdict('a', undefined)).toBe('reset');
    // deleted and entered anew elsewhere: the page takes the new ones
    expect(storageVerdict('a', 'b')).toBe('adopt');
  });

  test('an address the page wrote for deleted inputs is not a link', () => {
    // no note in the history: a link someone opened, it wins
    expect(isDeletedOwnAddress(undefined, undefined, true)).toBe(false);
    expect(isDeletedOwnAddress(undefined, 'a', true)).toBe(false);
    // written by the page for the inputs that are still stored: a reload
    expect(isDeletedOwnAddress('a', 'a', true)).toBe(false);
    // written by the page, the inputs are gone or replaced: restores nothing
    expect(isDeletedOwnAddress('a', undefined, true)).toBe(true);
    expect(isDeletedOwnAddress('a', 'b', true)).toBe(true);
    // a browser that stores nothing: the address is all there is
    expect(isDeletedOwnAddress('a', undefined, false)).toBe(false);
  });

  test('before the first paint: what the summary of the restored inputs will show', () => {
    const boot = (
      search: string,
      stored: unknown,
      tag?: string,
      broken = false,
      page: { pathname: string; stored?: unknown; tagName?: string } = { pathname: '/' }
    ) => {
      let attribute: string | undefined;
      const run = new Function(
        'location',
        'localStorage',
        'history',
        'document',
        summaryBootScript
      );
      run(
        { search, pathname: page.pathname },
        {
          getItem: (key: string) => {
            if (broken) throw new Error('storage disabled');
            const value = key === 'sk-angaben-v1' ? stored : page.stored;
            return value === undefined ? null : JSON.stringify(value);
          }
        },
        { state: tag === undefined ? null : { [page.tagName ?? 'skAngaben']: tag } },
        {
          documentElement: {
            setAttribute: (_: string, value: string) => (attribute = value)
          }
        }
      );
      return attribute;
    };
    // first visit: the quick start
    expect(boot('', undefined)).toBe('');
    // stored inputs: a home, and compared municipalities
    expect(boot('', { ...state, compare: [] })).toBe('home');
    expect(boot('', state)).toBe('home cmp');
    expect(boot('', { ...state, home: null })).toBe(' cmp');
    // a link wins over the stored inputs
    expect(boot('?income=90000', state)).toBe('');
    expect(boot('?bfs=261&vs=66,1711', undefined)).toBe('home cmp');
    expect(boot('?bfs=abc', undefined)).toBe('');
    // an own address of the stored inputs: a reload
    expect(boot('?bfs=66&vs=261', state, state.id)).toBe('home cmp');
    // an own address of deleted inputs restores nothing
    expect(boot('?bfs=66&vs=261', undefined, state.id)).toBe('');
    // ... unless the browser stores nothing at all: the address is all there is
    expect(boot('?bfs=66&vs=261', undefined, state.id, true)).toBe('home cmp');
    // another format in the storage is ignored
    expect(boot('', { ...state, v: 2 })).toBe('');
    // a parameter of another page is not a link here: the stored inputs stay
    expect(boot('?sort=bonus', state)).toBe('home cmp');
    expect(boot('?split=30&wealth=5', state)).toBe('home cmp');
    expect(boot('?utm_source=x', state)).toBe('home cmp');
    // the marriage map: its own parameters, stored inputs and note in the history; the residence
    // is the stored one of the income map, compared municipalities are not shown there
    const heirat = { pathname: '/heirat', stored: { v: 1, id: 'h1' }, tagName: 'skHeirat' };
    expect(boot('', state, undefined, false, heirat)).toBe('home');
    expect(boot('?sort=bonus', state, undefined, false, heirat)).toBe('');
    expect(boot('?bfs=261&split=30', undefined, undefined, false, heirat)).toBe('home');
    expect(boot('?status=m', state, undefined, false, heirat)).toBe('home');
    expect(boot('?bfs=261&split=30', state, 'h1', false, heirat)).toBe('home');
    expect(boot('?bfs=261&split=30', state, 'gone', false, heirat)).toBe('home');
    expect(boot('?bfs=261', { ...state, home: null }, 'gone', false, heirat)).toBe('');
    // the capital map
    const kapital = { pathname: '/kapitalbezug', stored: { v: 1, id: 'k1' }, tagName: 'skKapital' };
    expect(boot('?k=500000', state, undefined, false, kapital)).toBe('');
    expect(boot('?income=90000', state, undefined, false, kapital)).toBe('home');
    expect(boot('?bfs=261&vs=66', undefined, undefined, false, kapital)).toBe('home');
    // a map that is mounted later sets the same tokens from its restored inputs
    expect(summaryTokens(false, false)).toBe(boot('', undefined));
    expect(summaryTokens(true, false)).toBe(boot('', { ...state, compare: [] }));
    expect(summaryTokens(true, true)).toBe(boot('', state));
    expect(summaryTokens(false, true)).toBe(boot('', { ...state, home: null }));
  });

  test('own home: the switch, a cleared field and an entered 0 survive a reload', () => {
    const reloaded = (patch: Partial<StoredState>) =>
      parseStored(JSON.stringify({ ...state, ...patch }), limits)!;
    // the switch is on, the imputed rental value not entered yet
    expect(reloaded({ more: { home: {} }, extraFields: ['eigentum'] })).toMatchObject({
      more: { home: {} },
      extraFields: ['eigentum']
    });
    // a cleared imputed rental value is no value, an entered 0 is one
    const cleared = reloaded({ more: { home: { interest: 9000 } } }).more.home!;
    expect(cleared).toEqual({ interest: 9000 });
    expect('rentalValue' in cleared).toBe(false);
    expect(reloaded({ more: { home: { rentalValue: 0, rentalValueBund: 0 } } }).more.home).toEqual({
      rentalValue: 0,
      rentalValueBund: 0
    });
    // switched off: the amounts are kept, and the other debts with them
    const home = { rentalValue: 24000, interest: 9000, built: 1995, value: 700000 };
    const off = reloaded({ more: { wealth: -50000, rent: 20000 }, homeKept: home });
    expect(off.homeKept).toEqual(home);
    expect(off.more).toEqual({ wealth: -50000, rent: 20000 });
    // switched off with an emptied home: the empty home is kept, it holds the other debts
    const emptied = reloaded({ more: { wealth: -50000 }, homeKept: {} });
    expect(emptied.homeKept).toEqual({});
    expect(emptied.more).toEqual({ wealth: -50000 });
    // a year of construction after the tax year is not restored
    expect(
      reloaded({
        more: { home: { rentalValue: 24000, built: 2090 } },
        homeKept: { interest: 9000, built: 2090 }
      })
    ).toMatchObject({ more: { home: { rentalValue: 24000 } }, homeKept: { interest: 9000 } });
    expect(
      reloaded({ more: { home: { rentalValue: 24000, built: 2090 } } }).more.home
    ).not.toHaveProperty('built');
    // without a kept home there are no other debts, and nothing invalid is kept
    expect(reloaded({ more: { wealth: -50000 } }).more).toEqual({});
    expect('homeKept' in reloaded({ more: {} })).toBe(false);
    expect(
      reloaded({ homeKept: { rentalValue: -1, built: 999 } as StoredState['homeKept'] }).homeKept
    ).toEqual({});
    expect('homeKept' in reloaded({ homeKept: 'home' as unknown as StoredState['homeKept'] })).toBe(
      false
    );
  });

  test('a cleared own amount is not an entered 0 after a reload', () => {
    /** The remembered amounts after the state went through the storage and came back */
    const reloaded = (more: StoredState['more'], remembered: StoredState['remembered']) => {
      const stored = parseStored(JSON.stringify({ ...state, more, remembered }), limits)!;
      return restoredRemembered(activeAmounts(stored.more), stored.remembered);
    };
    // "Eigener Betrag", then the field cleared: it holds 0 and nothing is remembered. After the
    // reload nothing is remembered either: "Eigener Betrag" starts from the assumption again
    const cleared = reloaded({ premiums: 0, persons: [{ pension: 0 }] }, {});
    expect(cleared).toEqual({});
    expect('premiums' in cleared).toBe(false);
    expect('pension0' in cleared).toBe(false);
    // a 0 that was typed is remembered as 0, before and after the reload
    expect(reloaded({ premiums: 0, rent: 0 }, { premiums: 0, rent: 0 })).toEqual({
      premiums: 0,
      rent: 0
    });
    // one field cleared, the other one set to 0: each keeps its meaning
    expect(reloaded({ premiums: 0, rent: 0 }, { rent: 0 })).toEqual({ rent: 0 });
    // an amount in a field is the remembered one, also over an older number of the memory
    expect(reloaded({ premiums: 4000 }, { premiums: 3000, rent: 18000 })).toEqual({
      premiums: 4000,
      rent: 18000
    });
    // a mode that is not an amount ("keine") keeps what was typed before
    expect(
      reloaded({ persons: [{ pension: 'none' }, { pension: 2500 }] }, { pension0: 7200 })
    ).toEqual({ pension0: 7200, pension1: 2500 });
    // a link carries no memory: every amount in it was entered, also a 0
    expect(restoredRemembered(activeAmounts({ premiums: 0, rent: 21000 }))).toEqual({
      premiums: 0,
      rent: 21000
    });
    // an amount above the limit of its field is never remembered
    expect(restoredRemembered(activeAmounts({ premiums: 500000 }), {})).toEqual({});
  });
});
