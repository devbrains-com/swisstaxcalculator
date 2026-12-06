import { TaxInputError } from '~~/lib/taxes';
import { calculateYearMapDetail } from '~~/lib/taxes/yearMap';

/**
 * One municipality of the year comparison in both years, and why its taxes changed:
 * POST /api/year-map/detail { bfs, income?, relationship?, children?, more?, from?, to? }.
 * Returns the taxes of both years by recipient (the values of POST /api/year-map), the
 * municipalities of year A it continues, and the parts of the change (multipliers, tariffs,
 * deductions). Cost: one calculation and three per municipality of year A. Not logged.
 */
export default defineEventHandler(async (event) => {
  // size capped by server/middleware/0.tax-map-body.ts; shape and types are validated (400)
  const body = await readBody<unknown>(event).catch(() => undefined);
  const start = performance.now();
  try {
    const result = await calculateYearMapDetail(body);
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
