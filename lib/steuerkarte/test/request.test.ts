import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import {
  BUSY_RETRY_JITTER_MS,
  BUSY_RETRY_MAX_MS,
  createInputRequest,
  createResponseCache,
  failureText,
  fetchWhenBusy,
  STALE_AFTER_MS
} from '../request';

/** A page with one input (an income, undefined: not valid) and the result it shows */
const page = () => {
  const income = ref<number | undefined>(140000);
  /** The residence: sent with the request, not part of the key */
  const home = ref(261);
  const shown = ref<number | undefined>();
  const loads: {
    income: number;
    signal: AbortSignal;
    resolve: () => void;
    reject: (error: Error) => void;
  }[] = [];
  const errors: { error: unknown; previous: boolean }[] = [];
  const scope = effectScope();
  const request = scope.run(() =>
    createInputRequest({
      key: () => `${income.value}`,
      body: () =>
        income.value === undefined ? undefined : { income: income.value, home: home.value },
      has: () => shown.value !== undefined,
      load: (body, signal) =>
        new Promise<() => void>((resolve, reject) => {
          loads.push({
            income: body.income,
            signal,
            resolve: () => resolve(() => (shown.value = body.income)),
            reject
          });
        }),
      failed: (error, previous) => errors.push({ error, previous })
    })
  )!;
  const settle = () => vi.advanceTimersByTimeAsync(0);
  /** The first result is on screen */
  const start = async () => {
    request.calculate();
    loads[0].resolve();
    await settle();
    expect(shown.value).toBe(140000);
  };
  const state = () => ({
    shown: shown.value,
    current: request.resultCurrent.value,
    stale: request.stale.value,
    loading: request.loading.value
  });
  return { income, home, shown, loads, errors, request, scope, settle, start, state };
};

