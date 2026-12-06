import { describe, expect, test } from 'vitest';
import { effectScope, nextTick, ref, shallowRef, watch } from 'vue';
import type { TaxMapLocations } from '../../taxes/taxMap';
import { createLocationList } from '../locationList';
import { pinnedIn, prepareLocations, PreparedLocations, residenceIn } from '../model';
import { createInputRequest } from '../request';
import { createResidence } from '../residence';
import { aliasAfterStored, HomeAlias, residenceAfter, storedHomeOf } from '../years';

const MOUTIER_BE = 700;
const MOUTIER = 6831;

const listOf = (year: number, bfs: number[], continues?: [number, number][]) =>
  prepareLocations({
    year,
    version: `${year}-${continues ? 'v' : 'before'}`,
    bfs,
    name: bfs.map((id) => `Gemeinde ${id}`),
    canton: bfs.map(() => 'BE'),
    rateCanton: bfs.map(() => 100),
    rateCity: bfs.map(() => 100),
    continues
  } satisfies TaxMapLocations);

/** 2026: Moutier is 6831 (700 before), 703 and 707 still exist */
const list2026 = listOf(2026, [261, 703, 707, MOUTIER], [[MOUTIER_BE, MOUTIER]]);
/** 2027: 703 and 707 are 718 */
const list2027 = listOf(
  2027,
  [261, 718, MOUTIER],
  [
    [MOUTIER_BE, MOUTIER],
    [703, 718],
    [707, 718]
  ]
);

/** The list of 2026 as a browser kept it from before the list named the earlier numbers */
const listBefore = listOf(2026, [261, 703, 707, MOUTIER]);

describe('a stored number in the list of a map', () => {
  test('itself, the municipality that continues it, or none', () => {
    expect(residenceIn(list2026, 261)).toBe(261);
    expect(residenceIn(list2026, MOUTIER_BE)).toBe(MOUTIER);
    expect(residenceIn(list2027, 703)).toBe(718);
    expect(residenceIn(list2026, 99999)).toBeNull();
    // a number of a later year is not known to an earlier list
    expect(residenceIn(list2026, 718)).toBeNull();
    expect(residenceIn(list2026, null)).toBeNull();
  });

  test('a list of before the earlier numbers were named cannot say', () => {
    // its own municipalities and no residence are what they are ...
    expect(residenceIn(listBefore, 261)).toBe(261);
    expect(residenceIn(listBefore, null)).toBeNull();
    // ... any other number may be one of an earlier year: neither kept nor dropped
    expect(residenceIn(listBefore, MOUTIER_BE)).toBeUndefined();
    expect(residenceIn(listBefore, 99999)).toBeUndefined();
    // pinned numbers it cannot judge stay
    const pinned = [MOUTIER_BE, 261];
    expect(pinnedIn(listBefore, pinned, null)).toBe(pinned);
  });

  test('pinned municipalities: continued, without the unknown, the residence and repetitions', () => {
    const pinned = [261, 703];
    expect(pinnedIn(list2026, pinned, null)).toBe(pinned);
    expect(pinnedIn(list2026, [MOUTIER_BE, 261, 99999], null)).toEqual([MOUTIER, 261]);
    expect(pinnedIn(list2027, [703, 707, 261], null)).toEqual([718, 261]);
    expect(pinnedIn(list2026, [MOUTIER_BE, 261], MOUTIER)).toEqual([261]);
  });
});

/**
 * A page wired like the map stores (composables/useTaxMap.ts): a request whose key leaves out
 * the residence, a first list that arrives on its own, a result that is shown with its list, and
 * the rule of the page for a residence the list does not know.
 * - 'years': the year comparison. The server resolves the residence, the answer decides.
 * - 'map': the other maps. The server rejects a number it does not know, the rule of the page
 *   (lib/steuerkarte/residence.ts, the one the stores use) resolves it in the list.
 * The storage of the browser is one number here (`storage`): what the other tabs read. A tab
 * writes what was changed in it, not what it took over from another tab.
 */
