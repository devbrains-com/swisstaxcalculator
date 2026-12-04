# Steuerkarte Schweiz (`/`)

Public page: a choropleth of all municipalities, coloured by the difference of the taxes to the
home municipality of the user. The calculator moved to `/rechner`, the text page (privacy,
methodology, sources, imprint placeholder) is `/datenschutz`. All pages are prerendered (the
production server has no Vue renderer) and only call the API on the client.

## Data flow

| Request                      | When                                                                                                 | Payload                                                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/tax-map/locations` | once (cached 1 h, `version` = year + hash of the BFS numbers)                                        | BFS numbers, names, cantons in the order of the result columns, 47 KB (17 KB gzip)                                                               |
| `POST /api/tax-map`          | every input change (income debounced 250 ms, stale requests aborted, out-of-order responses ignored) | `{ bfs?, income, relationship, children }` → integer columns `canton`, `city`, `church`, `personal`, `total` and `bund`, 44 KB (8.5 KB gzip)     |
| `POST /api/tax-map/detail`   | when the details of a municipality or the comparison are opened                                      | `{ bfs: number[] (max. 4), income, … }` → taxes at 48 gross incomes per municipality and the marginal rate at the income of the user, about 1 KB |
| `/geo/ch-2026.topo.json`     | once, static                                                                                         | geometry, 358 KB (85 KB brotli)                                                                                                                  |
| `/geo/plz-2026.json`         | first use of the search                                                                              | postal codes, 121 KB (30 KB brotli)                                                                                                              |

The home municipality is optional and does not change the taxes; it is only sent so the usage
log knows it. The server selects the latest **complete** tax year (`getTaxMapYears()` in
`lib/taxes/taxMap.ts`: locations, personal taxes, tarifs, deductions and factors of all cantons),
years in preparation answer with 400.

Everything else is derived in the browser (`lib/steuerkarte/model.ts`, about 2 ms):

- reference = taxes of the home municipality, or the median of all municipalities without a home
- ranks (ties share a rank), differences, counts of cheaper / about the same / more expensive
- class breaks from the data: outer = rounded 80 % quantile of the absolute differences,
  middle = half, neutral band = a fiftieth (symmetric, 7 classes)
- canton view = unweighted median of the municipalities of the canton, same breaks
- Basel (BFS 2701): canton and city are one amount "Kanton (inkl. Stadt Basel)", StG BS § 2

## Code

| Path                                                                         | Content                                                                                                                                              |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pages/index.vue`, `layouts/karte.vue`                                       | page, fonts (self-hosted), theme boot script                                                                                                         |
| `composables/useTaxMap.ts`                                                   | state of the page (input, requests, URL, selection, comparison), provide/inject                                                                      |
| `lib/steuerkarte/mapRenderer.ts`                                             | Canvas 2D renderer: one `Path2D` per feature built once, recolouring in one pass, d3-zoom, hit testing with bounding boxes + `isPointInPath`, labels |
| `lib/steuerkarte/model.ts`, `detail.ts`, `search.ts`, `format.ts`, `lv95.ts` | pure functions with tests in `lib/steuerkarte/test`                                                                                                  |
| `components/karte/`                                                          | masthead, inputs, map, legend, detail card, ranking (virtualized listbox), bottom sheet, details / comparison panel, tax rate curve                  |
| `assets/css/karte.css`                                                       | tokens (light / dark) and styles, scoped to `.sk` so the calculator is untouched                                                                     |

URL state: `bfs`, `income`, `status=m`, `kids`, `view=g|k` (only if chosen with the switch),
`vs=261,1711` (compared municipalities). Theme: `data-theme` on `<html>`, `localStorage` key
`sk-theme`.

## Static data (rebuild per year)

```bash
scripts/geo/build-geometry.sh 2026      # public/geo/ch-2026.topo.json (swiss-maps 4.7.0 + mapshaper 0.8.17)
node scripts/geo/build-plz.mjs 2026     # public/geo/plz-2026.json (swisstopo, Amtliches Ortschaftenverzeichnis)
node scripts/geo/fetch-wappen.mjs       # public/wappen/*.svg (Wikimedia Commons, public domain, see SOURCES.md)
node scripts/geo/build-contours.mjs     # components/karte/Contours.vue (decoration of the masthead, needs d3-contour)
```

The file names carry the year (`GEOMETRY_URL`, `PLZ_URL` in `composables/useTaxMap.ts`), so the
files can be cached for long. Geometry: generalized municipality boundaries of the BFS (GEOSTAT)
in LV95, simplified to 10 %, objects `municipalities` (id = BFS number), `cantons`, `lakes`,
`country`.

## Measurements (production build, local, 2110 municipalities)

- input change → recoloured map: median 33 ms, max 53 ms (round trip 21 ms, batch 18 ms, model
  1.3 ms, first frame of the colour transition); `window.__steuerkarte.timings` in the browser
- JavaScript of `/`: 177 KB brotli (184 KB gzip, 561 KB raw) in 12 files, of which the page
  chunk with d3 is 55 KB gzip; CSS 10 KB; fonts 201 KB (4 woff2 files)
- run: `yarn build && node .output/server/index.mjs` from the project root (data: `./data/parsed/`)
