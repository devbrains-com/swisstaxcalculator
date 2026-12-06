# Tax years: data, verification and municipality continuity

The data foundation for maps that compare tax years: which years the engine computes and how well
they match the ESTV calculator, the state of the coming year, and how the municipalities of a tax
year are placed on the map geometry of another year.

The calculator UI (`taxInputData.years` in `lib/taxes/constants.ts`: 2022-2026) and the tax maps
(`taxMapGeometryYears` in `lib/taxes/taxMapYears.ts`: 2026) are unchanged. The older years are
available to the engine (`calculateTaxes`, `/api/taxes`, `/api/locations?year=`), not in the UI.

## Years and sources

| Years     | Data                                 | Status                                       |
| --------- | ------------------------------------ | -------------------------------------------- |
| 2010-2021 | ESTV export, added with this change  | verified against ESTV (below); not in the UI |
| 2022-2026 | ESTV export                          | in the calculator; 2026 on the maps          |
| 2027      | ESTV export, **provisional** (below) | not in the UI, not on the maps               |

ESTV releases the years 2010-2026 (`API_getTaxYearRange`); 2010 is the first year it offers. The
2027 data are only available through the export API, the calculator does not offer 2027 yet.

Files per year (`yarn importdata <years> --download`, `--download-personal-taxes`):
`data/raw/<year>/{tarifs,factors,deductions,locations,personalTaxes}.json` →
`data/parsed/<year>/` (tarifs, factors and deductions per canton id, 0 = confederation).

## 2027: what ESTV publishes (state 6 December 2026)

The 2027 export was downloaded again. Changes against the previous download (30 November 2026):
federal tarif and deductions (new: `deductions/0.json`); LU factors (canton 145 → 140 %) and
deductions (pillar 3a 7'373 / 36'864); TI tarif, factors (4 municipalities) and deductions; VD tarif,
factors and deductions (new: `deductions/23.json`).

Per canton: «new» = differs from 2025 and 2026, «=2026» / «=2025» = identical to that year,
«missing» = no file.

| Canton                                         | Tarifs | Factors (canton, municipalities, churches) | Deductions |
| ---------------------------------------------- | ------ | ------------------------------------------ | ---------- |
| CH (federal)                                   | new    | –                                          | new        |
| LU                                             | =2026  | new                                        | new        |
| TI                                             | new    | new                                        | new        |
| VD                                             | new    | =2026                                      | new        |
| AG, AI, AR, BS, FR, GR, NE, OW, SH, TG, UR, ZG | =2026  | =2025 (BS: =2026)                          | missing    |
| BE, BL, GE, GL, JU, NW, SG, SO, SZ, VS, ZH     | =2025  | =2025                                      | missing    |

- Factors: 23 cantons carry the factors of **2025** (not 2026): a staging copy, not the 2027
  Steuerfüsse. Only LU, TI and VD (and BS, unchanged since 2026) are 2027 values.
- Tarifs: 11 cantons have the tarif of 2025 although 2026 differs: not updated. Where the tarif
  equals 2026 it may be unchanged or not yet updated.
- Deductions: only the confederation, LU, TI and VD. Without deductions no gross income can be
  calculated (`isCompleteTaxYear` in `lib/taxes/taxMap.ts`).
- Locations: 2115 entries, not the municipalities of 2027 (the BFS mutations in force on
  1.1.2027 are missing, e.g. Clairval, La Vallée de Joux; Moutier is listed in BE).
- Personal taxes: downloaded again on 6 December 2026 (118 municipalities changed); differ from
  2025 and 2026.

So 2027 is provisional: 23 cantons are missing, provisional in 3 (LU, TI, VD: tarif / factors of
2027, the rest not confirmed). 2027 is **not** added to `taxMapGeometryYears`. The 2027 geometry
is built (below), but adding the year needs both:

1. complete 2027 tax data: tarifs, factors and deductions of all 26 cantons (today 3 cantons,
   factors of 2025 in 23; gross / net incomes are rejected with HTTP 400 where the deductions are
   missing);
