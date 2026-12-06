import { TaxInputError, calculateTaxes, calculateTaxesBatch } from '~~/lib/taxes';
import type { H3Event } from 'h3';
import { TaxInput } from '~~/lib/taxes/typesClient';

/** Maximum number of inputs per batch request (progression charts count 20 times) */
const maxBatchWork = 2000;
const progressionWork = 20;
/**
 * A batch from this size on blocks the thread like a map (2'000 inputs: one map batch): it
 * shares the admission of the maps (server/utils/mapAdmission.ts) and can be refused with 503
 * and Retry-After. Single inputs and small batches are not counted.
 */
const admittedBatchWork = 100;

const answer = async (event: H3Event) => {
  const gone = clientGone(event);
  const body = await readBody<TaxInput | TaxInput[]>(event);
  // the client left while its body was read and parsed: nothing is started for it
  if (gone.aborted) throw goneError();
  let work = 0;
  if (Array.isArray(body)) {
    work = body.reduce((acc, input) => acc + (input?.includeProgression ? progressionWork : 1), 0);
    if (work > maxBatchWork) {
      throw createError({
        statusCode: 413,
        statusMessage: `Batch too large: at most ${maxBatchWork} inputs (inputs with a progression count ${progressionWork} times)`
      });
    }
  }
  try {
    if (!Array.isArray(body)) return await calculateTaxes(body);
    return work >= admittedBatchWork
      ? await admitMapWork(() => calculateTaxesBatch(body), gone)
      : await calculateTaxesBatch(body);
  } catch (err) {
    const busy = busyError(event, err);
    if (busy) throw busy;
    if (err instanceof TaxInputError) {
      throw createError({ statusCode: 400, statusMessage: err.message });
    }
    // Internal errors (e.g. data files) are not exposed to the client
    console.error(err);
    throw createError({ statusCode: 500, statusMessage: 'Internal error' });
  }
};

/**
 * Calculates the taxes of one input, or of an array of inputs (batch). A large body has a place
 * in the budget (server/middleware/0.tax-map-body.ts): it is held as long as this works on it,
 * also when the client is gone meanwhile (a job in the queue then leaves it, a running one ends).
 */
export default defineEventHandler((event) => {
  const place = event.context.uploadPlace;
  return place ? place.hold(() => answer(event)) : answer(event);
});
