import { getTaxLocations } from '../../lib/taxes/location';
import { getParsedTaxYears } from '../../lib/taxes/helpers';

/** Municipalities of a tax year: GET /api/locations?year=2026 (default: latest year) */
export default defineEventHandler(async (event) => {
  const years = getParsedTaxYears();
  const query = getQuery(event).year;
  const year = query === undefined ? years[years.length - 1] : Number(query);
  if (!years.includes(year)) {
    throw createError({ statusCode: 400, statusMessage: `Tax year ${query} is not supported` });
  }
  return await getTaxLocations(year);
});
