/**
 * Size caps of the request bodies that are read before anything else looks at them
 * (server/middleware/0.tax-map-body.ts), and the budget of the large ones.
 */

/**
 * The maps. The largest valid body (a couple with every advanced input and 20 children with age,
 * education and childcare costs) has about 1'500 bytes; a usual one stays below 300. The largest
 * valid bodies of the capital and marriage maps have about 250 and 150 bytes, the year comparison
 * sends the body of the income map and two years.
 */
export const taxMapMaxBodyBytes = 4096;

/**
 * POST /api/taxes: one input or a batch. Below 2 MB, the limit of the security module for every
 * route (it refuses a Content-Length of 2'000'000 and more; a body without one is cut off here at
 * the same size). Measured: a usual input has about 200 bytes, so a batch of 2'000 has 0.4 MB;
 * the largest input the calculator can describe has 2'569 bytes, of which about 775 fit. A
 * larger limit was tried and dropped: the bodies are buffered, parsed and scanned before the
 * admission, and eight batches of 6 MB at once took the process to 637 MiB.
 */
export const taxesMaxBodyBytes = 2_000_000 - 1;

/**
 * A body of /api/taxes up to this size is not counted in the budget of the large bodies (one
 * input has at most 2.6 KB): the calculator is not refused because batches are being read. A
 * body without Content-Length is counted: its size is not known before it is read.
 */
export const taxesSmallBodyBytes = 16 * 1024;

/** The whole body has to arrive within this time (a slow upload holds memory and a slot) */
export const uploadDeadlineMs = 10_000;

/**
 * Large bodies that are being read, parsed, calculated or answered at the same time, per
 * process. Two, as many as the admission lets calculate at once: the calculation runs on one
 * thread, so more of them in the process add memory and no throughput. Measured with batches
 * just below 2 MB (1'845 inputs of a couple with children, 10.7 MB of results each), bursts of
 * 16 one after the other: see docs/steuerkarte.md.
 */
export const largeUploadsAtOnce = 2;

/** What a refusal that is worth another try names as the time to wait, in seconds */
export const refusedRetryAfter = 1;

/**
 * Retry-After of the 429 of the rate limiter (nuxt-security names none): the seconds until its
 * interval ends, from the `x-ratelimit-reset` it sets (a time in ms). At least one second; one
 * if the header is missing or not a time.
 */
export const retryAfterOfReset = (reset: unknown, now: number) => {
  const seconds = Math.ceil((Number(reset) - now) / 1000);
  return Number.isFinite(seconds) && seconds > 1 ? seconds : 1;
};

export interface BodyLimit {
  /** The largest body that is read */
  bytes: number;
  /** Bodies above this size (or of unknown size) take a place in the budget of large bodies */
  budgetAbove?: number;
}

const mapRoutes =
  /^\/api\/(tax-map(\/(detail|ledger))?|capital-map|marriage-map|year-map(\/detail)?)\/?(\?|$)/;
const taxesRoute = /^\/api\/taxes\/?(\?|$)/;

/** The cap of a request by method and path (with its query); undefined: not capped here */
export const bodyLimitOf = (method: string, path: string): BodyLimit | undefined => {
  if (method !== 'POST') return undefined;
  if (mapRoutes.test(path)) return { bytes: taxMapMaxBodyBytes };
  if (taxesRoute.test(path)) return { bytes: taxesMaxBodyBytes, budgetAbove: taxesSmallBodyBytes };
  return undefined;
};

/** A place in the budget of large bodies, held by one request */
export interface UploadPlace {
  /** Aborts when the client is gone before its response was finished */
  signal: AbortSignal;
  /**
   * The response is over: `finished` if it went out, false if the connection was lost first.
   * The place is free once the work that was held is settled too.
   */
  close: (finished: boolean) => void;
  /**
   * Runs work that uses the body (parsing, waiting for admission, calculating). The place stays
   * taken until it has settled, also after the client is gone: what still holds memory still
   * counts.
   */
  hold: <T>(work: () => Promise<T> | T) => Promise<T>;
}

/**
 * A budget of places for work that holds memory (large request bodies from their first byte to
 * the end of their response and of the work on them). `enter` takes a place, or undefined if all
 * are taken: nothing waits, the caller refuses.
 *
 * The places are not shared out per client: the address the app sees is not the client's (on
 * venus every request arrives with an address of the cluster, docs/deploy.md), so a share per
 * address would be one share for everyone.
 */
export const createUploadBudget = (places: number) => {
  let taken = 0;
  const enter = (): UploadPlace | undefined => {
    if (taken >= places) return undefined;
    taken++;
    const gone = new AbortController();
    let held = true;
    let closed = false;
    let working = 0;
    const free = () => {
      if (!held || !closed || working > 0) return;
      held = false;
      taken--;
    };
    return {
      signal: gone.signal,
      close: (finished) => {
        if (closed) return;
        closed = true;
        if (!finished) gone.abort();
        free();
      },
      hold: async (work) => {
        working++;
        try {
          return await work();
        } finally {
          working--;
          free();
        }
      }
    };
  };
  return { enter, taken: () => taken };
};
