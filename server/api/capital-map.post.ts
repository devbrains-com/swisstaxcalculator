import { TaxInputError } from '~~/lib/taxes';
import { calculateCapitalMap } from '~~/lib/taxes/capitalMap';

/**
 * Taxes on a withdrawal of pension capital (pillar 2, vested benefits, pillar 3a) in every
 * municipality: POST /api/capital-map
 * { year?, bfs?, amount?, relationship?: 's' | 'm', children?, years?: 1-5, age?, sex?: 'm' | 'f',
 *   confession?, partner?: { capital?, age?, sex?, confession? } } (lib/taxes/capitalMapInput.ts).
 * The server calculates all municipalities for every staggering (one to five yearly withdrawals)
 * and returns only the columns the page needs: the parts of the taxes of the staggering `years`
 * and the totals of all five. The usage log never stores age, sex, confession or the spouse, only
 * how many of these inputs were adjusted.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await admitMapWork(() => calculateCapitalMap(body), clientGone(event));
    const totalMs = performance.now() - start;
    setResponseHeader(
      event,
      'Server-Timing',
      `calc;dur=${result.calcMs};desc="batch",total;dur=${totalMs.toFixed(1)}`
    );
    logCapitalCalculation(event, result, totalMs);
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