const page = (kind: 'years' | 'map', stored: number, serverList: PreparedLocations) => {
  const home = ref<number | null>(stored);
  const alias = shallowRef<HomeAlias>();
  const locations = shallowRef<PreparedLocations>();
  let storage: number | null = stored;
  /** The lists the page fetches again (a list that cannot say), answered by the test */
  const refetched: {
    reload: boolean;
    resolve: (list: PreparedLocations) => void;
    reject: (error: Error) => void;
  }[] = [];
  const locationList = createLocationList<PreparedLocations>({
    list: locations,
    fetch: (_year, reload = false) =>
      new Promise((resolve, reject) => refetched.push({ reload, resolve, reject })),
    missing: () => {}
  });
  const residence = createResidence({
    list: locations,
    home,
    setHome: (bfs) => (home.value = bfs),
    refresh: locationList.refresh,
    // stored after the change (the stores debounce it)
    replaced: () => queueMicrotask(() => (storage = home.value))
  });
  const shown = ref<{ home: number | null }>();
  const sent: (number | null)[] = [];
  const failures: unknown[] = [];
  const responses: (() => void)[] = [];
  const scope = effectScope();
  const request = scope.run(() => {
    const created = createInputRequest({
      key: () => 'household',
      body: () => ({ bfs: home.value }),
      has: () => shown.value !== undefined,
      load: (body) =>
        new Promise<() => void>((resolve, reject) => {
          sent.push(body.bfs);
          responses.push(() => {
            // the list of the server names the earlier numbers: it always knows
            const answered = residenceIn(serverList, body.bfs) ?? null;
            // the other maps reject a number that is not a municipality of their year
            if (kind === 'map' && answered !== body.bfs) return reject(new Error('400'));
            resolve(() => {
              // list and result are committed together
              locations.value = serverList;
              shown.value = { home: answered };
              const settled =
                kind === 'years' ? residenceAfter(body.bfs, answered, home.value) : undefined;
              if (settled) {
                if (settled.alias) alias.value = settled.alias;
                home.value = settled.home;
              }
            });
          });
        }),
      failed: (error) => failures.push(error)
    });
    watch(home, (residence) => {
      // the answer on screen is for this residence already (it was settled with it)
      if (kind === 'years' && created.resultCurrent.value && shown.value?.home === residence)
        return;
      created.calculate();
    });
    watch(locations, (list) => {
      if (list && kind !== 'years') residence.settle();
    });
    return created;
  })!;
  const settle = async () => {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  };
  /** The first list of the page arrives (never replaces the list of a result) */
  const firstList = async (list: PreparedLocations) => {
    if (!locations.value) locations.value = list;
    await settle();
  };
  /** The response of request i arrives */
  const respond = async (i: number) => {
    responses[i]();
    await settle();
  };
  /** Another tab stored a residence: taken over, which is not an edit (nothing is written) */
  const fromTab = async (bfs: number | null) => {
    storage = bfs;
    home.value = kind === 'years' ? bfs : residence.incoming(bfs);
    await settle();
  };
  request.calculate();
  const state = () => ({
    home: home.value,
    stored: kind === 'years' ? storedHomeOf(home.value, alias.value) : storage,
    shown: shown.value?.home,
    current: request.resultCurrent.value,
    sent: [...sent],
    failed: request.failure.value !== undefined
  });
  return { firstList, respond, fromTab, refetched, settle, state, scope, failures };
};

