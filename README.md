# 🇨🇭 Swiss Tax Calculator

The goal of this repository is to implement all the logic used to calculate the swiss taxes and serve it in a super fast service to do any kind of calculations in any kind of environment.

<br>

The public page `/` is the **Steuerkarte Schweiz** (tax map of all municipalities, see [docs/steuerkarte.md](docs/steuerkarte.md)); the calculator is at `/rechner`. Further maps: `/kapitalbezug`, `/heirat`, `/jahresvergleich` and `/eigenmietwert` (what the abolition of the imputed rental value from the tax year 2029 means for a homeowner, per municipality).

## ⚖️ Legal basis and differences to the ESTV calculator

The calculations are verified against the official ESTV tax calculator (more than 5'000 reference cases) and every rule is based on the cantonal tax law:

- **[Differences to the ESTV calculator](docs/estv-differences.md)**: all cases where this calculator differs from the ESTV calculator: where the law is applied (each with a link to the legal text, the implementation and its E2E test), and the measured differences not aligned yet (deductions of gross incomes, pension capital).
- **[Legal references](docs/legal-references.md)**: register of all legal bases (articles, quotes, links to the official law collections) with the IDs referenced in the code, e.g. `[TI-LT-290]`.
- **[Research notes](docs/tax-rules/)**: detailed research per canton with validations.

<br>

## 👋 Get started

- Clone the repository
- yarn install (installs all the dependencies)
- yarn dev (runs the dev server)

<br>

## Optional Postgres and admin access

Set server-side environment variables as shown in [.env.example](.env.example).

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for the DML-only runtime login `swisstax_app`. The deployment accepts `postgres://USER:PASSWORD@HOST:5432/DATABASE?sslmode=no-verify`. Supply credentials through the deployment environment. |
| `MIGRATIONS_DATABASE_URL` | Optional owner connection string (`swisstax_owner`). When set, the server applies pending migrations at boot with it. When unset, it never runs DDL: it only checks `schema_migrations` and refuses its database features (503, logged as `Database schema is behind`) until the migrations are applied, e.g. with `node .output/migrate.cjs` (`yarn build:migrate`). In production only the pod's initContainer has it ([docs/deploy.md](docs/deploy.md)). For local development set it too, to the owner URL. |
| `ADMIN_TOKEN` | Random shared secret for page review and usage statistics. Rotating it invalidates existing sessions and agent credentials. |

Nitro applies the SQL files in `migrations/` using a short-lived owner connection and a session advisory lock. Both connections must use the same database and schema. Provision schema usage and table permissions for the runtime login through the owner’s grants or default privileges. Without `MIGRATIONS_DATABASE_URL` nothing is migrated by the web server. The runtime needs SELECT and INSERT on `calculation_log`, and SELECT, INSERT, UPDATE and DELETE on `design_comment`. With a single connection string, give it in both variables; that login then needs migration privileges.

Each successful tax-map or capital-map calculation can contribute one usage record. It contains the map (`type`: income or capital), the tax year, municipality (BFS), income rounded to the nearest CHF 1,000 (capital map: the capital withdrawn, rounded the same way, and the number of yearly withdrawals), relationship, number of children, mobile/desktop class, elapsed milliseconds and timestamp truncated to the hour (UTC). Existing rows are coarsened during migration. The log contains no IP, full user agent, or cookie. Logging drops writes during database outages or when two inserts are already in flight. The tax calculator runs without a database.

Sign in at `/admin` over HTTPS. In development, the token can be omitted only for requests to a loopback host from an actual loopback socket peer without forwarding headers. Nuxt’s dev proxy normally requires a token. See [reviewing live pages](docs/comments.md) for agent replies, logout and stats.

Set `COMMENTS_TEST_DATABASE_URL` to a disposable local PostgreSQL database and run `CI=1 yarn test --run` to include database and built-server integration tests. The test login needs schema- and role-creation privileges. The suite builds Nitro, starts a loopback server, and removes its temporary schemas and role afterwards.

## 👉 Functionality

- **Nuxt 3** application with server api and static demo page (https://github.com/nuxt/nuxt)
- **./pages/index.vue** shows an example page for calculating taxes
  - Live preview https://swisstaxcalculator.vercel.app/
  - Inspired by https://swisstaxcalculator.estv.admin.ch/#/calculator
- **./server/api/** API routes for tax calculation and locations
- **./lib/taxes/** covers all the tax logic
- **./data/** includes all the raw and parsed data

<br>

## Supported tax types

- Income & wealth (fortune)
- (Pension) capital withdrawal

<br>

## Supported income types

- Taxable income
- Net income
- Gross income

The speciality about the gross- and net-income types is the deductions that are made automatically based on the tax input and the possible deductions.

<br>

## ℹ️ Data source

### Tarifs, Factors and Deductions

https://swisstaxcalculator.estv.admin.ch/#/taxdata

### (Pension) capital withdrawal definitions

Some information is from https://finpension.ch/de/vergleich-kapitalbezugssteuer/ and the updated values are from the individual canton tax laws directly.

<br>

## 🔥 Static deployment support

To run the service, there is no database required. All the data is either in the code files or imported from the raw data during dev / build time using the following command.

```
yarn importdata <year>[,<year>,...] [--download]

Raw data: ./data/raw/...
Parsed data: ./data/parsed/...
```

### Automatic download & import

Use the `--download` flag to fetch raw data directly from the ESTV API and import it in one step:

```
yarn importdata 2026 --download
yarn importdata 2024,2025,2026 --download
```

Before downloading, the script checks which tax years ESTV has officially released (`API_getTaxYearRange`). If you download a year that is not released yet, it prints a warning: ESTV already serves partial data for upcoming years (e.g. missing deductions), so such a year should not be added to `taxInputData.years` until it is released.

### Manual import

To import from existing raw files (without downloading), just run:

```
yarn importdata 2026
```

To import more tax years manually, copy the raw files into `./data/raw/<year>/` and run the `importdata` script. The raw data can be retrieved by looking into the requests done by the browser (just save the results):

1. tarifs.json: https://swisstaxcalculator.estv.admin.ch/#/taxdata/tax-scales (API_exportManyTaxScales)
2. deductions.json: https://swisstaxcalculator.estv.admin.ch/#/taxdata/deductions (API_exportManyDeductions)
3. factors.json: https://swisstaxcalculator.estv.admin.ch/#/taxdata/tax-rates (API_exportManySimpleRates)

### Personal taxes (Personal-/Kopfsteuer)

ESTV does not export the personal taxes. The canton rules are documented in the ESTV brochure [Personalsteuer – Kopfsteuer](https://www.estv2.admin.ch/stp/sm/personalsteuer-de-fr.pdf), but SO, TI, VD and VS let each municipality (or church parish) set the amount. The values are therefore probed with the official calculator per location and stored in `./data/raw/<year>/personalTaxes.json`:

```
yarn importdata 2026 --download-personal-taxes
```

Only cantons with a personal tax are probed (one location for cantons with a flat amount, every location in SO, TI, VD and VS), sequentially with a pause between requests. Years without probed data use the nearest available year.

### Canton specific rules

Rules which are not part of the ESTV export live in `./lib/taxes/cantonRules.ts`, each with its legal basis: splitting methods, VS indexation of the rate determining income (per municipality: `./lib/taxes/cantonData/vsCommunalIndexation.ts`, from vs.ch), VS family rebate and minimum tax, VD quotient familial with child cap, LU/VD maximum burden, GE income reduction and supplementary fortune tax, child reductions of the tax amount (BL, NE, VS), church tax bases (BL, JU, UR, VS) and the rounding of the taxable amounts. Every rule references its legal basis in the register [docs/legal-references.md](docs/legal-references.md). Where the law is unambiguous it is applied, even if the official ESTV calculator deviates; rules without a legal source found are taken from the ESTV calculator. All deviations are listed in the register.

<br>

## ✅ E2E tests against the ESTV calculator

`./data/fixtures/<year>.json` (and `<year>-targeted.json` with non-round amounts for all cantons, other tax years and special cases) contains reference results of the official ESTV calculator (`API_calculateSimpleTaxes`) for two municipalities per canton and 96 scenarios each (single, married, cohabitation, registered partnership; with and without children; different incomes, fortunes and confessions). `lib/taxes/test/estvFixtures.test.ts` compares every tax component per canton, so the tests run offline:

```
yarn test
```

Cases where the law is applied and the ESTV calculator deviates from it are listed with their legal reference in `lib/taxes/test/estvKnownDeviations.ts`; the exact difference of every case is pinned in `lib/taxes/test/estvDeltas/` (default 0), so any change of a result fails. After an intended change: `ESTV_DELTAS_UPDATE=1 npx vitest run lib/taxes/test/estv`. To refresh the fixtures (e.g. for a new tax year) run:

```
yarn fixtures 2027              # full set (<year>.json)
yarn fixtures 2027 --coverage   # coverage set (<year>-coverage.json)
yarn fixtures 2027 --missing    # only query cases missing in the existing file (resumes a checkpoint)
yarn fixtures 2027 --detailed   # gross incomes (detailed/<year>.json, API_calculateDetailedTaxes)
yarn fixtures 2027 --capital    # pension capital (capital/<year>.json, API_calculateManyCapitalTaxes)
```

The ESTV API blocks clients that send too many requests, so the generator sends one request at a time with a pause (~5000 requests, about 25 minutes per year). Progress is saved to `<file>.partial`, the fixture file is only replaced when all cases are complete. The tests check that every generated set contains all cases of the set.

<br>

## ⚡ Batch processing and benchmark

```ts
import { calculateTaxes, calculateTaxesBatch, calculateTaxesSync, preloadTaxData } from '~/lib/taxes';

await calculateTaxes(input); // single calculation, loads the data if required
await calculateTaxesBatch(inputs); // loads the data of all years / cantons once, then synchronous
await preloadTaxData(input); // explicit loading, afterwards:
calculateTaxesSync(input); // synchronous calculation
```

About 100'000 calculations per second on one core (see [docs/architecture.md](docs/architecture.md)).

```
yarn bench            # benchmark, results in benchmark/results/latest.json
yarn bench:check      # compare with benchmark/baseline.json (fails on > 20 % regression)
yarn bench:baseline   # store the latest result as new baseline
```

`benchmark/golden.test.ts` guards refactorings: the public results of 3'000 representative calculations (taxes, taxable amounts, deductions, gross / net details, progression of every 50th input) must not change, and the batch API must return the same results in the same order. `GOLDEN_UPDATE=1` regenerates the golden file for intended changes.

<br>

## 🚀 Blazing fast execution

The data is parsed into small chunks, mostly per canton to guarantee a fast loading time and minimal memory consumption. Once loaded, the data is held in memory until the service is stopped.

In an **always on environment**, the data will be in memory until redeployed. This ensures maximum execution speed.

For **cloud functions**, the data has to be reloaded once the function was removed and reloaded into memory.

<br>

## 📡 HTTP API

The Nuxt server exposes three JSON endpoints. Base URL is the deployment root (e.g. `https://swisstaxcalculator.vercel.app`).

### `POST /api/taxes` — calculate taxes

The body is a single `TaxInput` (response: `TaxResult`) or an array of inputs (response: array of results, processed as a batch). A batch is limited to 2'000 inputs; an input with `includeProgression` counts 20 times (status 413 above). A batch of 100 such units or more shares the admission of the map calculations: when the server is busy it answers with status 503 and `Retry-After` (seconds), try again after that time (the header is exposed to scripts of other origins: `Access-Control-Expose-Headers: Retry-After`). The body is limited to 2 MB (status 413 from 2'000'000 bytes): about 2'000 typical inputs of up to 1 KB each; very large inputs (every optional field, many children: up to 2.6 KB) need smaller batches. Two separate limits apply while a body is read. A deadline for every body, whatever its size: it has to arrive completely within 10 seconds (status 408 with `Retry-After`). And a budget of two places: a body takes one from its first byte until its response is sent, unless its `Content-Length` says that it has at most 16 KiB (16'384 bytes); when both are taken the request is refused with status 503 and `Retry-After`. A single input therefore takes no place when it is sent with a `Content-Length` of at most 16 KiB (any ordinary input is far below). A body without `Content-Length` (chunked transfer) takes one whatever its size, also a single input: its size is not known before it is read. The rate limit of this route (a count of 150 per 5 minutes per address, see [`docs/deploy.md`](docs/deploy.md)) answers with status 429 and `Retry-After` (the seconds until its interval ends). Invalid inputs return status 400 with the message (batch: `Input <index>: ...`). Taxable incomes can not be combined with gross / net incomes in one household.

Request body (`TaxInput`):

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `calculationType` | `'incomeAndWealth' \| 'capital'` | yes | `incomeAndWealth` = yearly income + fortune tax. `capital` = one-off pension-capital withdrawal tax. |
| `year` | `number` | yes | Tax year (e.g. `2025`). Must match a directory under `data/parsed/`. |
| `cantonId` | `number` | yes | ESTV canton ID. Resolve from `/api/locations`. |
| `locationId` | `number` | yes | BFS ID of the municipality (`BfsID` from `/api/locations`). |
| `relationship` | `'s' \| 'm' \| 'rp' \| 'c'` | yes | Single, married, registered partnership, cohabitation. `m`/`rp` require `persons.length === 2`; `s`/`c` require `1`. |
| `children` | `number` | yes | Number of dependent children (affects deductions and the tarif group). |
| `childrenUnder18` | `number` | no | Number of the children under 18 (default: all children), e.g. for the TG child tax credit. |
| `childrenConfessions` | `TaxConfession[]` | no | Confession of each child, `calculationType: 'capital'` only (otherwise HTTP 400). Used in BL, where the church tax of a family of more than one confession is shared with the children (a couple and its children one third each, a single parent and the children half each). Default: the children follow their parents, which is half per spouse. |
| `fortune` | `number` | yes | Net fortune in CHF. For `calculationType: 'capital'` this field carries the total capital amount of the household (the sum of `persons[].capital` if given). |
| `persons` | `TaxInputPerson[]` | yes | 1 or 2 persons (see below). |
| `deductions` | `TaxDeductionGeneralInput` | no | Shared household deductions (see below). |
| `includeProgression` | `boolean` | no | When `true`, the response includes a per-bracket breakdown for charting the effective marginal-rate progression (see *Progression* below). |

`TaxInputPerson`:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `age` | `number` | yes | Age in completed years at the end of the tax year (AHV reference age, pillar 3a window; whole number). |
| `confession` | `'christ' \| 'roman' \| 'protestant' \| 'other'` | yes | Church tax is levied only for the first three; `other` means no church tax. |
| `incomeType` | `'gross' \| 'net' \| 'taxable'` | yes | Which level of income `income` represents. `gross` triggers automatic AHV/IV/EO/ALV/NBU/PK deductions; `net` only the income deductions; `taxable` skips all automatic deductions. |
| `income` | `number` | yes | Income in CHF at the level given by `incomeType`. |
| `pkDeduction` | `number` | no | Employee pension-fund contribution (in CHF) to deduct from a gross income. |
| `pensionFund` | `boolean` | no | Member of a pension fund (default `true`, also if the employer pays all contributions). Determines the pillar 3a maximum: with a pension fund the small maximum (7'258 in 2026), without 20 % of the earned income (gross: salary less AHV/IV/EO and ALV; max. 36'288). Pillar 3a (`deductions.pillar3a`) requires an earned income and is possible until 5 years after the AHV reference age; amounts above the maximum (catch-up payments) are rejected. |
| `sex` | `'female' \| 'male'` | no | AHV reference age: women born before 1964 have a lower reference age (64 to 64 3/4). Default: reference age 65. Past the reference age: no ALV contribution and AHV allowance of 16'800 for gross salaries, pillar 3a window. Pension capital in TI and VS: column of the federal conversion table; without `sex` the male column is used (assumption, the law requires the sex of the beneficiary). |
| `capital` | `number` | no | Pension capital (`calculationType: 'capital'`) received by this person, CHF ≥ 0. If any person has `capital`, the amounts of all persons (missing = 0) must add up to `fortune` (otherwise HTTP 400). If no person has `capital`, the whole `fortune` is received by person 1. The beneficiary matters in TI and VS (each payment is converted into an annuity with the age at the end of the tax year and the sex of its beneficiary, the annuities are added) and in BS and BL (the payments of the spouses are taxed separately and the taxes added; the church tax is shared by the couple like everywhere else, half per spouse). All other cantons and the federal tax add up the payments of the household. |
| `payrollContributions` | `{ ahvIvEo, alv, nbu? }` | no | Actual employee contributions of a gross salary. Default: calculated from the salary, the year and the age at the end of the year (approximation: one employer for the whole year; past the reference age for the whole year: no ALV, AHV allowance 16'800 not waived; 2022: ALV solidarity contribution 0.5 % above 148'200). Give the actual amounts e.g. in the year of reaching the reference age or if the allowance is waived. |
| `deductions` | `TaxDeductionPerPersonInput` | no | Per-person deductions (see below). |

`TaxDeductionPerPersonInput` — all CHF, all optional:

`insurancePremiums`, `pillar3a`, `mealCosts`, `travelExpenses`, `otherProfessionalExpenses`, `professionalExpensesSideline`, `otherDeductions`.

`TaxDeductionGeneralInput` — all CHF, all optional:

`insurancePremiumsKids`, `childcareCosts`, `debtInterest`, `maintenanceCostsRealEstate`, `otherDeductions`.

#### Response (`TaxResult`)

```jsonc
{
  "input": { /* echo of TaxInput */ },
  "taxesIncomeCanton": 0,
  "taxesIncomeCity": 0,
  "taxesIncomeChurch": 0,
  "taxesFortuneCanton": 0,
  "taxesFortuneCity": 0,
  "taxesFortuneChurch": 0,
  "taxesIncomeBund": 0,
  "taxesPersonnel": 0,
  "taxesTotal": 0,      // sum of all taxes above (before tax credits)
  "taxesCredit": 0,     // tax credits, e.g. per child in SH and TG (shown separately by law)
  "taxesTotalNet": 0,   // taxes to pay: taxesTotal - taxesCredit
  "details": {
    "grossNetDetails": [{ "person": { /* ... */ }, "grossIncome": 0, "ahvIvEo": 0, "alv": 0, "nbu": 0, "pk": 0, "netIncome": 0 }],
    "netIncomeCanton": 0,
    "netIncomeBund": 0,
    "deductionsIncome": [{ "id": "pillar3a", "name": "…", "target": "P1", "amountCanton": 0, "amountBund": 0 }],
    "deductionsFortune": [],
    "taxableFortuneCanton": 0,
    "taxableIncomeCanton": 0,
    "taxableIncomeBund": 0
  },
  "progression": { /* only when includeProgression === true, see below */ }
}
```

All monetary amounts are in CHF. `taxesTotal` is the sum of all tax line items, `taxesTotalNet` the amount to pay after tax credits.

#### Progression (optional)

Set `"includeProgression": true` to receive a bracket-wise breakdown of the effective marginal tax rates. Useful for rendering staircase / bar charts of the user's position in the tarif.

```jsonc
"progression": {
  "overall":        { /* ProgressionResult — Bund + canton + city + church combined */ },
  "bund":           { /* ProgressionResult — federal (Bund) income tax only */ },
  "cantonIncome":   { /* ProgressionResult — canton income tax × full Steuerfuss */ },
  "cantonFortune":  { /* ProgressionResult — canton fortune tax × full Steuerfuss */ }
}
```

`ProgressionResult`:

| Field | Type | Description |
| --- | --- | --- |
| `taxableIncome` | `number` | The taxable base (income or fortune) this progression was evaluated on, in CHF. |
| `brackets` | `ProgressionBracket[]` | All brackets from the tarif, lowest rate first. See below. |
| `currentBracketIndex` | `number` | Index into `brackets` of the bracket that contains the user's `taxableIncome`. |
| `amountIntoCurrentBracket` | `number` | How many CHF of the user's income are already in the current bracket (`taxableIncome − currentBracket.lowerBound`). |
| `amountToNextBracket` | `number \| null` | CHF of additional income needed to cross into the next bracket. `null` when already in the tarif's top bracket. |
| `nextBracketPercent` | `number \| null` | Effective marginal rate of the next bracket (`null` at top). |
| `previousBracketPercent` | `number \| null` | Effective marginal rate of the previous bracket (`null` at bottom). |

`ProgressionBracket`:

| Field | Type | Description |
| --- | --- | --- |
| `lowerBound` | `number` | CHF threshold where this bracket starts. |
| `upperBound` | `number` | CHF threshold where this bracket ends. **If `upperBound === lowerBound` the bracket is open-ended at the top** ("ab CHF X"). |
| `percent` | `number` | Effective marginal rate in percent (e.g. `16.92` means 16.92%). For `cantonIncome` / `cantonFortune` this already includes the canton + city + church multiplier; for `overall` it also stacks the federal rate. |
| `amountInBracket` | `number` | CHF of the user's income that falls inside this bracket. `0` for brackets above the user's income. |
| `taxInBracket` | `number` | CHF of tax generated in this bracket for the user. `0` for brackets above the user's income. |

Notes:
- The `overall` progression is projected onto the canton-taxable-income axis; Bund thresholds are shifted by `taxableIncomeCanton − taxableIncomeBund` so both systems line up.
- The tax of each bracket is calculated with the tax functions of the result, so `sum(brackets.taxInBracket)` equals the corresponding tax of the result (including minimum taxes, reductions and caps; `bund` includes the federal child reduction).
- Bracket bounds are the taxable incomes where a row of the tarif starts, after the rounding, splitting, indexation (VS) and child quotient (VD) of the calculation; cantons with a separate municipal tarif (SZ, VS) show the bounds of both tarifs. FR: the rows of the stepped rate scale (families: rate of 50 % of the income).

#### Example

```bash
curl -X POST https://swisstaxcalculator.vercel.app/api/taxes \
  -H 'Content-Type: application/json' \
  -d '{
    "calculationType": "incomeAndWealth",
    "year": 2025,
    "cantonId": 26,
    "locationId": 1,
    "relationship": "s",
    "children": 0,
    "fortune": 0,
    "persons": [{
      "age": 35,
      "confession": "other",
      "incomeType": "gross",
      "income": 100000
    }],
    "includeProgression": true
  }'
