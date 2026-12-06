import type { H3Event } from 'h3';
import { AdmissionAborted, AdmissionError, createAdmission } from '~~/lib/taxes/admission';

/**
 * One admission for the calculations of all maps and the large batches of /api/taxes (they share
 * one thread): two at a time, sixteen waiting for at most two seconds. A map batch takes 10 to
 * 200 ms, so a waiting request is served within about a second or two; a burst beyond that is
 * refused with 503 and Retry-After instead of queueing behind the event loop (health checks and
 * the other routes stay responsive). Sixteen: of twenty distinct map requests at once on a cold
 * server eighteen are served within 1.7 s and two come back with their retry (measured). The
 * year comparison passes once per request and only if it has batches to calculate: a request
 * served from its kept batches is not counted. The detail and ledger routes are a few
 * calculations each and are not admitted.
 *
 * `turn`: a batch blocks the thread, so every job lets the event loop turn once before it
 * starts. The requests that arrived meanwhile are then in the queue (or refused) instead of
 * waiting unseen behind the batch. The connections that were lost meanwhile are seen in the
 * same turn: with the signal of the request (server/utils/clientGone.ts) a job whose client is
 * gone leaves the queue, or is not started if it just got its slot.
 */
const admission = createAdmission({
  concurrent: 2,
  queue: 16,
  waitMs: 2000,
  retryAfter: 1,
  turn: () => new Promise((resolve) => setImmediate(resolve))
});

/**
 * Runs the calculation of a map when a slot is free; rejects with AdmissionError when busy and
 * with AdmissionAborted when `signal` (the client is gone) aborts before the work started
 */
export const admitMapWork = <T>(work: () => Promise<T> | T, signal?: AbortSignal) =>
  admission.run(work, signal);

/** The answer nobody reads: the client left before the calculation started (as nginx names it) */
export const goneError = () =>
  createError({ statusCode: 499, statusMessage: 'Client closed request' });

/**
 * The response to a calculation that was not admitted, or not started because its client is
 * gone (undefined: another error)
 */
export const busyError = (event: H3Event, err: unknown) => {
  if (err instanceof AdmissionAborted) return goneError();
  if (!(err instanceof AdmissionError)) return undefined;
  setResponseHeader(event, 'Retry-After', err.retryAfter);
  return createError({ statusCode: 503, statusMessage: 'Busy, try again shortly' });
};