2. a fresh ESTV location list whose BFS numbers match the 2027 geometry: the current list is the
   state of 2025 (23 numbers the BFS had ended, `stale` in `continuity/2027.json`: Clairval,
   La Vallée de Joux etc. missing, Moutier as BE 700 instead of JU 6831). Mapped through the
   continuity the map would show old records (Bern taxes for Moutier, one predecessor for the
   merged municipalities).

Check before adding: `years.2027.stale` of `data/parsed/continuity/2027.json` is absent after the
rebuild, and `isCompleteTaxYear(2027)`.

Sample verification against the ESTV calculator: the API answers `TaxYear` 2027 with the data of
the export. The coverage set (1'248 cases, `yarn fixtures 2027 --coverage`, the 2027 personal
taxes downloaded again: 118 municipalities changed, TI 100, SO 16, VD 1, VS 1) was compared with
the rules of 2026 and the accepted deviations of `estvKnownDeviations.ts`. Criterion: a canton
agrees when every component of every case is equal to ESTV **or** within an accepted deviation
rule; this is not exact agreement. By this criterion 24 of 26 cantons agree. Other cantons have
small accepted differences as in 2026 (rounding, e.g. Hundwil AR ±2 CHF in an extreme case); the
three differences to highlight in the 2027 comparison are:

- TI (agrees only through a deviation rule): ESTV's 2027 export has a personal tax of 20 CHF in
  all 100 municipalities (2026 export: 40), e.g. Verzasca, single without income: ESTV 20, here
  40. The export change is new; the calculator discrepancy is not (the ESTV calculator already
  returned 20 for this case in 2026). LT art. 290 (40 CHF per person from 18 since 2016) is
  applied here (correct); every TI case with an adult differs by 20 CHF per adult, accepted as
  [TI-LT-290].
- VS: ESTV uses a maximum family rebate of 4'900 (2025/2026), vs.ch publishes 4'970 for 2027:
  70 CHF lower canton and municipal tax for families above the maximum.
- GE: cantonal fortune tax 1-4 CHF higher at ESTV (supplementary fortune tax: here the 2026 table
  until the 2027 regulation is published).

