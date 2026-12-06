import { TaxInputError } from '~~/lib/taxes';
import { calculateYearMap } from '~~/lib/taxes/yearMap';

/**
 * Taxes of a household in two tax years in every municipality (the year comparison,
 * /jahresvergleich): POST /api/year-map
 * { bfs?, income?, relationship?, children?, more?, from?, to? } (the body of POST /api/tax-map
 * with the two years instead of `year`). Returns the taxes of year B (`a`) and of year A (`b`) on
 * the municipalities of year B by recipient; the page shows a − b. Year A of a municipality that
 * merged since is the average of its predecessors weighted by their residents (`merged`).
 * Cost: one batch per year; the server keeps the batches, `batches` says how many it calculated.
 * Only those are admitted (server/utils/mapAdmission.ts): 503 with Retry-After when busy.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await calculateYearMap(body, (work) => admitMapWork(work, clientGone(event)));
    const totalMs = performance.now() - start;
    setResponseHeader(
      event,
      'Server-Timing',
      `calc;dur=${result.calcMs};desc="batch ${result.batches}",total;dur=${totalMs.toFixed(1)}`
    );
    logYearCalculation(event, result, totalMs);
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
