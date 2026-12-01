import { calculateTaxes, calculateTaxesBatch } from '~~/lib/taxes';
import { TaxInput } from '~~/lib/taxes/typesClient';

/** Maximum number of inputs per batch request (progression charts count 20 times) */
const maxBatchWork = 2000;
const progressionWork = 20;

/** Calculates the taxes of one input, or of an array of inputs (batch) */
export default defineEventHandler(async (event) => {
  const body = await readBody<TaxInput | TaxInput[]>(event);
  if (Array.isArray(body)) {
    const work = body.reduce(
      (acc, input) => acc + (input?.includeProgression ? progressionWork : 1),
      0
    );
    if (work > maxBatchWork) {
      throw createError({
        statusCode: 413,
        statusMessage: `Batch too large: at most ${maxBatchWork} inputs (inputs with a progression count ${progressionWork} times)`
      });
    }
  }
  try {
    return Array.isArray(body) ? await calculateTaxesBatch(body) : await calculateTaxes(body);
  } catch (err) {
    throw createError({ statusCode: 400, statusMessage: (err as Error).message });
  }
});
