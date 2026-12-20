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
| 5 | VS | Family rebate for cohabiting couples | [LF Art. 32 al. 3 lit. c](https://lex.vs.ch/app/fr/texts_of_law/642.1) · [VS-LF](legal-references.md#vs-lf-vs-income-tax) | no rebate; half of it each for the joint children of cohabiting parents (art. 32 al. 3 let. a, SCC «Tabelle explicative» case 14.8) | rebate 35 % (680–4'900) | Brig-Glis, cohabiting, 2 children, 80'000, cantonal tax | 5'304 | 3'238 | `getFamilyTaxRebateShare` |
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
| 16d | AR | Municipal multiplier of Hundwil 2013 | [Rechenschaftsbericht 2013 AR, p. 75](https://ar.ch/fileadmin/user_upload/Regierungsrat/Rechenschaftsberichte/RechenschaftsBericht2013.pdf) · [AR-HUNDWIL-2013](legal-references.md#ar-hundwil-2013-hundwil-ar-municipal-multiplier-2013) | 4.30 units (430 %) | 43 % in the export (`IncomeRateCity`; the wealth multiplier of the same record is 430) | Hundwil 2013, single, 123'456, municipal tax | 12'163 | 1'216 | `taxFactorCorrections` |
| 17 | TG | Rate for married couples / single parents | [StG § 37 Abs. 2](https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1), [StP 37 Nr. 1](https://steuerpraxis.tg.ch/steuerpraxis/2026-09/stp-37-nr-1-berechnung-einkommenssteuer) · [TG-StP-37](legal-references.md#tg-stp-37-tg-rate-for-married-couples-and-single-parents) | rate of income / 2 rounded to 4 decimals, tax rounded to 5 Rappen | rate not rounded | Arbon, married, 1'200'000, municipal tax | 159'113 | 159'114 | `getSplittingRateDecimals` |
| 18 | NE | Rounding of the taxable fortune 2022–2024 | [LCdir art. 53 al. 4](https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf) · [ROUND](legal-references.md#round-rounding-before-applying-the-tarif) | ↓1'000 | not rounded (2022–2024) | Cortaillod 2024, single, 654'321 fortune, cantonal fortune tax | 2'428 | 2'429 | `getTaxableAmountRounding` |
| 19 | LU | Maximum income tax burden: rounding of the proportional reduction | [StG § 62 Abs. 1](https://srl.lu.ch/app/de/texts_of_law/620) · [LU-StG-62](legal-references.md#lu-stg-62-lu-maximum-burden-höchstbelastung) | reduction per component, each rounded | other rounding (±1) | Willisau 2022, single, roman catholic, 3 children, 1'250'000, municipal tax | 145'906 | 145'905 | `getMaximumIncomeTaxBurden` |
| 20 | GR | Rounding of the splitting 2022 | – (rounding) | divided income not rounded | other rounding (±1, 2022 only) | Lantsch/Lenz 2022, single, 1 child, 312'345, municipal tax | 21'840 | 21'839 | `getSplittingMethod` |
| 21 | BL | Church tax of married couples with mixed confessions | [KirchG § 8a](https://bl.clex.ch/app/de/texts_of_law/191) · [BL-KirchG-8a](legal-references.md#bl-kirchg-8a-bl-church-taxes) | half of the tax per spouse, each rounded | other rounding (±1) | Allschwil 2025, married (roman / reformed), 3 children, 312'345, church tax | 2'447 | 2'446 | `calculateTaxesCantonAndCity` |
| 22 | GE | Wealth allowance of a cohabiting parent | [LIPP art. 58](https://silgeneve.ch/legis/data/rsg_d3_08.htm), ATA/560/2021 (the double amount needs a household kept alone) | 87'872 + 43'936 per child | 175'743 + 43'936 per child | Aire-la-Ville 2026, cohabiting, 1 child, wealth 300'000: taxable wealth | ESTV + 87'871 | – | `lib/taxes/deduction/cantons/ge.ts` (`singleParent: 'singleWithMinors'`) |
| 23 | GE | Personal tax: exemption | [LCP art. 377 let. c](https://silgeneve.ch/legis/data/rsg_d3_05.htm) · [GE-LCP-377](legal-references.md#ge-lipp-41-ge-lcp-377-ge-cohabiting-persons-personal-tax) | none without wealth and with a yearly income before deductions up to 3'400 (5'000 with the splitting); applied to gross salaries | 25 | Aire-la-Ville 2026, single, gross salary 3'000, no wealth | 0 | 25 | `isPersonalTaxExempt` |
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
| BE | Art. 66 fortune tax limit | wealth yield (ESTV's detailed calculator applies it with the yield of its budget, 0 if none is entered; its simple calculator does not). Applied here where the full yield is known: an own home as the only wealth, no other assets or debts ([BE-StG-66](legal-references.md#be-stg-66-be-fortune-tax-limit-vermögenssteuerbremse)) |
| BS | § 52 fortune tax limit | wealth yield (as BE) |
| AG | § 56 limit to 70 % of the net income | net income |
| TI | Art. 49a wealth tax brake (on request) | wealth yield, request |
| NW, OW | Real estate minimum taxes | real estate |
| SZ, ZG, SO | Church tax of mixed-confession families (§ 9 Abs. 4 / § 169 Abs. 2 / § 249 Abs. 3) | children's confession |
| BL | Income and wealth tax: share of the children in the church tax of a mixed-confession family ([agreement § 1](https://www.ref-bl.ch/rechtstext/5.16): one third, half with a single parent). Applied to pension capital with `childrenConfessions`; the income and wealth tax shares between the persons only (children following their parents) | children's confession |

## Tax years 2010-2021

The older years are verified with one coverage set and one gross income set per year (2010-2021).
Their year-specific rules (ESTV behaviour of those years, law history) and the accepted
differences are listed in [tax-years.md](tax-years.md#verification-of-the-older-years); the tests
use the same deviation rules and delta pins as 2022-2026.

## Gross incomes: deductions (2026)

Reference: ESTV detailed calculator (`API_calculateDetailedTaxes`), [`data/fixtures/detailed/2026.json`](../data/fixtures/detailed/2026.json): first municipality per canton, 14 households per canton (single 20'000 / 30'000 / 80'000 / 200'000, single parents, married with 2 or 4 children of different ages, adult children in education, single and two earners, registered partners, cohabiting with children), gross salaries, fortune 300'000; pension fund contributions (BVG) of ESTV used as input. Rules: [legal register](legal-references.md#income-and-fortune-tax-deductions-employed-persons), code `lib/taxes/deduction/cantons/`. Test: [`estvDetailedFixtures.test.ts`](../lib/taxes/test/estvDetailedFixtures.test.ts), every difference pinned per case in [`estvDeltas/detailed/`](../lib/taxes/test/estvDeltas/detailed/).

| Item | Result |
| --- | --- |
| Net income, federal taxable income | equal in all 364 cases |
| Cantonal taxable income | equal in 325 of 364 cases |
| Cantonal taxable fortune | equal in 357 of 364 cases |
| Cantons without differences of the taxable amounts | AG, AI, BE, BL, BS, GE, GR, LU, NW, OW, SZ, TG, TI, UR, ZH |

These counts describe the fixture population only. It does not contain an entered FR premium subsidy, childcare costs, a child aged 26 or older, a cohabiting VD parent with a split quotient share, school stages, education flags or a historical year; the rules for those cases are tested with the official examples in [`lawAudit.test.ts`](../lib/taxes/deduction/test/lawAudit.test.ts) and are marked "not measured" below. Law audit: [research/law-audit-2026.md](research/law-audit-2026.md).

Law applied, ESTV differs (measured with a committed fixture case):

| Canton | Component | Example (ours vs ESTV) | Reason |
| --- | --- | --- | --- |
| AR | taxable income | m [2,8,15,17] 120'000: 59'902 vs 65'102 | law: insurance + 1'000 for all 4 children (ESTV 3), child aged 15 11'600 (Art. 38: "nach Vollendung des 15. Altersjahres"; ESTV 7'400); the youngest band ends at the 4th birthday (ESTV: 5th; not measured) |
| AR | taxable fortune | same case: 50'000 vs 75'000 | law: 25'000 for each of the 4 minor children (ESTV 3) |
| FR | taxable income | s [] 30'000: 17'061 vs 17'311; m [] 250'000: 212'119 vs 212'619; all 14 cases | law: insurance as statutory flat amount 4'810 / 9'620 / 1'140 per minor / 4'210 per young adult in training, less premium subsidies (art. 34 LICD "forfaitairement", code 4.110); ESTV: assumed premiums 4'560 / 1'200 up to these amounts |
| FR | taxable income | c [5] 60'000: 35'393 vs 37'383; s [3], c [12], s [10], m [6] | law: low income deduction after the child deductions (art. 36 al. 2 LICD; ESTV before), plus the flat insurance amounts |
| GL | taxable fortune | c [5] 60'000: 196'800 vs 119'500 (also c [12]) | law: 154'700 only for single persons living alone with children (Art. 45; ESTV also cohabiting) |
| JU | taxable income | s [] 80'000: 64'383 vs 62'583 (all 4 singles without children) | law: 1'800 only for divorced/separated persons with the right to receive their minor children (art. 34 b LI; ESTV every single person). The visitation right is not an input: a qualifying divorced or separated parent can not get the deduction |
| NE | taxable income | s [3] 50'000: 30'123 vs 33'623; s [10], c [5], c [12] | law: persons with children under art. 38 al. 1 (3'800/48'000), income after the insurance deduction (ESTV: al. 2 and before insurance); steps per started 1'000 provisional (no official worked value between two boundaries) |
| SG | taxable income | c [5] 60'000: 36'543 vs 39'743; m [6] | law: children of 5 and 6 are of school age, 10'800 (Art. 48, StB 48 Nr. 1; ESTV 7'600 under 7) |
| SH | taxable income | s [3] 50'000: 27'273 vs 22'773; s [10], c [5], c [12] | law: Entlastungsabzug of single persons (3'525/16'800) for single parents and cohabiting persons with children (Art. 37 d Ziff. 2; ESTV married amounts); started CHF 800 per the official table |
| SO | taxable fortune | c [5] 60'000: 220'000 vs 180'000 (also c [12]) | law: 100'000 only for single persons living alone with children (§ 71; ESTV also cohabiting) |
| VD | taxable income | c [5] 60'000: 31'619 vs 28'920 (also c [12]) | law: no art. 42 single parent amount (+3'200) for cohabiting persons (art. 43 al. 2 c) and the art. 42 income after the rent deduction; the art. 42a child amount (1'000 per child) is granted as ESTV (code 725, example 3) |
| VD | taxable income | s [] 30'000: 2'310 vs 3'614; s [3], s [10], m [2,8,15,17] | law: art. 42 income after the art. 39 rent deduction; plus the rent estimate (rent deduction differs by up to 4 CHF) |
| VS | taxable fortune | c [5] 60'000: 255'000 vs 210'000 (also c [12]) | law: art. 59 al. 1 let. abis (from 2025) the 90'000 of cohabiting parents "est partagée par moitié": 45'000 |
| VS | taxable income | m [6] 45'000: 18'213 vs 19'293 | law: child of 6 at the end of the year 8'940 (SCC guide "De 6 ans à 16 ans"; ESTV 7'860 up to 6) |
| ZG | taxable income | s [10] 70'000: 1'774 vs 1'772; m [8,12], m [19,22], rp [] | rent estimate: rent deduction 2 CHF lower than ESTV (25 % of the net salaries is the best fit, ESTV's rent model unknown); taxes equal |

Law applied, not measured (no comparable ESTV fixture case; official example or statutory rule in `lawAudit.test.ts`):

| Canton | Rule | Official example / rule |
| --- | --- | --- |
| AG, BS | insurance is a statutory flat amount, not limited by lower premiums | AG § 40 "als Pauschalbetrag" 3'800 / 7'600; BS § 32 g "im Pauschalbetrag" 4'200 / 8'400 (fixture households have higher assumed premiums: equal) |
| FR | premium subsidies reduce the flat amounts | art. 34 LICD; single 4'810 − subsidy |
| VD | art. 42a reduction per completed tranche (2'100 between 126'400 and 164'200 in 2026, 2'000 in 2022) | code 725 table 2025: no reduction 126'300–128'399, first 100 at 128'400 |
| VD | rent deduction not rounded to the franc | no rounding instruction found (ESTV rounds) |
| VS | low income schedule per year (2022–2027) | SCC "Déductions forfaitaires" |
| VS | child bands at 16 | SCC guide "Dès l'âge de 16 ans": 11'930 (ESTV from 17) |
| GE | child deduction 10'536 with childcare costs (13'698 otherwise, 2026); only adult children: wealth base 87'872 + charge | art. 39 / 58 LIPP |
| SZ | adult children only until the 28th birthday; single parent supplement for employed single parents 2015–2025 (up to 3'200, less childcare) | § 35 Abs. 1 d / e; Merkblatt N 45: 50'000 earned, 2'000 childcare → +1'200 |
| AR, TG | adult children in education until the 26th birthday (TG: 10'600 until 26, then 7'400; 8'500 / 10'600 only in education) | AR Art. 38; TG § 36 Abs. 2 Ziff. 1 |
| TG | m [2,8,15,17]: child of 17 in education 8'500 (ESTV 7'400); default (minor not in education) equal to ESTV | § 36 b |
| GR, SG | school stage input (GR preschool incl. kindergarten, SG school age from kindergarten) | GR practice 038-01, SG StB 48 Nr. 1 |
| LU | 2022–2024 lower child amount until the 6th birthday (ESTV under 7); childcare max. 20'200 per child (2026) | LU StG 2022–2024 § 42; KB LU |
| all | childcare costs only for children under 14, per child; own care coordinated per child | DBG Art. 33 Abs. 3, StHG Art. 9 Abs. 2 m |
| ZG | no tenant rent deduction for owners (`housing: 'owner'`) | § 33 Abs. 1 Ziff. 5 |
| BE, NE, UR, FR, VD | dated historical parameters (BE 15'000/20'000 for 2022–2023; NE 2022 3'600/2'000; UR 2022 14'500; FR 2022 62'000 + 10'000, 4'000/20'000, 5'000/24'000; VD 2022 tranche 2'000) | law audit "Tax-year validity" |

Estimates and assumptions (no legal basis; DOCUMENT ONLY), with the inputs that resolve them:

| Assumption | Used when | Resolved by |
| --- | --- | --- |
| Insurance premiums 4'560 per adult (also adult children), 1'200 per minor child | premiums not entered, in jurisdictions deducting actual premiums (not AG, BS, FR: flat amounts) | `persons[].deductions.insurancePremiums`, `deductions.insurancePremiumsKids` |
| Pension contributions inferred from a positive earned income (higher "without contributions" amounts otherwise) | `pensionFund` not given | `persons[].pensionFund`, `pkDeduction` |
| Rent = 25 % of the net salaries (VD art. 39, ZG § 33 Ziff. 5) | rent not entered | `deductions.rentExpenses`, `housing` (ZG owners) |
| Children without ages: minors aged 10 (with `childrenUnder18`: adults aged 19) | `childrenAges` not entered | `childrenAges` |
| Adult children are in education, minors are not (TG 16+ tier) | `childrenInEducation` not entered | `childrenInEducation` |
| GR preschool under 7, SG school age from 5 (year-end age) | `childrenSchoolStage` not entered | `childrenSchoolStage` |
| Childcare total split equally between the children under 14 | `deductions.childcareCosts` | `childrenChildcareCosts` |
| VD: the taxpayer holds the full 0.5 quotient share of each child (art. 42a) | cohabiting parents | not an input |
| SZ: the entered children are those of the taxpayer's child deduction (single parent deduction) | unmarried with children | not an input |
| BE: a single person does not live with unrelated housemates (own household deduction) | relationship `s` | not an input |
| GE: the adult child's own fortune (reduces the charge) | adult children | not an input |
| Debt interest limit 50'000 (the law adds the taxable investment income) | always | not an input |
| UR: no 10 % part-time professional expenses; no secondary employment; second earner relief needs two salaries (assistance in the spouse's business not modelled) | always | not an input |

Conventions where the law is silent (kept, labelled in the code): percentages truncated to the franc (`percentFloor`); NE started CHF 1'000 steps; FR dependent adult children over 25 in education counted at 4'210; own care coordinated per child in LU, NW, ZG (VS: law).

Year coverage of law amounts (`lawAmount`: a key applies until the next key): NOT FOUND and continued from the previous version: FR child limit and low income 2023–2025 (2022 values), FR fortune before 2026 (2026 values), NE 2023–2025 (2022 values), UR 2023–2024 second earner threshold (2022 value), GE reduced child amount before 2026 (full amount), LU childcare maximum before 2026 (ESTV item; 2027: 20'300). Stable rules verified for their periods: OW low income limits since 2022, AG low income steps (archived version; repealed from 2027, AGS 2026/08-03), FR fortune 2027 (LICD revision of 7.10.2026: 110'600 / 131'600 −21'100 per 36'900, 57'800 / 79'000 −10'500 per 26'300), SH Entlastungsabzug 2022–2029, BE limits from 2024 and 2027 base 2'200/4'400. The ESTV deduction tables for 2027 are not published: 2027 calculations with gross / net incomes are rejected, the 2027 law amounts are prepared.

Not modeled: incapacity for work of adult children, education away from home, support and AHV/IV pensioner deductions, FR / VD / GE life insurance and savings interest parts, GE half charges, VS income and fortune conditions of supported children (directive 7.09), SZ assessment of the pending capital tax appeal (pension capital section).

### Pension fund estimate

Without an entered contribution (`pkDeduction`), the engine can estimate the employee's pension fund contribution from the gross salary (`estimateBvgEmployeeContribution` in `lib/taxes/socialSecurity.ts`) with the formula of the ESTV calculator: half of the BVG retirement credit of the age (7 / 10 / 15 / 18 %) on the coordinated salary, plus 3.5 % of the salary above the BVG upper limit at any age, rounded to the franc. Reference: [`data/fixtures/bvg/estv.json`](../data/fixtures/bvg/estv.json) (3'538 cases: 2010-2027, ages 17-70, salaries 20'000 to 1'000'000 with the limits of every year, single and married), generator `lib/taxes/estv/bvgFixtures.ts`, test [`bvgEstimate.test.ts`](../lib/taxes/test/bvgEstimate.test.ts), which also checks every person of the detailed sets above. Equal to ESTV except:

| Case | Ours | ESTV | Reason |
| --- | --- | --- | --- |
| Age under 18 or past the AHV reference age | no pension fund (default) | contributions at any age | BVG Art. 7 and 13: insured from the year after the 17th birthday to the reference age (`isBvgInsuredAge`; the year in which it is reached counts as insured). Without a sex it uses the reference age of men (65; women born up to 1963 reach it earlier, AHV 21). Continued insurance up to 70 (BVG Art. 33b) depends on the regulations and is not assumed: an entered contribution («Eigener Betrag», also CHF 0) records active coverage, «Keine Pensionskasse» no active coverage (ESTV circular 18a, 5.7 f) |
| Salary above 10 × the upper limit (2026: 907'200) | 3.5 % up to that salary | 3.5 % of the whole salary | BVG Art. 79c: the insurable salary is limited to ten times the upper limit |
| 2012 | limits 2011/2012: 20'880 / 24'360 / 83'520 / 3'480 | limits of 2013 (21'060 / 24'570 / 84'240 / 3'510) | BVV 2 Art. 3a, 5: adjusted 1.1.2011 and 1.1.2013, not 2012 |
| 2027 | 23'040 / 26'880 / 92'160 / 3'840 | limits of 2025/2026 (fixture of December 2026) | Federal Council 2.10.2026 (AHV/IV pension adjustment 2027) |

## Own home (2026)

Reference: ESTV detailed calculator with the budget entries for the imputed rental value, debt interest and maintenance, [`data/fixtures/home/2026.json`](../data/fixtures/home/2026.json): Zürich, Bern, Luzern, Zug, Lausanne, Genève, 5 households each. Test: [`estvHomeFixtures.test.ts`](../lib/taxes/test/estvHomeFixtures.test.ts), every difference pinned per case.

| Item | Result |
| --- | --- |
| All components | equal in 24 of 30 cases (ZH, LU, ZG, GE: all cases) |
| BE 250'000 | fortune taxes: ESTV applies the art. 66 limit with the yield of the home; not applied here, the other wealth (500'000) has a yield that is not an input |
| BE 200'000 (home only) | art. 66 applied: canton and municipality equal (the minimum of 2.4 ‰); ESTV shows a church fortune tax of 1 franc without a confession, ours 0 |
| VD 250'000 | maintenance: flat rate 7'200 > entered 2'000 deducted (ESTV: the entered costs for the canton) |
| VD 140'000 + 50'000, VD 200'000, VD 45'000 | the VD art. 42a / art. 42 differences of the gross income set |

## Pension capital (2026)

Reference: ESTV capital payment calculator (`API_calculateManyCapitalTaxes`), [`data/fixtures/capital/2026.json`](../data/fixtures/capital/2026.json): first municipality per canton, 22 cases per canton (single / married, capital 10'000 to 5'000'000, church members, children, registered partners, cohabiting). Rules: [legal register](legal-references.md#pension-capital-kapitalleistungen-aus-vorsorge), code `lib/taxes/pensionCapital/provider.ts`. Test: [`estvCapitalFixtures.test.ts`](../lib/taxes/test/estvCapitalFixtures.test.ts), every difference pinned per case in [`estvDeltas/capital/`](../lib/taxes/test/estvDeltas/capital/).

The fixture households have one beneficiary (person 1 by default) aged 65, male (ESTV `Gender: 1`, `AgeAtPayment: 65`). They do not test other ages or sexes (TI, VS) or two separately taxed spouse payments (BS, BL); those rules are checked by the official examples in [`officialExamples.test.ts`](../lib/taxes/pensionCapital/test/officialExamples.test.ts). Historical years: [Pension capital 2010–2025](#pension-capital-20102025).

| Item | Result |
| --- | --- |
| Federal tax | equal in all cases |
| Cantons equal to ESTV in all cases | AI, AR, BE, BL, GE, GL, GR, JU, LU, OW, SG, SZ, TG, VD, ZG |

Law or official practice applied, ESTV differs (measured, pinned in [`estvDeltas/capital/2026.json`](../lib/taxes/test/estvDeltas/capital/2026.json)):

| Canton | Component(s) | Example: ours vs ESTV | Cases (of 22) | Reason |
|---|---|---|---|---|
| AG | canton, city, church | m, 1 234 567, reformed: canton 38 401 vs 38 402, church 5 592 vs 5 593 | 12 (−1 CHF each) | [AG-StGV-29] StGV § 29 Abs. 1: simple tax rounded down to the franc after 30 % and the 1 % minimum (better supported reading; ESTV does not round). |
| BS | canton, city, church | m, 1 234 567, reformed: canton 47 758 vs 47 755, church 7 641 vs 0; s, 250 000, roman: church 1 340 vs 0 | 6 | [BS-StG-39] § 39 applied to the actual capital (published tarif from CHF 0; ESTV rounds down to 100); church tax: the church ordinances levy a percentage of the cantonal income tax (ESTV: none). |
| FR | canton, city | s, 10 000: canton 100 vs 0, city 65 vs 0 | 1 | Art. 39 al. 4 LICD exempts only a net capital "inférieur à 10'000"; the ESTV tarif data also exempts exactly 10 000. |
| NE | canton, city | s, 1 234 567: canton 52 409 vs 52 406, city 28 740 vs 28 739 | 3 | [NE-SCCO] official calculator: tarif on the original capital, last tranche rounded down to CHF 0.05 (ESTV: capital rounded down to 100). |
| NW | canton, city, church | m, 1 234 567: canton 22 152 vs 22 147, city 15 192 vs 15 189 | 13 (all with rate amount ≥ 166 000) | [NW-StG-40] Art. 40 Abs. 1 "2.75 Prozent für Einkommen ab Fr. 166'000" on the whole income (same as the ordinary income tax); ESTV continues the tarif table. |
| SH | canton, city, church | s, 1 234 567: canton 18 577 vs 18 576, city 28 110 vs 28 109 | 13 (+1 CHF; 13 city, 3 canton, 1 church components) | [SH-StG-38] Art. 38 Abs. 1 lit. n uniform 9.9 % above 210 100, families with the rate of the capital / 1.9; ESTV evaluates the table on the full capital. |
| SO | city | m, 1 234 567: city 36 296 vs 36 297 | 5 (−1 CHF each) | [SO-StG-44] § 44 Abs. 1 10.5 % of the whole income from 319 900; ESTV continues the table. |
| TI | canton, city | s, 500 000: canton 12 948 vs 12 871, city 11 783 vs 11 712 | 2 (the only cases between the 2 % and 3 % limits) | [TI-LT-35] tarif thresholds of Art. 35 LT (the ESTV export is shifted by +100). The annual benefit of the fixture (man 65: 50.77 ‰ by the federal table, ESTV 5.06 %) rounds to the same CHF 100 step in these cases. |
| UR | canton, city, church | s, 1 234 567: canton 23 456 vs 23 457, city 22 283 vs 22 284 | 4 (−1 CHF each) | [UR-StG-40] Art. 40 Abs. 2: capital rounded down to 100 for canton, municipality and church (ESTV: not rounded). |
| VS | canton, city | s, 1 234 567: canton 49 380 vs 49 383, city 49 380 vs 49 383; m, 5 000 000: canton 197 550 vs 197 560 | 13 (−1 to −10 CHF) | [VS-SCC] official SCC procedure: de-indexation truncated to the franc after each step, rate with 4 decimals, maximum 4 % of the rounded capital on the effective tax (SCC Agarn: city 49 380 for 1 234 567); family reduction max 2 450 (vs.ch; ESTV 2 440). |
| ZH | canton, city, church | s, 3 000 000: canton 211 356 vs 211 375, city 204 682 vs 204 700 | 7 (−2 to −19 CHF) | [ZH-ZStB-173.1] Rz 67 rate truncated to three decimals, Rz 71 simple state tax rounded down to the franc (ESTV: unrounded). |

Law applied, not measured against ESTV (no comparable fixture case; official example instead):

| Canton | Rule | Official example |
|---|---|---|
| TI | Each payment converted with its beneficiary's coefficient (federal table by age and sex), annuities summed, rounded once (Circolare 3/2009) | 700 000 man 51 + 300 000 woman 44 → annuity 34 217 (ESTV would use 5.06 % of 1 000 000 = 50 600) |
| VS | Federal table by age and sex of each beneficiary (SCC calculator) | Agarn 500 567, canton: man 65 16 402.40, woman 65 15 459.95, man 60 14 831.80, woman 60 14 159.15 (output in whole francs: 16 402, 15 460, 14 832, 14 159); city 20 020 (500 567), 49 380 (1 234 567); 10 099: canton 200, city 260 |
| BS, BL | Payments of the spouses taxed separately (BS § 39, BL § 36) | two payments of 100 000 = 2 × the tax of one payment of 100 000 |
| BL | Church tax of a family of more than one confession: the spouses and the children as a group one third each, a single parent and the children half each, the children's share by the number of children per confession ([agreement of the churches of 23 May 2000 § 1](https://www.ref-bl.ch/rechtstext/5.16), [BL-KirchG-8a]). Input `childrenConfessions`; ESTV has no confession of the children and returns the tax without a share of the children | Aesch, m, 500 000, reformed spouse, spouse and 2 children without confession: church 233 (ESTV 350); single reformed parent, 2 children without confession: 350 (ESTV 700) |
| GR | Annual amount 1/15 not rounded (Art. 40a) | Chur, s, 350 000: canton 6 061 (with the CHF 100 floor: 6 030) |
| FR 2022 | Art. 39 version 2022 (40k 2 %, 40k 3 %, 50k 4 %, 60k 5 %, rest 6 %, family deduction 5 000, exempt below 5 000, fixed rates) | 100 000 single: canton 2 800 |
| VD 2022–2025 | Art. 49: one fifth of the rates since 1.1.2022 (former definition: 0.33 of the ordinary tax) | – |
| VS 2022–2024 | Family reduction max 2 340 / 2 395 / 2 430 (2024: published schedule 2 430, SCC calculator 2 435: conflict) | – |

Conventions (law and official practice silent, ESTV behaviour kept): capital rounded down to 100 in TG; no rounding of the capital in SO, SG, BL, GE; amount after the family divisor rounded down to 100 in NW, SH, SZ; SZ annual amount rounded down to 100 and maximum of the unrounded capital; AI minimum on the capital as paid; TI individual annuities truncated to the franc; payable amounts output in whole francs (official: CHF 0.05 in ZH, VS, NE). Supported by general statutory rounding rules (cited in the code): capital floors in AR, AI, LU, NW, ZG, JU, FR, VD, SZ, ZH, VS, UR. SZ: the cap of 1.5 % (§ 38, version of 21.5.2025) is applied; the cantonal tax administration assesses with the former 2.5 % while an appeal is pending at the Federal Supreme Court.

Assumptions (DOCUMENT ONLY): without `childrenConfessions` the children follow their parents (BL: the children of a couple of two confessions half each, so the couple pays half per spouse, as ESTV; the agreement names no default); without `persons[].capital` the whole capital is received by person 1; without `sex` the male column of the conversion table is used (TI, VS); the age is the age at the end of the tax year (not the age at receipt); ages above 104 use the value of 104; NE: the cumulated amounts of the earlier tranches are those of the ESTV tarif data (whole francs), only the last tranche is rounded down to CHF 0.05.

## Pension capital 2010–2025

The pension capital taxes are calculated from 2010 (BL from 2014) with the provision in force in
each year (versions and sources: [legal register](legal-references.md#pension-capital-versions-20102026)).
Reference: the ESTV capital sets [`2013`](../data/fixtures/capital/2013.json),
[`2019`](../data/fixtures/capital/2019.json) and [`2022`](../data/fixtures/capital/2022.json)
(the 22 households per canton of 2026, `yarn fixtures <year> --capital`), every difference pinned
in [`estvDeltas/capital/`](../lib/taxes/test/estvDeltas/capital/).

| Set | Cases compared | Equal in all components | Pinned | Cantons equal to ESTV |
| --- | --- | --- | --- | --- |
| 2013 | 550 (BL: not supported, the 22 cases fail with the documented error) | 476 | 74 | AI, AR, BE, FR, GE, GL, JU, LU, NW, OW, SG, SO, SZ, TG, VD; federal tax |
| 2019 | 572 | 501 | 71 | AI, AR, BE, BL, FR, GE, GL, JU, LU, NW, OW, SG, SO, SZ, TG, VD; federal tax |
| 2022 | 572 | 509 | 63 | AI, AR, BE, BL, FR, GE, GL, GR, LU, NW, OW, SG, SO, SZ, TG, VD; federal tax |

The sets confirm the historical rules where ESTV follows the law: ZH 1/10 until 2021, AG 40 %
without a minimum until 2013, NW 2/5 with min 0.8 % until 2020, SZ max 2 % and one tarif until 2014,
SG stepped rates until 2015, VS without the family reduction until 2015 and 2 340 from 2016, NE
55 % until 2020, AI 1/4 from 2011, VD 1/3 until 2021, GR limits of the spouses until 2020. The
differences are those of 2026 (AG, BS, NE, SH, UR, VS, ZH: the reasons of the table above; TI: the
federal conversion table, man 65 = 50.77 ‰ vs ESTV 5.06 %, another CHF 100 step where no limit
applies) and:

| Canton | Years | Example: ours vs ESTV | Reason |
| --- | --- | --- | --- |
| GR | 2013, 2019 | c, 1 child, 123 456: canton 2 469 vs 1 852 | [GR-StG-40a] until 2020 the minimum of 1.5 % (max 2.6 %) is for spouses only; a cohabiting parent has the divisor 1.9 but the minimum of the others, 2 %. ESTV: the spouses' limits |
| JU | 2022 | c, 1 child, 123 456: canton 4 451 vs 4 463 | [JU-LI-37] ESTV taxes cohabiting parents with its concubinage table, whose tranche is 53 200 (ADLI 2020–2022: 53 600, the table of the others) |
| ZG | 2013, 2019, 2022 | s, 50 000 (2013): canton 499 vs 500; m, 100 000 (2022): 975 vs 974 | ±1 CHF in both directions, not reproduced by any rounding of the simple tax of the law (tarif unchanged 2012–2022; 2026 equal): ESTV rounding of these years, accepted for 2010–2022 |

Not covered by an ESTV set (law applied, tested by rule): BE 2010 (law brackets: the ESTV data
have no family table and two wrong bracket widths), JU 2012 (law brackets: the ESTV data lack the
table of the others), VS 2023 (family reduction max 2 340 by the law; the SCC calculator shows
2 395). Not supported: BL 2010–2013 (conversion table of § 36 not found; the API answers HTTP 400).
Not modelled: GE art. 41 al. 4 (from 2024, 55.56 % for a single parent sharing custody).