describe('a residence of an earlier year, whichever arrives first: the list or the answer', () => {
  const resolved = {
    home: MOUTIER,
    stored: MOUTIER_BE,
    shown: MOUTIER,
    current: true,
    sent: [MOUTIER_BE],
    failed: false
  };

  test('year comparison, the list first: the stored number waits for the answer', async () => {
    const p = page('years', MOUTIER_BE, list2026);
    await p.firstList(list2026);
    // nothing is cleared and no second request starts: the answer of the first one is not lost
    expect(p.state()).toMatchObject({ home: MOUTIER_BE, sent: [MOUTIER_BE], shown: undefined });
    await p.respond(0);
    expect(p.state()).toEqual(resolved);
    p.scope.stop();
  });

  test('year comparison, the answer first', async () => {
    const p = page('years', MOUTIER_BE, list2026);
    await p.respond(0);
    expect(p.state()).toEqual(resolved);
    await p.firstList(list2026);
    expect(p.state()).toEqual(resolved);
    p.scope.stop();
  });

  test('year comparison after a new tax year: the first list is of the year before', async () => {
    // the map shows 2027, the first list is the one of the other maps (2026)
    for (const listFirst of [true, false]) {
      // Reconvilier (703) is a municipality of 2026 and part of 718 from 2027
      const merged = page('years', 703, list2027);
      if (listFirst) await merged.firstList(list2026);
      await merged.respond(0);
      if (!listFirst) await merged.firstList(list2026);
      expect(merged.state()).toEqual({
        ...resolved,
        home: 718,
        stored: 703,
        shown: 718,
        sent: [703]
      });
      merged.scope.stop();
      // a municipality of 2027 chosen on this page: the list of 2026 does not know it
      const later = page('years', 718, list2027);
      if (listFirst) await later.firstList(list2026);
      await later.respond(0);
      if (!listFirst) await later.firstList(list2026);
      expect(later.state()).toEqual({
        ...resolved,
        home: 718,
        stored: 718,
        shown: 718,
        sent: [718]
      });
      later.scope.stop();
    }
  });

  test('year comparison, a number no year knows: no residence, one request', async () => {
    for (const listFirst of [true, false]) {
      const p = page('years', 99999, list2026);
      if (listFirst) await p.firstList(list2026);
      await p.respond(0);
      if (!listFirst) await p.firstList(list2026);
      // the result of the request is on screen (the residence is not part of what it shows)
      expect(p.state()).toMatchObject({ home: null, stored: null, shown: null, failed: false });
      expect(p.state().sent[0]).toBe(99999);
      p.scope.stop();
    }
  });

  test('the other maps, the list first: the municipality that continues it, asked for again', async () => {
    const p = page('map', MOUTIER_BE, list2026);
    await p.firstList(list2026);
    expect(p.state()).toMatchObject({ home: MOUTIER, sent: [MOUTIER_BE, MOUTIER] });
    // the request with the old number was dropped: its rejection is about nothing
    await p.respond(0);
    expect(p.state()).toMatchObject({ failed: false, shown: undefined });
    await p.respond(1);
    expect(p.state()).toMatchObject({
      home: MOUTIER,
      stored: MOUTIER,
      shown: MOUTIER,
      current: true
    });
    expect(p.failures).toEqual([]);
    p.scope.stop();
  });

  test('the other maps, the rejection first: resolved when the list arrives', async () => {
    const p = page('map', MOUTIER_BE, list2026);
    await p.respond(0);
    expect(p.state()).toMatchObject({ home: MOUTIER_BE, failed: true });
    await p.firstList(list2026);
    expect(p.state()).toMatchObject({ home: MOUTIER, sent: [MOUTIER_BE, MOUTIER] });
    await p.respond(1);
    expect(p.state()).toMatchObject({
      home: MOUTIER,
      shown: MOUTIER,
      current: true,
      failed: false
    });
    p.scope.stop();
  });

  test('the other maps, a number no year knows: no residence', async () => {
    const p = page('map', 99999, list2026);
    await p.firstList(list2026);
    await p.respond(1);
    expect(p.state()).toMatchObject({
      home: null,
      shown: null,
      sent: [99999, null],
      failed: false
    });
    p.scope.stop();
  });
});