describe('the request of the inputs on screen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('the first result: loading, then current', async () => {
    const { request, loads, settle, state } = page();
    expect(state()).toEqual({ shown: undefined, current: false, stale: false, loading: false });
    request.calculate();
    expect(state()).toMatchObject({ loading: true, stale: false });
    await vi.advanceTimersByTimeAsync(2 * STALE_AFTER_MS);
    // nothing on screen yet: nothing to mark as previous
    expect(state()).toMatchObject({ loading: true, stale: false });
    loads[0].resolve();
    await settle();
    expect(state()).toEqual({ shown: 140000, current: true, stale: false, loading: false });
    expect(request.resultKey.value).toBe('140000');
  });

  test('a calculation that takes long: the result on screen is a previous one meanwhile', async () => {
    const { income, request, loads, start, settle, state } = page();
    await start();
    income.value = 150000;
    expect(state()).toMatchObject({ shown: 140000, current: false, stale: false, loading: false });
    request.calculate();
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS - 1);
    expect(state()).toMatchObject({ stale: false, loading: true });
    await vi.advanceTimersByTimeAsync(1);
    expect(state()).toMatchObject({ shown: 140000, stale: true, loading: true });
    loads[1].resolve();
    await settle();
    expect(state()).toEqual({ shown: 150000, current: true, stale: false, loading: false });
    // a fast one never marks anything
    income.value = 160000;
    request.calculate();
    loads[2].resolve();
    await settle();
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS);
    expect(state()).toEqual({ shown: 160000, current: true, stale: false, loading: false });
  });

  test('race: the field is cleared while a request is under way, its response is dropped', async () => {
    const { income, request, loads, errors, start, settle, state } = page();
    await start();
    income.value = 150000;
    request.calculate();
    expect(loads[1].signal.aborted).toBe(false);
    // not valid any more: the request of 150’000 is obsolete at once
    income.value = undefined;
    expect(loads[1].signal.aborted).toBe(true);
    expect(state()).toMatchObject({ loading: false, current: false });
    // the debounced calculation of the page finds nothing to calculate
    request.calculate();
    expect(loads).toHaveLength(2);
    loads[1].resolve();
    await settle();
    // 140’000 stays, and is named as the previous result: it is not the one of the inputs
    expect(state()).toMatchObject({ shown: 140000, current: false, loading: false });
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS);
    expect(state()).toEqual({ shown: 140000, current: false, stale: true, loading: false });
    expect(errors).toEqual([]);
    // the old amount again: its result is on screen
    income.value = 140000;
    expect(state()).toEqual({ shown: 140000, current: true, stale: false, loading: false });
  });

  test('race: back at the inputs of the result, the request of the other ones fails later', async () => {
    const { income, request, loads, errors, start, settle, state } = page();
    await start();
    income.value = 150000;
    request.calculate();
    // typed back before the next request starts (it is debounced)
    income.value = 140000;
    expect(loads[1].signal.aborted).toBe(true);
    loads[1].reject(new Error('503'));
    await settle();
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS);
    // the result on screen is the one of the inputs: no error, nothing marked
    expect(errors).toEqual([]);
    expect(state()).toEqual({ shown: 140000, current: true, stale: false, loading: false });
  });

  test('a failed calculation: the result on screen is the previous one until one succeeds', async () => {
    const { income, request, loads, errors, start, settle, state } = page();
    await start();
    income.value = 150000;
    request.calculate();
    const error = new Error('503');
    loads[1].reject(error);
    await settle();
    expect(errors).toEqual([{ error, previous: true }]);
    expect(state()).toEqual({ shown: 140000, current: false, stale: true, loading: false });
    // other inputs: still not theirs
    income.value = 160000;
    expect(state()).toMatchObject({ shown: 140000, stale: true, loading: false });
    // the inputs of the result: current, whatever failed in between
    income.value = 140000;
    expect(state()).toMatchObject({ current: true, stale: false });
    // "Nochmals versuchen"
    income.value = 150000;
    expect(state()).toMatchObject({ stale: true, loading: false });
    request.calculate();
    expect(state()).toMatchObject({ stale: true, loading: true });
    loads[2].resolve();
    await settle();
    expect(state()).toEqual({ shown: 150000, current: true, stale: false, loading: false });
    expect(errors).toHaveLength(1);
  });

  test('a cleared field: the result is a previous one 300 ms later, the debounce does not add to it', async () => {
    const DEBOUNCE_MS = 250;
    /** The page calculates a moment after the last change of the field */
    const typing = ({ income, request }: ReturnType<typeof page>) => {
      let debounce: ReturnType<typeof setTimeout> | undefined;
      return (value: number | undefined) => {
        income.value = value;
        clearTimeout(debounce);
        debounce = setTimeout(request.calculate, DEBOUNCE_MS);
      };
    };

    const idle = page();
    await idle.start();
    typing(idle)(undefined);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    // the debounced calculation ran and found nothing to calculate: the moment of the change
    // still counts
    expect(vi.getTimerCount()).toBe(1);
    expect(idle.loads).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS - DEBOUNCE_MS - 1);
    expect(idle.state()).toMatchObject({ shown: 140000, stale: false });
    await vi.advanceTimersByTimeAsync(1);
    expect(idle.state()).toEqual({ shown: 140000, current: false, stale: true, loading: false });

    // the same while a request is under way: counted from the moment the field was cleared
    const busy = page();
    await busy.start();
    const type = typing(busy);
    type(150000);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(busy.loads).toHaveLength(2);
    expect(busy.state()).toMatchObject({ loading: true, stale: false });
    type(undefined);
    expect(busy.loads[1].signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS - 1);
    expect(busy.state()).toMatchObject({ stale: false, loading: false });
    await vi.advanceTimersByTimeAsync(1);
    expect(busy.state()).toEqual({ shown: 140000, current: false, stale: true, loading: false });
    expect(busy.loads).toHaveLength(2);
  });

  test('the alert of a failure is about the inputs it was calculated for, and goes with them', async () => {
    const { income, home, request, loads, start, settle, state } = page();
    await start();
    expect(request.failure.value).toBeUndefined();
    income.value = 150000;
    request.calculate();
    const error = new Error('503');
    loads[1].reject(error);
    await settle();
    expect(request.failure.value).toEqual({ previous: true, error });
    expect(failureText(request.failure.value!)).toBe(
      'Die Berechnung ist gerade nicht erreichbar. Karte und Zahlen zeigen die letzte Berechnung.'
    );
    expect(state()).toMatchObject({ shown: 140000, stale: true });
    // back at the inputs of the result: it is current, and nothing says it is the last one
    income.value = 140000;
    expect(request.failure.value).toBeUndefined();
    expect(state()).toEqual({ shown: 140000, current: true, stale: false, loading: false });
    // other inputs: the result is a previous one (the mark does not need the alert), and no
    // calculation of these inputs has failed
    income.value = 160000;
    expect(request.failure.value).toBeUndefined();
    expect(state()).toMatchObject({ shown: 140000, stale: true });
    // not valid: the same
    income.value = undefined;
    expect(request.failure.value).toBeUndefined();
    expect(state()).toMatchObject({ shown: 140000, stale: true });
    // the inputs that failed, again: no alert before their calculation fails again
    income.value = 150000;
    expect(request.failure.value).toBeUndefined();
    request.calculate();
    loads[2].reject(new Error('503'));
    await settle();
    expect(request.failure.value).toMatchObject({ previous: true });
    // "Nochmals versuchen": the alert goes while it is calculated again, and with the result
    request.calculate();
    expect(request.failure.value).toBeUndefined();
    expect(state()).toMatchObject({ stale: true, loading: true });
    loads[3].resolve();
    await settle();
    expect(request.failure.value).toBeUndefined();
    expect(state()).toEqual({ shown: 150000, current: true, stale: false, loading: false });

    // a failure for the inputs of the result (the residence is not part of the key)
    home.value = 351;
    request.calculate();
    loads[4].reject(new Error('503'));
    await settle();
    expect(request.failure.value).toMatchObject({ previous: false });
    expect(failureText(request.failure.value!)).toBe('Die Berechnung ist gerade nicht erreichbar.');
    expect(state()).toMatchObject({ current: true, stale: false });
    // a failure that arrives for inputs that are not on screen any more is not shown
    income.value = 170000;
    request.calculate();
    income.value = 150000;
    loads[5].reject(new Error('503'));
    await settle();
    expect(request.failure.value).toBeUndefined();
  });

  test('a failure for the inputs of the result on screen is an error, not a previous result', async () => {
    const { home, request, loads, errors, start, settle, state } = page();
    await start();
    // the residence is not part of the key
    home.value = 351;
    request.calculate();
    loads[1].reject(new Error('503'));
    await settle();
    expect(errors).toMatchObject([{ previous: false }]);
    expect(state()).toEqual({ shown: 140000, current: true, stale: false, loading: false });
  });

  test('only the last request of the same inputs shows its result', async () => {
    const { home, request, loads, start, settle, shown } = page();
    await start();
    home.value = 351;
    request.calculate();
    home.value = 2701;
    request.calculate();
    expect(loads[1].signal.aborted).toBe(true);
    expect(loads[2].signal.aborted).toBe(false);
    expect(loads.map((load) => load.income)).toEqual([140000, 140000, 140000]);
    shown.value = 1;
    loads[2].resolve();
    await settle();
    expect(shown.value).toBe(140000);
    // the response of the request before it arrives late: dropped
    shown.value = 1;
    loads[1].resolve();
    await settle();
    expect(shown.value).toBe(1);
  });

  test('inputs that are not valid from the start, and the end of the page', async () => {
    const { income, request, loads, scope, settle, state } = page();
    income.value = undefined;
    request.calculate();
    await vi.advanceTimersByTimeAsync(STALE_AFTER_MS);
    // nothing on screen: nothing to calculate, nothing to mark
    expect(loads).toHaveLength(0);
    expect(state()).toEqual({ shown: undefined, current: false, stale: false, loading: false });
    income.value = 140000;
    request.calculate();
    request.dispose();
    expect(loads[0].signal.aborted).toBe(true);
    loads[0].resolve();
    await settle();
    expect(state()).toMatchObject({ shown: undefined, loading: false });
    // no watcher is left
    income.value = 150000;
    scope.stop();
  });
});

