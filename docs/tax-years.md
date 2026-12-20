# Tax years: data and verification

Which years the engine computes, how well they match the ESTV calculator and the state of the
coming year. The calculator UI (`taxInputData.years` in `lib/taxes/constants.ts`: 2022-2026) is
unchanged. The older years are available to the engine (`calculateTaxes`, `/api/taxes`,
`/api/locations?year=`), not in the UI.

## Years and sources

| Years     | Data                                 | Status                                       |
| --------- | ------------------------------------ | -------------------------------------------- |
| 2010-2021 | ESTV export, added with this change  | verified against ESTV (below); not in the UI |
| 2022-2026 | ESTV export                          | in the calculator                            |
| 2027      | ESTV export, **provisional** (below) | not in the UI                                |

ESTV releases the years 2010-2026 (`API_getTaxYearRange`); 2010 is the first year it offers. The
2027 data are only available through the export API, the calculator does not offer 2027 yet.

Files per year (`yarn importdata <years> --download`, `--download-personal-taxes`):
`data/raw/<year>/{tarifs,factors,deductions,locations,personalTaxes}.json` →
`data/parsed/<year>/` (tarifs, factors and deductions per canton id, 0 = confederation).

## 2027: what ESTV publishes (state 20 December 2026)

20 December 2026: `API_getTaxYearRange` still returns 2010-2026, so ESTV has not released 2027.
The export was downloaded again (`yarn importdata 2027 --download`): tarifs, factors, deductions
and the location list are byte-identical to the download of 6 December 2026 (178 tarif tables,
2115 locations, 32 deduction tables). The table below is unchanged and was recomputed from
`data/parsed` (income and fortune tarifs, income and fortune rates per location; the 2025 and 2026
exports also carry inheritance, profit and capital tables, which the 2027 export lacks).

6 December 2026: changes against the previous download (30 November 2026):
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
  calculated.
