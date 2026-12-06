import { computed, ref, watch } from 'vue';

/** A recalculation that takes longer dims what is on screen */
export const STALE_AFTER_MS = 300;

/** The calculation of the inputs on screen failed */
export interface RequestFailure {
  /** A result of other inputs stays on screen (it is marked as the previous one) */
  previous: boolean;
  /** What `load` failed with */
  error: unknown;
}

/** The alert of a failed calculation */
export const failureText = (failure: Pick<RequestFailure, 'previous'>) =>
  failure.previous
    ? 'Die Berechnung ist gerade nicht erreichbar. Karte und Zahlen zeigen die letzte Berechnung.'
    : 'Die Berechnung ist gerade nicht erreichbar.';

/** The longest the page waits before it asks a busy server again */
export const BUSY_RETRY_MAX_MS = 3000;
/** Added to that wait, at random: the pages refused together do not all come back together */
export const BUSY_RETRY_JITTER_MS = 500;

/**
 * A map calculation the server did not admit (503 with Retry-After: it takes a few at a time,
 * server/utils/mapAdmission.ts) is asked for once more after the time the server names plus a
 * random part; the second answer is the answer, whatever it is. An aborted request does not wait.
 */
export const fetchWhenBusy = async (
  request: () => Promise<Response>,
  signal?: AbortSignal,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: () => number = Math.random
): Promise<Response> => {
  const response = await request();
  if (response.status !== 503) return response;
  const seconds = Number(response.headers.get('retry-after'));
  if (!Number.isFinite(seconds) || seconds <= 0) return response;
  await wait(
    Math.min(seconds * 1000, BUSY_RETRY_MAX_MS) + Math.round(random() * BUSY_RETRY_JITTER_MS)
  );
  if (signal?.aborted) return response;
  return request();
};

export interface InputRequestOptions<Body> {
  /** What the result depends on, as a text. Reactive: it follows the inputs on screen */
  key: () => string;
  /**
   * The request for the inputs on screen (reactive). undefined: they are not valid, there is
   * nothing to calculate
   */
  body: () => Body | undefined;
  /** A result is on screen (of any input) */
  has: () => boolean;
  /**
   * Gets the result of a request with everything it needs to be shown (the list of municipalities
   * of its version). Resolves with the function that puts it on screen: it is called only while
   * the inputs are still the ones the request was made for.
   */
  load: (body: Body, signal: AbortSignal) => Promise<() => void>;
  /**
   * The calculation of the inputs on screen failed (to be logged; what the page shows is
   * `failure`). previous: a result of other inputs stays on screen
   */
  failed?: (error: unknown, previous: boolean) => void;
  staleAfterMs?: number;
}

/**
 * The request that calculates the result for the inputs on screen, and what the page knows about
 * the result it shows.
 *
 * One rule decides what may be shown: a result belongs to the key it was requested for, and only
 * the request of the inputs on screen may put its result there. Whenever the key changes (also
 * to inputs that are not valid) the work under way is obsolete: it is aborted and can neither
 * show its result nor report its failure. So a late response never replaces the result on
 * screen with one of inputs that are no longer entered, and an error is always about the inputs
 * on screen.
 *
 * `stale` is derived from the live key: the result on screen is of other inputs than the ones
 * entered, and either the new calculation takes long, or it failed, or there is none because the
 * inputs are not valid. Back at the inputs of the result it is current again, whatever happened
 * in between.
 *
 * `failure` is the failed calculation of the inputs on screen, and of these only: it goes when
 * they change or are calculated again. It says nothing about what is marked as previous, and
 * the mark does not depend on it.
 */
export const createInputRequest = <Body>(options: InputRequestOptions<Body>) => {
  const staleAfterMs = options.staleAfterMs ?? STALE_AFTER_MS;
  let controller: AbortController | undefined;
  let sequence = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Key of the result on screen */
  const resultKey = ref('');
  /** Key of the inputs on screen, undefined while they are not valid */
  const liveKey = computed(() => (options.body() === undefined ? undefined : options.key()));
  /** The result on screen belongs to the inputs on screen */
  const resultCurrent = computed(() => options.has() && liveKey.value === resultKey.value);
  /** A request is under way */
  const loading = ref(false);
  /**
   * The result of the inputs is overdue: its calculation takes long or failed, or the inputs are
   * not valid. Until the next result is shown.
   */
  const overdue = ref(false);
  /** The calculation of the inputs on screen failed: the alert of the page */
  const failure = ref<RequestFailure>();
  /** What is on screen is a previous result: to be dimmed and named as such */
  const stale = computed(() => options.has() && !resultCurrent.value && overdue.value);

  const stopTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  /** The result on screen is of other inputs: overdue after a moment */
  const wait = () => {
    if (overdue.value || timer !== undefined) return;
    if (!options.has() || liveKey.value === resultKey.value) return;
    timer = setTimeout(() => {
      timer = undefined;
      overdue.value = true;
    }, staleAfterMs);
  };
  /** The work under way is obsolete: it shows nothing and reports nothing */
  const cancel = () => {
    sequence++;
    controller?.abort();
    controller = undefined;
    stopTimer();
    loading.value = false;
  };

  // the inputs changed: what was requested for the old ones is obsolete at once, not only when
  // the next request starts (it may be debounced, or never start for inputs that are not valid)
  const stopWatch = watch(
    liveKey,
    (key) => {
      cancel();
      // what failed was the calculation of the inputs before
      failure.value = undefined;
      if (key === undefined) wait();
    },
    { flush: 'sync' }
  );

  const calculate = async () => {
    const key = liveKey.value;
    const body = options.body();
    if (key === undefined || body === undefined) {
      // nothing to calculate, and nothing under way (the change of the key dropped it). The
      // moment after which the result on screen is a previous one runs since that change: a
      // calculation that is called later (debounced) does not start it again
      wait();
      return;
    }
    cancel();
    failure.value = undefined;
    const current = sequence;
    controller = new AbortController();
    loading.value = true;
    wait();
    try {
      const show = await options.load(body, controller.signal);
      if (current !== sequence) return;
      show();
      resultKey.value = key;
      stopTimer();
      overdue.value = false;
      loading.value = false;
    } catch (error) {
      // aborted or superseded: not the calculation of the inputs on screen any more
      if (current !== sequence) return;
      stopTimer();
      loading.value = false;
      const previous = options.has() && key !== resultKey.value;
      overdue.value = previous;
      failure.value = { previous, error };
      options.failed?.(error, previous);
    }
  };

  const dispose = () => {
    stopWatch();
    cancel();
  };

  return { calculate, resultKey, resultCurrent, stale, loading, failure, dispose };
};

/**
 * The last responses of a page by request body (the oldest is dropped first): going back to
 * inputs that were calculated before costs no request.
 *
 * A response that can not be shown (the list of municipalities of its version failed to load) is
 * not kept, so the next try asks the server again. Only that response: a request that was
 * superseded reports its failure late, when the same body may already hold a newer response of a
 * later request, which stays.
 */
export const createResponseCache = <Data>(size: number) => {
  const entries = new Map<string, Data>();
  return {
    get: (body: string) => entries.get(body),
    set: (body: string, data: Data) => {
      // written again: the most recent, not the next to go
      entries.delete(body);
      entries.set(body, data);
      if (entries.size > size) entries.delete(entries.keys().next().value as string);
    },
    /** Drops `data` if it is (still) the response kept for the body */
    drop: (body: string, data: Data) => {
      if (entries.get(body) === data) entries.delete(body);
    },
    get size() {
      return entries.size;
    }
  };
};
