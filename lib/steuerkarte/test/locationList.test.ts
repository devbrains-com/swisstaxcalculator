import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { effectScope, ref, shallowRef } from 'vue';
import { createPageAlert } from '../alert';
import { createLocationList, LocationListUnavailable, locationsUrl } from '../locationList';
import { createInputRequest } from '../request';

const CALCULATION = 'Die Berechnung ist gerade nicht erreichbar.';
const PREVIOUS = `${CALCULATION} Karte und Zahlen zeigen die letzte Berechnung.`;
const LOCATIONS = 'Die Gemeindeliste konnte nicht geladen werden.';

interface List {
  version: string;
  year?: number;
}
interface Result {
  income: number;
  year: number;
  version: string;
}
interface Pending<Value> {
  resolve: (value: Value) => void;
  reject: (error: Error) => void;
}

/**
 * A map page as the stores build it (useTaxMap, useMapCore): the request of the inputs on
 * screen, the list of municipalities and the alert. The calculation and the list endpoint are
 * answered by the test.
 */
const page = () => {
  const income = ref(140000);
  const locations = shallowRef<List>();
  const result = shallowRef<Result>();
  const calculations: (Pending<Result> & { income: number })[] = [];
  const lists: (Pending<List> & { year?: number; reload: boolean })[] = [];
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const scope = effectScope();
  const { request, alert, locationList } = scope.run(() => {
    const locationList = createLocationList<List>({
      list: locations,
      fetch: (year, reload = false) =>
        new Promise<List>((resolve, reject) => lists.push({ year, reload, resolve, reject })),
      missing: (missing) => (missing ? alert.failed('locations') : alert.loaded('locations'))
    });
    const request = createInputRequest({
      key: () => `${income.value}`,
      body: () => ({ income: income.value }),
      has: () => result.value !== undefined,
      load: async (body) => {
        const data = await new Promise<Result>((resolve, reject) =>
          calculations.push({ income: body.income, resolve, reject })
        );
        const shown = await locationList.forResult(data);
        return () => {
          locationList.show(shown);
          result.value = data;
        };
      },
      failed: (error) => {
        locationList.failed(error);
        console.error(error);
      }
    });
    const alert = createPageAlert(() => request.failure.value);
    return { request, alert, locationList };
  })!;
  const settle = () => vi.advanceTimersByTimeAsync(0);
  /** The calculation of the inputs on screen answers, with the data version of the server */
  const answer = async (version: string) => {
    const calculation = calculations[calculations.length - 1];
    calculation.resolve({ income: calculation.income, year: 2026, version });
    await settle();
  };
  /** Like "Nochmals versuchen" of the stores */
  const retry = () => {
    alert.retry();
    locationList.retry();
    request.calculate();
  };
  const state = () => ({
    alert: alert.text.value,
    list: locations.value?.version,
    shown: result.value?.income,
    stale: request.stale.value
  });
  return {
    income,
    locations,
    calculations,
    lists,
    logged,
    request,
    alert,
    locationList,
    scope,
    settle,
    answer,
    retry,
    state
  };
};

