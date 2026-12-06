import { TaxInputError } from '~~/lib/taxes';
import { calculateReformMap } from '~~/lib/taxes/reformMap';

/**
 * Taxes of a household with its own home after the abolition of the imputed rental value and
 * today, in every municipality (/eigenmietwert): POST /api/reform-map
 * { year?, bfs?, income?, relationship?, children?, more, firstBuyer? } (the body of POST
 * /api/tax-map with `more.home`, and the year of the first purchase for the first-time buyer
 * deduction). Returns the taxes under the rules of 2029 (`a`) and under today's rules (`b`) by
 * recipient, both with the law and the rates of the same tax year; the page shows a − b.
 * Cost: two batches, admitted like every map (server/utils/mapAdmission.ts): 503 with
 * Retry-After when busy.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await admitMapWork(() => calculateReformMap(body), clientGone(event));
    const totalMs = performance.now() - start;
    setResponseHeader(
      event,
      'Server-Timing',
      `calc;dur=${result.calcMs};desc="batch ${result.batches}",total;dur=${totalMs.toFixed(1)}`
    );
    logReformCalculation(event, result, totalMs);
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
