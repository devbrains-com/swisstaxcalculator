# Differences to the ESTV tax calculator

Reference: [ESTV calculator](https://swisstaxcalculator.estv.admin.ch) · ESTV reference cases: [`data/fixtures/`](../data/fixtures/) · tests: [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts) (one test per row, same number), accepted deviations: rules [`estvKnownDeviations.ts`](../lib/taxes/test/estvKnownDeviations.ts), exact difference per case [`estvDeltas/`](../lib/taxes/test/estvDeltas/) · legal register: [`legal-references.md`](legal-references.md)

Examples: tax year 2026, taxable income / taxable fortune in CHF, values measured with this calculator ("Ours") and from the ESTV reference cases ("ESTV").

## Law applied, ESTV differs

| # | Canton | Rule | Legal basis | Ours (law) | ESTV | Example | Ours | ESTV | Code |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | TI | Personal tax | [LT Art. 290](https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580) · [TI-LT-290](legal-references.md#ti-lt-290-ti-personal-tax-40-chf-per-person) | 40 per person | 20 per person (96 of 100 municipalities) | Arbedo-Castione, married, personal tax | 80 | 40 | `getStatutoryPersonalTax` |
| 2 | TI | Income tarif thresholds 2026 / 2027 | [LT Art. 35](https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580), [TI calculator](https://www4.ti.ch/dfe/dc/sportello/calcolatori-dimposta/iors) · [TI-LT-35](legal-references.md#ti-lt-35-ti-income-tarif-2026--2027) | thresholds of Art. 35 LT | thresholds +100 | Arbedo-Castione, single, 120'000, cantonal tax | 11'334 | 11'321 | `getTarifThresholdCorrection` |
| 3 | FR | Income tax scale | [LICD Art. 37](https://bdlf.fr.ch/app/fr/texts_of_law/631.1), [barème](https://www.fr.ch/document/491766) · [FR-LICD-37](legal-references.md#fr-licd-37-fr-income-tax-scale) | stepped rate per 100 CHF, minimal rate 1 % for families | linear rate | Châtillon, married, 25'000, cantonal tax | 694 | 691 | `isSteppedRateScale`, `getSteppedScaleRate` |
| 3b | FR | Rounding of the taxable income | [LICD Art. 37 al. 4](https://bdlf.fr.ch/app/fr/texts_of_law/631.1) · [ROUND](legal-references.md#round-rounding-before-applying-the-tarif) | ↓100 | not rounded | Cugy 2023, single, protestant, 3 children, 47'350, cantonal tax | 2'303 | 2'305 | `getTaxableAmountRounding` |
| 5 | VS | Family rebate for cohabiting couples | [LF Art. 32 al. 3 lit. c](https://lex.vs.ch/app/fr/texts_of_law/642.1) · [VS-LF](legal-references.md#vs-lf-vs-income-tax) | no rebate | rebate 35 % (680–4'900) | Brig-Glis, cohabiting, 2 children, 80'000, cantonal tax | 5'304 | 3'238 | `isFamilyTaxRebateEligible` |
| 6 | VS | Indexed tarif: calculation method | [Calcul IC](https://www.vs.ch/documents/508074/628286/Calcul_IC_site_FR.pdf/1b3253e2-8f6c-9115-a982-4b0c1fa4a2d8), [Calcul COM](https://www.vs.ch/documents/508074/628286/Calcul_COM_site_FR.pdf/22b1b25c-608c-2163-17a2-4d616b786ab0) · [VS-LF](legal-references.md#vs-lf-vs-income-tax) | truncate per 10 % step, rate 4 decimals | exact division, rate not rounded | Brig-Glis, single, 2 children, 80'000, cantonal tax | 3'237 | 3'238 | `getIndexedRateIncome` |
| 7 | VD | Child cap of the quotient familial | [LI Art. 43](https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2025.pdf) (Instructions générales, code 820) · [VD-LI-43](legal-references.md#vd-li-43-vd-quotient-familial) | threshold per year: 2022 201'100 + 22'300, 2023 206'600 + 22'900, 2024 210'100 + 23'300, 2025–2027 212'900 + 23'600 per child | 200'900 + 22'300 per child | Aigle, single, 2 children, 250'000, cantonal tax | 33'452 | 33'922 | `getQuotientChildCapThreshold` |
| 8 | LU | Maximum fortune tax burden | [StG § 62 Abs. 2, § 259c](https://srl.lu.ch/app/de/texts_of_law/620) · [LU-StG-62](legal-references.md#lu-stg-62-lu-maximum-burden-höchstbelastung) | canton + municipality + church ≤ 3.0 ‰ (2020–2023: 3.5 ‰) | not applied | Doppleschwand, single, roman catholic, 200'000 fortune, fortune taxes | 600 | 623 | `getMaximumFortuneTaxBurden` |
| 9a | UR | Rounding of taxable amounts | [StG Art. 40 Abs. 2, Art. 55 Abs. 3](https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211) · [UR-StG-40-55](legal-references.md#ur-stg-40-55-ur-rounding) | income ↓100, fortune ↓1'000 | not rounded | Altdorf, single, 87'654, cantonal tax | 6'220 | 6'223 | `getTaxableAmountRounding` |
| 9b | UR | Church personal tax of christ catholics | [StG Art. 59](https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211), [KV Art. 7](https://rechtsbuch.ur.ch/api/de/versions/943/pdf_file) · [UR-StG-59](legal-references.md#ur-stg-59-ur-kopfsteuer) | church part for recognised churches (roman catholic, reformed) only | +30 for christ catholics | Andermatt, single, christ catholic, personal tax | 70 | 100 | `getPersonalTaxChurches` |
| 9c | UR | Church personal tax of a household | [StG Art. 59](https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211) · [UR-StG-59](legal-references.md#ur-stg-59-ur-kopfsteuer) | due if a spouse is a church member | confession of the first person only | Andermatt 2022, married (none / roman catholic), personal tax | 100 | 70 | `isPersonalTaxChurchPartForAnySpouse` |
| 10 | SH | Income above 210'100 | [StG Art. 38 Abs. 1 lit. n](https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100) · [SH-StG-38](legal-references.md#sh-stg-38-sh-tarif-above-210100) | 9.9 % of the whole income | tarif continued | Gächlingen, single, 250'000, cantonal tax | 18'810 | 18'808 | `isTopRateAppliedToWholeIncome` |
| 11a | SG | Income above 264'500; married: rate of half the income | [StG Art. 50 Abs. 2](https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1) · [SG-StG-50](legal-references.md#sg-stg-50-nw-stg-40-ar-stg-39-sz-stg-36-so-stg-44-top-rate-on-the-whole-income) | 8.5 % of the whole income | tarif continued | Häggenschwil, single, 1'200'000, cantonal tax | 107'100 | 107'104 | `isTopRateAppliedToWholeIncome` |
| 11b | NW | Income from 166'000 | [StG Art. 40 Abs. 1 Ziff. 18](https://gesetze.nw.ch/app/de/texts_of_law/521.1) · [NW-StG-40](legal-references.md#sg-stg-50-nw-stg-40-ar-stg-39-sz-stg-36-so-stg-44-top-rate-on-the-whole-income) | 2.75 % of the whole income | tarif continued | Beckenried, single, 250'000, cantonal tax | 17'944 | 17'933 | `isTopRateAppliedToWholeIncome` |
| 11c | AR | Income above 260'800 / 417'200 | [StG Art. 39 Abs. 1 Ziff. 12](https://ar.clex.ch/app/de/texts_of_law/621.11) · [AR-StG-39](legal-references.md#sg-stg-50-nw-stg-40-ar-stg-39-sz-stg-36-so-stg-44-top-rate-on-the-whole-income) | 2.6 % of the whole income | tarif continued | Herisau, single, 1'200'000, cantonal tax | 102'960 | 102'958 | `isTopRateAppliedToWholeIncome` |
| 11d | SZ | Income above 258'800 (municipal) / 433'500 (canton) | [StG § 36, § 36a](https://www.sz.ch/public/upload/assets/29694/172_200.pdf) · [SZ-StG-36](legal-references.md#sg-stg-50-nw-stg-40-ar-stg-39-sz-stg-36-so-stg-44-top-rate-on-the-whole-income) | 3.65 % / 5 % of the whole income | tarif continued | Einsiedeln, married, 1'200'000, municipal tax | 74'460 | 74'459 | `isTopRateAppliedToWholeIncome` |
| 11e | SO | Income from 319'900 | [StG § 44 Abs. 1](https://bgs.so.ch/app/de/texts_of_law/614.11) · [SO-StG-44](legal-references.md#sg-stg-50-nw-stg-40-ar-stg-39-sz-stg-36-so-stg-44-top-rate-on-the-whole-income) | 10.5 % of the whole income | tarif continued | Egerkingen, single, 1'200'000, cantonal tax | 131'040 | 131'041 | `isTopRateAppliedToWholeIncome` |
| 12 | GR | Fortune: rounding and top rate | [StG Art. 64 lit. h](https://www.gr-lex.gr.ch/app/de/texts_of_law/720.000) · [GR-StG-64](legal-references.md#gr-stg-64-gr-fortune-tax) | not rounded, 1.7 ‰ of the whole fortune | ↓1'000, tarif continued | Vaz/Obervaz, single, roman catholic, 1'500'000 fortune, church fortune tax | 383 | 382 | `getTaxableAmountRounding`, `isTopRateAppliedToWholeIncome` |
| 13 | AG | Simple cantonal income tax | [StGV § 29 Abs. 1](https://www.estv2.admin.ch/stp/kb/ag-de.pdf) · [AG-StGV-29](legal-references.md#ag-stgv-29-ag-rounding-of-the-simple-tax) | ↓ to the franc | not rounded | Aarau, single, roman catholic, 250'000, church tax | 4'228 | 4'229 | `isSimpleIncomeTaxRoundedDownToFranc` |
| 14 | SH, TG | Tax credit per child | [SH StG Art. 192a](https://www.estv2.admin.ch/stp/kb/sh-de.pdf) (granted in full, [Bericht](https://sh.ch/CMS/get/file/4c2bc9ac-cf2b-46c5-b25a-726e8ce0cc22)), [TG StG § 188a, § 203a](https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1) · [SH-StG-192a, TG-StG-188a](legal-references.md#sh-stg-192a-tg-stg-188a-tax-credits-per-child) | deducted in `taxesTotalNet`; SH 320 per child, refundable; TG 100 per minor child (`childrenUnder18`), max. the tax | reported as TaxCredit, not deducted from TotalTax, TG not limited | Arbon (TG), married, 2 children, income 0, credit | 0 | 200 | `getChildTaxCredit` |
| 15 | BS | Fortune tax for low incomes | [StG § 51 Abs. 1](https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100) · [BS-StG-51](legal-references.md#bs-stg-51-bs-fortune-tax-reduction-for-low-incomes) | −75 % / −50 % / −25 % (fortune ≤ 100'000 / 200'000 / 400'000, income ≤ 14'000 / 20'000) | not verified | Basel, single, 10'000, 80'000 fortune, fortune taxes | 90 | – | `getLowIncomeFortuneTaxReduction` |
| 16a | SO | Personal tax Däniken | [SO list 2026](https://so.ch/fileadmin/internet/vwd/vwd-agem/pdf/Gemeindefinanzen/Statistik/2026/Statistische_Mitteilung_Steuern_und_Gebuehren_2026_V3.0.pdf) · [PERS-ESTV](legal-references.md#pers-estv-estv-brochure-personalsteuer--kopfsteuer) | 30 + 20 | 60 | Däniken, single, personal tax | 50 | 60 | `data/raw/2026/personalTaxes.json` |
| 16b | VS | Personal tax Evolène | [Bulletin communal 12/2025](https://www.commune-evolene.ch/data/documents/actualites/AP/CommuneEvolene_bulletininfo_dcembre2025_PROD.pdf) · [PERS-ESTV](legal-references.md#pers-estv-estv-brochure-personalsteuer--kopfsteuer) | 20 | 24 | Evolène, single, personal tax | 20 | 24 | `data/raw/2026/personalTaxes.json` |
| 16c | SO | Church personal tax of married couples | [StG § 73, VVStG § 37](https://bgs.so.ch/app/de/texts_of_law/614.11) · [PERS-ESTV](legal-references.md#pers-estv-estv-brochure-personalsteuer--kopfsteuer) | per person with the own church parish amount | confession of the first person for both | Zullwil 2022, married (none / roman catholic), personal tax | 140 | 120 | `calculateTaxesPersonnel` |
| 17 | TG | Rate for married couples / single parents | [StG § 37 Abs. 2](https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1), [StP 37 Nr. 1](https://steuerpraxis.tg.ch/steuerpraxis/2026-09/stp-37-nr-1-berechnung-einkommenssteuer) · [TG-StP-37](legal-references.md#tg-stp-37-tg-rate-for-married-couples-and-single-parents) | rate of income / 2 rounded to 4 decimals, tax rounded to 5 Rappen | rate not rounded | Arbon, married, 1'200'000, municipal tax | 159'113 | 159'114 | `getSplittingRateDecimals` |
| 18 | NE | Rounding of the taxable fortune 2022–2024 | [LCdir art. 53 al. 4](https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf) · [ROUND](legal-references.md#round-rounding-before-applying-the-tarif) | ↓1'000 | not rounded (2022–2024) | Cortaillod 2024, single, 654'321 fortune, cantonal fortune tax | 2'428 | 2'429 | `getTaxableAmountRounding` |
| 19 | LU | Maximum income tax burden: rounding of the proportional reduction | [StG § 62 Abs. 1](https://srl.lu.ch/app/de/texts_of_law/620) · [LU-StG-62](legal-references.md#lu-stg-62-lu-maximum-burden-höchstbelastung) | reduction per component, each rounded | other rounding (±1) | Willisau 2022, single, roman catholic, 3 children, 1'250'000, municipal tax | 145'906 | 145'905 | `getMaximumIncomeTaxBurden` |
| 20 | GR | Rounding of the splitting 2022 | – (rounding) | divided income not rounded | other rounding (±1, 2022 only) | Lantsch/Lenz 2022, single, 1 child, 312'345, municipal tax | 21'840 | 21'839 | `getSplittingMethod` |
| 21 | BL | Church tax of married couples with mixed confessions | [KirchG § 8a](https://bl.clex.ch/app/de/texts_of_law/191) · [BL-KirchG-8a](legal-references.md#bl-kirchg-8a-bl-church-taxes) | half of the tax per spouse, each rounded | other rounding (±1) | Allschwil 2025, married (roman / reformed), 3 children, 312'345, church tax | 2'447 | 2'446 | `calculateTaxesCantonAndCity` |
Code: [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts), [`lib/taxes/tarif/index.ts`](../lib/taxes/tarif/index.ts), [`lib/taxes/tarif/provider.ts`](../lib/taxes/tarif/provider.ts), [`lib/taxes/factor/index.ts`](../lib/taxes/factor/index.ts), [`lib/taxes/income/index.ts`](../lib/taxes/income/index.ts), [`lib/taxes/personnel/`](../lib/taxes/personnel/).

## ESTV behavior applied (no legal source found)

| Canton | Rule | Applied | Source |
| --- | --- | --- | --- |
| all | Splitting: taxable income / divisor without rounding the divided income again (rate method: GL, NW, SH, SZ, VD, TG, SG, AI, NE) | as ESTV, verified with incomes that are not multiples of 200 | [legal-references.md](legal-references.md#rules-taken-from-the-estv-calculator-no-legal-source-found) |
| BL | Formula tarif: divided income rounded to the franc; church fortune tax (reformed, christ catholic) on the exact fortune | as ESTV | [legal-references.md](legal-references.md#rules-taken-from-the-estv-calculator-no-legal-source-found) |
| FR | Minimum simple income tax 50, 2014–2022, "si, par l'effet des déductions sociales, le revenu imposable est inférieur au seuil d'imposition de 5'100.-" ([barème 2011–2022](https://www.fr.ch/sites/default/files/2022-01/bareme-revenu-20112022.pdf)) | taxable incomes: as ESTV (condition not known); gross / net incomes: only if the income before the social deductions is ≥ 5'100 | [legal-references.md](legal-references.md#rules-taken-from-the-estv-calculator-no-legal-source-found) |
| GE, NE | Household church personal tax: confession of the first person | as ESTV | [legal-references.md](legal-references.md#rules-taken-from-the-estv-calculator-no-legal-source-found) |
| SO, GR, GE | Rounding of the taxable income | none (law silent) | [rounding.md](tax-rules/rounding.md) |
| SO, GE | Rounding of the taxable fortune | none (law silent) | [rounding.md](tax-rules/rounding.md) |
| ZH, BL, TG | Rounding of the taxable income / fortune | ↓100 / ↓1'000 (law silent, practice) | [rounding.md](tax-rules/rounding.md) |
| BL | Church fortune tax (reformed, christ catholic): fortune − 7'500 per child | as ESTV | [lu-sh-bl-ur.md](tax-rules/lu-sh-bl-ur.md) |
| NE, GE | Church personal tax 10 for church members | as ESTV | [personal-taxes-per-year.md](tax-rules/personal-taxes-per-year.md) |
| BS | City of Basel: tax shown as canton and municipal part (50 % / 50 %), each rounded | as ESTV (the canton levies both, StG BS § 2) | [legal-references.md](legal-references.md#rules-taken-from-the-estv-calculator-no-legal-source-found) |
| ZG | Family tarif for cohabiting parents (§ 35 Abs. 2) | as ESTV | [zh-be-…-tg.md](tax-rules/zh-be-sz-ow-nw-gl-zg-bs-ar-ai-sg-ag-tg.md) |

## Not modeled (here and in the ESTV calculator)

| Canton | Rule | Missing input |
| --- | --- | --- |
| BE | Art. 66 fortune tax limit | wealth yield |
| BS | § 52 fortune tax limit | wealth yield |
| AG | § 56 limit to 70 % of the net income | net income |
| TI | Art. 49a wealth tax brake (on request) | wealth yield, request |
| NW, OW | Real estate minimum taxes | real estate |
| SZ, ZG, SO | Church tax of mixed-confession families (§ 9 Abs. 4 / § 169 Abs. 2 / § 249 Abs. 3) | children's confession |

## Gross incomes: deductions not aligned with ESTV (2026)

Reference: ESTV detailed calculator (`API_calculateDetailedTaxes`), [`data/fixtures/detailed/2026.json`](../data/fixtures/detailed/2026.json): first municipality per canton, 7 households (single 30'000 / 80'000 / 200'000, single parent 70'000 with 1 child, married 90'000 + 40'000 with 2 children, married 250'000 single earner, cohabiting 60'000 with 1 child), gross salaries, fortune 300'000. Pension fund contributions (BVG) of ESTV used as input. Test: [`estvDetailedFixtures.test.ts`](../lib/taxes/test/estvDetailedFixtures.test.ts), every difference pinned per case and component in [`estvDeltas/detailed/`](../lib/taxes/test/estvDeltas/detailed/).

| Item | Result |
| --- | --- |
| Net income (AHV/IV/EO, ALV, NBU, BVG) | equal in all 182 cases (age 40); past the AHV reference age: no ALV, AHV allowance 16'800 (whole year, age at the end of the year; actual amounts with `payrollContributions`); 2022: ALV solidarity contribution 0.5 % above 148'200 (not covered by the ESTV set) |
| Federal taxable income | equal in all 182 cases |
| GL, ZH | equal in all cases |
| Pillar 3a (input, gross / net incomes) | with a pension fund (`pensionFund`, default) `S3aMax_mitVorsorge_EK` (7'258 in 2026); without 20 % of the earned income (gross: salary less AHV/IV/EO and ALV, [ESTV circular 18a](https://www.estv.admin.ch/dam/de/sd-web/yQgKmvu80LEr/dbst-ks-2025-1-018a-dv-de.pdf); net: net income), max. `S3aMax_ohneVorsorge_EK` (36'288); only with earned income and until 5 years after the AHV reference age ([BSV](https://www.bsv.admin.ch/de/die-dritte-saeule), reference age by `sex` and birth year, [AHV 21](https://www.bsv.admin.ch/de/ahv-21)); higher amounts (catch-up payments) rejected as not supported |
| Second earner deduction | equal to ESTV in all cases (qualifying income: net income less professional expenses, travel, meals and pillar 3a of the spouse) |
| Cause of the cantonal differences | canton specific deductions of the ESTV data not mapped (e.g. age dependent child deductions, deductions for single persons / own household, renter deductions VD / ZG, low income deductions, FR / GE / VD insurance deductions, FR child deduction reduced by income) |

| Canton | Cases with other taxable income (of 7) | Taxable amounts, ours − ESTV | Taxes affected |
| --- | --- | --- | --- |
| AG | 4 | taxable income canton +3'000 … +18'600 | canton, municipality |
| AI | 3 | taxable income canton +6'000 … +12'000 | canton, municipality |
| AR | 3 | taxable income canton +7'400 … +14'800 | canton, municipality |
| BE | 7 | taxable income canton +2'400 … +5'300 | canton, municipality, church |
| BL | 0 | – | church (married, both reformed, 250'000: 1'549 / 1'548; cause not established) |
| BS | 2 | taxable income canton −13'063 … +19'500; taxable fortune −75'000 | canton, municipality, fortune canton, fortune municipality |
| FR | 7 | taxable income canton +4'560 … +25'720; taxable fortune +5'000 | canton, municipality, fortune canton, fortune municipality, church, fortune church |
| GE | 7 | taxable income canton +4'560 … +11'520 | canton, municipality, church |
| GR | 3 | taxable income canton +9'940 … +27'480 | canton, municipality |
| JU | 4 | taxable income canton +4'920 … +20'240 | canton, municipality, church |
| LU | 4 | taxable income canton +2'000 … +4'445 | canton, municipality, fortune canton, fortune municipality, fortune church |
| NE | 4 | taxable income canton +2'100 … +13'400 | canton, municipality |
| NW | 1 | taxable income canton +3'200 | canton, municipality |
| OW | 7 | taxable income canton +10'000 … +15'700 | canton, municipality, church |
| SG | 3 | taxable income canton +7'600 … +21'600 | canton, municipality |
| SH | 3 | taxable income canton +1'200 … +2'850 | canton, municipality |
| SO | 3 | taxable income canton +700 … +1'400 | canton, municipality |
| SZ | 3 | taxable income canton +10'000 … +22'000 | canton, municipality |
| TG | 3 | taxable income canton +7'400 … +14'800 | canton, municipality |
| TI | 0 | – | canton, municipality, personal tax (rows 1, 2) |
| UR | 2 | taxable income canton −15'300 … +15'300 | canton, municipality, fortune canton, church |
| VD | 7 | taxable income canton +4'560 … +23'323 | canton, municipality |
| VS | 4 | taxable income canton +7'860 … +21'010 | canton, municipality |
| ZG | 7 | taxable income canton +2'082 … +45'799 | canton, municipality, church |

## Pension capital: not aligned with ESTV (2026)

Reference: ESTV capital payment calculator (`API_calculateManyCapitalTaxes`), [`data/fixtures/capital/2026.json`](../data/fixtures/capital/2026.json): first municipality per canton, 12 cases (single / married, capital 50'000 / 250'000 / 1'234'567 / 5'000'000, church members, children, cohabiting). Test: [`estvCapitalFixtures.test.ts`](../lib/taxes/test/estvCapitalFixtures.test.ts), every difference pinned per case and component in [`estvDeltas/capital/`](../lib/taxes/test/estvDeltas/capital/). Rules: [`pensionCapital/provider.ts`](../lib/taxes/pensionCapital/provider.ts) (definitions as of 2022).

| Canton | Cases with differences (of 12) | Taxes, ours − ESTV | Example (ours / ESTV) |
| --- | --- | --- | --- |
| AG, AI, AR, BE, NE, OW, TG, TI | 0 | – | – |
| BL | 2 | church −1'339; canton −1; municipality −1 | married, reformed, 1'234'567: church 389 / 1'728 |
| BS | 2 | church +1'340 … +7'641 | married, reformed, 1'234'567: church 7'641 / 0 |
| FR | 12 | canton −9'800 … +212; municipality +65 … +325; church +45 | single, 5'000'000: canton 235'200 / 245'000 |
| GE | 12 | canton +33 … +29'549 | single, 5'000'000: canton 260'986 / 231'437 |
| GL | 4 | canton −1; municipality −2 … −1; church −1 | single, 1'234'567: municipality 31'109 / 31'111 |
| GR | 1 | church −1 | single, roman catholic, 250'000: church 562 / 563 |
| JU | 3 | canton −1; church −2'354 … −545 | married, reformed, 1'234'567: church 1'272 / 3'626 |
| LU | 12 | canton +21 … +36'772; municipality +33 … +58'328; church +398 … +1'798 | single, 5'000'000: canton 137'750 / 100'978 |
| NW | 12 | canton +391 … +53'836; municipality +268 … +36'922; church +361 … +1'325 | married, 5'000'000: canton 143'550 / 89'714 |
| SG | 4 | canton −2 … −1; municipality −2 … −1; church −1 | single, 1'234'567: municipality 31'233 / 31'235 |
| SH | 5 | canton +1; municipality +1 | single, 1'234'567: canton 18'577 / 18'576 |
| SO | 4 | municipality −1 | single, 1'234'567: municipality 36'296 / 36'297 |
| SZ | 7 | canton +7'918 … +55'000; municipality −1 … +85'000; church +1'799 | single, 5'000'000: canton 137'500 / 82'500 |
| UR | 10 | canton −1; municipality −1 | single, 50'000: municipality 902 / 903 |
| VD | 12 | canton +555 … +154'114; municipality +236 … +65'623 | single, 5'000'000: canton 391'213 / 237'099 |
| VS | 11 | canton +20 … +502'440; municipality +20 … +502'440 | married, 5'000'000: canton 700'000 / 197'560 |
| ZG | 12 | not supported (error "IncomeTaxFactor must be defined") | – |
| ZH | 4 | canton +1 … +3; municipality +1 … +3 | single, 1'234'567: canton 54'555 / 54'552 |
