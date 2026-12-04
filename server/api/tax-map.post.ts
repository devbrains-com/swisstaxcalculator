import { TaxInputError } from '~~/lib/taxes';
import { calculateTaxMap, TaxMapInput } from '~~/lib/taxes/taxMap';

/**
 * Taxes of the user's situation in every municipality: POST /api/tax-map
 * { year?, bfs, income?, relationship?: 's' | 'm', children? }. The server calculates all
 * municipalities in one batch and returns only the columns the tax map needs.
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<TaxMapInput>(event);
  const start = performance.now();
  try {
    const result = await calculateTaxMap(body ?? ({} as TaxMapInput));
    const totalMs = performance.now() - start;
    setResponseHeader(
      event,
      'Server-Timing',
      `calc;dur=${result.calcMs};desc="batch",total;dur=${totalMs.toFixed(1)}`
    );
    logCalculation(event, result, totalMs);
    return result;
  } catch (err) {
    if (err instanceof TaxInputError) {
      throw createError({ statusCode: 400, statusMessage: err.message });
    }
    console.error(err);
    throw createError({ statusCode: 500, statusMessage: 'Internal error' });
  }
});
