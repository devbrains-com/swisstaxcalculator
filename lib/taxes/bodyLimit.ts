/**
 * Size caps of the request bodies that are read before anything else looks at them
 * (server/middleware/0.tax-map-body.ts).
 */

/**
 * The maps. The largest valid body (a couple with every advanced input and 20 children with age,
 * education and childcare costs) has about 1'500 bytes; a usual one stays below 300. The largest
 * valid bodies of the capital and marriage maps have about 250 and 150 bytes, the year comparison
 * sends the body of the income map and two years.
 */
export const taxMapMaxBodyBytes = 4096;

/**
 * POST /api/taxes: one input or a batch of up to 2'000. Measured: a usual input has about 200
 * bytes (a batch of 2'000: 0.4 MB); the largest one the calculator can describe (a couple, every
 * optional field and deduction, 10 children with every list per child, amounts of nine digits)
 * 2'569 bytes, 2'000 of them 5.14 MB. Every valid batch fits; what is larger is not read.
 */
export const taxesMaxBodyBytes = 6_000_000;

const mapRoutes =
  /^\/api\/(tax-map(\/(detail|ledger))?|capital-map|marriage-map|year-map(\/detail)?)\/?(\?|$)/;
const taxesRoute = /^\/api\/taxes\/?(\?|$)/;

/** The cap of a request by method and path (with its query); undefined: not capped here */
export const bodyLimitOf = (method: string, path: string) => {
  if (method !== 'POST') return undefined;
  if (mapRoutes.test(path)) return taxMapMaxBodyBytes;
  if (taxesRoute.test(path)) return taxesMaxBodyBytes;
  return undefined;
};
