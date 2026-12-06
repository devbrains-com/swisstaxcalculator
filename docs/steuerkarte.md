# Steuerkarte Schweiz (`/`)

Public page: a choropleth of all municipalities, coloured by the difference of the taxes to the
home municipality of the user. The calculator moved to `/rechner`, the text page (privacy,
methodology, sources, imprint placeholder) is `/datenschutz`. All pages are prerendered (the
production server has no Vue renderer) and only call the API on the client.

## Data flow

| Request                      | When                                                                                                 | Payload                                                                                                                                                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/tax-map/locations` | once (cached 1 h, `version` = year + hash of the BFS numbers)                                        | BFS numbers, names, cantons and the published multipliers (`rateCanton`, `rateCity`) in the order of the result columns, and the numbers of earlier years with the municipality that continues each (`continues`), about 71 KB (22 KB gzip) |
| `POST /api/tax-map`          | every input change (income debounced 250 ms, stale requests aborted, out-of-order responses ignored) | `{ bfs?, income, relationship, children, more? }` → integer columns `canton`, `city`, `church`, `personal`, `total` and `bund`, 44 KB (8.5 KB gzip)                                                                                         |
| `POST /api/tax-map/ledger`   | with every result, for the home municipality and the compared ones (debounced 120 ms)                | `{ bfs: number[] (max. 4), income, …, more? }` → the rows of the calculation table («Berechnung») with a column per municipality, about 3 KB                                                                                                |
| `POST /api/tax-map/detail`   | when the tax rate curve below the calculation table is opened                                        | `{ bfs: number[] (max. 4), income, …, more? }` → taxes at 48 gross incomes per municipality and the marginal rate at the income of the user, about 1 KB                                                                                     |
| `/geo/ch-<year>.topo.json`   | once, static                                                                                         | geometry with population and label point per municipality, 442 KB (125 KB gzip; the label data adds 18 KB gzip)                                                                                                                             |
| `/geo/plz-<year>.json`       | first use of the search                                                                              | postal codes, 121 KB (30 KB brotli)                                                                                                                                                                                                         |

The home municipality is optional and does not change the taxes; it is only sent so the usage
log knows it.

### Tax year: one source

The server decides the tax year: the latest year that is **complete** (`getTaxMapYears()` in
`lib/taxes/taxMap.ts`: locations, personal taxes, tarifs, deductions and factors of all cantons)
**and has map geometry** (`taxMapGeometryYears` in `lib/taxes/taxMapYears.ts`). Any other year
answers with 400: municipalities and BFS numbers change every year (Moutier 2026), taxes of one
year are never shown on the borders of another. The page takes the year from the result
(`store.year`) and uses it for everything: geometry and postal code files, masthead, footer,
summary, the link to the calculator. The geometry of the latest year with map data is fetched in
parallel with the first calculation and only used if it is the year of the result.

A new year: add the tax data, build the two files of the year (below) and add the year to
`taxMapGeometryYears` (a test checks that the files exist). Older tax years (2010-2021), the state of
2027 and the mapping of municipalities between years: [tax-years.md](tax-years.md).

### Simple case and pension fund

`toTaxInput` in `lib/taxes/taxMap.ts`: an employee aged 40 with the gross salary as the only
income, no wealth, no church tax, married = single earner. The employee contributions to the
pension fund are estimated as in the ESTV calculator (`estimateBvgEmployeeContribution` in
`lib/taxes/socialSecurity.ts`, tests in `lib/taxes/test/bvgEstimate.test.ts`): above the entry
threshold the coordinated salary (salary up to the upper limit minus the coordination deduction,
at least the minimum) times the retirement credit of the age (7 / 10 / 15 / 18 %, the BVG
minimum), plus 7 % of the salary above the upper limit (up to ten times the upper limit, BVG
Art. 79c) at any age, half of it paid by the employee, rounded once to the franc. Limits per year
in `lib/taxes/bvgLimits.ts` (2025/2026: 22'680, 26'460, 90'720, 3'780; 2027: 23'040, 26'880,
92'160, 3'840). Age 40: CHF 100'000 → 3'538, 150'000 → 5'288 (ESTV: the same).

Up to the entry threshold the person is not insured (`isBvgInsured`): `pensionFund: false` and no
contribution, for the result, every sample of the curve and the hand-over to `/rechner`. Zürich,
CHF 22'000, single: CHF 378 (as a member of a pension fund it would be 482).

Past the AHV reference age (`isBvgInsuredAge`, the year in which it is reached still counts as
insured) the default is no pension fund as well: continued insurance up to 70 (BVG Art. 33b) is
possible only where the regulations allow it and on request. The map does not ask for the sex and
uses the reference age of men (65, so from age 66; women born up to 1963 reach it earlier under
AHV 21; without active coverage they choose «Keine Pensionskasse»). The age is the only input (year - birth year, no
birthday), so the engine approximates per year, the same for the BVG, the payroll contributions
(no ALV, AHV allowance) and pillar 3a (`isPastAhvReferenceAge`, `isPillar3aAgeEligible`): a year
counts as past the reference age only if the age minus one has reached it, i.e. coverage is kept
through the latest year in which the cohort can reach the reference age. A woman born 1961
(64 1/4) reaches it in 2025 or 2026 depending on the birthday, so she counts as insured in 2026 and
as past it from 2027; one born in January 1961 who reached it in April 2025 is still counted as
insured in 2026. This is a default, not the law: the facts carry
`noPensionReason: 'referenceAge'` (`'threshold'` below the entry threshold), the profile says
«keine (Annahme nach dem Pensionsalter)» and the calculation table marks it as an assumption. An
entered contribution, also CHF 0, records active coverage (`pensionFund: true`, pillar 3a with
the small maximum): a person drawing the AHV pension who keeps working can stay insured without
employee contributions; «Keine Pensionskasse» is for no active coverage (ESTV circular 18a,
5.7 f). Pillar 3a follows the engine: with earned income until 5 years after the reference age
(`isPillar3aAgeEligible`); without a pension fund 20 % of the salary less AHV/IV/EO (with the
allowance of 16'800 past the reference age) and ALV, at most the large maximum. Zürich 2026,
100'000, age 66: 19'118 (with an entered contribution 7'258), age 71: none.

Why the ESTV convention and not the BVG minimum alone: users compare the map with the ESTV
calculator, and this estimate reproduces ESTV's results for gross salaries (checked against
3'538 ESTV cases and every person of the detailed ESTV sets 2010-2026, see
[estv-differences.md](estv-differences.md#pension-fund-estimate-of-the-tax-map)). The estimate
before December 2026 stopped at the BVG maximum, as if no pension fund insured the salary above
it, while many do: at 150'000 the taxes were 2.5 to 4 % higher than ESTV's (Zürich, married,
2 children: 12'991 vs 12'506; now 12'506). It remains an estimate: plans with higher credits,
risk and administration premiums or buy-ins change the amount, so the input «Eigener Betrag»
(salary statement, item 10.1) replaces it.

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
municipality and church the calculation as it was made: what the multiplier applies to (`basis`,
with cents), the multiplier (`factor`, `op: '×'`), where a rule of the canton changes the product
its amount (`adjust`, signed: family rebate and deduction per child in the Valais and Neuchâtel,
minimum tax, maximum burden in Lucerne and the Vaud), with wealth the wealth tax of the level
(`op: '+'`), and the tax (`op: '='`). The rows of a column always add up: basis × factor +
adjust + wealth tax = tax, to the franc (the city of Basel: two halves, each rounded). A base of
its own gets its own row: «Einfache Steuer Gemeinde» where the municipalities have their own
tariff (Valais), «Grundlage Kirchensteuer» where the church taxes something else than the simple
tax (Uri and Baselland: the taxable income, Jura: the cantonal tax, Valais: the municipal tax).
A couple of two confessions pays the church tax of each person on its half, so the table carries
both calculations (`baseChurch1`, `rateChurch1`, `baseChurch2` with `op: '+'`, `rateChurch2`):
the half of what the church of the person taxes (Liestal: the taxable income for the reformed,
the simple tax for the Roman Catholic person) times the multiplier of that church, added up. The
multiplier of the canton is the applied one (Geneva, Vaud: the published one after the legal
surcharges and reductions; the note names both). The wealth tax has its own multipliers in some
cantons: its calculation per municipality is in the note of its row, as a product only where the
product is the amount (not with Geneva's supplement, Lucerne's maximum burden, the reduction of
Basel-Stadt or the brake of Berne). The note also says what is multiplied, from the basis the
engine used: for canton and municipality the simple tax on the taxable wealth, for the church
per canton (Uri: 0.3 per mille of the taxable wealth, Jura: the cantonal wealth tax, Baselland
by confession), per person for a couple of two confessions. The engine returns all of it as
`details.basis` (`TaxBasis`, `lib/taxes/factor/index.ts`: base, rate and the rules that applied,
per level, for income and wealth, and `church.persons` with the base, the multiplier and the
share of every person that pays church tax); nothing is derived on the page, and a test checks every formula of the table
in all 26 cantons (`taxMapMore.test.ts`). The confederation has its own tariff and no multiplier.
Differences in the compared columns are always `value there − value at home`, also against zero
(a tax of 0, a deduction only one canton knows); the colour says what it does to the taxes. The
simple tax and the multipliers of another canton are not coloured: they are not comparable.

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
- Body size: `server/middleware/0.tax-map-body.ts` reads the body of the map routes itself
  (`/api/tax-map`, `/api/tax-map/detail`, `/api/tax-map/ledger`, `/api/capital-map`,
  `/api/marriage-map`, `/api/year-map`, `/api/year-map/detail`, `/api/reform-map`,
  `/api/reform-map/detail`), up to 4096 bytes (a body with every advanced input of a couple with nine children has
  about 1 KB), and answers 413 beyond that. It does not rely on `Content-Length`, chunked bodies
  are cut off after the limit. The same middleware reads the body of `POST /api/taxes`
  (`lib/taxes/bodyLimit.ts`):
  - below 2 MB, the limit of the security module for every route (it only looks at
    `Content-Length`; a chunked body had no limit before). A usual input has about 200 bytes, so
    a batch of 2'000 has 0.4 MB; the largest input the calculator can describe has 2'569 bytes,
    of which about 775 fit. 6 MB (every valid batch) was tried and dropped: bodies are buffered,
    parsed and scanned before the admission, and eight of them at once took the process to
    637 MiB (pod limit 768 Mi);
  - at most two large bodies per process at once: every body but one whose `Content-Length` says
    at most 16 KiB (a body without `Content-Length`, chunked, counts whatever its size). A body
    that finds no place is refused unread with `503` and `Retry-After: 1`. The places are not
    shared out per client: on venus the app is expected not to see the client's address
    ([`deploy.md`](deploy.md), "Ingress"), a share per address would then be one share for
    everyone.
    Slow uploads are kept away by Traefik instead, which hands a body over complete. A place is
    held from the first byte until the response is over **and** the work on the body has settled
    (`createUploadBudget`: `close`, `hold`): when the client disconnects, a job that waits for
    admission leaves the queue and frees the place, a job that runs keeps it until it ends (the
    inputs and results are in memory until then). Bodies with a `Content-Length` of at most 16 KiB
    (any ordinary single input) are not counted. Two, as many
    as the admission lets calculate at once: the calculation runs on one thread, more of them in
    the process add memory and no throughput. Measured with valid batches just below 2 MB (1'845
    couples with children; their results are 10.7 MB of JSON each, which is where the memory
    goes), resident memory of the process, 74 MiB idle:

    | at once                       | served / refused | peak, four places | peak, two places | two places, heap limited to 384 MB |
    | ----------------------------- | ---------------- | ----------------- | ---------------- | ---------------------------------- |
    | 1                             | 1 / 0            | 154 MiB           | 162 MiB          | 161 MiB                            |
    | 8                             | 2 / 6            | 409 MiB           | 302 MiB          | 285 MiB                            |
    | 16                            | 3 to 9 / 7 to 13 | 480 MiB           | 401 MiB          | 389 MiB                            |
    | 10 bursts of 16, back to back | 49 to 62 of 160  | 543 MiB           | 457 MiB          | 389 MiB                            |

    (four places served 4 to 7 of 8 and of 16.) Refused bodies cost 2 to 3 ms when nothing else
    runs. Again with the heap limit of the pod (512 MB): 10 and 26 bursts of 16 back to back,
    also with every second client leaving after 20 to 200 ms, peak 387 MiB;

  - the whole body within 10 s, else `408` with `Retry-After: 1` (all routes read here). On
    venus Traefik reads the body first and hands it over complete ([`deploy.md`](deploy.md),
    "Ingress"): a slow upload does not get this far;
  - every refusal of the calculation routes (the maps and `/api/taxes`) that is worth another
    try names the time: the `503` of the budget and of the admission and the `408` with
    `Retry-After: 1`, the `429` of the rate limit with the seconds until its interval ends. The
    security module names none; on these routes it sets `x-ratelimit-*` (`headers: true` in
    their route rules), and `server/plugins/retryAfter.ts` derives the time from the reset
    (`rateLimitRetryAfter` in `lib/taxes/rateLimit.ts`: only for the rate limiter's own refusal
    on these routes, nothing for the 429 of another handler or route). Its refusal is the one
    that was never routed: the last request it lets pass carries `x-ratelimit-remaining: 0` too,
    and a 429 of the route handler behind it gets nothing. All of them carry the
    CORS headers of `/api/**` (`Access-Control-Expose-Headers: Retry-After`).

- Cost: `/api/tax-map` is one batch of all municipalities (about 20 ms, with every advanced
  input about 55 ms). `/api/tax-map/ledger` is at most 4 municipalities plus the federal tax and
  the marginal rates (a few ms). `/api/tax-map/detail` is at most 4 municipalities × 50 incomes =
  200 calculations per request (2 to 3 ms) and is only called when the curve is opened.
- Rate limits per address and route rule (nuxt-security, `routeRules` in `nuxt.config.ts`), in
  tokens per 5 minutes (on a fresh count one request more than the number passes, see `deploy.md`):
  `/api/tax-map` and `/api/tax-map/ledger` 600 (typing recalculates, debounced to at most 4 per
  second), `/api/tax-map/detail` 120, `/api/capital-map` 600, `/api/marriage-map`
  900, `/api/year-map` and `/api/year-map/detail` 600, `/api/reform-map` and
  `/api/reform-map/detail` 600, `/api/taxes` 150; the other API routes
  share one count of 150; `/api/health` is not limited (probes and the uptime monitor must not
  be refused because the calculator is busy). Which routes share a count, and what the address
  is on venus: [`deploy.md`](deploy.md), "Ingress".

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
| `assets/css/karte.css`, `karte-berechnung.css`, `karte-mobile.css`           | tokens (light / dark) and styles, scoped to `.sk` so the calculator is untouched; phones: no cards, full-width bands, one 16px gutter                   |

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
- Touch: cooperative gestures, the same at every zoom. One finger scrolls the page, also over the
  map (`touch-action: pan-y` on the stage); two fingers move and pinch the map (the d3-zoom filter
  accepts a `touchstart` only with two touches, d3-zoom then takes both). A one-finger drag on the
  map shows «Mit zwei Fingern verschieben und zoomen» in the middle of the map for 1.5 s
  (`.touchhint`, `role="status"`, overlay without layout shift); the second finger hides it. + and
  − are shown on phones too (one-handed zoom), the reset once zoomed in. History: PR #27 made one
  finger always move the map, which hid what scrolls, the map or the page; before that one finger
  only moved the map once zoomed in, a mode switch that felt broken. A tap selects; a double tap
  zooms in like a double click; the mouse events a tap also sends are ignored (they would stop
  that zoom), and a pan that keeps a place in view waits until the zoom has ended.
- Names: municipality names appear progressively with the zoom (`lib/steuerkarte/labels.ts`,
  `TaxMapRenderer.drawLabels`). Priority = permanent population (BFS STATPOP), canton capitals
  triple. The lowest priority shown falls with the screen px per reference unit
  (`labelThreshold`, a narrow map counts somewhat denser): the full view shows the large cities
  (phone: the five largest), the closest zoom nearly every name. Names are placed greedily by
  priority with a uniform grid for the collision test; a name must fit inside the map and must not
  touch another name, a pin or a control (`.mapbar`, `.zoomctl`, `.mapcredit`, measured on
  layout). The home municipality (below the «Du» pin) and the compared places are always named;
  the selected place is named by its pin. A framed canton names only its municipalities. Each
  name sits on the pole of inaccessibility of the land part of the municipality (lakes cut out),
  precomputed at build time. Text in Geist 11 px (cities and capitals 600 12 px) with a 4 px halo
  in the surface colour, snapped to device pixels; widths are measured once and cached. The canton
  view keeps the abbreviations and adds the full names from zoom 2. Placing costs well under 1 ms
  per frame, so it runs in every frame of a pan or zoom.
- Redraw: the browser may drop the pixels of a canvas while the page is in the background
  (Chrome frees the 2D canvas of a hidden tab under memory pressure and restores the context
  empty, `contextlost`/`contextrestored`; iOS Safari purges canvas memory of a backgrounded or
  frozen page; a frame requested while the page is frozen may never come). Nothing on the map has
  changed then, so before only the next pan or zoom drew it again: the map was blank once the
  page came back. `TaxMapRenderer.redraw` now draws from scratch on `contextrestored`,
  `visibilitychange` (visible), `pageshow` (back/forward cache), `resume` (unfrozen) and window
  `focus`; `MapView` lays the canvas out again when the pixel ratio changes (`matchMedia` on
  `resolution`), resizes and data updates already drew.

URL state: `bfs`, `income`, `status=m`, `kids`, `view=g|k` (only if chosen with the switch),
`vs=261,1711` (compared municipalities, the columns of the calculation table; «Details» of another
municipality shows it as a column the user only looks at, `store.peek`, which is not in the URL
and replaces a saved one only on request) and `m`, the
advanced inputs as dot-joined tokens (`m=a45.cr.s7258.2i60000.k0a3.w500000`: person 1 aged 45,
roman catholic, pillar 3a 7'258; person 2 earns 60'000; child 1 aged 3; wealth 500'000; negative
wealth with a home `d50000`; own home `hm24000.hf0…`, an explicit 0 of its amounts is
kept; see `lib/steuerkarte/more.ts`). The link "Detaillierter Rechner" opens
`/rechner?year=&bfs=&income=&status=&kids=`; the calculator reads these on mount, sets the simple
case of the map and calculates, so it starts with the number of the map.

Browser storage (`lib/steuerkarte/storage.ts`, key `sk-angaben-v1`): every input (home, income,
civil status, children, «Mehr Angaben» with the amounts remembered per mode and the own home that
is switched off (`homeKept`), added fields, the comparison, the view of the map) is written to `localStorage` 200 ms after a change and on
`pagehide`, and restored on load. An address with any state parameter is a whole state and wins;
the stored state only adds to it if the address is the stored state itself (a reload). The format
is versioned by the key, reading validates every field (`parseStored`, `sanitizeMore`; a
remembered amount against the limit of its own field) and ignores what is invalid, every access
is in try/catch. The pristine state is never stored. «Angaben löschen» (`store.clearAll`, and the
button on `/datenschutz`) resets everything except the theme and removes the entry. Nothing of
it is sent anywhere.

Deleted stays deleted: the stored state carries an id (`StoredState.id`) from its first write to
its deletion. Before a page writes, and on every `storage` event and `pageshow` from the page
cache, it looks at the storage (`storageVerdict`): if its inputs were stored and are gone, they
were deleted elsewhere (another tab, the privacy page), so the page starts over and writes
nothing back; if other inputs are there, it takes those. The page also notes the id in the
session history (`history.state.skAngaben`) for every address it writes itself. Going back to
such an address after the inputs were deleted restores nothing (`isDeletedOwnAddress`); an
address without the note is a link someone opened, and wins as before. The address and the note
are written with `router.replace` (`writeUrl`, with `force`, because the note also changes where
the address does not), never with `history.replaceState`: the router keeps the address of the
current entry itself and writes it again with the next navigation, so an address it does not
know of would be undone there (the deleted inputs back in the address, without the note).
«Angaben löschen» therefore also empties the query of the current entry. The address is left
alone while a navigation to another page is under way.

Remembered amounts (pension fund, premiums, rent: kept while «Annahme» or «keine» is chosen)
follow the field: the active amount of a restored or linked state is the remembered one, a
cleared field forgets it. A cleared field holds 0 with nothing remembered, an entered 0 is
remembered as 0; the stored state keeps that difference (`restoredRemembered`: a field of the
stored state that holds 0 is left as stored, a link carries no memory, so its amounts count as
entered), and after a reload «Eigener Betrag» of a cleared field starts from the assumption
again.

Explanations: `components/karte/Info.vue` is the one pattern for text that is not needed to read
a number: an info button that opens a popover (wide screens) or a small sheet (up to 760 px),
teleported into `#sk-pop` of the layout. Enter, Space, click or tap open it and the focus moves
into it once it is rendered and placed. Escape, the close button and a tap on the backdrop of the
sheet close it and the focus returns to the button; after a click elsewhere the focus follows the
click, or returns to the button if it would be lost. The small sheet keeps Tab inside itself
(`data-focus-scope`): a modal sheet it was opened from leaves the keys to it (`useModal`). The
popover is rendered at the end of the document, so Tab is handled at its edge: from its last
element it closes and the tab order of the page goes on after the button (the focus is put on
the button and the browser moves on from there), Shift+Tab from its first element ends on the
button.

No layout shift while loading: the summary card shows its skeleton lines over an invisible copy
of what follows (quick start, home, compared municipalities). Which one is known before the first
paint: a script in `<head>` (`summaryBootScript` in `lib/steuerkarte/boot.ts`, next to the theme
script) reads the address and the stored inputs by the rules of the restore of the page the
address names (its own parameters, stored inputs and note in the session history: `?sort=` is a
parameter of `/heirat` and not a link on `/`) and sets `data-sk-sum` on `<html>`. That script
only runs for the page the server rendered; every mount of the map sets the attribute again from
the inputs it restored (`summaryTokens`, in `init`), so the skeleton also fits after coming back
from another page. On small
screens the server-rendered ranking card takes no room (it is a drawer there) and the compared
municipalities are one row that scrolls sideways.

Small screens (up to 760 px): the page scrolls normally (map, summary, calculation) and the
ranking is a modal sheet behind a dock at the bottom; the list scrolls inside the drawer and the
own row is a footer below it, so nothing lies over the rows. A selection shows its detail in a
sheet in place of the dock, «Rangliste» goes back to the list where it was. The overlays are
teleported into `#sk-overlays` (`pages/index.vue`). Content that is in the page on wide screens
and in a sheet on small ones uses `components/karte/Move.vue`, not `<Teleport disabled>`: a
disabled Teleport that is hydrated takes nodes of its target for its anchors and fails when the
page is left, so a client-side navigation away from the map never finished. The comments button of the admin sits above
the dock (`--page-dock`).

### Sheets (small screens)

Every bottom sheet of both map pages is one component, `components/karte/BottomSheet.vue`, styled
by `assets/css/karte-sheet.css`:

| Sheet                                  | Where                                                  | Modal                     | Size                         |
| -------------------------------------- | ------------------------------------------------------ | ------------------------- | ---------------------------- |
| Inputs («Deine Angaben», «Dein Bezug») | `pages/index.vue`, `pages/kapitalbezug.vue` (the hero) | yes                       | content                      |
| Rangliste                              | `components/karte/Sheet.vue`                           | yes                       | full (virtual list)          |
| Selected place                         | `components/karte/Sheet.vue`                           | no (the map stays usable) | content                      |
| «Mehr Angaben»                         | `components/karte/Calc.vue`                            | yes                       | content, fixed foot «Fertig» |
| Explanations                           | `components/karte/Info.vue` (wide screens: a popover)  | yes                       | content                      |

On /kapitalbezug «Mehr Angaben» are rows of the inputs sheet, not a sheet of their own.

- Head: grab handle, title, close button (40 px, same place in every sheet). It never scrolls.
  The body scrolls only when the content is taller than `--bs-max` (the viewport minus 28 px or
  the top safe area), with `overscroll-behavior: contain`; a sheet whose content fits is not
  scrollable at all. The «few pixels» the owner saw: before, the whole sheet (head included) was
  the scroll container (`overflow-y: auto` on the hero, the info sheet and the detail), so the
  handle scrolled with the content and iOS rubber-banded it; now head and foot are outside the
  scroller and the body has no padding or margin that can overflow it.
- Drag: the head (pointer events, `touch-action: none`) and the body when what is under the
  finger is scrolled to the top (touch events, decided after 6 px: downwards and more vertical
  than horizontal, else the content scrolls). The sheet follows the finger (upwards with
  resistance), the backdrop fades with it; a release closes past 30 % of the height or 140 px,
  or with a flick (> 0.5 px/ms), otherwise the sheet snaps back. Buttons, links and fields in the
  head are not grips; `data-sheet-nodrag` excludes a part of the body.
- Snap points: two states only, closed and open. The Rangliste has a peek state, the dock at the
  bottom of the page (tap or swipe up opens it); every other sheet is closed or open at its
  content height. No half-open states: content-sized sheets would have none to offer, and the
  Rangliste is a list to scroll, not to resize.
- Backdrop tap, Escape and the close button close. Modal sheets use `composables/useModal.ts`
  (focus trap, inert page behind, focus back to the opener; initial focus on the close button
  unless a sheet asks for another element). The page behind does not scroll
  (`lockPageScroll`, counted: an explanation opened from the inputs keeps the lock until both
  are closed). The explanation keeps its own focus handling (`manage-focus=false`).
- Keyboard: while a sheet is open, `visualViewport` sets `--bs-kb` (the covered height) and
  `--bs-vh` on it, so it sits on the keyboard, gets shorter and keeps the focused field visible.
- Bottom safe area in the body (or the foot); `prefers-reduced-motion` drops the slide.
- Wide screens: the same element is part of the page (`sheet` false): head and foot are hidden
  and the body is `display: contents`, so the hero and the cards keep their grid.

The ranking and «Mehr Angaben» are rendered by the server into the page and moved into
`#sk-overlays` on small screens (`Move.vue`); their server copies take no room there
(`.side > .listcard:not(.drawer)`, `.calc-grid > .pf-wrap:not(.isheet)`). Theme: `data-theme` on
`<html>`, `localStorage` key `sk-theme`.

### Reload

A reload must show the final layout in its first frame and never swap the map. Measured with a
throttled load (Playwright, 4× CPU, 1.6 Mbit/s, 150 ms; screencast frames and
`PerformanceObserver('layout-shift')`, at 390 and 1440 px, with empty storage, stored inputs and
a link). What was wrong, and the fix:

- **The map changed its shape.** Until the geometry was loaded a hand-drawn outline of
  Switzerland stood in for the map (`.mapskel`), then the real map was drawn grey, then
  coloured with a transition. Now the canvas stays transparent (the paper of the map shows) until
  the first colouring is drawn, without a transition; then it fades in once (`painted` in
  `MapView.vue`). The map does not wait for the web fonts: the names are drawn once the fonts are
  there (`fontsChanged` of the renderer), never in a fallback font, so they appear and do not
  move.
- **The map switch jumped from «Gemeinden» to «Kantone»** on small screens: the server renders
  the default of wide screens, the client switched after mounting. `viewBootScript`
  (`lib/steuerkarte/boot.ts`) sets `data-sk-view` on `<html>` before the first paint (address,
  stored view, else the default of the screen size); until mounting the buttons have no
  `aria-pressed` and CSS marks the one of `data-sk-view`.
- **The page collapsed by 610 px when the app started** (small screens): the server rendered
  «Mehr Angaben» into the page, the client moved it into its sheet. The server copy takes no
  room on small screens now.
- **The calculation table grew from 126 or 302 px to 2'126 px** (small screens; 1'447 px wide)
  once it was calculated, below whatever the user looked at. The layout keeps its height per
  page and window width in the session storage (`sk-layout-v1`, noted when the page is left);
  `ledgerBootScript` sets `--sk-ledger-h` before the first paint and the placeholder reserves it
  until the table is there (without a home, nothing is reserved). The «Für welche Gemeinde?»
  placeholder is invisible while a home is being restored.
- **A reload lost the scroll position** (the router sets `scrollRestoration` to `manual` once it
  replaced the address, so the browser did not restore it; with empty storage the browser
  restored it into a page that then collapsed). The position is kept with the height and set by
  `scrollBootScript` at the end of the server's body, before the app starts; the heights above
  it are final by then.
- **The dock appeared after the app started** (it was rendered on the client only): the server
  renders it, CSS shows it on small screens.
- **Font swap**: the fallbacks are metric-matched faces (`Fraunces Fallback` on Georgia,
  `Geist Fallback` on Arial, `size-adjust` measured in the browser), so the swap does not wrap
  the headline differently. A system without Georgia and Arial (Linux with the DejaVu fonts,
  9 to 16 % wider than the web fonts) takes the next families of the stack with their own widths
  (`Fraunces Fallback DejaVu`, `Geist Fallback DejaVu`, `Geist Mono Fallback DejaVu`), with a
  face per style that has another width: the italic of the headline, the titles in weight 500,
  the bold of the navigation (DejaVu Sans Bold). `size-adjust` also scales `ascent-override` and
  `descent-override`: they are the metrics of the web font divided by the `size-adjust` of the
  face, or the baseline moves with the swap (the headline moved by 5 px before). The question of
  `/heirat` («Heiratsstrafe oder / Heiratsbonus?») has its line break in the markup, so it has
  two lines in any font. With the web fonts 2.5 s late on a system with the DejaVu fonts only,
  the CLS of a cold load at 1440 is 0.001 on all three maps (before: `/` 0.021, `/heirat` 0.017
  to 0.032); no text moves vertically, the tabs of the navigation by at most 6 px (the hinted
  widths of the fallback change in whole pixels of the font size, so they cannot be closer).

| CLS (throttled)                      | before                   | after                    |
| ------------------------------------ | ------------------------ | ------------------------ |
| `/` empty, 390                       | 0.0011                   | 0.0011                   |
| `/` stored, 390                      | 0.0002                   | 0.0002                   |
| `/` link, 390                        | 0.0002                   | 0.0002                   |
| `/kapitalbezug` empty / stored, 390  | 0.0003 / 0.0005          | 0.0000 / 0.0001          |
| `/` empty / stored / link, 1440      | 0.0006 / 0.0009 / 0.0009 | 0.0003 / 0.0006 / 0.0006 |
| `/kapitalbezug` empty / stored, 1440 | 0.0005 / 0.0005          | 0.0002 / 0.0005          |

CLS was low before as well: the big jumps happened below the viewport (the collapse, the growing
table) or as a swap of pixels in place (the map, the switch), which CLS does not count. They are
measured as the height of the page from the first frame to the final one: before 2'362 → 1'927 →
3'771 px on a reload with stored inputs at 390 px and the scroll position lost; after 3'751 →
3'771 px (the footer) and the position kept.

## Kapitalbezug (`/kapitalbezug`)

The second map of the product: the one-off tax on a withdrawal of pension capital (pillar 2,
vested benefits, pillar 3a) in every municipality. Same layout, map, legend, ranking and sheets
as the income map; the masthead has the maps as tabs («Einkommen | Kapitalbezug |
Heiratsstrafe»).

### Data flow

| Request                      | When                                                                 | Payload                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/tax-map/locations` | once (shared with the income map)                                    | the municipalities in the order of the result columns                                                                                                                                                                                                                                                                                                            |
| `POST /api/capital-map`      | every input change (amount debounced 250 ms, stale requests aborted) | `{ bfs?, amount, relationship, children, years, age, sex, confession, partner? }` → `canton`, `city`, `church` of the chosen staggering, `totals[5][n]` (taxes in total for 1 to 5 yearly withdrawals), `yearly[years][n]` (taxes of each year of the chosen staggering), `bund[5]`, `payouts[5][]`; 92 KB for one year up to 144 KB for five (20 to 27 KB gzip) |

One request answers everything the page shows: the map and the ranking read the columns of the
chosen staggering, «Staffeln oder umziehen?» reads `totals` of all five. Choosing another
staggering sends a new request (the columns by recipient are only sent for one), but the table
is already there.

### Staggering

`lib/taxes/capitalMap.ts`. Staggering is not a rule of the law but follows from it: every tax
year is taxed on its own (DBG Art. 38, StHG Art. 11 Abs. 3), so N yearly withdrawals are N
calculations of a part of the capital, added up. Simplifications, also stated on the page
(«Unsere Annahmen») and on `/datenschutz#kapitalbezug`:

- equal parts of `amount / N` in whole francs that add up exactly to the amount
  (`capitalMapPayouts`): the francs that do not divide are spread over the years, for each
  spouse's capital on its own (person 1: the first years, the spouse: the last ones, so the
  household withdraws as evenly as it can). Nothing is rounded up: CHF 19'999 in two years is
  10'000 + 9'999, not twice 10'000, which matters at a threshold (FR does not tax a payment
  below 10'000);
- every withdrawal is taxed with the tarifs and multipliers of the tax year of the request;
- the ages advance by one year per withdrawal. They only matter where the capital is converted
  into an annuity by age and sex (TI, VS: `annuityFactor: 'conversionTable'`);
- a calculation is only reused where everything the tariffs read is the same: one batch per
  distinct pair of parts for the municipalities where the age does not matter, one batch per
  year for those where it does. A capital that divides: 5 batches of the first and 15 small
  ones, about 35 ms; one that does not, split between spouses: up to 12 and 15, about 50 ms.
  The years of a staggering are therefore not always taxed alike: `yearly` has each year, the
  detail card lists them where they differ and the table says «Ø pro Jahr» instead of «je»;
- no other capital payment in the same years, and the tax office accepts the staggering.

### Inputs

`lib/taxes/capitalMapInput.ts` (wire format, defaults, limits, `countCapitalAdjusted`), shared
by the server and the page. Strict validation like the income map: unknown fields, wrong types,
a `partner` without `relationship: 'm'` or a partner capital above the amount answer with 400.
Defaults: CHF 500'000, one withdrawal, age 65, male column of the conversion table (as the ESTV
calculator), no confession, one beneficiary.

Residence, civil status and the number of children are shared with the income map: they live in
its stored state (`sk-angaben-v1`, `readShared` / `writeShared` in
`lib/steuerkarte/storage.ts`), everything else of this page under `sk-kapital-v1`
(`lib/steuerkarte/capital.ts`) with the same rules (versioned, an id against writing back
deleted inputs, a link wins, pristine state is never stored). The tabs link to the plain address
of the other page, which restores from the storage; only where the browser stores nothing do
they carry `bfs`, `status` and `kids`. «Angaben löschen» on either page and the button on
`/datenschutz` remove both entries (`clearAllStored`).

Two tabs: each page remembers what the storage held of the shared inputs when it last looked
(`syncedShared`). The capital map writes only the fields that were edited in its tab
(`editedShared`), and both pages take over what another tab changed (`mergeShared`, on the
`storage` event, on `pageshow` from the page cache and before every write), unless the same
input was edited here and is not stored yet. A tab that was left open therefore never writes
back the residence it once read. Taking over is not an edit: it writes nothing.

The inputs of this page follow the same rule field by field (`syncedFields`, `mergeFields` over
`capitalFields`: every input, the comparison, the view): a capital tab takes over what another
one stored and writes the stored state with its own edits. An older tab in which only the civil
status is changed does not write back the amount it once read. A tab that finds inputs another
tab started takes their id, so the two keep one entry.

Deleting against a pending save: a tab with a change that is not stored yet (200 ms, much longer
in a background tab with throttled timers) must not bring the inputs back after «Angaben
löschen» elsewhere. `clearAllStored` therefore tells the other tabs: it writes and removes
`sk-geloescht` in one go, which leaves nothing in the browser and reaches every tab as a
`storage` event (`isClearSignal`), also one that has stored nothing yet and would find the
storage as empty as before. Both maps then start over and drop the pending save (`forget`). A
capital tab without an entry of its own that missed the event still tells from the id of the
inputs of the income map it read (`readSharedId`): they are gone, or others.

No capital entered (`amountMissing`): nothing is requested, the field is marked invalid with a
visible message, the results of the last amount are dimmed and inert, and the headline is the
question again.

Without a residence, «Staffeln oder umziehen?» starts from the municipality in the middle of the
one-year totals (`medianHome`), not of the staggering on screen: the starting point does not
move when the staggering changes.

The comparison is a table for assistive technology at both widths (`role="table"`, rows, column
and row headers, cells): places by years on wide screens, turned on small ones (years as rows,
the residence and one other place as columns). The control that sets the staggering is a button
inside the header cell of its year; on small screens it covers its row (`::after`), so a tap
anywhere on the row is that one button.

### Usage log

`logCapitalCalculation` writes the same row as the income map with `type = 'capital'`, the
capital rounded to CHF 1'000 in `income` and the staggering in `years`
(`migrations/006_calculation_type.sql`). Of «Mehr Angaben» only the number of adjusted inputs
is kept. The admin statistics count income rows only.

### Code

| File                             | Content                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lib/taxes/capitalMap.ts`        | validation, the batches per staggering, the column result                                                                                                                      |
| `server/api/capital-map.post.ts` | the route (Server-Timing, usage log)                                                                                                                                           |
| `composables/useCapitalMap.ts`   | the store of the page (on `useMapCore.ts` and `usePageState.ts`); `composables/useMapStore.ts` is the part all maps share with the map, the legend, the ranking and the search |
| `lib/steuerkarte/capital.ts`     | inputs, address and storage codec, the result as the shared map model reads it, the method of each canton in one sentence                                                      |
| `components/kapital/*.vue`       | inputs, «Mehr Angaben», summary, detail card, «Staffeln oder umziehen?»                                                                                                        |

Schwyz: the engine applies the law in force (cap of 1.5 % from 2026); the canton assesses
provisionally with the former cap until the Federal Supreme Court has decided. Every Schwyz
municipality and the canton card carry a note with the explanation (`PROVISIONAL_CANTON`).

## Compare mode and the Heiratsstrafe (`/heirat`)

The third map, and the first use of the compare mode: a map of the difference of two scenarios
per municipality, a − b, on a diverging scale centred on 0 (class 4: about the same, moss green:
b costs more, plum: a costs more; its own two colours, see «Scale and words»). `/heirat` compares the taxes of a couple married (a)
with the taxes of the same two people unmarried (b): above 0 the Heiratsstrafe, below 0 the
Heiratsbonus. The masthead has the three maps as tabs («Einkommen | Kapitalbezug |
Heiratsstrafe»; on phones without their icons).

### The compare mode (reusable)

| Layer  | Module                                                     | What a new comparison provides                                                                                                                                                                                                                                               |
| ------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server | `lib/taxes/compareMap.ts`                                  | `calculateCompareMap(year, bfs, { a, b }, fail)`: each scenario is a list of taxpayers (engine households without a municipality) whose taxes add up. Identical taxpayers, also across the scenarios, are one batch. Result: `CompareMapResult { a, b }`                     |
| Model  | `lib/steuerkarte/compare.ts`                               | `compareAsTaxMapResult` (a − b as the result the shared model reads), `buildCompareModel` (= `buildModel(…, { centre: 'zero', descending })`), `compareParts` (both scenarios of a municipality by recipient), `compareShares`, `compareCounts`, `MapVersus`                 |
| Store  | `composables/useMapCore.ts`, `composables/usePageState.ts` | `createMapCore({ home, result, model })`: view, static data, model, selection, requests. `createPageState`: the address and the storage of the browser with the rules of «Reload». A store adds its inputs and `versus: MapVersusState`                                      |
| UI     | `components/karte/*`                                       | the root class `cmpscale` on the page. With `store.versus` the legend («← Heiratsbonus · 0 · Heiratsstrafe →», title `MapVersus.caption`), the ranking (one signed column, the order turns: `versus.toggleOrder`), the tooltip and the dock word themselves from `MapVersus` |

A further comparison (an own home with and without the imputed rental value, one set of
deductions against another) is: a module like `lib/taxes/marriageMap.ts` that builds the
taxpayers of both scenarios, a route, a store like `composables/useMarriageMap.ts` with its
`MapVersus` words, and a page with its inputs, summary and detail card. Two tax years need the
municipalities of both years mapped onto each other first: the columns of a `CompareMapResult`
belong to the municipalities of one year.

`useCapitalMap.ts` and `useMarriageMap.ts` are built on the core and the page state. The income
store (`useTaxMap.ts`) still has its own copy of both (its comparison, calculation table and
detail requests are woven into them); moving it is a follow-up.

### Data flow

| Request                      | When                                                                                | Payload                                                                                                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/tax-map/locations` | once (shared)                                                                       | the municipalities in the order of the result columns                                                                                                                            |
| `POST /api/marriage-map`     | every input change (amounts debounced 250 ms, the slider 70 ms, stale ones aborted) | `{ bfs?, income1, income2, children, wealth, confession }` → `a` and `b`: `bund`, `canton[n]`, `city[n]`, `church[n]`, `personal[n]`, `total[n]`; 86 to 96 KB (17 to 22 KB gzip) |

One request answers the map, the ranking, the summary and every detail card (both scenarios by
recipient). It costs three batches over all municipalities: the married couple and each of the
two partners; two when both partners are taxed alike (same salary, no children). Measured on the
production build (2110 municipalities, `Server-Timing`, 40 requests each, on a busy machine):
median 55 to 67 ms for three batches, 41 ms for two, 72 ms with wealth and church tax; the
income map took 25 ms (single) to 47 ms (married, two children) in the same run. The store
keeps the last 24 responses by request body (`cache` of `createRequest`): a position the slider
had before is shown at once without a request.

Inputs: «Bruttojahreslohn zusammen» and «Lohnaufteilung» (slider, 100 % / 0 % to 50 % / 50 % in
steps of 5, with «Person 1: CHF 90'000 · Person 2: CHF 60'000» below the track), children; behind
«Mehr Angaben» the wealth and the confession. One limit of the income: CHF 100 Mio for both
together (`marriageMapLimits.income`, the limit of a household on the other maps), in the field,
the address, the storage and the API (which also rejects two salaries above it in total); any
split of an amount the page accepts is valid for the API. Residence and
children are the shared inputs of the other maps (`sk-angaben-v1`), the rest is stored under
`sk-heirat-v1` (`lib/steuerkarte/marriage.ts`: address parameters `income`, `split`, `wealth`,
`conf`, `view`, `sort=bonus`). The civil status of the other maps is not an input here and is
carried along untouched.

### The baseline: unmarried

Both scenarios are the law of the tax year shown. Married: one taxpayer (relationship `m`) with
both salaries, the whole wealth and all children. Unmarried: two taxpayers with the engine's
relationship `c` (Konkubinat: the tariff and the deductions of an unmarried person who does not
live alone), each with the own salary and the pension fund contribution estimated for it (the
same amounts as in the married household), the same confession and half of the wealth. No pillar
3a in either scenario. `s` (alone) is not the baseline: some cantons give a single household a
deduction the couple would not get after moving in together.

**Children** are joint children: joint parental custody («gemeinsame elterliche Sorge»), no
maintenance payments between the parents, the children live with both. Both partners carry all
children (`TaxInput.jointChildren`: the own `role`, `main` or `other`, and the other parent as
`partner`), and `lib/taxes/jointChildren.ts` says per jurisdiction what each of them gets
(`getChildAllocation`): who is taxed at the tariff of parents, and how the child deductions
(child deduction, the child's insurance premiums, own care, childcare, the child amount of the
wealth tax, tax credits per child) are shared. The «main» parent is the one who bears most of
the maintenance, which the practice takes to be the one with the higher net income (ESTV
Kreisschreiben Nr. 30 ch. 14.8.2 «höheres Reineinkommen»; FR and GE «revenu net le plus élevé»).
`isMainParent` compares the net incomes before the social deductions per jurisdiction (the
federal one for the federal tax, the cantonal one for the canton), each from the own salary
alone; `role` only decides where both are the same. 60'500 + 60'499: the net salaries are
54'683 / 54'684, so the second partner is the main parent (GE splitting, FR tariff).

Scope: minor children and the tax years of `jointChildrenYears` (2026, the year of the map).
Other inputs are rejected (`validateTaxInput`): in 2010 the Kreisschreiben Nr. 7 gave the
deductions to one parent (Nr. 30 applies from 2011) and the cantonal rules are those of 2026;
children of age in education follow other rules (KS 30 ch. 14.10 ff.; FR: the parent with the
higher net income; VD RIFam art. 13), which are not modelled.

How a share is applied (`deduction/index.ts`): a rule is evaluated with and without the children
and blended by the share, so a half deduction is half of what the law of the canton grants for
the child. A rule that counts the children inside a ceiling, a threshold or a reduction gets the
share inside its formula instead (`ownChildShare`, `childCount`): two children shared by halves
count like one child there. That is the VD deduction for modest incomes and family deduction
(codes 695 and 725: RIFam art. 12 shares the deductions of LI art. 37 al. 1 let. g, art. 42 and
art. 42a by halves between parents with a quarter part each), the BE deduction for low incomes
and the OW Sonderabzug (calculated from the own Reineinkommen, then halved). Not the VD rent
deduction: the supplement per child of its ceiling is for a child «dont le contribuable assume
l'entretien complet» (LI art. 39 al. 2, Instructions générales code 660) and RIFam art. 12 does
not share it, so neither of two parents who share the maintenance has it (ceiling 11'100 each;
90'000 + 60'000 in Lausanne: rent deduction 0 / 1'803.40).

| Jurisdiction | Tariff of parents                                        | Child deductions                                                            | Source (the full quotes and links are in `jointChildren.ts`)                 |
| ------------ | -------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Bund         | main parent                                              | half each; in TI as the canton ³                                            | ESTV KS 30 ch. 14.8.1 / 14.8.2; DBG art. 35 al. 1 let. a, art. 36 al. 2bis   |
| ZH           | main                                                     | half                                                                        | Weisung Sozialabzüge und Steuertarife (ZStB 34.1) Rz 4, 19, 53, 61           |
| BE           | main                                                     | half; all beside a parent without a taxable income ¹                        | Merkblatt 12 Familienbesteuerung ch. 3, 4, 6, 13.1 b                         |
| LU           | main                                                     | half                                                                        | Luzerner Steuerbuch, Familienbesteuerung 2024, case 11                       |
| UR           | none: one rate, the higher deduction needs living alone  | half                                                                        | StG art. 41 al. 1 let. a, f, g; art. 42                                      |
| OW           | main: the Einelternabzug (one rate for all)              | half, also the Sonderabzug; all beside a parent without a Reineinkommen ¹   | StG art. 37 al. 1 let. b, f; Dienstanleitung 21/2025 ch. 1.4, 1.6, 2.1.2.2.1 |
| NW           | main                                                     | half                                                                        | StG art. 39 al. 1, art. 40 al. 2                                             |
| SO           | main                                                     | half                                                                        | StG § 43 al. 1 let. a, § 44 al. 2 let. b, § 71                               |
| BS           | main                                                     | half                                                                        | StG § 35 al. 1 let. a, § 36 al. 2                                            |
| SH           | main                                                     | half                                                                        | StG art. 37 al. 1 let. b; Wegleitung (Teilsplitting)                         |
| AR           | main                                                     | half                                                                        | StG art. 38 al. 1bis, art. 39 al. 1 let. a                                   |
| AI           | main                                                     | half                                                                        | StG art. 37 al. 1 let. a, art. 38 al. 3                                      |
| FR           | main                                                     | half; all beside a parent without a taxable income ¹                        | LICD art. 36 al. 3, art. 37 al. 3; SCC «Imposition de la famille» p. 2, 8    |
| TI           | main                                                     | half; all beside a parent whose net income is under half of the deduction ¹ | Circolare 18/2020 ch. 6, 8.4.3, 11.1                                         |
| NE           | main                                                     | half                                                                        | Notice 2, «Couple de concubin·es ayant un enfant mineur en commun»           |
| GE           | main                                                     | half; all beside a parent without a salary ¹                                | LIPP art. 41 al. 3, art. 39 al. 1; Guide de la déclaration 2025 p. 45–46     |
| SZ           | main                                                     | main                                                                        | VVStG § 20 al. 1, § 21                                                       |
| SG           | main                                                     | main                                                                        | StB 48 Nr. 2, A.3.3                                                          |
| AG           | main                                                     | main                                                                        | Wegleitung 2025 («inklusive Tarif nur bei einem Elternteil»)                 |
| TG           | main                                                     | main                                                                        | StG § 37 al. 2; StP 37 Nr. 1 ch. 3.3.1; StP 36 Nr. 6 ch. 2.3.3               |
| GR           | main                                                     | main ²                                                                      | StG art. 38 al. 1 let. d, h; art. 39 al. 3                                   |
| GL           | main                                                     | main                                                                        | StG art. 33 al. 1, art. 34 al. 2                                             |
| BL           | main                                                     | main                                                                        | StG § 34 al. 2, 4                                                            |
| ZG           | main                                                     | main; the child's insurance deduction half each                             | Wegleitung 2025, GVP 2018                                                    |
| VD           | 0.25 part of the quotient per child each, no part of 1.3 | half; no child supplement of the rent ceiling                               | Instructions générales 2025 p. 51, code 660; RIFam art. 11, 12               |
| VS           | half of the 35 % rebate each                             | half (also the CHF 300 per child)                                           | LF art. 31, 31a al. 2, 32 al. 3 let. a; SCC «Tabelle explicative» case 14.8  |
| JU           | none                                                     | half                                                                        | Guide général 2025 p. 10–11                                                  |

¹ The whole deduction goes to one parent where the other one has not the income the canton asks
for. Each parent is judged from its own salary alone, without the children (`parentIncome`): BE
and FR a taxable income, OW a Reineinkommen (net income before the social deductions), TI a net
income before the social deductions of at least half of the child deductions (as the assessment
by halves has it: with the half insurance deduction for the children, `netByHalves`; Circolare
18/2020 ch. 8.4.3 with table 06, CDT 80.2015.267/268 consid. 3, 5.3), GE a salary (the guide says
«un seul des parents assure l'entretien»). 95'000 + 5'000 in Bern: a salary of 5'000
leaves no taxable income, so the first parent has the whole deduction. The federal tax keeps the
halves (KS 30 has no such rule), except in TI ³. ² The law gives half each and lets cohabiting
parents transfer their half («Die Übertragung auf den Konkubinatspartner ist möglich»): the map
takes the transfer to the parent with the higher net income. ³ TI applies its rule to the
federal tax as well: Circolare 18/2020 ch. 8.4.3 names LIFD art. 35 and LT art. 34, and the
Camera di diritto tributario gave both full deductions to the parent with the income (CDT
80.2016.37/38; 80.2015.267/268 with a small net income of the other parent). The federal tax of
a taxpayer in TI is judged with the federal net income and the federal amounts (the other
parent under 6'800 with two children; cantonal 11'500): `jointChildrenFederalPractice`. With
gross salaries of 90 % and 10 % and two children the second parent keeps its half from a salary
of 13'090 for the federal tax and of 22'275 for the canton; 112'500 + 12'500: net income of the
second parent 6'949, with the half insurance deduction 6'249, so the first one deducts both
children in full (federal 507 instead of 807). 100'000 + 0 in Bellinzona: federal tax of the
earner 142 (taxable income 70'488, tariff of parents, 2 × 263) instead of 367. So the federal
tax of the unmarried scenario is not the same in every municipality: `TaxColumns.bundOther`
holds it where it differs, the detail says «Gleich ausserhalb des Tessins» (in Ticino «Wert im
Tessin») and the info texts (detail, summary, legend) name the canton.

The incomes of the two parents are the same in every municipality of a canton. The engine keeps
nothing of its own; the marriage map hands the inputs of its request over (`keepParentIncomes`:
frozen with everything in them, also inside objects that are frozen already, and kept as long
as the request lives). Only plain data is frozen: with reactive state of a page or any other
object that is not plain data anywhere in the inputs, nothing is frozen and nothing is kept.

Entries with an assumption carry an `open` note in the table of the code (BE, TI, GE, GR, VD); a
test keeps the table complete.

Where the law ties something else to the tariff or to the status of a parent, it follows the
tariff: deductions of low incomes that depend on it (LU § 42 and others), the deduction of a
person living with children, the higher wealth allowance. Where the practice ties it to the
child deduction (BE, OW) or the canton splits its own instrument (VD, VS), it follows that
share. OW: the practice gives the Einelternabzug to one of two cohabiting parents (Dienstanleitung
21/2025 ch. 1.4, case 2.1.2.2.1: «EA | kein EA») although art. 37 says «allein mit Kindern»; a
cohabiting person with children of its own alone gets none, as in the ESTV calculator.

**One household rent** (VD art. 39, ZG: the engine estimates the rent as 25 % of the net
salaries, no rent is asked for): the rent of the two partners adds up to the rent of the married
couple, borne in proportion to the net salaries. What remains different between the scenarios
are the caps of the law (the ceiling of single and married persons, the 20 % threshold).

**ESTV evidence.** The ESTV calculator cannot share a child between two taxpayers, so the
unmarried side is pinned in two steps (tax year 2026, 90'000 + 60'000, two children, queried on
6.12.2026): (1) the taxable incomes of each partner equal the ESTV's detailed calculation of a
cohabiting person with one child (= two half deductions) in ZH (64'682 / 68'982 canton /
federal for the main parent, 38'643 / 42'943 for the other), BE, BS, GE, UR, NW, SO, SH, AR, AI,
TI, NE, JU and VS, and of a cohabiting person with two and with no children in AG, SG, SZ, GL,
BL, GR and TG; ZG differs by the half insurance deduction of the children (1'200) as intended;
(2) the taxes at these taxable incomes equal the ESTV tariffs (parents for the main parent,
single for the other: Zürich 2'117 canton / 2'651 municipality / 97 federal, and 1'230 / 1'541 /
224; Genève with the splitting for the main parent 2'462 / 856 / 25 personal tax, and 1'722 /
599 / 25). Where the law differs from what the calculator can express, the difference is the
rule itself: VS half rebate and CHF 150 per child each, NE CHF 200 per child halved, SH and TG
credits per child by the shares, FR the child deduction of two children by halves (its income
limit rises with the number of children; the ESTV's one child has the limit of one) and the flat
insurance amounts of the law, OW the Einelternabzug for one parent and the Sonderabzug halved
after its calculation.

**VD and the ESTV.** In the calculator a child belongs to one taxpayer: with two children one
cohabiting parent has 2.0 parts of the quotient (1.0 + 2 × 0.5) and all child deductions, the
other 1.0 part and none. The law shares the half part per child between parents who live
together with joint custody and without maintenance payments (Instructions générales 2025
p. 51; RIFam art. 11): 1.5 parts for each (1.0 + 2 × 0.25) and half of the deductions. The gap
to the ESTV in Vaud is this rule, together with the rent ceiling without the supplement per
child (above). The methodology page says so in one sentence.

| Case                          | Municipality | Married | Unmarried (sum)    | Difference |
| ----------------------------- | ------------ | ------- | ------------------ | ---------- |
| 90'000 + 60'000, two children | federal tax  | 1'035   | 97 + 224 = 321     | +714       |
|                               | Zürich       | 10'736  | 7'908              | +2'828     |
|                               | Bern         | 17'016  | 15'590             | +1'426     |
|                               | Basel        | 13'845  | 13'153             | +692       |
|                               | Genève       | 10'955  | 3'440 + 2'570      | +4'945     |
|                               | Zug          | 2'003   | 1'576              | +427       |
|                               | Aarau        | 11'122  | 8'019              | +3'103     |
|                               | Fribourg     | 16'182  | 11'795             | +4'387     |
|                               | Sarnen       | 12'553  | 10'495             | +2'058     |
|                               | Lausanne     | 17'273  | 10'911 + 4'245     | +2'117     |
| 95'000 + 5'000, two children  | Bern         | 7'411   | 8'826 + 0          | −1'415     |
|                               | Bellinzona   | 2'332   | 3'000 (federal 0)  | −668       |
| 75'000 + 75'000, two children | federal tax  | 1'050   | 0 + 562            | +488       |
| 100'000 + 0, two children     | federal tax  | 0 ⁴     | 367 + 0, TI: 142   | −367, −142 |
|                               | Bellinzona   | 3'016   | 3'854              | −838       |
| 75'000 + 75'000, no children  | Zürich       | 15'758  | 2 × 7'080 = 14'160 | +1'598     |
|                               | Bern         | 22'351  | 22'306             | +45        |
|                               | Basel        | 18'931  | 18'148             | +783       |
|                               | Genève       | 19'113  | 18'598             | +515       |
|                               | Zug          | 6'321   | 5'864              | +457       |

⁴ CHF 1 after the reduction per child: under CHF 25, not levied (DBG art. 36 al. 3).

The married side and the cases without children are identical to the ESTV calculator. All cases
are pinned in `lib/taxes/test/marriageMap.test.ts`, the rules in
`lib/taxes/test/jointChildren.test.ts`.

**What changed for every `c` taxpayer** (the calculator page `/rechner` is the only other place
that offers `c`; the income map and the capital map reject it):

- GE: a cohabiting person with children of its own keeps the splitting (LIPP art. 41 al. 3;
  as the ESTV calculator). Between two parents of joint children it goes to the main parent.
- GE wealth tax: a cohabiting parent has the allowance of a single person (87'872) plus the
  amount per child (43'936, half for joint children), not the 175'743 of a person who keeps a
  household alone with children (LIPP art. 58, ATA/560/2021). The ESTV calculator gives the
  higher amount; a law-based test pins ours.
- GE personal tax: none for a person without wealth whose yearly income (the gross salaries
  and the rental value, before any deduction) is at most 3'400, or 5'000 with the splitting
  (LCP art. 377 let. c; in force since 1.1.2010). Applies to every relationship, so `s` and `m`
  change too, but only there: gross incomes up to the limit and no wealth (ESTV charges 25).
  An income entered net or taxable has no such basis and is charged as in the ESTV calculator.
- Thresholds apply per taxpayer: each partner is calculated on its own before the amounts are
  added, so a tax that is not levied (the GE personal tax above; the federal tax under CHF 25 of
  DBG art. 36 al. 3) is not levied for that partner.

Not modelled: maintenance payments, other custody arrangements, different confessions, the BS
deduction for the support of a partner without income (StG § 35 al. 1 let. h), another
allocation of the wealth. The pension fund contribution is an estimate (as ESTV: at 150'000 for
one person 5'288): it is the same in both scenarios, so it moves the difference only through the
progression.

2032: voters accepted individual taxation on 8.3.2026, it enters into force on 1.1.2032 and
the cantons adapt their laws until then. The page says so in one line (with an explanation
behind the info button) and projects nothing: the federal tariff of 2032 is not in the engine,
the cantonal ones do not exist yet.

### Scale and words

- **Colours.** A comparison has its own diverging scale (`.cmpscale` in `heirat.css`, read by the
  map from where it is drawn): moss green (b costs more: the bonus) and plum (a costs more: the
  penalty) around the neutral class, in both themes. Not the blue and orange of the income map,
  where a colour means cheaper or dearer than a place. Seven classes with signed ticks and the
  neutral midpoint as before. Every pair of classes stays apart in OKLab (ΔE × 100, Machado
  simulation): light theme at least 14 / 11 / 10 / 11 (normal / protan / deutan / tritan), dark
  theme 17 / 12 / 10 / 11; the income scale has 11 / 10 / 10 / 11. The key of the map names the
  colours («Grün: Heiratsbonus · Violett: Heiratsstrafe»), the legend the sides.
- **Words** (`compareWord`, the same rule in the headline, the summary, the detail, the tooltip,
  the ranking and the legend): outside the neutral band «Heiratsstrafe» / «Heiratsbonus»; inside
  it «etwa gleich (±CHF 20)» with the band of the model (it depends on the amounts) and the
  small amount in words («Verheiratet CHF 13 mehr pro Jahr»); «kein Unterschied» only for exactly
  CHF 0.
- **Federal share**: «Der Bundesanteil ist für diesen Haushalt in jeder Gemeinde gleich. Die
  Kartenfarbe enthält ihn.» (detail; the legend adds the amount).
- **A previous result** stays marked: while a recalculation takes longer than 300 ms, after one
  that failed, and while the inputs are not valid (an emptied amount), until a calculation of the
  inputs succeeds or the inputs are the ones of the result again. One module decides it for all
  three maps (`lib/steuerkarte/request.ts`, `createInputRequest`): a result belongs to the key it
  was requested for; whenever the key changes, also to inputs that are not valid, the work under
  way is aborted and can neither show its result nor report its failure; `stale` is derived from
  the live key. `loading` (a request is under way) drives `aria-busy` and the progress line. Map,
  numbers and headline are dimmed, and the heads of the ranking (card, sheet and dock), of the summary and of the
  detail say what the numbers belong to: «Letzte Berechnung · 60/40» (`usePreviousResult`; the
  marriage map names the inputs that differ from the ones entered, `previousHouseholdText`, the
  other maps say «Letzte Berechnung»). The label takes the place of a line that is there
  anyway (the count, the tax year, the eyebrow), so nothing moves; the sheets of small screens
  are outside `.work` and are dimmed by their own class. An emptied amount is a previous result
  300 ms after the change (the debounced calculation does not start the time again).
- **The alert of a failed calculation** («Die Berechnung ist gerade nicht erreichbar. Karte und
  Zahlen zeigen die letzte Berechnung.») belongs to the inputs that were calculated (`failure` of
  the request): it goes when they change, also back to the ones of the result on screen, and
  when they are calculated again. The mark of a previous result does not depend on it. What
  could not be loaded (the geometry, the list of municipalities) is named beside it, each until
  it is loaded: neither message hides the other (`lib/steuerkarte/alert.ts`).
- **No result and none on its way** (`store.unavailable`: the first calculation failed, e.g. the
  server refused it twice): the page stops waiting. The ranking says «derzeit nicht verfügbar»
  (panel, dock and sheet) instead of «wird berechnet …», its rows, chips and column heads give
  way to one line, the legend below the map is not shown (a scale without a map, with the words
  of a comparison that was never answered) and the placeholders rest (`.work.unavailable`). A
  stored residence has no answer to wait for: the headline is the question of the page and the
  bar on small screens the search field, instead of an empty place for each. The results are
  not `aria-busy` any more: nothing is on its way. All four maps.
- **The list of municipalities** (`lib/steuerkarte/locationList.ts`, all three maps) comes from
  two loads: the first one in parallel with the first calculation, and the one of a result, which
  is shown with the list of its data version (fetched again if the list on screen is another
  one). The list is named as missing when the first load failed and no list is on screen (a late
  failure of the first load after a result was shown with its own list is ignored), and when the
  list of a result could not be loaded or is of another version. The latter is not a failed
  calculation: it is reported for the request of the inputs on screen only, stays when the
  inputs change, and goes when a result is shown with its list. A cached response whose list
  could not be had is dropped, so «Nochmals versuchen» asks the server again.

### Page

- Headline: the answer («Heiratsstrafe in Zürich: CHF 2'828 pro Jahr», with a selected place
  «…, in Zug CHF 427»), the question «Heiratsstrafe oder Heiratsbonus?» without a residence (two
  lines by a line break, in any font); the same reserved height as on the capital map.
- Small screens without a residence: a band below the search field names the household of the
  map («Beispielhaushalt · CHF 150'000 · 60/40 · keine Kinder», «Dein Haushalt» once an input
  was changed) and opens the inputs («Angaben ändern»). Before mounting it is there unless the
  stored inputs have a residence (`data-sk-sum`), so nothing below it moves. The legend has a
  caption there («Steuerdifferenz pro Jahr in CHF», in the canton view «· Median je Kanton»),
  the ranking sheet names the unit («26 Kantone · Median · CHF/Jahr»).
- Summary: the difference at the residence, both totals, the federal share («davon Bund»: the
  same everywhere) and how many municipalities have a penalty, about no difference, a bonus.
- Detail: a table by recipient (Bund «überall gleich», Kanton, Gemeinde, Kirche,
  Personalsteuer, credits) with the columns verheiratet, unverheiratet, Differenz; a canton
  shows the median of its municipalities, the federal share and the range; the municipality
  that can be opened from there is labelled «Nahe am Median» (with an even number of
  municipalities the median lies between two of them).
- The frame (hero, inputs, «Mehr Angaben», no-amount state) is the one of the capital map
  (`kapital.css`, root class `kapital heirat`); `assets/css/heirat.css` holds the slider, the
  detail table and the compare styles of the shared components.

### Usage log

`logMarriageCalculation` writes a row with `type = 'marriage'`
(`migrations/007_marriage_type.sql`): the income of both together rounded to CHF 1'000,
relationship `m`, children, and the number of adjusted inputs. The split, the wealth and the
confession are never stored.

### Code

| File                              | Content                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------- |
| `lib/taxes/compareMap.ts`         | two scenarios in every municipality, batches deduplicated                         |
| `lib/taxes/marriageMap.ts`        | validation, the taxpayers of both scenarios (the baseline), the result            |
| `lib/taxes/jointChildren.ts`      | joint children of unmarried parents: the rule per jurisdiction, with its source   |
| `lib/taxes/marriageMapInput.ts`   | the wire format, defaults and limits (no dependencies: the client imports it)     |
| `server/api/marriage-map.post.ts` | the route (Server-Timing, usage log)                                              |
| `lib/steuerkarte/compare.ts`      | the compare model and its words                                                   |
| `lib/steuerkarte/marriage.ts`     | inputs, address and storage codec, words of the page                              |
| `composables/useMapCore.ts`       | what every map store shares: view, static data, model, selection, requests        |
| `composables/usePageState.ts`     | address and storage of a map page (link wins, tabs, clear signal)                 |
| `composables/useMarriageMap.ts`   | the store of the page                                                             |
| `components/heirat/*.vue`         | inputs with the slider, «Mehr Angaben», summary, detail card, the note about 2032 |

## Jahresvergleich (`/jahresvergleich`)

The fourth map: what the same household pays in taxes in the tax year B and paid in the tax year
A, in every municipality. The map shows B − A in the compare mode (scenario a = year B, b = year
A; green: lower, plum: higher). Default: the latest complete year against the year before (2026
against 2025); year A can be any year back to 2010.

### Years: one rule, no year in the code

`lib/taxes/yearMapYears.ts` (`yearMapYearsOf`, no dependencies, tested with years that do not
exist yet):

- B: a year with map geometry (`taxMapGeometryYears`), complete tax data (`isCompleteTaxYear`)
  **and** exactly the municipalities of its geometry in them (`current`,
  `listsTargetMunicipalities` in `lib/taxes/continuity.ts`: the own-year entry of its continuity
  file has nothing moved and no stale record, **and** the BFS numbers of its tax data are the
  set of municipalities the year before continues in, which `continuity.test.ts` compares with
  the geometry file less the areas without taxes) that has at least one year A. A list that
  misses a merged municipality has no stale record to show for it (the generator only notes
  it), so the sets are compared. The default is the latest one.
- A: a complete year before B that the continuity of B covers
  (`data/parsed/continuity/<B>.json`). The default is the latest one, the year before B.
- 2027 today: the data are incomplete and the ESTV list still has 23 records of municipalities
  that have ended, so 2027 is neither B nor A, and the server rejects it
  (`400 Tax year 2027 is not supported`). When ESTV has published every canton and 2027 is added
  to `taxMapGeometryYears` (docs/tax-years.md, «Refresh procedure»), the page compares 2027 with
  2026 by default and offers 2026 to 2010 as year A. Nothing else changes:
  `yearMap.test.ts` («2027 complete and added to the geometry years: 2027 against 2026, nothing else») runs the rule with a complete 2027.
- The client does not know the years: the response names them (`year`, `from`, `fromYears`).
  Until the first response the page expects the latest geometry year and the years back to
  `YEAR_MAP_FIRST_YEAR` (`expectedYears`, `lib/steuerkarte/years.ts`), so the picker is there
  from the first paint; a year of the address the server does not offer falls back to the default.
- Picker: the year before, every fifth year and the first one (`yearMapPresets`: 2025, 2020,
  2015, 2010), every other year in a native select («Jahr»). Address: `?von=2015`; the default
  year is not written. `?sort=tiefer` starts the ranking with the largest decrease.

### Data flow

`POST /api/year-map` takes the body of `/api/tax-map` with `from` and `to` instead of `year`
(`lib/taxes/yearMap.ts`, `normalizeYearMapInput`: the validation of the income map, `year` and
unknown fields are rejected, `from < to`, both from the lists above). The household is built
once per year (`buildHousehold`): the same gross salary and the same entered amounts in both
years, with the assumptions of each year (pension fund minimum, maximum of pillar 3a, flat
deductions). The comparison is **nominal**: nothing is adjusted for inflation, and the page says
so («gleicher Lohn in beiden Jahren»). A real-terms view would need a wage or price index per
year and a decision which one; it is left out rather than approximated.

- One batch per year (2110 municipalities of B, the municipalities of A in their own state, e.g.
  2596 in 2010). The server keeps the last 48 batches by year and household (`columnsOfYear`,
  about 100 KB each): another year A costs one batch, a year seen before none. `batches` in the
  response and `Server-Timing: calc;desc="batch N"` say how many were calculated.
- Year A on the municipalities of B (`createYearMapping`, cached per pair of years): a
  municipality of B that continues several municipalities of A gets the average of the taxes
  **calculated** in each of them, weighted by their residents (`yearShares`,
  `MunicipalityContinuity.weights`; equal shares where no population is known). Nothing is
  interpolated between multipliers. The response flags per column: `merged` (how many
  predecessors), `partial` (received a part of another municipality: not in the average),
  `stale` (the ESTV list of year A still had a municipality the BFS had ended).
- A municipality without predecessor or without taxes is an error, not a gap: every from-year
  covers all 2110 municipalities (test).
- A residence of an earlier year (`bfs` of a municipality that has merged since: stored on a
  map that shows an earlier year, or an old link) is resolved to the municipality of B that
  continues it (`resolveYearMunicipality`, `getFormerMunicipalities`); the response names that
  one in `home`. A number year B does not know is no residence (`home: null`), not an error: the
  taxes do not depend on it. **The answer decides, not a list** (`residenceAfter`,
  `lib/steuerkarte/years.ts`): the page keeps the residence it sent until the answer says what
  became of it, whichever arrives first, the first list of municipalities or the answer. (The
  first list can be of another year than the map, and a list that cleared the number started a
  second request without residence and dropped the answer for the first.) The page shows the
  municipality of the answer and keeps the stored number for the other maps (`HomeAlias`): when
  B moves to 2027 while the other maps still show 2026, Reconvilier (703) stays the stored
  residence and the year comparison shows its successor. Tests: both orders
  (`lib/steuerkarte/test/residence.test.ts`).
- The other three maps reject a number that is not a municipality of their year (`400`). Their
  list of municipalities carries the earlier numbers with the municipality that continues each
  (`continues`, 584 pairs for 2026, +7 KB / +2 KB gzip): a stored Moutier BE (700) becomes
  Moutier JU (6831) when the list is there, in either order of list and rejection
  (`residenceIn`, `pinnedIn` in `lib/steuerkarte/model.ts`; before, the list cleared the
  residence). A number no year knows is dropped as before. One rule for the three stores
  (`createResidence`, `lib/steuerkarte/residence.ts`):
  - It is applied wherever a residence reaches the page, not only when the list changes: a
    residence taken over from another tab (the year comparison keeps the stored number of an
    earlier year) or from the storage is resolved in the list on screen before the server is
    asked, and the municipality that continues it is stored (`persistOwn`: taking over is
    otherwise not an edit and writes nothing). The year comparison then takes that number as
    the stored one and ends its alias (`aliasAfterStored`), so the earlier number is not
    written back.
  - A list can only speak for the numbers it knows about. A list without `continues` (kept by
    the browser from before the field: `max-age` 1 h, `stale-while-revalidate` 1 day) cannot
    tell a number of an earlier year from an unknown one (`residenceIn` → `undefined`): the
    residence stays, nothing is stored in its place, and the list is fetched again past the
    cache, once (`locationList.refresh`). Only a list that names the earlier numbers drops a
    number. If that list cannot be fetched the residence stays stored and the calculation
    reports its failure.
  - Replacing a number is not an edit of the user. Until it is stored (the write is debounced)
    the page counts as holding the number it replaced (`residence.shared`), so a residence
    another tab stores meanwhile is the newer choice and is taken over; the replacement is
    written only while the storage still holds that very number (`residence.migrated`), in the
    stored inputs it was read from (other inputs with the same number are taken anew first).
    Before, 700 followed by Bern 75 ms later ended as 6831 over Bern.
  - «Nochmals versuchen» asks again for a list that could not say what the residence is, also
    after a failed attempt or a list as old, settles the residence and only then calculates
    (`residence.retry`): the server is not asked again for a number it rejects.
  - The first list is asked for with the build of the page in its address
    (`locationsUrl(year, buildId)`: `?v=`), so the browser never answers it with a list of an
    earlier build.
- Admission (`lib/taxes/admission.ts`, `server/utils/mapAdmission.ts`): the calculations of all
  four maps and the large batches of `/api/taxes` (100 work units and more) share two slots,
  sixteen more wait for at most two seconds, the rest gets `503` with `Retry-After: 1` at once.
  A request of the year comparison passes once, with all the batches it has to calculate (none:
  not admitted); a refused request has calculated nothing. A batch blocks the thread, so
  - every job lets the event loop turn once before it starts (`turn`): otherwise one batch ends
    before the next request is heard and a burst waits behind the event loop instead of in the
    queue;
  - the limit of the wait is checked again when a slot is handed over (a monotonic deadline):
    the timer of a waiting job is late while the thread is busy, and a job whose time is up is
    refused there instead of starting late;
  - every job carries the signal of its request (`server/utils/clientGone.ts`: the response
    closed before it went out, so the client or Traefik for it is gone). A waiting job leaves
    the queue when it aborts, a job that just got its slot is not started; a running
    calculation is not interrupted. The lost connection is noticed about two jobs later (the
    event loop has to turn twice), in the build behind Traefik too. The maps profit as well: a
    request the page has replaced by a newer one is not calculated any more.

  The client asks once more after the named time plus up to 0.5 s at random (`fetchWhenBusy`:
  the pages refused together do not come back together), then shows the usual failure.

  Measured on a fresh server, distinct requests sent at once (nothing kept yet): 20 over the four
  maps, 18 served within 1.7 s and 2 refused after 0.19 s; 100 of the year comparison, 56 served
  (the thread is busy while they arrive, so they do not all meet the queue at once; the last
  answer after 3.6 s on the client, at most 2 s of it in the queue) and 44 refused after 0.3 s; 60
  batches of 2'000 inputs to `/api/taxes` (400 KB each), 19 served within 1.6 s and 41 refused
  after 0.7 s (the time to read the bodies). The health check answered in 2 to 4 ms right after
  each burst.

- The client keeps the last 24 responses by request body (`createResponseCache`), so going back
  and forth between years paints at once. A response whose location list failed to load is
  dropped only if it is still the cached one (`drop(body, data)`; the same fix for `/heirat`).

`POST /api/year-map/detail` (one municipality, 1 + 7 calculations per predecessor, 2 to 3 ms): the
taxes of both years by recipient (the values of the map), the municipalities of year A with their
shares, the first tax year with one record of a merged municipality (`since`), and **why** the
taxes changed (`YearMapDetailResult.drivers`, largest first, they add up to the change exactly
(`roundToTotal`)).

Three groups change between the years, and each is switched on its own through the real
assessment (`AssessmentSwap` in `lib/taxes/income/index.ts`; nothing is divided by a multiplier
or fed back as a synthetic taxable income, so caps, minimum taxes and rebates apply as the law
of the year has them):

| Driver       | What changes                                                                      | How it is switched                                              |
| ------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `deductions` | the taxable amounts (deductions, social security, pension fund)                   | `bases`: the amounts of the other year, with net wealth, yields |
| `tariff`     | tariffs and every rule on the tax amount (indexation, reductions per child, caps) | the year and municipality of the input                          |
| `rate`       | multipliers (Steuerfuss) of canton, municipality, church                          | `factors`: the multipliers of the other year                    |
| `personal`   | personal tax                                                                      | its difference                                                  |
| `credit`     | cantonal tax credits per child (SH, TG)                                           | its difference                                                  |

What a group changes depends on which of the others have changed before it (ZH, CHF 1 Mio,
2010 to 2026: the multiplier alone is worth CHF 60 more or less depending on the order). The
amount of a group is its average over every order (the Shapley value, eight assessments for
three groups, `driversOf`): no order is preferred and the amounts add up. `tariff.bund` is the
federal part of the tariff group (tariff, indexation and the reduction per child, which was 0 in
2010), `tariff.local` the cantonal one. The page says «über alle Reihenfolgen gemittelt» behind
the info button.

A merged municipality: the drivers are the weighted average of the drivers of its predecessors;
the multipliers are shown as a range («104–131 % → 102 %»). A municipality that changed its
canton (Moutier 2026) has no common multiplier: all of it is the tariff, named «Kantonswechsel
BE → JU». `changes` lists the deductions that differ between the years (label, both amounts).

### Words (`lib/steuerkarte/years.ts`)

`yearVersus` (the words of the compare mode: «höher», «tiefer» as adjectives after the amount,
`MapVersus.adjective`), `percentChange`, `rateText`, `driverLines` (label, amount, a few words
each: «Kanton 98 % → 95 %», «Bund −3 · Kanton, Gemeinde −80», «Versicherungsprämien 2'600 →
2'900»), `mainDriverText` (the line in the summary: «Vor allem Steuerfuss: Kanton 98 % → 95 %»,
«Vor allem der Tarif»), `originNotes` («Ab Steuerjahr 2019 fusioniert aus Wädenswil, Schönenberg
(ZH) und Hütten. 2018: Mittel der 3 Gemeinden, nach Einwohnern gewichtet.», a change of canton, a
received territory, a stale record). The year of a merger is the first tax year with one record,
named as a tax year: Bellinzona merged in April 2017 and is one municipality from tax year 2018.

### Page

- The inputs are the ones of the income map: `createTaxMap(variant)` (`TaxMapVariant` in
  `composables/useTaxMap.ts`) runs the income store with another endpoint, request body, model
  (centred on 0) and its own address parameters. Same storage key: what is entered on `/` is
  there on `/jahresvergleich` and back. `KarteLocationSearch`, `KarteInputs`, `KarteProfile`
  («Mehr Angaben», `KarteProfilePanel`) are reused unchanged.
- Headline: the answer («Steuern in Zürich: CHF 226 tiefer als 2025», with a selected place «…,
  in Wädenswil CHF 1'020 tiefer»), without a residence the question «Zahlst du mehr Steuern als
  2025?». Below it the picker («Vergleich mit») and what is compared in one line («Deine Steuern
  2026 bei gleichem Bruttolohn wie im Vergleichsjahr»); on small screens both are a bar above
  the map (the picker in one line at 390 px).
- Summary: the change at the residence, both totals, the main reason in one line with «Warum?»
  (jumps to the section below the map), the change in percent and how many municipalities are
  higher, about the same, lower.
- Detail: a table by recipient (Bund «überall gleich», Kanton, Gemeinde, Kirche, Personalsteuer)
  with the columns year A, year B, Differenz; then where the municipality comes from (merger,
  canton, territory, records) and «Warum» with the drivers. A canton shows the median of its
  municipalities, the range and the multiplier of the canton.
- «Was sich geändert hat in …» below the map: the same for the residence with more room, next
  to «Mehr Angaben».
- Ranking: largest increase first, «tiefer zuerst» turns it; Kantone/Gemeinden, search, home pin
  as on the other maps. The ranking sheet of small screens names the years in the place of its
  count («2026 gegenüber 2013 · Median in CHF/Jahr», `MapVersus.pair`).
- Masthead: five tabs since `/eigenmietwert`. Small screens show short names (Einkommen, Kapital, Heirat, Jahre, Eigenheim; the
  full name is the accessible name) so that the strip fits at 390 px; between 760 and 1280 px
  the links to Methodik and Datenschutz (also in the footer), the tab icons and the link to the
  calculator give way in this order.
- Frame and styles: the hero of the capital map (`kapital.css`), the compare styles
  (`heirat.css`, root class `cmpscale`), `assets/css/jahre.css` for the picker, the reasons and
  the section below the map.

### A wrong record of the source, corrected

Hundwil AR 2013: the ESTV export has `IncomeRateCity` 43 (2012: 430, 2014: 470; the wealth
multiplier of the same record is 430). The Rechenschaftsbericht 2013 of the canton (p. 75) states
4.30 units. `taxFactorCorrections` (`lib/taxes/factor/provider.ts`) applies 430 % when the factors
are loaded, for every map and the calculator, and only while the export has 43; the export file
is unchanged. The ESTV calculator returns a tenth of the municipal income tax: known deviation
`AR-HUNDWIL-2013` (docs/estv-differences.md, 16d). 2026 against 2013 for a salary of CHF 100'000:
CHF 52 lower, not CHF 6'764 higher. A scan of every multiplier series 2010 to 2026 for a jump
by a factor of three or more against the years around it finds no other case, so the page has no
marker for doubtful records.

### Usage log

`logYearCalculation` writes a row with `type = 'years'` (`migrations/008_year_comparison.sql`):
the household like a row of the income map, the later year in `year`, the earlier one in the new
column `year_from` (set exactly for this type).

### Code

| File                                 | Content                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `lib/taxes/yearMapYears.ts`          | which years can be compared, the defaults, the shortcuts of the picker   |
| `lib/taxes/yearMap.ts`               | validation, mapping of year A onto B, batches and their cache, the why   |
| `server/api/year-map.post.ts`        | the route (Server-Timing, usage log)                                     |
| `server/api/year-map/detail.post.ts` | one municipality: recipients, origin, drivers                            |
| `lib/steuerkarte/years.ts`           | address codec and words of the page                                      |
| `lib/steuerkarte/request.ts`         | `createResponseCache` (client cache of a map page)                       |
| `composables/useYearMap.ts`          | the store: the income store as a variant, the years, the detail requests |
| `components/jahre/*.vue`             | picker, summary, detail card, table, «Warum», the section below the map  |
| `pages/jahresvergleich.vue`          | the page                                                                 |

Tests: `lib/taxes/test/yearMap.test.ts` (years incl. a complete 2027, mapping, weighting,
validation, batch cache, drivers add up, ESTV spot checks of ten municipality-years queried
from the ESTV calculator, Ticino left out because of TI-LT-35 and TI-LT-290),
`lib/steuerkarte/test/years.test.ts` (address, picker, words).

## Eigenmietwert (`/eigenmietwert`)

What the abolition of the imputed rental value means for a homeowner, per municipality: the same
household with its own home under today's rules and under the rules of the tax year 2029
(Bundesgesetz über den Systemwechsel bei der Wohneigentumsbesteuerung, 20.12.2024, BBl 2025 23;
vote of 28.9.2025; in force on 1.1.2029, Federal Council 1.4.2026). The map is the compare mode
(see above): scenario a is the household after the reform, b today; a − b below zero (green) is
a winner, above zero (plum) a loser. Rules, sources and what is uncertain:
[wohneigentum.md](wohneigentum.md#the-reform-of-2029), `lib/taxes/homeReform.ts`.

### What is compared

- **One tax year on both sides**: the latest complete one (`year` of the income map). Tariffs,
  deductions and multipliers of 2029 are not known; the page says so in the line next to the
  results, in «Unsere Annahmen» and in «Warum?». Only the rules of the home differ.
- **After the reform** (`reformHome`): imputed rental value 0, no maintenance (actual or flat),
  of the debt interest of the home only the first-time buyer amount, tax value and mortgage as
  entered. The engine then runs as for any household: the reform is a transformation of the
  input `more.home`, no second engine. Consequences in cantonal law follow mechanically from
  the new income (deductions and caps that depend on it; in Bern the art. 66 brake of the wealth
  tax, whose base is the wealth yield: with the home as the only wealth the wealth tax falls).
  How the cantons adapt their laws is open; this is named on the page.
- **First-time buyer** («Ersterwerb», optional): the year in which the home could first be lived
  in («Bezug», 2019 to 2028; draft Liegenschaftskostenverordnung art. 10 al. 2: the duration
  starts in the tax year after it, not after the year of the contract). The map shows the
  deduction of 2029 (occupied 2028: at most 10'000 married / 5'000 others; the maximum is a tenth
  lower per year back to 2019; deducted is the interest paid up to it); «Warum?» lists every
  remaining year. Next to the control the page names what it assumes: the once-in-a-lifetime
  condition is met, for married couples by both spouses (otherwise not the married maximum).
  Cases the inputs can not determine are named as not covered (a replacement home that continues
  the schedule of the first one, a couple with one first-time buyer). The address keeps the
  parameter `erst` of the first version (then the year of purchase), so old links still work.
- **The home**: the inputs of «Mehr Angaben → Eigenheim» of the income map (shared state), with
  the two amounts that decide the result also in the hero (`ReformHome`: Eigenmietwert,
  Schuldzinsen). While no home is entered the page calculates with an example
  (`exampleHome`: imputed rental value 24'000, interest 9'000, tax value 800'000, mortgage
  600'000, flat maintenance), named «Beispiel»; the example is sent with the request
  (`TaxMapVariant.more`) and never written to the shared state. A rent (tenant) is left out of
  the request: it does not go with an own home.
- **A home that is not complete**: amounts entered without the imputed rental value are no home
  (`fitHome`), so the example is calculated as a whole, never mixed with them. The hero marks
  the entered amounts as waiting and says which example amounts are calculated
  (`pendingHome`, `pendingHomeText`); nothing of the example is stored.
- **Wealth tax**: tax value and mortgage count as today. In Bern the limit of art. 66 (25 % of
  the wealth yield, at least 2.4 ‰ of the wealth) moves with the yield; the first-time buyer
  deduction is no cost of the yield (proposal of the Regierungsrat, `markFirstBuyerInterest`, internal).
  The engine knows the yield only if the home is the only wealth; otherwise the limit is not
  calculated on either side and the detail says so (`wealthBrake: 'unknown'`, «nicht berechnet,
  Ertrag unbekannt») instead of calling the wealth tax unchanged.
- **Not modelled**, named on the page: let property (its share of the debt interest stays
  deductible) and second homes with the cantonal property tax the cantons may introduce on them
  (BV art. 127 al. 2bis), the optional cantonal deductions (energy saving and environmental
  protection until 2050 at the latest, monument preservation, demolition costs) and the costs
  of monument preservation that stay deductible for the federal tax (DBG art. 32 al. 2). Ordinary
  maintenance is 0.

### Server

`POST /api/reform-map` takes the body of `/api/tax-map` with a required `more.home` and an
optional `firstBuyer` (integer 2019 to 2028, else 400). `calculateReformMap` builds both
households and calls `calculateCompareMap` (two batches; today's batch is the one of the income
map). The answer is a compare result with `reformYear`, `firstBuyer`, `interest` (entered, limit,
deducted) and the household as the usage log needs it. A residence of an earlier state of the
municipalities is resolved as on the year comparison (`resolveYearMunicipality`, the answer
names the municipality it calculated for). `POST /api/reform-map/detail` (one municipality, two
calculations): the taxes of both sides by recipient, the rows that change (imputed rental value,
maintenance with the flat/actual flag per level, debt interest, other deductions that follow
the income), the taxable income of canton and federal tax, the taxable wealth and the wealth
tax, and `wealthBrake` where the canton limits the wealth tax by the yield. The map route passes
the admission of the maps (`admitMapWork`, 503 with Retry-After when busy); the detail route
does not (two calculations). Both have the body limit of the map routes, 600 tokens per 5 minutes
with rate limit headers and Retry-After on a refusal by the scoped plugin. Usage log: type `reform` (migration
`009_reform_type.sql`), the household like a row of the income map; the amounts of the home and
the year of the purchase are never stored.

### Page

- The store is the income store as a variant (`kind: 'reform'`, like the year comparison), with
  `erst=<year>` and `sort=tiefer` as the parameters of the page; the household is the shared one
  of the maps.
- Headline: the answer («Ohne Eigenmietwert in Zürich: CHF 2’629 weniger Steuern.»), the
  first-time buyer control below it (above the map on small screens), summary with the counts of
  winners and losers, ranking, detail card (`ReformDetail`: recipients today / from 2029 and
  «Was sich ändert»).
- Below the map (`ReformCalc`): the residence under both sets of rules, the rows that change,
  and «Warum?» (`ReformWhy`): the rules side by side, the first-time buyer deduction per year,
  what the map assumes, what is not known yet, the official sources (`REFORM_SOURCES`).
- Methodology: `/datenschutz#eigenmietwert`.

### Code

| File                                   | Content                                                               |
| -------------------------------------- | --------------------------------------------------------------------- |
| `lib/taxes/homeReform.ts`              | the rules: first-time buyer limit and schedule, `reformHome`, example |
| `lib/taxes/reformMap.ts`               | validation, both households, the map, the detail of a municipality    |
| `server/api/reform-map.post.ts`        | the route (Server-Timing, usage log)                                  |
| `server/api/reform-map/detail.post.ts` | one municipality: recipients, the rows that change                    |
| `lib/steuerkarte/reform.ts`            | address codec, words, rows, sources of the page                       |
| `composables/useReformMap.ts`          | the store: the income store as a variant, first buyer, detail         |
| `components/reform/*.vue`              | first buyer, home, summary, detail card, rows, «Warum?», the section  |
| `pages/eigenmietwert.vue`              | the page                                                              |

Tests: `lib/taxes/test/homeReform.test.ts` (limit per civil status and year, schedule, the
transformed home), `lib/taxes/test/reformMap.test.ts` (validation, today equals the income map,
the rows per jurisdiction in all 26 cantons and for the federal tax, no mortgage, interest above
the imputed rental value, the decline of the first-time buyer deduction 2019 to 2028, zero
imputed rental value, negative other wealth, Bern art. 66, Vaud, a residence of an earlier
state), `lib/steuerkarte/test/reform.test.ts` (address, words, rows).

## Static data (rebuild per year)

```bash
scripts/geo/build-geometry.sh 2026      # public/geo/ch-2026.topo.json (swiss-maps 4.7.0 + mapshaper 0.8.17)
node scripts/geo/build-labels.mjs 2026  # population + label point per municipality (BFS PxWeb; build-geometry runs it)
node scripts/geo/build-plz.mjs 2026     # public/geo/plz-2026.json (swisstopo, Amtliches Ortschaftenverzeichnis)
node scripts/geo/build-continuity.mjs 2026,2027  # data/parsed/continuity/<G>.json (BFS mutations, docs/tax-years.md)
scripts/geo/build-geometry.sh 2027      # not in swiss-maps yet: 2026 boundaries, merged by the continuity of 2027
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
- `/api/marriage-map` (two scenarios, three batches): median 55 to 67 ms on the server, 17 to
  22 KB gzip; layout shift of a reload of `/heirat` with a stored residence: 0.000 (phone) and
  below 0.001 (1440 px)
- `/api/year-map` (two tax years): 111 to 154 ms on the server for two batches (194 ms for the
  very first request including the load of both years), 80 to 85 ms for one (another year A),
  below 1 ms when both are kept; 85 to 90 KB JSON, 17 to 18 KB gzip. `/api/year-map/detail`:
  2 to 3 ms, 1 KB
- `/api/reform-map` (today and after the reform): 84 to 104 ms on the server for two batches
  (174 ms for the very first request), 89 KB JSON; `/api/reform-map/detail`: below 1 ms, 0.7 KB.
  Within the admission budget of a map request (two batches, like `/api/year-map`)
- run: `yarn build && node .output/server/index.mjs` from the project root (data: `./data/parsed/`)
