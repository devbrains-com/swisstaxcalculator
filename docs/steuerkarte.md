# Steuerkarte Schweiz (`/`)

Public page: a choropleth of all municipalities, coloured by the difference of the taxes to the
home municipality of the user. The calculator moved to `/rechner`, the text page (privacy,
methodology, sources, imprint placeholder) is `/datenschutz`. All pages are prerendered (the
production server has no Vue renderer) and only call the API on the client.

## Data flow

| Request                      | When                                                                                                 | Payload                                                                                                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/tax-map/locations` | once (cached 1 h, `version` = year + hash of the BFS numbers)                                        | BFS numbers, names, cantons and the published multipliers (`rateCanton`, `rateCity`) in the order of the result columns, about 60 KB (20 KB gzip)       |
| `POST /api/tax-map`          | every input change (income debounced 250 ms, stale requests aborted, out-of-order responses ignored) | `{ bfs?, income, relationship, children, more? }` → integer columns `canton`, `city`, `church`, `personal`, `total` and `bund`, 44 KB (8.5 KB gzip)     |
| `POST /api/tax-map/ledger`   | with every result, for the home municipality and the compared ones (debounced 120 ms)                | `{ bfs: number[] (max. 4), income, …, more? }` → the rows of the calculation table («Berechnung») with a column per municipality, about 3 KB            |
| `POST /api/tax-map/detail`   | when the tax rate curve below the calculation table is opened                                        | `{ bfs: number[] (max. 4), income, …, more? }` → taxes at 48 gross incomes per municipality and the marginal rate at the income of the user, about 1 KB |
| `/geo/ch-<year>.topo.json`   | once, static                                                                                         | geometry, 358 KB (85 KB brotli)                                                                                                                         |
| `/geo/plz-<year>.json`       | first use of the search                                                                              | postal codes, 121 KB (30 KB brotli)                                                                                                                     |

The home municipality is optional and does not change the taxes; it is only sent so the usage
log knows it.

### Tax year: one source

The server decides the tax year: the latest year that is **complete** (`getTaxMapYears()` in
`lib/taxes/taxMap.ts`: locations, personal taxes, tarifs, deductions and factors of all cantons)
**and has map geometry** (`taxMapGeometryYears` in `lib/taxes/taxMapYears.ts`). Any other year
answers with 400: municipalities and BFS numbers change every year (Moutier 2027), taxes of one
year are never shown on the borders of another. The page takes the year from the result
(`store.year`) and uses it for everything: geometry and postal code files, masthead, footer,
summary, the link to the calculator. The geometry of the latest year with map data is fetched in
parallel with the first calculation and only used if it is the year of the result.

A new year: add the tax data, build the two files of the year (below) and add the year to
`taxMapGeometryYears` (a test checks that the files exist).

### Simple case and pension fund

`toTaxInput` in `lib/taxes/taxMap.ts`: an employee aged 40 with the gross salary as the only
income, no wealth, no church tax, married = single earner. The employee contributions to the
pension fund are estimated with the legal minimum of the BVG
(`estimateBvgEmployeeContribution` in `lib/taxes/socialSecurity.ts`, tests in
`lib/taxes/test/bvgEstimate.test.ts`): above the entry threshold the coordinated salary (salary
up to the upper limit minus the coordination deduction, at least the minimum) times the
retirement credit of the age (7 / 10 / 15 / 18 %), half of it paid by the employee. Limits per
year in `bvgLimits` (2025/2026: 22'680, 26'460, 90'720, 3'780). CHF 100'000 at age 40: 3'213.
Up to the entry threshold the person is not insured (`isBvgInsured`): `pensionFund: false` and no
contribution, for the result, every sample of the curve and the hand-over to `/rechner`. Zürich,
CHF 22'000, single: CHF 378 (as a member of a pension fund it would be 482).

### Advanced inputs («Mehr Angaben»)

`more` of the three POST routes (`TaxMapMoreInput` in `lib/taxes/taxMapInput.ts`, a module
without dependencies that the page uses too): per person age, confession, pension fund (own
contribution or `'none'`), pillar 3a, commuting, meals, actual professional expenses and, for
person 2, the salary (a part of the household income); per child age, education and childcare;
for the household wealth (with `home`: without the home and its mortgage, negative if the other
debts exceed the other assets), an own home (`home`: imputed rental value, mortgage interest, actual
maintenance costs, year of construction, tax value, mortgage; see [wohneigentum.md](wohneigentum.md),
the same values are assumed in every municipality), insurance premiums (adults, children), rent
(not together with `home`) and other deductions.
Everything is optional, an empty object is the simple case above. The browser only sends what the
user entered; `buildHousehold` in `lib/taxes/taxMap.ts` turns it into the input of the engine for
all municipalities in the one batch.

- Strict validation (`normalizeTaxMapInput`, `validateTaxMapMore`): unknown fields (also at the
  top level of the request), wrong types, amounts outside
  `taxMapLimits`, more persons than the civil status has, children entries that do not match
  `children` → 400. Amounts that depend on other inputs are capped instead (pillar 3a at the
  legal maximum, the pension fund contribution and the salary of person 2 at the salary), so
  changing the income never turns a valid link into an error.
- Not exposed, because the engine does not calculate them correctly for the map yet: pension
  income, investment income, cohabitation.
- `countAdjusted` is the number behind «3 Angaben angepasst» and the only thing the usage log
  keeps of these inputs (`calculation_log.adjusted`, migration `005_adjusted_inputs.sql`).

The calculation table (`calculateTaxMapLedger`): gross → net per person, the deductions of the
federal tax and of each municipality, taxable income and wealth, the taxes and the rates. It uses
the same household as the batch, so its totals are the values of the map (tests in
`lib/taxes/test/taxMapMore.test.ts`). Every deduction carries where its value comes from
(`source`: `input`, `estimate`, `flat`, `law`), a marker the deduction rules set without changing
any calculated value, and `edit`, the group of «Mehr Angaben» that changes it. `source` of a row
is the origin in the first municipality that has the row; where a municipality differs (an entered
premium is a flat amount of the law in Aargau) the row carries `sources` per municipality and the
table shows the marker in that cell.

The page shows three words for the four origins (`lib/steuerkarte/source.ts`): «eingegeben»
(`input`), «Annahme» (`estimate` and `flat`: ours until the user replaces it) and «Gesetz»
(`law`). A default the user set counts as entered also where it equals the assumption (age 40,
no confession, a child aged 10, no meals away from home): `fitMore` keeps such values, so the
address, the server and the table know them, and `countAdjusted` still counts them as 0. No meal
deduction is assumed: it depends on the workplace, not on the salary, and the simple case of the
engine (and the ESTV fixtures) has none.

Section «Steuern» of the table, per level: a caption (`kind: 'group'`), the taxable income the
level starts from (the federal one in every column: it is the same everywhere), and for canton,
municipality and church the simple tax (`basis`), the multiplier (`factor`, `op: '×'`) and the tax
(`op: '='`). The engine returns what it calculated from as `details.basis` (`TaxBasis`,
`lib/taxes/factor/index.ts`); nothing is derived on the page. Where simple tax × multiplier is
not the tax within a franc (family rebate and own municipal tariff in the Valais, child reduction
in Neuchâtel, supplementary wealth tax, a maximum burden, a church tax on another base) the cell
is marked (`inexact` → `*`) and the note says why; nothing is passed off as an exact product. The
confederation has its own tariff and no multiplier. Differences in the compared columns are
always `value there − value at home`, the colour says what it does to the taxes.

Children: an adult child who is not in education is no dependent child. The engine removes it
before anything is calculated (`withDependentChildren`, `[FED-DEPENDENT-CHILD]` in
`docs/legal-references.md`): no child deduction, no parent tariff, no child credit, also in the
cantons. The table says so in the row of the federal tax.

Marginal rate: the table and the curve vary the household income with the same function
(`householdAt`): person 2 keeps its salary as far as the household income allows.

### Input validation and limits

- Bodies are validated before any conversion (`normalizeTaxMapInput`, `calculateTaxMapDetail`):
  a JSON object with numbers (`year`, `bfs`, `income`, `children`) and `relationship` `s` / `m`.
  Arrays, objects, strings (also numeric or blank ones), NaN, fractions and unknown municipalities
  answer with 400, never with 500 or a silent default. `?year=` of the locations must be four
  digits.
- Body size: `server/middleware/0.tax-map-body.ts` reads the body of the three POST routes
  itself, up to 4096 bytes (a body with every advanced input of a couple with nine children has
  about 1 KB), and answers 413 beyond that. It does not rely on `Content-Length`, chunked bodies
  are cut off after the limit.
- Cost: `/api/tax-map` is one batch of all municipalities (about 20 ms, with every advanced
  input about 55 ms). `/api/tax-map/ledger` is at most 4 municipalities plus the federal tax and
  the marginal rates (a few ms). `/api/tax-map/detail` is at most 4 municipalities × 50 incomes =
  200 calculations per request (2 to 3 ms) and is only called when the curve is opened.
- Rate limits per IP address (nuxt-security, `routeRules` in `nuxt.config.ts`): `/api/tax-map`
  and `/api/tax-map/ledger` 600 per 5 minutes (typing recalculates, debounced to at most 4 per
  second), `/api/tax-map/detail` 120 per 5 minutes, everything else the default of 150.

### Exact values at the income of the user

The detail response carries, per municipality, the taxes at the income of the user (`at`) and the
marginal rate there (`marginal`, from CHF 1'000 more). The curve adds both as exact points to the
lines of the chart (`withSample` in `lib/steuerkarte/detail.ts`), so the marker "Dein Lohn", the
readout and the numbers above the chart are the same values. Totals keep their sign (`chf`): a
refund (child credits above the tax, e.g. Schaffhausen) is negative, and the rate axis goes below
zero. Only phrases like "CHF 300 günstiger" use the magnitude (`chfAbs`).

Everything else is derived in the browser (`lib/steuerkarte/model.ts`, about 2 ms):

- reference = taxes of the home municipality, or the median of all municipalities without a home
- ranks (ties share a rank), differences, counts of cheaper / about the same / more expensive
- class breaks from the data: outer = rounded 80 % quantile of the absolute differences,
  middle = half, neutral band = a fiftieth (symmetric, 7 classes)
- canton view = unweighted median of the municipalities of the canton, same breaks
- Basel (BFS 2701): canton and city are one amount "Kanton (inkl. Stadt Basel)", StG BS § 2

## Code

| Path                                                                         | Content                                                                                                                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pages/index.vue`, `layouts/karte.vue`                                       | page, fonts (self-hosted), theme boot script                                                                                                            |
| `composables/useTaxMap.ts`                                                   | state of the page (input, requests, URL, selection, comparison), provide/inject                                                                         |
| `lib/steuerkarte/mapRenderer.ts`                                             | Canvas 2D renderer: one `Path2D` per feature built once, recolouring in one pass, d3-zoom, hit testing with bounding boxes + `isPointInPath`, labels    |
| `lib/steuerkarte/model.ts`, `detail.ts`, `search.ts`, `format.ts`, `lv95.ts` | pure functions with tests in `lib/steuerkarte/test`                                                                                                     |
| `lib/steuerkarte/more.ts`, `storage.ts`, `source.ts`                         | advanced inputs on the page (`fitMore`, `encodeMore`, `decodeMore`), the state kept in the browser, the three words for the origin of a value           |
| `components/karte/`                                                          | masthead, inputs, map, legend, detail card, ranking (virtualized listbox; a drawer behind a dock on phones), «Berechnung» (`Calc`, `Profile`, `Ledger`) |
| `assets/css/karte.css`, `karte-berechnung.css`                               | tokens (light / dark) and styles, scoped to `.sk` so the calculator is untouched                                                                        |