The set is not committed (the 2027 data are provisional; the test would pin ESTV's stale values).

## Verification of the older years

Method: the two ESTV reference sets of the repository per year, generated with
`yarn fixtures <year> --coverage` and `yarn fixtures <year> --detailed`:

- coverage set `data/fixtures/<year>-coverage.json`: 2 municipalities per canton × 24 scenarios
  (taxable income and fortune, all household types, confessions): 1'248 cases, every tax component;
- gross income set `data/fixtures/detailed/<year>.json`: first municipality per canton × 14
  households (gross salaries, social security, deductions): 364 cases.

Tolerance: the same as for 2022-2026. Every difference must be explained by a rule
(`lib/taxes/test/estvKnownDeviations.ts`, gross incomes: the `documented` lists of
`estvDetailedFixtures.test.ts`) and is pinned exactly per case (`lib/taxes/test/estvDeltas/`).

### Match per year

«Exact»: every tax component (and for gross incomes the taxable cantonal income) equal to the CHF.
All other cases differ only by documented rules and are pinned per case; the tests of every year
pass (`npx vitest run lib/taxes/test/estv`). Counted from the fixtures and the pins: exact = cases
of `data/fixtures/<year>-coverage.json` / `detailed/<year>.json` without an entry in
`lib/taxes/test/estvDeltas/simple/<year>-coverage.json` / `detailed/<year>.json` (state of this
PR, after the review fixes: 2010-2015 rose with the TI personal tax and LU 2010).

| Year | Coverage set: exact  | Gross income set: exact | Explained | Status                |
| ---- | -------------------- | ----------------------- | --------- | --------------------- |
| 2010 | 1090 / 1248 (87.3 %) | 282 / 364 (77.5 %)      | all       | added                 |
| 2011 | 1092 / 1248 (87.5 %) | 274 / 364 (75.3 %)      | all       | added                 |
| 2012 | 1106 / 1248 (88.6 %) | 281 / 364 (77.2 %)      | all       | added                 |
| 2013 | 1082 / 1248 (86.7 %) | 279 / 364 (76.6 %)      | all       | added                 |
| 2014 | 1090 / 1248 (87.3 %) | 279 / 364 (76.6 %)      | all       | added                 |
| 2015 | 1098 / 1248 (88.0 %) | 283 / 364 (77.7 %)      | all       | added                 |
| 2016 | 1066 / 1248 (85.4 %) | 271 / 364 (74.5 %)      | all       | added                 |
| 2017 | 1061 / 1248 (85.0 %) | 271 / 364 (74.5 %)      | all       | added                 |
| 2018 | 1066 / 1248 (85.4 %) | 275 / 364 (75.5 %)      | all       | added                 |
| 2019 | 1064 / 1248 (85.3 %) | 275 / 364 (75.5 %)      | all       | added                 |
| 2020 | 1072 / 1248 (85.9 %) | 268 / 364 (73.6 %)      | all       | added                 |
| 2021 | 1065 / 1248 (85.3 %) | 256 / 364 (70.3 %)      | all       | added                 |
| 2026 | 1020 / 1248 (81.7 %) | 278 / 364 (76.4 %)      | all       | reference (in the UI) |

All 12 older years are added. None is left out: the differences of the older years are ESTV
conventions of those years or law changes, covered by the rules below.

### Year-specific rules added (sources)

| Rule                                                                                                                                                                                                                                                                                                                                                           | Years     | Source                                                                                                                                                                                                                                                                                                      | Code                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Federal tax: the tarif amount in francs and cents less the reduction per child (Art. 36 Abs. 2bis); a final amount under 25 CHF is not levied (Art. 36 Abs. 3), rounded to the franc afterwards (17'700 single 2022: 24.64 → 0, ESTV 0); not on capital payments (Art. 38)                                                                                     | all       | DBG Art. 36 Abs. 2bis, 3; ESTV calculator 2022-2026 (both sides of the limit, married with 1 child 2026: 55'900 → 0, 56'000 → 26)                                                                                                                                                                           | `calculateTaxesBund` (`income/index.ts`)                |
| Federal reduction per child: none 2010, 250 in 2011, 251 2012-2022                                                                                                                                                                                                                                                                                             | 2010-2022 | AS 2010 455, AS 2011 4503                                                                                                                                                                                                                                                                                   | `bundTaxReductionPerChild`                              |
| Social security: AHV/IV/EO 5.05 % (2010), 5.15 % (2011-2015), 5.125 % (2016-2019), 5.275 % (2020); ALV 1.0 % (2010), 1.1 %; max. salary 126'000 until 2015; solidarity 0.5 % 2011-2022 (2011-2013 up to 315'000); BVG limits                                                                                                                                   | 2010-2022 | BSV / SECO                                                                                                                                                                                                                                                                                                  | `lib/taxes/socialSecurity.ts`                           |
| GE: income tax reduction 12 % since 2010; supplementary fortune tax tables 2010-2021 derived from the fortune tarif                                                                                                                                                                                                                                            | 2010-2021 | LDIRPP art. 1; LIPP art. 59                                                                                                                                                                                                                                                                                 | `cantonRules.ts`                                        |
| VD: child cap of the quotient familial 2021 (201'100 + 22'300), 2010-2020 as ESTV (200'900 + 22'300)                                                                                                                                                                                                                                                           | 2010-2021 | vd.ch instructions 2021                                                                                                                                                                                                                                                                                     | `vdQuotientChildCaps`                                   |
| VS: cantonal indexation 160 % and family rebate (35 %, 650 / 4'680) since 2010; communal indexation 2010-2021 per municipality                                                                                                                                                                                                                                 | 2010-2021 | vs.ch «Déductions forfaitaires» 2018-2022 (2017-2022), ESTV calculator for 2010-2016 (Sion, 24 households: canton and municipal tax equal to 2017), «Coefficients et indexations des communes valaisannes» 2008-2022                                                                                        | `cantonRules.ts`, `cantonData/vsCommunalIndexation.ts`  |
| LU: fortune tax cap 3.0 ‰ 2011-2019 (applied by ESTV); 2010: 3.3 ‰ of a net wealth above 200'000 and relief of half the combined income and fortune taxes above 30 % of the Reineinkommen (max. 45 %, min. 4.5 ‰ of the taxable fortune; ESTV 2010 the same)                                                                                                   | 2010-2019 | StG § 62, Stand 1.1.2010 (srl.lu.ch versions/626 p. 27) and 1.1.2011 (versions/329 p. 28)                                                                                                                                                                                                                   | `getMaximumFortuneTaxBurden`, `getCombinedBurdenRelief` |
| ZG: tenant deduction until 2020: 20 % of the rent (max. 7'900) up to a Reineinkommen (before the social deductions, also before the own childcare) of 76'000 (2010-2011) / 76'400 (2012-2020, indexed; not 70'000), or lump sum 4'000 / 2'000 (from 2012) up to 180'000 / 90'000 (2012), 180'400 / 90'200 (2013-2019), 181'000 / 90'500 (2020), the higher one | 2010-2020 | StG § 33 Abs. 1 Ziff. 5 (version before the revision of 7.3.2021); Steuermäppchen ZG 2010 p. 10, Bericht ZG 2012 p. 12; Formular SV 2019 p. 4, Wegleitung 2020 p. 43 (code 407); ESTV calculator 2010-2020 (Baar: rent share up to gross 90'800 / 91'400 in 2010 / 2012; lump sums up to exactly the limit) | `deduction/cantons/zg.ts`                               |
| FR: fortune deduction 2010-2020: family 70'000, others 35'000 (limits and steps as 2021)                                                                                                                                                                                                                                                                       | 2010-2020 | ESTV calculator (law text not found)                                                                                                                                                                                                                                                                        | `deduction/cantons/fr.ts`                               |
| AR: child deduction until 2019: 5'000 per minor child, 6'000 for a child «in der beruflichen oder schulischen Ausbildung» (from the kindergarten) or of age: the entered school stage (kindergarten or school); without one ESTV's ages (under 7: 5'000)                                                                                                       | 2010-2019 | StG Art. 38 Abs. 1 lit. a, versions 1.1.2011 and 2019 (ar.clex.ch versions/554 p. 20, 1625); Weisung Staatssteuerkommission «Kinderabzug» 2010 § 2.5 (p. 5); FamAR report 2011 p. 24                                                                                                                        | `deduction/cantons/ar.ts`                               |
| FR: family rate of 56 % of the income in 2010 (50 % from 2011)                                                                                                                                                                                                                                                                                                 | 2010      | ESTV calculator (coverage set 2010 within 1 CHF; law version not found)                                                                                                                                                                                                                                     | `getSteppedScaleFamilyShare`                            |
| LU: limit of the income taxes 23 % for all households in 2010 (22.8 % / 22.4 % from 2011)                                                                                                                                                                                                                                                                      | 2010      | ESTV calculator (coverage set 2010: 287'500 of 1'250'000)                                                                                                                                                                                                                                                   | `getMaximumIncomeTaxBurden`                             |
| NE: cantonal tax reduction of 200 per child from 2014                                                                                                                                                                                                                                                                                                          | 2010-2013 | ESTV calculator (coverage sets 2010, 2013: 200 per child higher)                                                                                                                                                                                                                                            | `getChildTaxReduction`                                  |
| OW: special deduction for modest incomes (Art. 37 Abs. 1 lit. f) from 2012                                                                                                                                                                                                                                                                                     | 2010-2011 | ESTV calculator (gross income sets 2010-2012; law history not found)                                                                                                                                                                                                                                        | `deduction/cantons/ow.ts`                               |
| ZG: own childcare until 2011 for children under 16 (2012: under 15) and only up to a Reineinkommen of 76'000 (the indexed limit of the rent share); third-party childcare until 2011 also for children of 15                                                                                                                                                   | 2010-2011 | Steuermäppchen ZG 2010 p. 10; ESTV calculator 2010 / 2012 (Baar, child of 15: own childcare 3'300 in 2010, 0 in 2012)                                                                                                                                                                                       | `deduction/cantons/zg.ts`                               |
| TI: personal tax 20 CHF per person from the age of 20 until 2015 (40 CHF from 18 since 2016)                                                                                                                                                                                                                                                                   | 2010-2015 | LT art. 290; Istruzioni dirmu 2013 p. 13, 2017 p. 13                                                                                                                                                                                                                                                        | `getStatutoryPersonalTax` (`cantonRules.ts`)            |

### Accepted differences of the older years

ESTV behaviour that differs from the law applied here (rules in `estvKnownDeviations.ts`,
`estvDetailedFixtures.test.ts`):

- FR (until 2020) and NE (until 2024): ESTV does not round the taxable fortune down to 1'000 (−1 to
  −2 CHF).
