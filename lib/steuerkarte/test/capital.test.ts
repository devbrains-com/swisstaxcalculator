import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  CAPITAL_STATE_PARAMS,
  capitalAdjusted,
  capitalAsTaxMapResult,
  capitalFields,
  capitalMethods,
  capitalQuery,
  capitalRequest,
  defaultCapitalInputs,
  inYearsText,
  medianIndex,
  parseStoredCapital,
  partnerCapitalOf,
  partnerSexOf,
  payoutText,
  readCapitalQuery,
  readStoredCapital,
  sanitizeCapitalInputs,
  writeStoredCapital,
  yearlyTaxes,
  yearsText
} from '../capital';
import type { CapitalInputs, StoredCapital } from '../capital';
import { cantonCodes } from '../cantons';
import {
  CAPITAL_STORAGE_KEY,
  CLEAR_SIGNAL_KEY,
  STORAGE_KEY,
  clearAllStored,
  defaultShared,
  editedShared,
  isClearSignal,
  mergeFields,
  mergeShared,
  readShared,
  readSharedId,
  writeShared
} from '../storage';
import type { SharedInputs } from '../storage';
import type { CapitalMapResult } from '../../taxes/capitalMap';
import { normalizeCapitalMapInput } from '../../taxes/capitalMap';

const single: SharedInputs = { home: 66, relationship: 's', children: 0 };
const married: SharedInputs = { home: 66, relationship: 'm', children: 0 };
const nowhere: SharedInputs = { home: null, relationship: 's', children: 0 };
const inputs = (patch: Partial<CapitalInputs> = {}): CapitalInputs => ({
  ...defaultCapitalInputs(),
  ...patch
});
const queryOf = (shared: SharedInputs, value: CapitalInputs) =>
  new URLSearchParams(capitalQuery(shared, value));

describe('request of the capital map', () => {
  test('the simple case sends the defaults and no spouse', () => {
    expect(capitalRequest(single, inputs())).toEqual({
      bfs: 66,
      amount: 500000,
      relationship: 's',
      children: 0,
      years: 1,
      age: 65,
      sex: 'm',
      confession: 'other',
      partner: undefined
    });
  });

  test('no residence: no bfs; no valid amount: no request', () => {
    expect(capitalRequest(nowhere, inputs())?.bfs).toBeUndefined();
    expect(capitalRequest(single, inputs({ amount: null }))).toBeUndefined();
  });

  test('a spouse without capital sends no age and no sex', () => {
    expect(capitalRequest(married, inputs({ partnerConfession: 'roman' }))?.partner).toEqual({
      capital: 0,
      confession: 'roman'
    });
  });

  test('a spouse with capital: same age and the other sex unless entered', () => {
    expect(capitalRequest(married, inputs({ partnerCapital: 200000 }))?.partner).toEqual({
      capital: 200000,
      confession: 'other',
      age: 65,
      sex: 'f'
    });
    expect(
      capitalRequest(
        married,
        inputs({ sex: 'f', partnerCapital: 200000, partnerAge: 62, partnerSex: 'f' })
      )?.partner
    ).toEqual({ capital: 200000, confession: 'other', age: 62, sex: 'f' });
    expect(partnerSexOf(inputs({ sex: 'f' }))).toBe('m');
  });

  test('the capital of the spouse never exceeds the amount and is dropped for singles', () => {
    expect(partnerCapitalOf(inputs({ amount: 100000, partnerCapital: 300000 }), 'm')).toBe(100000);
    expect(partnerCapitalOf(inputs({ partnerCapital: 300000 }), 's')).toBe(0);
    expect(partnerCapitalOf(inputs({ amount: null, partnerCapital: 300000 }), 'm')).toBe(0);
    expect(capitalRequest(single, inputs({ partnerCapital: 300000 }))?.partner).toBeUndefined();
  });

  test('every request the page can build passes the validation of the server', () => {
    const cases: [SharedInputs, CapitalInputs][] = [
      [single, inputs()],
      [nowhere, inputs({ amount: 0 })],
      [{ ...single, children: 9 }, inputs({ years: 5, age: 70, sex: 'f', confession: 'christ' })],
      [married, inputs({ partnerConfession: 'protestant' })],
      [married, inputs({ amount: 100000, partnerCapital: 300000, partnerAge: 58 })],
      [married, inputs({ partnerCapital: 250000, partnerSex: 'm' })]
    ];
    for (const [shared, value] of cases) {
      const request = capitalRequest(shared, value);
      // as it travels: JSON drops what is undefined
      expect(() => normalizeCapitalMapInput(JSON.parse(JSON.stringify(request)))).not.toThrow();
    }
  });

  test('counts what «Mehr Angaben» changed', () => {
    expect(capitalAdjusted(single, inputs())).toBe(0);
    expect(capitalAdjusted(single, inputs({ amount: null }))).toBe(0);
    // the amount, the staggering and the children are not behind «Mehr Angaben»
    expect(capitalAdjusted(single, inputs({ amount: 900000, years: 3 }))).toBe(0);
    expect(capitalAdjusted(single, inputs({ age: 60 }))).toBe(1);
    expect(capitalAdjusted(single, inputs({ age: 60, sex: 'f', confession: 'roman' }))).toBe(3);
    // inputs of a spouse do not count for a single person
    expect(capitalAdjusted(single, inputs({ partnerCapital: 100000 }))).toBe(0);
    expect(capitalAdjusted(married, inputs({ partnerCapital: 100000 }))).toBeGreaterThan(0);
  });
});

