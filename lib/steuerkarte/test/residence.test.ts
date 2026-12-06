import { describe, expect, test } from 'vitest';
import { effectScope, nextTick, ref, shallowRef, watch } from 'vue';
import type { TaxMapLocations } from '../../taxes/taxMap';
import { pinnedIn, prepareLocations, PreparedLocations, residenceIn } from '../model';
import { createInputRequest } from '../request';
import { HomeAlias, residenceAfter, storedHomeOf } from '../years';

const MOUTIER_BE = 700;
const MOUTIER = 6831;

const listOf = (year: number, bfs: number[], continues: [number, number][]) =>
  prepareLocations({
    year,
    version: `${year}-v`,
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

describe('a stored number in the list of a map', () => {
  test('itself, the municipality that continues it, or none', () => {
    expect(residenceIn(list2026, 261)).toBe(261);
    expect(residenceIn(list2026, MOUTIER_BE)).toBe(MOUTIER);
    expect(residenceIn(list2027, 703)).toBe(718);
    expect(residenceIn(list2026, 99999)).toBeNull();
    // a number of a later year is not known to an earlier list
    expect(residenceIn(list2026, 718)).toBeNull();
    expect(residenceIn(list2026, null)).toBeNull();
    // a list of a server before the field: nothing continues
    const { continues: _continues, ...old } = list2026;
    expect(residenceIn(prepareLocations(old), MOUTIER_BE)).toBeNull();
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
 * - 'map': the other maps. The server rejects a number it does not know, the list resolves it.
 */
const page = (kind: 'years' | 'map', stored: number, serverList: PreparedLocations) => {
  const home = ref<number | null>(stored);
  const alias = shallowRef<HomeAlias>();
  const locations = shallowRef<PreparedLocations>();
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
            const answered = residenceIn(serverList, body.bfs);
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
      if (!list || kind === 'years') return;
      const residence = residenceIn(list, home.value);
      if (residence !== home.value) home.value = residence;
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
  request.calculate();
  const state = () => ({
    home: home.value,
    stored: storedHomeOf(home.value, alias.value),
    shown: shown.value?.home,
    current: request.resultCurrent.value,
    sent: [...sent],
    failed: request.failure.value !== undefined
  });
  return { firstList, respond, state, scope, failures };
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
