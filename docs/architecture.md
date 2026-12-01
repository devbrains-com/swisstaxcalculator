# Architecture

## Modules (`lib/taxes/`)

| Module | Responsibility |
| --- | --- |
| `index.ts` | Public API: `calculateTaxes`, `calculateTaxesSync`, `calculateTaxesBatch`, `preloadTaxData` |
| `data/loader.ts` | Loading of the parsed data: memoized per file (safe for concurrent calls), synchronous access via `LoadedByYearAndCanton` |
| `data/preload.ts` | Loads everything a calculation needs (tarifs canton + Bund, factors, personal taxes, deductions if required) once per year and canton |
| `income/` | Income and fortune taxes: taxable amounts, federal tax, orchestration of the cantonal calculation |
| `tarif/` | Tarif selection (`provider.ts`), tarif types (Bund, Zürich bands, Freiburg, Flattax, Formel), splitting methods, top rates, indexation, stepped scale; formula interpreter (`formula.ts`) |
| `factor/` | Canton, municipal and church taxes from the simple tax and the factors (Steuerfüsse), reductions, rebates, caps |
| `deduction/` | Deductions for gross and net incomes |
| `personnel/` | Personal tax (Personal-/Kopfsteuer) |
| `pensionCapital/` | Taxes on pension capital withdrawals |
| `progression/` | Progression of the marginal rates for charts, calculated with the tax functions of the result (canton, municipal and church taxes incl. municipal tarifs, reductions and caps), so the brackets add up to the calculated taxes |
| `cantonRules.ts` | All canton specific rules with their legal references (`docs/legal-references.md`) |
| `estv/` | ESTV API client and generator of the reference fixtures |
| `lib/utils/money.ts` | Money arithmetic on plain numbers with exact rounding of decimal values |

## Calculation flow

1. `preloadTaxData(input)` validates the identifiers (year, canton, location as numbers, supported
   year) and loads the data of the year and canton (once; afterwards a no-op). Personal taxes are
   only loaded for income and fortune taxes, deductions only for gross / net incomes.
2. `calculateTaxesSync(input)` runs synchronously:
   taxable amounts → simple taxes (tarif, splitting, canton rules) → canton / municipal / church
   taxes (factors, reductions, caps) → federal tax → personal tax → credits → result.

`calculateTaxes(input)` combines both steps. `calculateTaxesBatch(inputs)` loads the data of all
years and cantons of the batch once and calculates all inputs synchronously, which is the fastest
way to process many calculations.

## Money arithmetic

Amounts are plain numbers. Rates are rounded to a fixed precision before multiplying, results are
rounded half up to the franc. Values close to a rounding boundary are snapped to 15 significant
digits first, so floating point noise does not change the result. The previous dinero.js
implementation lost precision for large internal scales (e.g. 7'260.50 rounded to 7'260).

## Performance

Benchmark: 20'000 representative calculations (all cantons and municipalities, 2022–2026, all
relationships, gross / net / taxable incomes), `yarn bench`, compared with the committed baseline
by `yarn bench:check` (fails on a regression of more than 20 %).

| Version | Sequential / s | Batch / s | p95 |
| --- | --- | --- | --- |
| Baseline (dinero.js, async) | 12'680 | 11'698 | 0.120 ms |
| Plain number arithmetic | 49'462 | 45'939 | 0.030 ms |
| Synchronous core, preload | 53'620 | 65'982 (batch API) | 0.028 ms |
| Exact rounding only near boundaries | 79'862 | 92'563 | 0.019 ms |
| Numeric caches, preload fast path | 106'840 | 138'722 (batch API) | 0.015 ms |

## Verification

- `data/fixtures/*.json`: reference results of the official ESTV calculator (full matrix 2026,
  coverage sets 2022–2026 with 1 / 3 children, low and non-round amounts, all confessions,
  4 municipalities per canton), `lib/taxes/test/estvFixtures.test.ts`.
- `data/fixtures/detailed/`, `data/fixtures/capital/`: ESTV results for gross incomes (deductions,
  taxable amounts) and pension capital, `estvDetailedFixtures.test.ts`, `estvCapitalFixtures.test.ts`;
  the differences not aligned yet are pinned per canton (docs/estv-differences.md).
- `lib/taxes/test/estvDifferences.test.ts`: one test per intended difference to ESTV.
- `lib/taxes/test/legalRules.test.ts`: legal rules and regression tests.
- `benchmark/golden.json`: public results of 3'000 representative calculations (taxes, taxable
  amounts, deductions, gross / net details, progression of every 50th input) and the batch order;
  refactorings must not change them (`GOLDEN_UPDATE=1` only for intended changes).
- `lib/taxes/test/reviewRegressions.test.ts`: input validation, exact splitting, FR minimum tax,
  progression = calculated taxes, money rounding, limits of the accepted ESTV deviations.