describe('an open map takes a residence of an earlier year from another tab', () => {
  /** Zürich on screen, with its list and its result */
  const open = async () => {
    const p = page('map', 261, list2026);
    await p.firstList(list2026);
    await p.respond(0);
    expect(p.state()).toMatchObject({ home: 261, shown: 261, sent: [261], current: true });
    return p;
  };

  test('the year comparison stored Moutier 700: asked for as 6831, and stored so', async () => {
    const p = await open();
    await p.fromTab(MOUTIER_BE);
    // the earlier number never reaches the server (it would reject it)
    expect(p.state()).toMatchObject({ home: MOUTIER, sent: [261, MOUTIER], stored: MOUTIER });
    await p.respond(1);
    expect(p.state()).toMatchObject({ shown: MOUTIER, current: true, failed: false });
    expect(p.failures).toEqual([]);
    p.scope.stop();
  });

  test('a municipality of the list is taken as it is, and not written back', async () => {
    const p = await open();
    await p.fromTab(703);
    expect(p.state()).toMatchObject({ home: 703, sent: [261, 703], stored: 703 });
    p.scope.stop();
  });

  test('a number the current list does not know: no residence, stored as none', async () => {
    const p = await open();
    await p.fromTab(99999);
    expect(p.state()).toMatchObject({ home: null, sent: [261, null], stored: null });
    p.scope.stop();
  });

  test('before the list is there: resolved when it arrives', async () => {
    const p = page('map', 261, list2026);
    await p.fromTab(MOUTIER_BE);
    expect(p.state()).toMatchObject({ home: MOUTIER_BE, stored: MOUTIER_BE });
    await p.firstList(list2026);
    expect(p.state()).toMatchObject({ home: MOUTIER, stored: MOUTIER });
    expect(p.state().sent.at(-1)).toBe(MOUTIER);
    p.scope.stop();
  });

  test('the year comparison takes the successor back and stops storing the earlier number', () => {
    // its alias: 700 stored, 6831 shown. Another map stored 6831: that is the residence now
    const alias: HomeAlias = { stored: MOUTIER_BE, shown: MOUTIER };
    expect(storedHomeOf(MOUTIER, alias)).toBe(MOUTIER_BE);
    const after = aliasAfterStored(alias, MOUTIER);
    expect(after).toBeUndefined();
    expect(storedHomeOf(MOUTIER, after)).toBe(MOUTIER);
    // any other residence from another tab leaves the alias (it applies to its number only)
    expect(aliasAfterStored(alias, 261)).toBe(alias);
    expect(aliasAfterStored(alias, MOUTIER_BE)).toBe(alias);
    expect(aliasAfterStored(undefined, MOUTIER)).toBeUndefined();
  });
});

describe('a list the browser kept from before the earlier numbers were named', () => {
  test('the residence is kept and nothing is stored until a current list answers', async () => {
    const p = page('map', MOUTIER_BE, list2026);
    await p.firstList(listBefore);
    // not cleared, not stored as none; a current list is fetched past the cache
    expect(p.state()).toMatchObject({ home: MOUTIER_BE, stored: MOUTIER_BE, sent: [MOUTIER_BE] });
    expect(p.refetched).toEqual([expect.objectContaining({ reload: true })]);
    p.refetched[0].resolve(list2026);
    await p.settle();
    expect(p.state()).toMatchObject({
      home: MOUTIER,
      stored: MOUTIER,
      sent: [MOUTIER_BE, MOUTIER]
    });
    await p.respond(1);
    expect(p.state()).toMatchObject({ shown: MOUTIER, current: true, failed: false });
    p.scope.stop();
  });

  test('a number no year knows goes only on the word of the current list', async () => {
    const p = page('map', 99999, list2026);
    await p.firstList(listBefore);
    expect(p.state()).toMatchObject({ home: 99999, stored: 99999 });
    p.refetched[0].resolve(list2026);
    await p.settle();
    expect(p.state()).toMatchObject({ home: null, stored: null });
    p.scope.stop();
  });

  test('the current list cannot be fetched, or is as old: the residence stays stored', async () => {
    const failing = page('map', MOUTIER_BE, list2026);
    await failing.firstList(listBefore);
    failing.refetched[0].reject(new Error('Gemeinden: 503'));
    await failing.settle();
    expect(failing.state()).toMatchObject({ home: MOUTIER_BE, stored: MOUTIER_BE });
    failing.scope.stop();

    const old = page('map', MOUTIER_BE, list2026);
    await old.firstList(listBefore);
    // a server of before the field answers again: asked once, not in a loop
    old.refetched[0].resolve(listOf(2026, [261, 703, 707, MOUTIER]));
    await old.settle();
    expect(old.state()).toMatchObject({ home: MOUTIER_BE, stored: MOUTIER_BE });
    expect(old.refetched).toHaveLength(1);
    old.scope.stop();
  });

  test('from another tab while such a list is on screen: kept, then resolved', async () => {
    const p = page('map', 261, list2026);
    await p.firstList(listBefore);
    expect(p.refetched).toHaveLength(0);
    await p.fromTab(MOUTIER_BE);
    expect(p.state()).toMatchObject({ home: MOUTIER_BE, stored: MOUTIER_BE });
    p.refetched[0].resolve(list2026);
    await p.settle();
    expect(p.state()).toMatchObject({ home: MOUTIER, stored: MOUTIER });
    p.scope.stop();
  });
});