Map gestures (`TaxMapRenderer`, `MapView.vue`):

- The fit of the country into the canvas is below the zoom transform. When the box changes (the
  detail card opens or closes, the window is resized) while the user has zoomed or panned,
  `layout` keeps the place in the middle of the map where it is and adjusts the zoom instead; the
  zoom limit is relative to the largest fit. A click only selects, it never moves the map. At the
  full view the country glides into the free part of the map.
- The one movement a click may cause: when the detail card would lie on the selected place, the
  map moves left just enough to show it and its label (`uncover`, animated, within the pan
  limits). Elsewhere, also at the other edges, nothing moves.
- Wheel and trackpad: at the full view a plain scroll scrolls the page and a short hint says how
  to zoom (Ctrl or Cmd + scroll; a pinch on a trackpad sends Ctrl + wheel and zooms directly).
  Once zoomed in the wheel zooms, and zooming out at the full view scrolls on.
- Touch: at the full view one finger scrolls the page (`touch-action: pan-y`, single touches are
  not taken by d3-zoom), two fingers zoom. Once zoomed in (`.stage.zoomed`, `touch-action: none`)
  one finger moves the map. A double tap zooms in like a double click; the mouse events a tap
  also sends are ignored (they would stop that zoom), and a pan that keeps a place in view waits
  until the zoom has ended.

