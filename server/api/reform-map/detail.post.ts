import { TaxInputError } from '~~/lib/taxes';
import { calculateReformMapDetail } from '~~/lib/taxes/reformMap';

/**
 * One municipality of the map of the imputed rental value under both sets of rules:
 * POST /api/reform-map/detail { bfs, income?, relationship?, children?, more, firstBuyer? }.
 * Returns the taxes by recipient (the values of POST /api/reform-map) and the rows of the
 * taxable income that change (imputed rental value, maintenance, debt interest, deductions that
 * depend on the income), for the canton and the federal tax. Cost: two calculations.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await calculateReformMapDetail(body);
    setResponseHeader(
      event,
      'Server-Timing',
      `total;dur=${(performance.now() - start).toFixed(1)}`
    );
    return result;
  } catch (err) {
    if (err instanceof TaxInputError) {
      throw createError({ statusCode: 400, statusMessage: err.message });
    }
    console.error(err);
    throw createError({ statusCode: 500, statusMessage: 'Internal error' });
  }
});