describe('the list of municipalities of a map page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('first load and first calculation: one list, the result is shown with it', async () => {
    const { locationList, request, lists, answer, settle, state } = page();
    locationList.loadFirst();
    request.calculate();
    expect(lists).toEqual([expect.objectContaining({ year: undefined, reload: false })]);
    lists[0].resolve({ version: 'v1' });
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v1', shown: undefined, stale: false });
    await answer('v1');
    // the list on screen is the one of the result: not fetched again
    expect(lists).toHaveLength(1);
    expect(state()).toEqual({ alert: undefined, list: 'v1', shown: 140000, stale: false });
  });

  test('the first load fails late, after a result was shown with its own list: no alert', async () => {
    const { locationList, request, lists, logged, answer, settle, state } = page();
    locationList.loadFirst();
    request.calculate();
    // the calculation answers first: no list yet, the one of its version is fetched
    await answer('v2');
    expect(lists[1]).toMatchObject({ year: 2026, reload: true });
    lists[1].resolve({ version: 'v2' });
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v2', shown: 140000, stale: false });
    // the older request of the first list fails now: the list on screen is the right one
    lists[0].reject(new Error('Gemeinden: 503'));
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v2', shown: 140000, stale: false });
    expect(logged).not.toHaveBeenCalled();

    // and a first list that arrives late does not replace the one of the result
    const late = page();
    late.locationList.loadFirst();
    late.request.calculate();
    await late.answer('v2');
    late.lists[1].resolve({ version: 'v2' });
    await late.settle();
    late.lists[0].resolve({ version: 'v1' });
    await late.settle();
    expect(late.state()).toEqual({ alert: undefined, list: 'v2', shown: 140000, stale: false });
  });

  test('the first load fails and no list is there: named, until a result is shown with its list', async () => {
    const { locationList, request, lists, answer, settle, state } = page();
    locationList.loadFirst();
    request.calculate();
    lists[0].reject(new Error('Gemeinden: 503'));
    await settle();
    expect(state()).toEqual({ alert: LOCATIONS, list: undefined, shown: undefined, stale: false });
    await answer('v1');
    lists[1].resolve({ version: 'v1' });
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v1', shown: 140000, stale: false });
  });

  test('the list of a result can not be loaded: the list is named, not the calculation, and it stays when the inputs change', async () => {
    const { income, locations, request, lists, calculations, answer, settle, state } = page();
    locations.value = { version: 'v1' };
    request.calculate();
    await answer('v1');
    expect(state()).toEqual({ alert: undefined, list: 'v1', shown: 140000, stale: false });

    // the data changed on the server: calculation 200, list endpoint 503
    income.value = 150000;
    request.calculate();
    await answer('v2');
    expect(lists[0]).toMatchObject({ year: 2026, reload: true });
    lists[0].reject(new Error('Gemeinden: 503'));
    await settle();
    expect(request.failure.value?.error).toBeInstanceOf(LocationListUnavailable);
    // the result of 140’000 stays, as the previous one, with its list
    expect(state()).toEqual({ alert: LOCATIONS, list: 'v1', shown: 140000, stale: true });

    // other inputs: the list is still missing (a calculation alert would have gone here)
    income.value = 160000;
    expect(request.failure.value).toBeUndefined();
    expect(state()).toEqual({ alert: LOCATIONS, list: 'v1', shown: 140000, stale: true });
    // their calculation fails as well: both are named
    request.calculate();
    calculations[2].reject(new Error('503'));
    await settle();
    expect(state()).toMatchObject({ alert: `${PREVIOUS} ${LOCATIONS}` });
    // back at the inputs of the result on screen: it is current, the list of the new data is
    // still not there
    income.value = 140000;
    expect(state()).toEqual({ alert: LOCATIONS, list: 'v1', shown: 140000, stale: false });

    // a calculation whose list loads: shown with it, nothing is missing
    income.value = 170000;
    request.calculate();
    await answer('v2');
    lists[1].resolve({ version: 'v2' });
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v2', shown: 170000, stale: false });
  });

  test('a list of another version than the result is reported like one that did not load', async () => {
    const { income, locations, request, lists, answer, retry, settle, state } = page();
    locations.value = { version: 'v1' };
    request.calculate();
    await answer('v1');
    income.value = 150000;
    request.calculate();
    await answer('v2');
    // the list endpoint still serves the old data
    lists[0].resolve({ version: 'v1' });
    await settle();
    expect(state()).toEqual({ alert: LOCATIONS, list: 'v1', shown: 140000, stale: true });
    // "Nochmals versuchen": the alert goes while it is tried again, and comes back with the
    // same outcome
    retry();
    expect(state()).toMatchObject({ alert: undefined, stale: true });
    await answer('v2');
    lists[1].resolve({ version: 'v1' });
    await settle();
    expect(state()).toMatchObject({ alert: LOCATIONS, shown: 140000 });
    retry();
    await answer('v2');
    lists[2].resolve({ version: 'v2' });
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v2', shown: 150000, stale: false });
  });

  test('a list failure of a request that is superseded is dropped', async () => {
    const { income, locations, request, lists, logged, answer, settle, state } = page();
    locations.value = { version: 'v1' };
    request.calculate();
    await answer('v1');
    income.value = 150000;
    request.calculate();
    await answer('v2');
    expect(lists).toHaveLength(1);
    // back at the inputs of the result before the list of 150’000 answers
    income.value = 140000;
    lists[0].reject(new Error('Gemeinden: 503'));
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v1', shown: 140000, stale: false });
    expect(logged).not.toHaveBeenCalled();
    // the same for a list that arrives for it: not shown
    income.value = 150000;
    request.calculate();
    await answer('v2');
    income.value = 140000;
    lists[1].resolve({ version: 'v2' });
    await settle();
    expect(state()).toEqual({ alert: undefined, list: 'v1', shown: 140000, stale: false });
  });

  test('a first list that arrives after the list of a result failed does not end that alert', async () => {
    const { locationList, request, lists, answer, retry, settle, state } = page();
    locationList.loadFirst();
    request.calculate();
    await answer('v2');
    lists[1].reject(new Error('Gemeinden: 503'));
    await settle();
    expect(state()).toEqual({ alert: LOCATIONS, list: undefined, shown: undefined, stale: false });
    // the first list arrives: there is a list, but the result of the inputs is not shown
    lists[0].resolve({ version: 'v2' });
    await settle();
    expect(state()).toEqual({ alert: LOCATIONS, list: 'v2', shown: undefined, stale: false });
    // "Nochmals versuchen" shows it with the list that is there
    retry();
    await answer('v2');
    expect(lists).toHaveLength(2);
    expect(state()).toEqual({ alert: undefined, list: 'v2', shown: 140000, stale: false });
  });

  test('a list that cannot say is fetched again past the cache, once', async () => {
    const { locationList, locations, lists, settle, state } = page();
    locationList.loadFirst();
    lists[0].resolve({ version: 'before', year: 2026 });
    await settle();
    locationList.refresh();
    locationList.refresh();
    expect(lists).toHaveLength(2);
    expect(lists[1]).toMatchObject({ year: 2026, reload: true });
    lists[1].resolve({ version: 'v1', year: 2026 });
    await settle();
    expect(state()).toMatchObject({ alert: undefined, list: 'v1' });
    // the list that came back is not asked for again, whatever it says
    locationList.refresh();
    expect(lists).toHaveLength(2);
    expect(locations.value?.version).toBe('v1');
  });

  test('a refresh never replaces the list a result brought meanwhile, and its failure names nothing', async () => {
    const { locationList, request, lists, answer, settle, state } = page();
    locationList.loadFirst();
    request.calculate();
    lists[0].resolve({ version: 'before', year: 2026 });
    await settle();
    locationList.refresh();
    // the result is of another version: its own list is fetched and shown
    await answer('v2');
    lists[2].resolve({ version: 'v2', year: 2026 });
    await settle();
    expect(state()).toMatchObject({ list: 'v2', shown: 140000 });
    lists[1].resolve({ version: 'v1', year: 2026 });
    await settle();
    expect(state()).toMatchObject({ list: 'v2', alert: undefined });

    const failing = page();
    failing.locationList.loadFirst();
    failing.lists[0].resolve({ version: 'before', year: 2026 });
    await failing.settle();
    failing.locationList.refresh();
    failing.lists[1].reject(new Error('Gemeinden: 503'));
    await failing.settle();
    // the page keeps the list it has and says nothing: no list is missing
    expect(failing.state()).toMatchObject({ list: 'before', alert: undefined });
  });

  test('the address of the list carries the build of the page', () => {
    expect(locationsUrl()).toBe('/api/tax-map/locations');
    expect(locationsUrl(2026)).toBe('/api/tax-map/locations?year=2026');
    expect(locationsUrl(undefined, 'b1')).toBe('/api/tax-map/locations?v=b1');
    expect(locationsUrl(2026, 'b1')).toBe('/api/tax-map/locations?year=2026&v=b1');
    // a list kept from another build has another address
    expect(locationsUrl(undefined, 'b2')).not.toBe(locationsUrl(undefined, 'b1'));
  });

  test('a failed calculation is not a list failure', async () => {
    const { income, locations, request, calculations, answer, settle, state } = page();
    locations.value = { version: 'v1' };
    request.calculate();
    await answer('v1');
    income.value = 150000;
    request.calculate();
    calculations[1].reject(new Error('503'));
    await settle();
    expect(state()).toEqual({ alert: PREVIOUS, list: 'v1', shown: 140000, stale: true });
    income.value = 160000;
    expect(state()).toMatchObject({ alert: undefined, stale: true });
  });
});