URL state: `bfs`, `income`, `status=m`, `kids`, `view=g|k` (only if chosen with the switch),
`vs=261,1711` (compared municipalities, the columns of the calculation table; «Details» of another
municipality shows it as a column the user only looks at, `store.peek`, which is not in the URL
and replaces a saved one only on request) and `m`, the
advanced inputs as dot-joined tokens (`m=a45.cr.s7258.2i60000.k0a3.w500000`: person 1 aged 45,
roman catholic, pillar 3a 7'258; person 2 earns 60'000; child 1 aged 3; wealth 500'000; negative
wealth with a home `d50000`; own home `hm24000.hf0…`, an explicit 0 of the imputed rental values is
kept; see `lib/steuerkarte/more.ts`). The link "Detaillierter Rechner" opens
`/rechner?year=&bfs=&income=&status=&kids=`; the calculator reads these on mount, sets the simple
case of the map and calculates, so it starts with the number of the map.

Browser storage (`lib/steuerkarte/storage.ts`, key `sk-angaben-v1`): every input (home, income,
civil status, children, «Mehr Angaben» with the amounts remembered per mode, added fields, the
comparison, the view of the map) is written to `localStorage` 200 ms after a change and on
`pagehide`, and restored on load. An address with any state parameter is a whole state and wins;
the stored state then only adds the remembered amounts. The format is versioned by the key,
reading validates every field (`parseStored`, `sanitizeMore`) and ignores what is invalid, every
access is in try/catch. The pristine state is never stored. «Angaben löschen» (`store.clearAll`)
resets everything except the theme and removes the entry. Nothing of it is sent anywhere.