```

#### Errors

Errors use the Nitro error envelope (`{ statusCode, statusMessage, message, ... }`):
- `400`: invalid input with the reason in `statusMessage`, e.g. unsupported `year`, a municipality that does not exist in the year / canton, an invalid person count for the `relationship`, non-numeric amounts, taxable incomes combined with gross / net incomes (see `validateTaxInput`). Batch: `Input <index>: ...`.
- `413`: batch too large.
- `500`: internal error (no details).

### `GET /api/locations`

`GET /api/locations?year=2026` returns the municipalities of a tax year (default: the latest year), one entry per BFS ID; municipalities change between years (mergers):

```jsonc
[{ "TaxLocationID": 891400000, "BfsID": 1, "BfsName": "Aeugst am Albis", "CantonID": 26, "Canton": "ZH" }, ...]
```

Use `BfsID` as `locationId` and `CantonID` as `cantonId` in a `POST /api/taxes` call.

### `GET /api/inputdata`

Returns the static dropdown metadata the reference UI uses: available years, relationships, confessions, income types, and deduction field configs with default values and localized (German) labels. Handy if you want to build your own form without hard-coding these enums.

<br>

## 🤝 Contribution & Usage

For issues and questions, please create an issue.

Please contact me (michael.bolliger@gmail.com) if you want to contribute or use this repository in your own environment or application. Thank you.