- GR (until 2022; municipal fortune tax until 2015), NE (until 2020; church income tax at the top
  rate until 2016), SZ (until 2019): rounding residuals of 1 CHF.
- BS 2019, Riehen: the municipal rates implied by the ESTV results vary with the amount (fortune
  42.95-47.11 %, income 40 % up to 200'000, less above); 2018 and 2020 are constant at the
  published rates. Ours: the published rates.
- LU (until 2024): child of 6: amount of the older children (law: «das sechste Altersjahr noch
  nicht vollendet»; ESTV: under 7).
- SZ (2010-2025): ESTV deducts only «Abzug Alleinstehende mit Kindern» 6'300 for single parents
  (probed 2014, 2015, 2021): neither the single deduction of 3'200 nor the increase for employed
  single parents (up to 3'200 in 2015-2025, Merkblatt Kinderdrittbetreuung).
- TG (until 2017): ESTV gives children of 16 and 17 the higher amount; here only in education.
- SZ (until 2014): the tarif ends with 3.9 % before 3.65 % on the whole income; ESTV continues the
  tarif (up to 26 CHF per 100 % of the tax rate at 1'250'000; ours: the law, as row 11d of
  [estv-differences.md](estv-differences.md)); ESTV does not round the rate determining income of
  households with the divisor 1.9 down to 100 (up to 8 CHF).
- UR 2010: ESTV's church fortune tax is 4/3 of ours (church income tax and cantonal fortune tax
  equal); 2011 equal.
- LU 2010: ESTV applies the 23 % limit to the unrounded taxable income (up to 6 CHF).
- SO 2013, Zullwil: ESTV taxes married couples with 2 × 30 (single 40); the export is read as one
  amount per household (20-30 CHF).
- TG (all years): ESTV levies no cantonal and municipal income tax if the simple tax is under
  30 CHF (e.g. single 13'150: 0, 13'200: 35, 2021-2026); no legal source found, not applied.

## Memory and startup

All tax data is loaded lazily per year and canton (`lib/taxes/data/loader.ts`,
`lib/taxes/data/preload.ts`); nothing is loaded at startup. The years only add files.

Measured with the production build (`yarn build`, `node .output/server/index.mjs`, local):

|                                                  | Before (2022-2027) | After (2010-2027)                                                  |
| ------------------------------------------------ | ------------------ | ------------------------------------------------------------------ |
| `data/parsed`                                    | 13 MB              | 41 MB                                                              |
| Server ready                                     | ~0.1 s             | ~0.1 s (unchanged)                                                 |
| RSS idle                                         | 73 MB              | 73 MB (unchanged)                                                  |
| One gross income calculation per canton and year | –                  | +5 to 11 MB RSS per year loaded (≈ +70 MB with all 12 older years) |

Heap per fully loaded year (all cantons, gross and taxable inputs): +3.2 to 3.5 MB, about 36 ms
(vitest, `--expose-gc`). Production memory limit: 768 Mi (deploy/k8s). Lazy loading is enough; the
older years only cost memory once they are requested.

## Municipality continuity

`data/parsed/continuity/<G>.json` maps every municipality (BFS number) of a tax year Y ≤ G to the
municipality of the geometry year G that it continues in. Helper: `lib/taxes/continuity.ts`
(`loadMunicipalityContinuity(year, target)`: `toTarget`, `predecessors`, `weights`, `population`,
`partialTerritory`, `staleSince`, `representative`, `representativeBasis`, `targetIds`), tests:
`lib/taxes/test/continuity.test.ts`.

Build: `node scripts/geo/build-continuity.mjs 2026,2027` (network: BFS; npx: mapshaper for the
areas). Run it again when tax years are added or the BFS publishes new mutations.

Sources (official):

- BFS «Amtliches Gemeindeverzeichnis der Schweiz» (AGV): mutations since 2009 including territory
  exchanges (`https://www.agvchapp.bfs.admin.ch/api/communes/mutations`), the municipalities in
  force on 1 January (`/api/communes/snapshot?date=dd-mm-yyyy`; future dates are rejected);
- mutations not yet in force: AGV «Laufende Projekte» (`/de/projects`), only the approved ones
  («Genehmigt») in force on 1 January of the target year;
- population: BFS STATPOP «Bilanz der ständigen Wohnbevölkerung nach Bezirken und Gemeinden»
  (`su-d-01.02.04.07`, one sheet per year 1991-2025, each in the municipality state of its year,
  e.g. Sternenberg until 2014, Corippo until 2019), the current version found with the BFS DAM
  API (`https://dam-api.bfs.admin.ch/hub/api/dam/assets?orderNr=su-d-01.02.04.07`; 2026: asset
  36681837). The PxWeb tables (`px-x-0102010000_101`) are in the state of their latest year only:
  merged predecessors are missing;
- area: generalized boundaries of the BFS (GEOSTAT) per year, npm `swiss-maps` 4.7.0.

Rules:

- Merger / incorporation (many → one): every predecessor maps to the new (or absorbing)
  municipality.
- Change of canton with a new number: old → new (Moutier 700 BE → 6831 JU on 1.1.2026).
- Territory exchange (part of a municipality to another): both keep their number; the
  municipality stays itself, its boundary changes on the map.
- Split into several municipalities (none since 2009): the successor with the largest population
  of the target year.
- New numbers of a future tax year (approved mutations in force on 1 January of Y, e.g. Clairval
  718 in 2027) are municipalities of Y: the tax-year state is today's state plus the approved
  mutations, as for the target year.
- A municipality listed by ESTV for a year after it ended (stale 2027 list): followed from the
  mutation that ended it, listed in `stale` with the date of its end. Its tax values are those of
  the old record: ESTV 2027 lists Moutier as BE 700 (Moutier moved to JU 6831 on 1.1.2026), so
  the 2027 value of 6831 is a **Bern** tax record (`staleSince(700)` = 2026-01-01).
- Population weights: for every target municipality with several predecessors the residents of
  the predecessors (`population`: 1 January of Y in the state of Y; a predecessor that ended
  or whose territory changed during Y: 31 December of Y−1, because the BFS sheet of a year is in
  the boundaries of its end, e.g. Bellinzona 2017: 18'347, not the 42'901 of the merged city;
  after 2025: 31 December 2025, new numbers summed). `weights(g)`
  gives the shares to weight the taxes of the whole predecessors.
- Partial territory transfers (BFS territory exchanges after 1 January of Y between different
  targets) are flagged per receiving target (`territory`: ceding number and date): its
  predecessors do not cover its whole area. Since 2009: Buch am Irchel / Neftenbach (2013),
  Beromünster / Schenkon (2015), Lavertezzo / Cugnasco-Gerra / Verzasca (18.10.2020: the former
  parts of Lavertezzo and Cugnasco-Gerra in the Verzasca valley are not among the predecessors
  of Verzasca), Kloten / Nürensdorf (2024), Neuendorf / Oberbuchsiten (2025). The population of
  the transferred parts is not published per part.
- Representative: an **example** predecessor (one tax value of Y) for a target with several
  predecessors: the largest population; without a population the largest area in the geometry of
  Y; ties: the predecessor that keeps the number. The basis is stored (`population`, `area`,
  `number`); all predecessors of 2010-2027 have a population. For a value of the whole target
  weight the predecessors (`weights`).

Size: 2026.json 109 KB (17 tax years → 2110 municipalities), 2027.json 121 KB (18 years → 2098
municipalities). Format: `{target, generatedAt, sources, pending, notes, years: {Y: {moved:
{yId: gId}, representative: {gId: yId | [yId, basis]}, population: {yId: residents}, territory?:
{gId: [[cedingId, date]]}, stale?: {yId: date}}}}`; only changed numbers are listed.

BFS mutations in force on 1.1.2027 (approved): Reconvilier + Saules → Clairval (718); Greppen →
Weggis; Curtilles → Lucens; L'Abbaye + Le Chenit + Le Lieu → La Vallée de Joux (5940); Saint-Oyens +
Saubraz → Gimel; Mathod + Suscévaz → Mathod-Suscévaz (5941); Bellwald + Fiesch + Lax → Unnergoms
(6078); Baltschieder + Eggerberg → Visp.

### ESTV TaxLocationID and BFS number

`locations.json` of every year has one entry per municipality: `BfsID` is unique per year (2010:
2596 municipalities, 2026: 2110). The ESTV `TaxLocationID` is the postal code of a locality ×
100'000 plus a suffix (e.g. Arbon 932000000) and is **not** a stable key:

- 142 of 2618 TaxLocationIDs stand for different BFS numbers in different years (after a merger the
  id of a locality is reused for the new municipality);
- 59 BFS numbers have different TaxLocationIDs over the years.

Keys across years are therefore BFS numbers; the TaxLocationID is only used for ESTV requests.

## Geometry 2027

`public/geo/ch-2027.topo.json` (2101 features: 2098 municipalities and the areas without own taxes
2391, 5391, 5394), `public/geo/plz-2027.json` (4962 rows). swiss-maps has no 2027 (the BFS publishes
the boundaries of a year in its first months): `scripts/geo/build-geometry.sh 2027` takes the
2026 boundaries and dissolves the municipalities that merge on 1.1.2027
(`data/parsed/continuity/2027.json`, `years.2026.moved`). Exact as long as the year has only
mergers of whole municipalities (2027: no territory exchanges). Labels: population of 2025 summed
over the merged municipalities (`build-labels.mjs`); postal codes: the directory of swisstopo with
the BFS numbers mapped to 2027 (`build-plz.mjs`). Rebuild with the swiss-maps release that contains
2027 once it exists.

## Refresh procedure

1. Tax data of a year: `yarn importdata <year> --download` and `yarn importdata <year>
--download-personal-taxes` (personal taxes: one request per municipality, about 15 minutes per
   year).
2. ESTV reference sets: `yarn fixtures <year> --coverage` and `yarn fixtures <year> --detailed`
   (about 10 minutes each; `--missing` resumes).
3. `ESTV_DELTAS_UPDATE=1 npx vitest run lib/taxes/test/estv`, review the new pins
   (`git diff lib/taxes/test/estvDeltas`): every difference needs a rule.
4. Continuity: `node scripts/geo/build-continuity.mjs 2026,2027`, then `npx vitest run
lib/taxes/test/continuity.test.ts`.
5. Geometry of a new map year: `scripts/geo/build-geometry.sh <year>` (labels included) and
   `node scripts/geo/build-plz.mjs <year>` (needs `unzip`).
6. The year comparison (`/jahresvergleich`, docs/steuerkarte.md) follows by itself: once a year
   is complete (`isCompleteTaxYear`), in `taxMapGeometryYears` and its ESTV list has only the
   municipalities of its geometry (no entry under `moved` or `stale` of its own year in
   `data/parsed/continuity/<year>.json`: rebuild the continuity after the import), it is the
   default year B and the year before it the default year A. Check
   `lib/taxes/test/yearMap.test.ts` (it pins the years on disk; `YEAR_MAP_FIRST_YEAR` when a year
   before 2010 is added) and compare the multipliers of the new year with the years around it (a
   value off by a factor, like Hundwil 2013: `taxFactorCorrections`, with an official source).
