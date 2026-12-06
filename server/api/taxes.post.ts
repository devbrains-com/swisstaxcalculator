import { TaxInputError, calculateTaxes, calculateTaxesBatch } from '~~/lib/taxes';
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

/** Calculates the taxes of one input, or of an array of inputs (batch) */
export default defineEventHandler(async (event) => {
  const body = await readBody<TaxInput | TaxInput[]>(event);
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
      ? await admitMapWork(() => calculateTaxesBatch(body))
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
});