describe('address of the capital map', () => {
  test('the simple case has an empty query', () => {
    expect(capitalQuery(nowhere, inputs())).toEqual({});
    expect(capitalQuery(single, inputs())).toEqual({ bfs: '66' });
  });

  test('names only what differs from the defaults', () => {
    expect(
      capitalQuery(
        { ...married, children: 2 },
        inputs({ amount: 1000000, years: 3, confession: 'roman' })
      )
    ).toEqual({ bfs: '66', status: 'm', k: '1000000', n: '3', kids: '2', conf: 'kath' });
  });

  test('round trip of every input', () => {
    const cases: [SharedInputs, CapitalInputs][] = [
      [single, inputs()],
      [{ home: null, relationship: 'm', children: 0 }, inputs({ amount: 0 })],
      [{ ...single, children: 9 }, inputs({ amount: 123456, years: 5, age: 58, sex: 'f' })],
      [single, inputs({ confession: 'protestant' })],
      [married, inputs({ confession: 'christ', partnerConfession: 'roman' })],
      [
        married,
        inputs({
          partnerCapital: 200000,
          partnerAge: 61,
          partnerSex: 'm',
          partnerConfession: 'roman'
        })
      ]
    ];
    for (const [shared, value] of cases)
      expect(readCapitalQuery(queryOf(shared, value))).toEqual({ shared, inputs: value });
  });

  test('of the spouse only what applies is written', () => {
    // single: nothing of a spouse
    expect(
      capitalQuery(single, inputs({ partnerCapital: 200000, partnerConfession: 'roman' }))
    ).toEqual({ bfs: '66' });
    // no capital of the spouse: neither age nor sex
    expect(capitalQuery(married, inputs({ partnerAge: 60, partnerSex: 'm' }))).toEqual({
      bfs: '66',
      status: 'm'
    });
    // the same age and the other sex are the defaults
    expect(
      capitalQuery(married, inputs({ partnerCapital: 1, partnerAge: 65, partnerSex: 'f' }))
    ).toEqual({ bfs: '66', status: 'm', pk: '1' });
  });

  test('an invalid amount is not written and reads as the default', () => {
    expect(capitalQuery(single, inputs({ amount: null }))).toEqual({ bfs: '66' });
  });

  test('what a query names wrongly is the default', () => {
    const read = readCapitalQuery(
      new URLSearchParams(
        'bfs=0&status=x&k=-5&n=6&kids=10&age=17&sex=x&conf=zen&pk=1e6&pa=200&ps=1&pc='
      )
    );
    expect(read).toEqual({ shared: nowhere, inputs: inputs() });
    expect(readCapitalQuery(new URLSearchParams('k=99999999999')).inputs.amount).toBe(500000);
    expect(readCapitalQuery(new URLSearchParams('n=3.5')).inputs.years).toBe(1);
  });

  test('reads the civil status of the calculator links too', () => {
    expect(readCapitalQuery(new URLSearchParams('status=verheiratet')).shared.relationship).toBe(
      'm'
    );
  });

  test('every parameter the query writes is a state parameter', () => {
    const query = capitalQuery(
      { ...married, children: 1 },
      inputs({
        amount: 1,
        years: 2,
        age: 60,
        sex: 'f',
        confession: 'roman',
        partnerCapital: 1,
        partnerAge: 61,
        partnerSex: 'f',
        partnerConfession: 'roman'
      })
    );
    for (const name of Object.keys(query)) expect(CAPITAL_STATE_PARAMS).toContain(name);
    // all of them but the comparison and the view, which the page writes itself
    expect(Object.keys(query).length).toBe(CAPITAL_STATE_PARAMS.length - 2);
  });
});