describe('response cache', () => {
  test('keeps the last responses, the oldest goes first', () => {
    const cache = createResponseCache<{ n: number }>(2);
    cache.set('a', { n: 1 });
    cache.set('b', { n: 2 });
    cache.set('a', { n: 3 });
    cache.set('c', { n: 4 });
    // `a` was written again after `b`: `b` is the oldest
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toEqual({ n: 3 });
    expect(cache.get('c')).toEqual({ n: 4 });
    expect(cache.size).toBe(2);
  });

  test('a response that can not be shown is dropped, not a newer one of the same body', () => {
    const cache = createResponseCache<{ n: number }>(4);
    // request 1 got its response; its list of municipalities is still loading
    const first = { n: 1 };
    cache.set('body', first);
    // the list failed once before: request 2 for the same body got a new response
    cache.drop('body', first);
    const second = { n: 2 };
    cache.set('body', second);
    // the superseded request 1 reports its failure late: the response of request 2 stays
    cache.drop('body', first);
    expect(cache.get('body')).toBe(second);
    // the failure of request 2 itself drops it
    cache.drop('body', second);
    expect(cache.get('body')).toBeUndefined();
    // nothing kept for a body: nothing happens
    cache.drop('other', second);
    expect(cache.size).toBe(0);
  });
});

