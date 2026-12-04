import { getParsedTaxYears } from '~~/lib/taxes/helpers';

/**
 * Liveness and readiness: GET /api/health. Cheap on purpose (the k8s probes call it every few
 * seconds): it proves the server answers and the parsed tax data is where the calculation reads it.
 * `db` only says whether DATABASE_URL is set; it never connects, so a database outage does not take
 * the calculator out of the Service. The database is checked where it is used.
 */
export default defineEventHandler((event) => {
  let years: number[] = [];
  try {
    years = getParsedTaxYears();
  } catch {
    years = [];
  }
  const ok = years.length > 0;
  setResponseHeader(event, 'Cache-Control', 'no-store');
  if (!ok) setResponseStatus(event, 503);
  return {
    status: ok ? 'ok' : 'error',
    years,
    db: process.env.DATABASE_URL ? 'configured' : 'not configured'
  };
});