describe('stored inputs of the capital map', () => {
  const state: StoredCapital = {
    v: 1,
    id: 'mf3k2a-9xq1',
    inputs: inputs({
      amount: 800000,
      years: 3,
      age: 63,
      sex: 'f',
      confession: 'roman',
      partnerCapital: 300000,
      partnerAge: 66,
      partnerSex: 'm',
      partnerConfession: 'protestant'
    }),
    compare: [261, 1711],
    view: 'k',
    search: 'bfs=66&k=800000&n=3'
  };

  test('reads back what was written', () => {
    expect(parseStoredCapital(JSON.stringify(state))).toEqual(state);
    // an amount that was not valid when stored stays empty
    const empty = { ...state, inputs: { ...state.inputs, amount: null } };
    expect(parseStoredCapital(JSON.stringify(empty))).toEqual(empty);
  });

  test('ignores what is not this format', () => {
    for (const raw of [null, '', '{broken', '[1,2]', '"text"', 'null'])
      expect(parseStoredCapital(raw)).toBeUndefined();
    expect(parseStoredCapital(JSON.stringify({ ...state, v: 2 }))).toBeUndefined();
  });

  test('invalid fields fall back to their default, valid ones stay', () => {
    const parsed = parseStoredCapital(
      JSON.stringify({
        v: 1,
        id: '<script>',
        inputs: {
          amount: '800000',
          years: 9,
          children: -1,
          age: 63,
          sex: 'x',
          confession: 'zen',
          partnerCapital: 1.5,
          partnerAge: 12,
          partnerSex: 'f',
          extra: true
        },
        compare: [261, 'x', 261, -4, 1711],
        view: 'z',
        search: 7
      })
    );
    expect(parsed).toEqual({
      v: 1,
      id: '0',
      inputs: inputs({ age: 63, partnerSex: 'f' }),
      compare: [261, 1711],
      view: null,
      search: ''
    });
    expect(sanitizeCapitalInputs('text')).toEqual(inputs());
    expect(sanitizeCapitalInputs(null)).toEqual(inputs());
  });
});

