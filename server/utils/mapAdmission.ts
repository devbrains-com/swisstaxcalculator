import type { H3Event } from 'h3';
import { AdmissionError, createAdmission } from '~~/lib/taxes/admission';

/**
 * One admission for the calculations of all maps (they share one thread): two at a time, eight
 * waiting for at most two seconds. A map batch takes 10 to 200 ms, so a waiting request is
 * served within about a second; a burst beyond that is refused with 503 and Retry-After instead
 * of queueing behind the event loop (health checks and the other routes stay responsive).
 * The year comparison admits only the batches it has to calculate: a request served from its
 * kept batches is not counted.
 *
 * `turn`: a batch blocks the thread, so every job lets the event loop turn once before it
 * starts. The requests that arrived meanwhile are then in the queue (or refused) instead of
 * waiting unseen behind the batch.
 */
const admission = createAdmission({
  concurrent: 2,
  queue: 8,
  waitMs: 2000,
  retryAfter: 1,
  turn: () => new Promise((resolve) => setImmediate(resolve))
});

/** Runs the calculation of a map when a slot is free; rejects with AdmissionError when busy */
export const admitMapWork = <T>(work: () => Promise<T> | T) => admission.run(work);

/** The response to a calculation that was not admitted (undefined: another error) */
export const busyError = (event: H3Event, err: unknown) => {
  if (!(err instanceof AdmissionError)) return undefined;
  setResponseHeader(event, 'Retry-After', err.retryAfter);
  return createError({ statusCode: 503, statusMessage: 'Busy, try again shortly' });
};
