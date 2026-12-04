import { TaxInputError } from '~~/lib/taxes';
import { getTaxMapLocations } from '~~/lib/taxes/taxMap';

/**
 * Municipalities in the order of the tax map columns: GET /api/tax-map/locations?year=2026
 * (default: current tax year). Static per data version, so the browser may cache it; the
 * version is repeated in every POST /api/tax-map result to detect a stale list.
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event).year;
  try {
    // ?year=2026: four digits or nothing (no arrays, blank or other strings)
    if (query !== undefined && !(typeof query === 'string' && /^\d{4}$/.test(query))) {
      throw new TaxInputError('Invalid tax year');
    }
    const locations = await getTaxMapLocations(query === undefined ? undefined : Number(query));
    setResponseHeader(event, 'Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    return locations;
  } catch (err) {
    if (err instanceof TaxInputError) {
      throw createError({ statusCode: 400, statusMessage: err.message });
    }
    console.error(err);
    throw createError({ statusCode: 500, statusMessage: 'Internal error' });
  }
});