describe('storage of the browser shared by both maps', () => {
  let store: Map<string, string>;
  let broken = false;
  const fail = () => {
    throw new Error('storage disabled');
  };
  beforeEach(() => {
    store = new Map();
    broken = false;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => (broken ? fail() : (store.get(key) ?? null)),
        setItem: (key: string, value: string) => (broken ? fail() : void store.set(key, value)),
        removeItem: (key: string) => (broken ? fail() : void store.delete(key))
      }
    };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });
  const income = () => JSON.parse(store.get(STORAGE_KEY) ?? 'null');

  test('nothing stored: nothing shared', () => {
    expect(readShared()).toBeUndefined();
    store.set(STORAGE_KEY, '{broken');
    expect(readShared()).toBeUndefined();
    store.set(STORAGE_KEY, JSON.stringify({ v: 2, home: 66 }));
    expect(readShared()).toBeUndefined();
  });

  test('reads residence, civil status and children of the income map', () => {
    store.set(
      STORAGE_KEY,
      JSON.stringify({ v: 1, id: 'a', home: 66, relationship: 'm', children: 3 })
    );
    expect(readShared()).toEqual({ home: 66, relationship: 'm', children: 3 });
    store.set(
      STORAGE_KEY,
      JSON.stringify({ v: 1, id: 'a', home: 'x', relationship: 7, children: 10 })
    );
    expect(readShared()).toEqual(defaultShared());
  });

  test('writing keeps everything else of the income map', () => {
    const stored = {
      v: 1,
      id: 'mf3k2a-9xq1',
      home: 261,
      income: 160000,
      relationship: 's',
      children: 2,
      more: { premiums: 8000 },
      compare: [1711],
      future: { unknown: true }
    };
    store.set(STORAGE_KEY, JSON.stringify(stored));
    expect(writeShared({ home: 66, relationship: 'm' })).toBe(true);
    expect(income()).toEqual({ ...stored, home: 66, relationship: 'm' });
    expect(readShared()).toEqual({ home: 66, relationship: 'm', children: 2 });
    expect(writeShared({ home: null, children: 0 })).toBe(true);
    expect(income()).toEqual({ ...stored, home: null, relationship: 'm', children: 0 });
  });

  test('only the fields given are written: what another tab stored meanwhile stays', () => {
    // an old tab of the capital map: it read Opfikon, single; the years were changed in it
    const oldTab = { home: 66, relationship: 's', children: 0 } as const;
    // meanwhile another tab moved to Wollerau and married
    store.set(
      STORAGE_KEY,
      JSON.stringify({ v: 1, id: 'a', home: 1323, relationship: 'm', children: 0 })
    );
    // nothing of the shared inputs was edited in the old tab: nothing of them is written
    expect(editedShared(oldTab, oldTab)).toEqual({});
    expect(writeShared(editedShared(oldTab, oldTab))).toBe(true);
    expect(readShared()).toEqual({ home: 1323, relationship: 'm', children: 0 });
    // the old tab adds a child: only that goes into the storage
    const edited = editedShared({ ...oldTab, children: 1 }, oldTab);
    expect(edited).toEqual({ children: 1 });
    expect(writeShared(edited)).toBe(true);
    expect(readShared()).toEqual({ home: 1323, relationship: 'm', children: 1 });
  });

  test('a tab takes over what another tab changed, unless it edited the same input', () => {
    const synced = { home: 66, relationship: 's', children: 0 } as const;
    const stored = { home: 1323, relationship: 'm', children: 2 } as const;
    // nothing edited here: everything that changed elsewhere is taken over
    expect(mergeShared(synced, synced, stored)).toEqual({ adopt: stored, synced: stored });
    // nothing changed elsewhere: nothing to take over
    expect(mergeShared({ ...synced, children: 1 }, synced, synced)).toEqual({
      adopt: {},
      synced
    });
    // the residence was edited here too and is not stored yet: it stays, the rest is taken over
    const merged = mergeShared({ ...synced, home: 261 }, synced, stored);
    expect(merged.adopt).toEqual({ relationship: 'm', children: 2 });
    expect(merged.synced).toEqual(stored);
    // ... and is what this tab still has to write
    expect(editedShared({ home: 261, relationship: 'm', children: 2 }, merged.synced)).toEqual({
      home: 261
    });
    // the inputs were deleted elsewhere: the tab goes back to the start with them
    expect(mergeShared(synced, synced, defaultShared()).adopt).toEqual({ home: null });
    expect(mergeShared(stored, stored, defaultShared()).adopt).toEqual(defaultShared());
  });

  test('the same values are not written again', () => {
    const raw = JSON.stringify({ relationship: 'm', v: 1, home: 66, id: 'a' });
    store.set(STORAGE_KEY, raw);
    expect(writeShared({ home: 66, relationship: 'm', children: 0 })).toBe(true);
    expect(writeShared({})).toBe(true);
    expect(store.get(STORAGE_KEY)).toBe(raw);
  });

  test('without a stored state one is started, but never for the pristine state', () => {
    expect(writeShared(defaultShared())).toBe(true);
    expect(store.has(STORAGE_KEY)).toBe(false);
    expect(writeShared({ children: 2 })).toBe(true);
    expect(income()).toMatchObject({ v: 1, children: 2 });
    expect(income().id).toMatch(/^[\w-]{1,40}$/);
    expect(readShared()).toEqual({ home: null, relationship: 's', children: 2 });
  });

  test('the capital inputs have their own entry', () => {
    const state: StoredCapital = {
      v: 1,
      id: 'a',
      inputs: inputs({ years: 3 }),
      compare: [],
      view: null,
      search: 'n=3'
    };
    expect(readStoredCapital()).toBeUndefined();
    expect(writeStoredCapital(state)).toBe(true);
    expect([...store.keys()]).toEqual([CAPITAL_STORAGE_KEY]);
    expect(readStoredCapital()).toEqual(state);
    expect(writeStoredCapital(null)).toBe(true);
    expect(store.size).toBe(0);
  });

  test('«Angaben löschen» leaves neither entry, other keys stay', () => {
    store.set(STORAGE_KEY, '{}');
    store.set(CAPITAL_STORAGE_KEY, '{}');
    store.set('theme', 'dark');
    expect(clearAllStored()).toBe(true);
    expect([...store.keys()]).toEqual(['theme']);
  });

  test('«Angaben löschen» tells the other tabs, also those that have nothing stored yet', () => {
    // what the other tabs see: every change of the storage, as their storage events
    const events: { key: string | null; newValue: string | null }[] = [];
    const { localStorage } = (globalThis as unknown as { window: { localStorage: Storage } })
      .window;
    const { setItem, removeItem } = localStorage;
    localStorage.setItem = (key, value) => {
      if (store.get(key) !== value) events.push({ key, newValue: value });
      setItem(key, value);
    };
    localStorage.removeItem = (key) => {
      if (store.has(key)) events.push({ key, newValue: null });
      removeItem(key);
    };
    // nothing stored at all: removing the two entries changes nothing, the signal still goes out
    expect(clearAllStored()).toBe(true);
    expect(events.map((event) => event.key)).toEqual([CLEAR_SIGNAL_KEY, CLEAR_SIGNAL_KEY]);
    expect(events.map(isClearSignal)).toEqual([true, false]);
    // ... and leaves nothing in the browser
    expect(store.size).toBe(0);
    // every clear is a signal of its own (the same value twice would be no storage event)
    expect(clearAllStored()).toBe(true);
    expect(events[2].newValue).not.toBe(events[0].newValue);
    // a save of another tab is not a clear, an emptied storage is
    expect(isClearSignal({ key: CAPITAL_STORAGE_KEY, newValue: null })).toBe(false);
    expect(isClearSignal({ key: STORAGE_KEY, newValue: '{}' })).toBe(false);
    expect(isClearSignal({ key: null, newValue: null })).toBe(true);
  });

  test('the id of the inputs of the income map tells whether they are still the ones read', () => {
    expect(readSharedId()).toBeUndefined();
    store.set(STORAGE_KEY, JSON.stringify({ v: 1, id: 'mf3k2a-9xq1', home: 66 }));
    expect(readSharedId()).toBe('mf3k2a-9xq1');
    // as the income map reads a state without a valid id
    store.set(STORAGE_KEY, JSON.stringify({ v: 1, id: 7, home: 66 }));
    expect(readSharedId()).toBe('0');
    store.set(STORAGE_KEY, '{broken');
    expect(readSharedId()).toBeUndefined();
    // the capital map started the state: it has an id from then on
    store.delete(STORAGE_KEY);
    writeShared({ home: 66 });
    expect(readSharedId()).toMatch(/^[\w-]{1,40}$/);
  });

  test('an older tab writes only what was edited in it: the newer amount stays', () => {
    const state = (patch: Partial<CapitalInputs>, compare: number[] = []) =>
      capitalFields({ inputs: inputs(patch), compare, view: null });
    // both tabs read CHF 500'000 in one year
    const synced = state({ amount: 500000 });
    // another tab stored CHF 800'000 and a comparison since
    const stored = state({ amount: 800000 }, [261]);
    // nothing edited in the older tab: it takes over what was stored
    expect(mergeFields(synced, synced, stored)).toEqual({
      adopt: { amount: 800000, compare: [261] },
      synced: stored
    });
    // the staggering was edited in it: that stays, the amount is the stored one
    const edited = state({ amount: 500000, years: 3 });
    const merged = mergeFields(edited, synced, stored);
    expect(merged.adopt).toEqual({ amount: 800000, compare: [261] });
    expect({ ...edited, ...merged.adopt }).toEqual(state({ amount: 800000, years: 3 }, [261]));
    // both edited the amount: the one of this tab, not stored yet, stays
    expect(mergeFields(state({ amount: 650000 }), synced, stored).adopt).toEqual({
      compare: [261]
    });
    // nothing changed elsewhere: nothing to take over, equal lists are no change
    expect(
      mergeFields(state({ years: 2 }, [261]), stored, state({ amount: 800000 }, [261]))
    ).toEqual({ adopt: {}, synced: stored });
    // a field that is no longer set elsewhere (the age of the spouse) is taken over as unset
    const withSpouse = state({ partnerAge: 61 });
    const unset = mergeFields(withSpouse, withSpouse, state({}));
    expect(unset.adopt).toEqual({ partnerAge: undefined });
    expect('partnerAge' in unset.adopt).toBe(true);
    // nothing stored (yet): the defaults
    expect(capitalFields()).toEqual(state({}));
  });

  test('a storage that throws never breaks the page', () => {
    broken = true;
    expect(readShared()).toBeUndefined();
    expect(writeShared({ home: 66, relationship: 'm' })).toBe(false);
    expect(readStoredCapital()).toBeUndefined();
    expect(writeStoredCapital(null)).toBe(false);
    expect(clearAllStored()).toBe(false);
  });
});

