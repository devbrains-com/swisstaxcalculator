import { TaxInputError } from '~~/lib/taxes';
import { calculateTaxMapLedger } from '~~/lib/taxes/taxMap';

/**
 * Calculation table of single municipalities: POST /api/tax-map/ledger
 * { year?, bfs: number | number[] (max. 4: the home municipality and the compared ones), income?,
 * relationship?: 's' | 'm', children?, more? }. Returns the calculation row by row (gross to net,
 * deductions of the confederation and every canton with their origin, taxable amounts, taxes by
 * level, rates). The totals are the values of POST /api/tax-map for the same input. Cost: two
 * calculations per municipality; rate limit in nuxt.config.ts. Not logged: the usage log only
 * counts the calculations of the map.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await calculateTaxMapLedger(body);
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
