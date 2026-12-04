import { TaxInputError } from '~~/lib/taxes';
import { calculateTaxMapDetail } from '~~/lib/taxes/taxMap';

/**
 * Tax rate curve of single municipalities: POST /api/tax-map/detail
 * { year?, bfs: number | number[] (max. 4), income?, relationship?: 's' | 'm', children? }.
 * Calculated on demand when the details of a municipality are opened; returns the taxes over the
 * gross income (the browser derives the effective and the marginal rate). Cost: at most 200
 * calculations per request (50 per municipality, about 5 ms); rate limit in nuxt.config.ts.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await calculateTaxMapDetail(body);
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
