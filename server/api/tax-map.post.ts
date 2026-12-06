import { TaxInputError } from '~~/lib/taxes';
import { calculateTaxMap } from '~~/lib/taxes/taxMap';

/**
 * Taxes of the user's situation in every municipality: POST /api/tax-map
 * { year?, bfs, income?, relationship?: 's' | 'm', children?, more? } (more: the advanced inputs of
 * lib/taxes/taxMapInput.ts). The server calculates all municipalities in one batch and returns
 * only the columns the tax map needs. The usage log never stores the advanced inputs, only how
 * many of them were adjusted.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await admitMapWork(() => calculateTaxMap(body), clientGone(event));
    const totalMs = performance.now() - start;
    setResponseHeader(
      event,
      'Server-Timing',
      `calc;dur=${result.calcMs};desc="batch",total;dur=${totalMs.toFixed(1)}`
    );
    logCalculation(event, result, totalMs);
    return result;
  } catch (err) {
    // more map calculations than the server takes at once: 503 with Retry-After
    const busy = busyError(event, err);
    if (busy) throw busy;
    if (err instanceof TaxInputError) {
      throw createError({ statusCode: 400, statusMessage: err.message });
    }
    console.error(err);
    throw createError({ statusCode: 500, statusMessage: 'Internal error' });
  }
});
