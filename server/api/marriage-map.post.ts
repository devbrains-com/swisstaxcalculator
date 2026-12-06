import { TaxInputError } from '~~/lib/taxes';
import { calculateMarriageMap } from '~~/lib/taxes/marriageMap';

/**
 * Taxes of a couple as married and as unmarried partners in every municipality (the map of the
 * marriage penalty, /heirat): POST /api/marriage-map
 * { year?, bfs?, income1?, income2?, children?, wealth?, confession? }
 * (lib/taxes/marriageMapInput.ts). The server calculates all municipalities for the married
 * couple (a) and for the two partners taxed on their own (b) and returns the taxes of both by
 * recipient; the page shows a − b. The usage log never stores the wealth or the confession, only
 * how many of them were adjusted.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await admitMapWork(() => calculateMarriageMap(body), clientGone(event));
    const totalMs = performance.now() - start;
    setResponseHeader(
      event,
      'Server-Timing',
      `calc;dur=${result.calcMs};desc="batch",total;dur=${totalMs.toFixed(1)}`
    );
    logMarriageCalculation(event, result, totalMs);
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