describe('a busy server', () => {
  const response = (status: number, retryAfter?: string) =>
    new Response(status === 200 ? '{}' : null, {
      status,
      headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter }
    });
  const requests = (...answers: Response[]) => {
    const waits: number[] = [];
    const request = vi.fn(async () => answers.shift()!);
    const wait = async (ms: number) => void waits.push(ms);
    return { request, wait, waits };
  };

  test('a calculation that was not admitted is asked for once more, after the named time', async () => {
    const { request, wait, waits } = requests(response(503, '1'), response(200));
    expect((await fetchWhenBusy(request, undefined, wait, () => 0)).status).toBe(200);
    expect(request).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([1000]);
  });

  test('the wait has a random part: pages refused together come back apart', async () => {
    const waits: number[] = [];
    for (const random of [0, 0.25, 0.999]) {
      const one = requests(response(503, '1'), response(200));
      await fetchWhenBusy(one.request, undefined, one.wait, () => random);
      waits.push(...one.waits);
    }
    expect(waits).toEqual([1000, 1125, 1000 + Math.round(0.999 * BUSY_RETRY_JITTER_MS)]);
    expect(Math.max(...waits)).toBeLessThanOrEqual(1000 + BUSY_RETRY_JITTER_MS);
  });

  test('once: the second answer is the answer', async () => {
    const { request, wait } = requests(response(503, '1'), response(503, '1'), response(200));
    expect((await fetchWhenBusy(request, undefined, wait)).status).toBe(503);
    expect(request).toHaveBeenCalledTimes(2);
  });

  test('other answers are not repeated, and the wait is short', async () => {
    for (const first of [response(200), response(400), response(500), response(503)]) {
      const { request, wait, waits } = requests(first, response(200));
      expect((await fetchWhenBusy(request, undefined, wait)).status).toBe(first.status);
      expect(request).toHaveBeenCalledTimes(1);
      expect(waits).toEqual([]);
    }
    const long = requests(response(503, '120'), response(200));
    await fetchWhenBusy(long.request, undefined, long.wait, () => 0);
    expect(long.waits).toEqual([BUSY_RETRY_MAX_MS]);
  });

  test('inputs that changed while waiting: nothing is asked again', async () => {
    const controller = new AbortController();
    const { request } = requests(response(503, '1'), response(200));
    const wait = async () => controller.abort();
    expect((await fetchWhenBusy(request, controller.signal, wait)).status).toBe(503);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