Explanations: `components/karte/Info.vue` is the one pattern for text that is not needed to read
a number: an info button that opens a popover (wide screens) or a small sheet (up to 760 px),
teleported into `#sk-pop` of the layout. Enter, Space, click or tap open it; Escape, the close
button, a click elsewhere or moving the focus on close it and the focus returns to the button.

Small screens (up to 760 px): the page scrolls normally (map, summary, calculation) and the
ranking is a modal drawer behind a dock at the bottom; the list scrolls inside the drawer and the
own row is a footer below it, so nothing lies over the rows. A selection shows its detail in a
sheet in place of the dock, «Rangliste» goes back to the list where it was. The overlays are
teleported into `#sk-overlays` (`pages/index.vue`). The comments button of the admin sits above
the dock (`--page-dock`).

Sheets and dialogs (inputs sheet, ranking drawer and «Mehr Angaben» on small screens) use
`composables/useModal.ts`: focus trap, inert page behind, focus back to the opener. The focus is
set again in the following frames if the element is not visible yet (with
`prefers-reduced-motion` every element has a short transition) and when the focused element is
removed. Theme: `data-theme` on `<html>`, `localStorage` key
`sk-theme`.

## Static data (rebuild per year)

```bash
scripts/geo/build-geometry.sh 2026      # public/geo/ch-2026.topo.json (swiss-maps 4.7.0 + mapshaper 0.8.17)
node scripts/geo/build-plz.mjs 2026     # public/geo/plz-2026.json (swisstopo, Amtliches Ortschaftenverzeichnis)
node scripts/geo/fetch-wappen.mjs       # public/wappen/*.svg (Wikimedia Commons, public domain, see SOURCES.md)
```

The file names carry the year (`geometryUrl`, `plzUrl` in `composables/useTaxMap.ts`), so the
files can be cached for long. Geometry: generalized municipality boundaries of the BFS (GEOSTAT)
in LV95, simplified to 10 %, objects `municipalities` (id = BFS number), `cantons`, `lakes`,
`country`.

## Measurements (production build, local, 2110 municipalities)

- input change → recoloured map: median 20 ms, max 51 ms (round trip 15 ms, batch 11 ms, model
  1 ms, first frame of the colour transition); `window.__steuerkarte.timings` in the browser
- JavaScript of `/`: 189 KB transferred (591 KB raw) in 18 files; CSS 10 KB; fonts 201 KB
  (4 woff2 files); geometry 85 KB
- `/api/tax-map/detail` with four municipalities (200 calculations): 2 to 3 ms
- run: `yarn build && node .output/server/index.mjs` from the project root (data: `./data/parsed/`)