describe('result of the capital map as the shared model reads it', () => {
  const result: CapitalMapResult = {
    year: 2026,
    version: 'v',
    home: 1,
    amount: 500000,
    relationship: 's',
    children: 0,
    years: 3,
    adjusted: 0,
    payouts: [[500000], [250000, 250000], [166667, 166667, 166666], [], []],
    bund: [9000, 7000, 5000, 4000, 3000],
    canton: [100, 200],
    city: [50, 60],
    church: [0, 5],
    totals: [
      [9500, 9600],
      [7400, 7500],
      [5150, 5265],
      [4100, 4200],
      [3050, 3150]
    ],
    yearly: [
      [1717, 1755],
      [1717, 1755],
      [1716, 1755]
    ],
    calcMs: 12
  };

  test('takes the columns of the chosen staggering and the capital as the amount', () => {
    const map = capitalAsTaxMapResult(result);
    expect(map.income).toBe(500000);
    expect(map.bund).toBe(5000);
    expect(map.total).toEqual([5150, 5265]);
    expect(map.personal).toEqual([0, 0]);
    expect(map.persons).toEqual([]);
    // the parts add up to the total of every municipality
    map.total.forEach((total, i) =>
      expect(map.bund + map.canton[i] + map.city[i] + map.church[i]).toBe(total)
    );
  });
});

