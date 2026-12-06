/**
 * Admission of expensive work: at most `concurrent` jobs run, at most `queue` wait for a slot
 * and none waits longer than `waitMs`. Everything beyond that is refused at once
 * (AdmissionError), so a burst of distinct map requests (each a batch over every municipality,
 * 10 to 200 ms of CPU on one thread) costs a refusal each instead of piling up behind the
 * event loop. The rate limit counts requests per window and can not do that: it lets a burst in.
 *
 * No dependencies: the routes wrap their calculation (server/utils/mapAdmission.ts).
 */
export class AdmissionError extends Error {
  /** Seconds after which a retry is worth it */
  retryAfter: number;

  constructor(retryAfter: number) {
    super('Busy');
    this.name = 'AdmissionError';
    this.retryAfter = retryAfter;
  }
}

/** The caller is gone (its signal aborted) before the work started: nothing was calculated */
export class AdmissionAborted extends Error {
  constructor() {
    super('Aborted');
    this.name = 'AdmissionAborted';
  }
}

export interface AdmissionOptions {
  /** Jobs that run at the same time */
  concurrent: number;
  /** Jobs that may wait for a slot */
  queue: number;
  /**
   * The longest a job waits for a slot, in milliseconds. Kept by a timer and, because a timer is
   * late while a job blocks the thread, checked again when a slot is handed over: a job whose
   * time is up is refused there, it never starts late.
   */
  waitMs: number;
  /** Seconds a refused caller is told to wait (Retry-After) */
  retryAfter?: number;
  /**
   * A turn of the event loop between the slot and the work. Needed where the work blocks the
   * thread: without it one job ends before the next caller is even heard, so the callers queue
   * behind the event loop, where nothing counts or refuses them. With it they all reach the
   * queue first, and what does not fit is refused.
   */
  turn?: () => Promise<void>;
  /** A monotonic clock in milliseconds (default: performance.now) */
  now?: () => number;
}

export interface Admission {
  /**
   * Runs `work` when a slot is free; rejects with AdmissionError when it is not admitted.
   * `signal`: the caller (a request whose client can disconnect). When it aborts, a job that
   * waits leaves the queue at once and a job that has its slot but has not started does not
   * start (AdmissionAborted): the place and the inputs it holds are free for others. Work that
   * runs is not interrupted.
   */
  run: <T>(work: () => Promise<T> | T, signal?: AbortSignal) => Promise<T>;
  /** Jobs running and waiting now, and those refused or gone so far */
  stats: () => { running: number; waiting: number; refused: number; aborted: number };
}

export const createAdmission = (options: AdmissionOptions): Admission => {
  const retryAfter = options.retryAfter ?? 1;
  const now = options.now ?? (() => performance.now());
  let running = 0;
  let refused = 0;
  let aborted = 0;
  const waiting: {
    admit: () => void;
    refuse: () => void;
    deadline: number;
    timer: ReturnType<typeof setTimeout>;
  }[] = [];
  const gone = () => {
    aborted++;
    return new AdmissionAborted();
  };

  const refuse = () => {
    refused++;
    return new AdmissionError(retryAfter);
  };
  /** A slot: at once, after a wait, or not at all */
  const acquire = (signal?: AbortSignal) => {
    if (signal?.aborted) return Promise.reject(gone());
    if (running < options.concurrent) {
      running++;
      return Promise.resolve();
    }
    if (waiting.length >= options.queue) return Promise.reject(refuse());
    return new Promise<void>((resolve, reject) => {
      const leave = () => {
        const index = waiting.indexOf(entry);
        if (index >= 0) waiting.splice(index, 1);
      };
      // the caller is gone while it waits: out of the queue, its place is free at once
      const onAbort = () => {
        clearTimeout(entry.timer);
        leave();
        reject(gone());
      };
      const settled = () => signal?.removeEventListener('abort', onAbort);
      const entry = {
        // the slot of the job that ended is handed over: `running` stays as it is
        admit: () => {
          settled();
          resolve();
        },
        refuse: () => {
          settled();
          reject(refuse());
        },
        deadline: now() + options.waitMs,
        timer: setTimeout(() => {
          leave();
          entry.refuse();
        }, options.waitMs)
      };
      waiting.push(entry);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  };
  const release = () => {
    for (;;) {
      const next = waiting.shift();
      if (!next) {
        running--;
        return;
      }
      clearTimeout(next.timer);
      // its time is up but its timer did not get to run yet (the thread was busy): not started
      if (now() > next.deadline) {
        next.refuse();
        continue;
      }
      next.admit();
      return;
    }
  };

  return {
    run: async (work, signal) => {
      await acquire(signal);
      try {
        if (options.turn) await options.turn();
        // gone between the slot and the start: the work is not started for nobody
        if (signal?.aborted) throw gone();
        return await work();
      } finally {
        release();
      }
    },
    stats: () => ({ running, waiting: waiting.length, refused, aborted })
  };
};