- Locations: 2115 entries, not the municipalities of 2027. The list is the 2025 list with TI
  mergers applied (Lema instead of Astano, Bedigliora, Curio, Miglieglia, Novaggio; Bodio and
  Prato (Leventina) gone). It lacks even the 2026 mutations: Moutier is listed in BE (2026 list:
  JU, BFS 6831), Fétigny and Ménières instead of Fétigny-Ménières, and Halten, Oekingen, Ulmiz and
  Villnachern, which the 2026 list no longer has. The 2027 mutations are missing too: no Clairval,
  no La Vallée de Joux (L'Abbaye, Le Chenit and Le Lieu are still listed).
- Personal taxes: downloaded on 6 December 2026 (118 municipalities changed) and probed again on
  20 December 2026 (722 locations): identical. They differ from 2025 and 2026.

So 2027 is provisional: 23 cantons are missing, provisional in 3 (LU, TI, VD: tarif / factors of
2027, the rest not confirmed). Adding 2027 to the UI needs complete 2027 tax data (tarifs, factors
and deductions of all 26 cantons; gross / net incomes are rejected with HTTP 400 where the
deductions are missing) and a fresh ESTV location list with the municipalities of 2027. Still
missing on 20 December 2026:

- deductions of 23 cantons (all but LU, TI, VD);
- 2027 factors of 22 cantons (all but LU, TI, VD and BS, whose 2026 factors may be unchanged);
- 2027 tarifs where the export still has the 2025 tarif although 2026 differs (BE, BL, GE, GL, JU,
  NW, SG, SO, SZ, VS, ZH); the tarifs equal to 2026 are not confirmed as 2027 values;
- the 2026 and 2027 municipality mutations in the location list.

The 2027 fixtures were not regenerated (the data have not changed since the last comparison).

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

### 2027: check against the law (20 December 2026)

Every canton and the confederation were checked against the law in force on 1.1.2027 (law
collections, parliament decisions, tax administration publications; research notes with quotes and
URLs per item were not committed). The engine and data of this checkout (export of 6 December 2026)
were compared; the stale ESTV data are the job of the 2027 import.

Fixed in the engine (law amounts and rules, tested):

| Item | Law 2027 | Before | Code |
| --- | --- | --- | --- |
| LU childcare maximum | "die nachgewiesenen Kosten bis 20 300 Franken" (StG version 4960, K 2026 3127) | 20'200 | `deduction/cantons/lu.ts` |
| FR fortune deduction (art. 61) | family 110'600 / 131'600, −21'100 per 36'900; others 57'800 / 79'000, −10'500 per 26'300 (revision adopted 7.10.2026, draft fr.ch document 593036; final ROF text not found) | steps and single amounts of 2026 | `deduction/cantons/fr.ts` |
| AG low income deduction (§ 42 Abs. 1bis) | repealed from 1.1.2027 (AGS 2026/08-03, vote of 29.11.2026) | granted | `deduction/cantons/ag.ts` |
| BE fortune deduction (Art. 64 Abs. 1 lit. c) | 9'000 per separately assessed person (BAG 26-055, belex version 3502) | ESTV item of 2026 | `deduction/cantons/be.ts` |
| BE fortune tax threshold (Art. 65 Abs. 3) | spouses: no fortune tax below 200'000 (others 100'000, part of the tarif) | 100'000 for everybody | `cantonRules.ts` `getFortuneTaxExemptionLimit`, `factor/index.ts` |
| VD fortune tarif of single parents (art. 58 LI) | the exemption is doubled "pour les époux" only: single parents are taxed as single persons (the 2027 export puts them into the table of the spouses, 120'000) | tarif group with children | `cantonRules.ts` `isFortuneTarifWithoutChildren`, `income/index.ts` |
| VS AVS pensioners living alone (art. 32 al. 3 let. d, since 2026) | 3'040 / 2'020 / 1'010 up to 30'440 / 40'590 / 50'730 (2026: 3'000 / 2'000 / 1'000 up to 30'000 / 40'000 / 50'000), taxable fortune below 100'000 | not modelled (2026 too) | `deduction/cantons/vs.ts` |
| ZG § 37 pension capital threshold | 231'600 (Steuerverwaltung Zug, «Sozialabzüge ab 2001 bis 2027») | 230'600 | `pensionCapital/provider.ts` |

Verified as correct: federal tarif (VKP 2027), reduction per child 264, childcare 25'900, pillar 3a
7'373 / 36'864, BVG limits 2027; BE base deductions 2'200 / 4'400 and Art. 44 Freigrenze 5'300; LU
§ 259f 0.5 % / 1.4 % (1 % from 2028); UR, OW, NW, GL, SO, SH, BS, BL, AR, AI, SG, GR, AG, TG, TI, VD,
NE, GE and JU pension capital rules unchanged; VD reduction 12 % of the cantonal income, fortune and
art. 49 capital tax (initiative text: "art. 47, 49 et 59"); VS indexation 173 %, family rebate
690 / 4'970, art. 33b maximum 2'485, low income amounts; NE coefficient 124 % and art. 40bquater
(52 %) extended to 2027; TI capital limits 2 % / 3 %; FR child limit and low income amounts.

Open, not changed (no official text in force yet, or a question of the data):

- **SZ § 38**: no decision of the Federal Supreme Court on the appeal against the maximum of 1.5 %
  (state 18.12.2026: the tax administration assesses "zum bisherigen teuerungsbereinigten
  Steuertarif", 2.5 %). The engine applies the law in force (1.5 %).
- **NW**: the revision accepted on 14.6.2026 (applied from 2027 by the budget report) merges the
  own childcare deduction (3'200) into a child deduction of 13'200 and lowers the top rate to 2.59 %
  from 143'000; the formal entry into force and the consolidated text were not found. The rule
  `ownChildcareRule(14)` must end with the 2027 import (ESTV has no NW deductions 2027, gross
  incomes are rejected).
- **SO § 41 Abs. 2**: insurance deduction as a flat amount (Kantonsrat 4.11.2026, RG 0181/2026);
  the entry into force by the Regierungsrat was not found. From 2027 it would need
  `flatInsuranceRule` (as AG, BS).
- **BL**: income Steuerfuss 97 % decided by the Landrat (16./17.12.2026, optional referendum);
  whether it applies to the § 36 capital tax is not stated.
- **VS art. 32 al. 3 let. d** (pensioners living alone): an early AVS pension is not an input; the
  deduction is granted from the AHV reference age at the end of the year
  ([legal-references.md](legal-references.md), [VS-LF-32-3d]).
- **GE art. 41 al. 4** (since 2024, 55.56 % for a single parent sharing custody): no input for
  shared custody, not modelled (income tax and pension capital).
- **Pension capital, older years** (see the section below and
  [estv-differences.md](estv-differences.md#pension-capital-20102025)): BL 2010–2013 not supported
  (conversion table of § 36 not found); ZG 2010–2022 ±1 CHF against ESTV, cause unknown; GR
  until 2020 cohabiting parents and JU 2022 concubinage: law applied, ESTV differs.
- Not published yet: GE regulation 2027 (indexation +0.45 %, supplementary fortune tax: 2026 table
  kept), JU tarif / ADLI 2027, VS communal coefficients 2027 (2026 values), VD deduction table
  2027, NE low income amounts 2027, AI deduction amounts 2027, GL / BL tarif 2027.

Stale or missing ESTV 2027 data (for the import): cantonal factors of ZH (98, law 95), BE (297.5,
decided 293), SZ (115, decided 110), ZG (82, law 78), SH (79, kept 76), GL (59.7, decided 60.2), AG
(111, decided 98 incl. the 3 % surcharge), GR (95, decided 92), AR Hundwil (4.30 → 4.10); tarifs
of 2025 or 2026 where 2027 is indexed or revised: ZH, BE, SZ, NW, ZG, BS, FR, SO, GL, BL, AG, SG, TG,
VS, GE, JU, LU (not indexed in the export); deductions of every canton except LU, TI and VD (LU:
insurance 2'700, low income limits 50'700 / 81'100; VD low income base 17'100).

### Pension capital in the older years

Pension capital taxes are calculated from 2010 (BL from 2014): the definitions by first year of
application follow the official versions of each year, compared with the ESTV capital sets 2013,
2019 and 2022 ([estv-differences.md](estv-differences.md#pension-capital-20102025), register:
[legal-references.md](legal-references.md#pension-capital-versions-20102026)).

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

## Refresh procedure

1. Tax data of a year: `yarn importdata <year> --download` and `yarn importdata <year>
--download-personal-taxes` (personal taxes: one request per municipality, about 15 minutes per
   year).
2. ESTV reference sets: `yarn fixtures <year> --coverage` and `yarn fixtures <year> --detailed`
   (about 10 minutes each; `--missing` resumes).
3. `ESTV_DELTAS_UPDATE=1 npx vitest run lib/taxes/test/estv`, review the new pins
   (`git diff lib/taxes/test/estvDeltas`): every difference needs a rule.