describe('words', () => {
  test('years', () => {
    expect(yearsText(1)).toBe('1 Jahr');
    expect(yearsText(3)).toBe('3 Jahre');
    expect(inYearsText(1)).toBe('in einem Jahr');
    expect(inYearsText(4)).toBe('in 4 Jahren');
  });

  test('the capital of one withdrawal: exact, or about', () => {
    const chf = (value: number) => String(value);
    expect(payoutText([250000, 250000], chf)).toBe('250000');
    expect(payoutText([500000], chf)).toBe('500000');
    expect(payoutText([166667, 166667, 166666], chf)).toBe('ca. 166667');
    expect(payoutText([166667, 166667, 166666], chf, 'CHF ')).toBe('ca. CHF 166667');
    expect(payoutText([250000, 250000], chf, 'CHF ')).toBe('CHF 250000');
    expect(payoutText([], chf)).toBe('');
  });

  test('the taxes of the years: one amount if they are alike, else an average', () => {
    expect(yearlyTaxes([])).toBeUndefined();
    expect(yearlyTaxes([8901, 8901, 8901])).toEqual({
      even: true,
      average: 8901,
      taxes: [8901, 8901, 8901]
    });
    // Brig-Glis, two years: the second withdrawal is taxed at a higher age
    expect(yearlyTaxes([13507, 13557])).toEqual({
      even: false,
      average: 13532,
      taxes: [13507, 13557]
    });
  });

  test('the municipality in the middle of a column', () => {
    expect(medianIndex([])).toBe(-1);
    expect(medianIndex([7])).toBe(0);
    // the lower median; equal taxes in the order of the columns
    expect(medianIndex([30, 10, 20])).toBe(2);
    expect(medianIndex([30, 10, 20, 40])).toBe(2);
    expect(medianIndex([5, 5, 5, 5])).toBe(1);
    // it does not move with the order of the other columns
    const oneYear = [40557, 23551, 32198, 51753, 22701];
    expect(medianIndex(oneYear)).toBe(2);
  });

  test('every canton has its method, in Swiss spelling', () => {
    expect(Object.keys(capitalMethods).sort()).toEqual([...cantonCodes].sort());
    for (const [, rule] of Object.values(capitalMethods)) {
      expect(rule).not.toContain('ß');
      expect(rule.endsWith('.')).toBe(true);
    }
  });
});
