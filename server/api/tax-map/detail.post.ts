import { TaxInputError } from '~~/lib/taxes';
import { calculateTaxMapDetail, TaxMapDetailInput } from '~~/lib/taxes/taxMap';

/**
 * Tax rate curve of single municipalities: POST /api/tax-map/detail
 * { year?, bfs: number | number[] (max. 4), income?, relationship?: 's' | 'm', children? }.
 * Calculated on demand when the details of a municipality are opened; returns the taxes over the
 * gross income (the browser derives the effective and the marginal rate).
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<TaxMapDetailInput>(event);
  const start = performance.now();
  try {
    const result = await calculateTaxMapDetail(body ?? ({} as TaxMapDetailInput));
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
