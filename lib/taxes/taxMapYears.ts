/**
 * Years with map data of the tax map: public/geo/ch-<year>.topo.json and plz-<year>.json (built
 * with scripts/geo, see docs/steuerkarte.md). Municipalities and their BFS numbers change every
 * year (e.g. Moutier BE 700 → JU 6831 on 1.1.2026, Clairval 2027), so the taxes of a year are only shown on the geometry of that year:
 * the server offers no other years (getTaxMapYears), the page loads the geometry of the year of
 * the result. Kept in a module without dependencies, the page imports it too.
 */
export const taxMapGeometryYears: readonly number[] = [2026];
