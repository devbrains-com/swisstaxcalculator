# Differences to the ESTV tax calculator

This calculator is tested against the official tax calculator of the Swiss Federal Tax
Administration (ESTV, https://swisstaxcalculator.estv.admin.ch) with more than 5'000 reference
cases (`data/fixtures/`, test `lib/taxes/test/estvFixtures.test.ts`). In all cases listed below the
result differs **on purpose**: the cantonal law (or an official publication of the cantonal tax
administration) is unambiguous and the ESTV calculator does not follow it. In these cases the
**law is applied**.

Every difference lists:

- **Law**: link to the official legal text (and the place in this repository where the text is
  quoted with its reference ID, see [legal-references.md](legal-references.md)).
- **Our implementation**: where the rule is implemented.
- **ESTV calculator**: what the ESTV calculator does instead, and the size of the difference.

**Tests:** every difference has its own E2E test with the value required by the law (taken from
an official source or computed independently from the legal formula):
[`lib/taxes/test/estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts) (test names
are numbered like the sections below). In the comparison with the ESTV reference cases the
differences are accepted only within narrow conditions, each with its reference ID
([`lib/taxes/test/estvKnownDeviations.ts`](../lib/taxes/test/estvKnownDeviations.ts)); any other
deviation from the ESTV calculator makes the tests fail.

**Rounding:** the rounding of the taxable income and fortune follows the law of each canton (the
ESTV calculator does the same except in UR), see the table in
[legal-references.md](legal-references.md#round-rounding-before-applying-the-tarif) and
[tax-rules/rounding.md](tax-rules/rounding.md). Legally prescribed roundings of the calculation
(VS rate, TG rate, AG simple tax) are applied as listed below.

Research notes with quotes, validations and the cantonal calculators used as cross-checks:
[`docs/tax-rules/`](tax-rules/).

## Overview

| # | Canton | Topic | Our calculation (law) | ESTV calculator | Typical difference |
| --- | --- | --- | --- | --- | --- |
| 1 | TI | Personal tax | 40 CHF per person | 20 CHF in most municipalities | +20 CHF per person |
| 2 | TI | Income tarif 2026 / 2027 | thresholds of Art. 35 LT | thresholds shifted by +100 CHF | up to ~15 CHF cantonal / municipal tax |
| 3 | FR | Income tax rate | stepped scale of the official barème, minimal rate for families | rate interpolated linearly | a few CHF (2022 / 2024 families with low income: up to ~100 CHF) |
| 4 | GE | Cantonal income tax | 12 % reduction including the aide à domicile centime (× 1.3068) | centime not reduced (× 1.308) | −5 to −250 CHF |
| 5 | VS | Family rebate for cohabiting couples | no rebate | rebate granted to cohabiting couples with children | several hundred CHF |
| 6 | VS | Calculation method of the indexed tarif | official method: truncation per step, rate with 4 decimals | exact division, rate not rounded | ±1 CHF |
| 7 | VD | Child cap of the quotient familial | thresholds of the official instructions (212'900 + 23'600 per child) | 200'900 + 22'300 per child | up to several hundred CHF (incomes above ~200'000 with children) |
| 8 | LU | Maximum burden of the fortune taxes | max. 3.0 ‰ of the taxable fortune (2020–2023: 3.5 ‰) | not applied | a few to several hundred CHF (high church / municipal rates) |
| 9 | UR | Rounding of the taxable amounts | income down to 100, fortune down to 1'000 | no rounding | < 10 CHF |
| 10 | SH | Income above 210'100 | uniform 9.9 % of the whole income | tarif table continued | ≤ 6 CHF |
| 11 | SG, NW, AR, SZ, SO | Income above the last bracket | top rate on the whole income | tarif table continued | ≤ 40 CHF |
| 12 | GR | Fortune | not rounded, 1.7 ‰ of the whole fortune above the last bracket | rounded down to 1'000 | ≤ 2 CHF |
| 13 | AG | Simple cantonal income tax | rounded down to the franc | not rounded | ≤ 1 CHF |
| 14 | SH, TG | Tax credit per child | deducted (`taxesTotalNet`), limited to the tax amount | reported separately (TaxCredit), not deducted from TotalTax | presentation only |
| 15 | BS | Fortune tax for low incomes | reduced by 75 / 50 / 25 % | not verified whether applied | up to 75 % of the fortune tax |
| 16 | SO, VS | Personal tax of single municipalities | official municipal lists | ESTV data | Däniken (SO) 2026: −10 CHF; Evolène (VS) 2026: −4 CHF |
| 17 | TG | Rate for married couples / single parents | rate of half the income rounded to 4 decimals | rate not rounded | ≤ 1 CHF |

## Details

### 1. TI – Personal tax 40 CHF per person

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "1."
- **Law:** Legge tributaria (LT) Art. 290: "L'imposta personale ammonta a 40 franchi l'anno. I
  coniugi devono ciascuno l'intera imposta personale."
  [m3.ti.ch – LT](https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580) ·
  in the repo: [legal-references.md `[TI-LT-290]`](legal-references.md#ti-lt-290-ti-personal-tax-40-chf-per-person),
  [tax-rules/fr-so-gr-ti.md (TI-5)](tax-rules/fr-so-gr-ti.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getStatutoryPersonalTax`,
  used in [`lib/taxes/personnel/index.ts`](../lib/taxes/personnel/index.ts)
- **ESTV calculator:** 20 CHF per person in 96 of 100 municipalities (40 in 4), in all years checked.

### 2. TI – Income tarif thresholds 2026 / 2027

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "2."
- **Law:** LT Art. 35 lists per bracket the tax at the upper bound ("fino a 12'500 → 20.00; da
  12'600 a 17'400 5.232 % → 276.40 ..."); 2026 uses the brackets of 2025, only the top rate changes
  (Art. 309g/h). [m3.ti.ch – LT](https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580),
  confirmed by the [official TI calculator](https://www4.ti.ch/dfe/dc/sportello/calcolatori-dimposta/iors) ·
  in the repo: [`[TI-LT-35]`](legal-references.md#ti-lt-35-ti-income-tarif-2026--2027),
  [tax-rules/fr-so-gr-ti.md (TI-1)](tax-rules/fr-so-gr-ti.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getTarifThresholdCorrection`,
  applied in [`lib/taxes/tarif/provider.ts`](../lib/taxes/tarif/provider.ts) `getTaxTarifTable`
- **ESTV calculator:** the ESTV export (and calculator) 2026 / 2027 has all thresholds shifted by
  +100 CHF (e.g. single 120'000: TI calculator 11'334.50 simple tax, ESTV 11'321).

### 3. FR – Stepped income tax scale

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "3."
- **Law:** LICD Art. 37 al. 1: rate "fixé par classes, selon un barème détaillé"; al. 3: families
  are taxed at the rate of 50 % of the income, "le taux minimal reste applicable".
  [bdlf.fr.ch – LICD 631.1](https://bdlf.fr.ch/app/fr/texts_of_law/631.1),
  official barème: [fr.ch document 491766](https://www.fr.ch/document/491766) ·
  in the repo: [`[FR-LICD-37]`](legal-references.md#fr-licd-37-fr-income-tax-scale),
  [tax-rules/fr-so-gr-ti.md (FR-1, FR-2)](tax-rules/fr-so-gr-ti.md),
  official barème 2023 as test fixture: [`data/fixtures/official/fr-income-2023.json`](../data/fixtures/official/fr-income-2023.json)
  (test [`lib/taxes/test/officialFr.test.ts`](../lib/taxes/test/officialFr.test.ts), all 4'091 rows match)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `isSteppedRateScale`,
  [`lib/taxes/tarif/index.ts`](../lib/taxes/tarif/index.ts) `getSteppedScaleRate`
- **ESTV calculator:** interpolates the rate linearly (a few CHF); in 2022 and 2024 families with
  an income of 5'200–10'399 CHF get no tax instead of the minimal rate of 1 %.

### 4. GE – 12 % reduction of the cantonal income tax

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "4."
- **Law:** LDIRPP (D 3 06) Art. 1: "L'impôt direct sur le revenu des personnes physiques, à
  l'exception des centimes additionnels communaux, est diminué de 12%." LCACant Art. 2: 47.5
  cantonal centimes and 1 centime for the aide à domicile. Cantonal income tax = simple tax ×
  (1 + 0.475 + 0.01) × 0.88. [ESTV cantonal sheet GE (quotes both laws)](https://www.estv2.admin.ch/stp/kb/ge-fr.pdf),
  [silgeneve.ch](https://silgeneve.ch/legis/data/rsg_d3_08.htm) ·
  in the repo: [`[GE-LDIRPP-1]`](legal-references.md#ge-ldirpp-1-ge-reduction-of-the-income-tax-and-centimes-additionnels),
  [tax-rules/vs-ge.md](tax-rules/vs-ge.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getCantonIncomeTaxRate`
- **ESTV calculator:** does not reduce the aide à domicile centime (× 1.308), cantonal income tax
  0.15 % higher.

### 5. VS – No family rebate for cohabiting couples

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "5."
- **Law:** LF VS Art. 32 al. 3 lit. c: "Les déductions prévues aux lettres a et b ne sont pas
  accordées aux personnes vivant en union libre." [lex.vs.ch – LF 642.1](https://lex.vs.ch/app/fr/texts_of_law/642.1),
  [ESTV cantonal sheet VS](https://www.estv2.admin.ch/stp/kb/vs-fr.pdf) ·
  in the repo: [`[VS-LF]`](legal-references.md#vs-lf-vs-income-tax), [tax-rules/vs-ge.md](tax-rules/vs-ge.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `isFamilyTaxRebateEligible`,
  used in [`lib/taxes/factor/index.ts`](../lib/taxes/factor/index.ts)
- **ESTV calculator:** grants the family rebate (35 %, min. 680, max. 4'900 CHF) to cohabiting
  couples with children.

### 6. VS – Official calculation method of the indexed tarif

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "6."
- **Law / official method:** vs.ch "Calcul de l'impôt cantonal / communal": the income is brought
  back to 100 % in steps of 10 % "au franc près sans arrondir et sans décimales", the rate is
  calculated with 4 decimals (Art. 32 al. 4 / Art. 178 al. 5 LF).
  [Calcul IC](https://www.vs.ch/documents/508074/628286/Calcul_IC_site_FR.pdf/1b3253e2-8f6c-9115-a982-4b0c1fa4a2d8),
  [Calcul COM](https://www.vs.ch/documents/508074/628286/Calcul_COM_site_FR.pdf/22b1b25c-608c-2163-17a2-4d616b786ab0) ·
  in the repo: [`[VS-LF]`](legal-references.md#vs-lf-vs-income-tax)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getIndexedRateIncome`, `indexedRateDecimals`
- **ESTV calculator:** divides exactly and does not round the rate (±1 CHF).

### 7. VD – Child cap of the quotient familial

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "7."
- **Law:** LI VD Art. 43 al. 3; VD "Instructions générales 2025" (code 820): above 212'900 CHF
  (1 child), 236'500 (2), 260'100 (3), ... the effect of the parts for children is limited.
  [Instructions générales 2025](https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2025.pdf) ·
  in the repo: [`[VD-LI-43]`](legal-references.md#vd-li-43-vd-quotient-familial), [tax-rules/vd-ne-ju.md](tax-rules/vd-ne-ju.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getQuotientChildCapThreshold`,
  [`lib/taxes/tarif/index.ts`](../lib/taxes/tarif/index.ts) (rate method)
- **ESTV calculator:** uses thresholds of 200'900 + 22'300 per child (≈ 0.944 of the published
  values) in 2025 and 2026. The 2026 instructions are not published yet, the 2025 values are used.

### 8. LU – Maximum burden of the fortune taxes

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "8."
- **Law:** StG LU § 62 Abs. 2: "Der Gesamtbetrag der Vermögenssteuer des Staates, der Einwohner-
  und der Kirchgemeinden darf 3,0 Promille des im Kanton Luzern steuerbaren Vermögens nicht
  übersteigen." § 259c: 3,5 Promille in 2020–2023. [srl.lu.ch – StG 620](https://srl.lu.ch/app/de/texts_of_law/620) ·
  in the repo: [`[LU-StG-62]`](legal-references.md#lu-stg-62-lu-maximum-burden-höchstbelastung),
  [tax-rules/lu-sh-bl-ur.md](tax-rules/lu-sh-bl-ur.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getMaximumFortuneTaxBurden`,
  applied in [`lib/taxes/factor/index.ts`](../lib/taxes/factor/index.ts)
- **ESTV calculator:** applies the income cap (§ 62 Abs. 1) but not the fortune cap (affects
  municipalities with high Steuerfüsse, especially church members).

### 9. UR – Rounding of the taxable income and fortune

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "9."
- **Law:** StG UR Art. 40 Abs. 2: "Das steuerbare Einkommen wird für die Steuerberechnung auf die
  nächsten 100 Franken abgerundet." Art. 55 Abs. 3: fortune "auf die nächsten 1'000 Franken".
  [rechtsbuch.ur.ch – StG 3.2211](https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211) ·
  in the repo: [`[UR-StG-40-55]`](legal-references.md#ur-stg-40-55-ur-rounding),
  [`[ROUND]`](legal-references.md#round-rounding-before-applying-the-tarif), [tax-rules/rounding.md](tax-rules/rounding.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getTaxableAmountRounding`
- **ESTV calculator:** does not round in UR. In all other cantons the ESTV calculator follows the
  cantonal rounding rules (see [tax-rules/rounding.md](tax-rules/rounding.md)).

### 10. SH – Uniform rate of 9.9 % above 210'100

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "10."
- **Law:** StG SH Art. 38 Abs. 1 lit. n: "Für Einkommen über Fr. 210'100.00 beträgt der Steuersatz
  einheitlich 9.9 Prozent". [rechtsbuch.sh.ch – StG 641.100](https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100) ·
  in the repo: [`[SH-StG-38]`](legal-references.md#sh-stg-38-sh-tarif-above-210100)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `isTopRateAppliedToWholeIncome`,
  [`lib/taxes/tarif/index.ts`](../lib/taxes/tarif/index.ts) `getTopBracket`
- **ESTV calculator:** continues the tarif table on the full income (≤ 6 CHF).

### 11. SG, NW, AR, SZ, SO – Top rate on the whole income

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "11."
- **Law:**
  - SG StG Art. 50 Abs. 2 ("für das ganze Einkommen 8,5 Prozent"):
    [gesetzessammlung.sg.ch – StG 811.1](https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1)
  - NW StG Art. 40 Abs. 1 Ziff. 18 ("2.75 Prozent für Einkommen ab Fr. 166'000.–"):
    [gesetze.nw.ch – StG 521.11](https://gesetze.nw.ch/app/de/texts_of_law/521.11)
  - AR StG Art. 39 Abs. 1 Ziff. 12 ("2,60 Prozent des steuerbaren Einkommens"):
    [ar.clex.ch – StG 621.11](https://ar.clex.ch/app/de/texts_of_law/621.11)
  - SZ StG § 36 / § 36a ("für das ganze Einkommen 3.65 / 5 Prozent"):
    [sz.ch – StG 172.200](https://www.sz.ch/public/upload/assets/29694/172_200.pdf)
  - SO StG § 44 Abs. 1 ("ab 319'900 beträgt die Steuer 10,50 % des gesamten Einkommens"):
    [bgs.so.ch – StG 614.11](https://bgs.so.ch/app/de/texts_of_law/614.11)
  - in the repo: [legal-references.md](legal-references.md#sg-stg-50-nw-stg-40-ar-stg-39-sz-stg-36-so-stg-44-top-rate-on-the-whole-income),
    [tax-rules/zh-be-sz-ow-nw-gl-zg-bs-ar-ai-sg-ag-tg.md](tax-rules/zh-be-sz-ow-nw-gl-zg-bs-ar-ai-sg-ag-tg.md),
    [tax-rules/fr-so-gr-ti.md (SO-2)](tax-rules/fr-so-gr-ti.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `isTopRateAppliedToWholeIncome`,
  [`lib/taxes/tarif/index.ts`](../lib/taxes/tarif/index.ts) `getTopBracket` (threshold taken from the tarif of the year)
- **ESTV calculator:** continues the tarif table (NW up to ~35 CHF, SG ~10 CHF, AR / SO ~4 CHF,
  SZ ~1 CHF at high incomes).

### 12. GR – Fortune not rounded, 1.7 ‰ of the whole fortune

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "12."
- **Law:** StG GR Art. 64 lit. h: 1.7 ‰ for the whole fortune above the last bracket; the law
  contains no rounding rule (the official GR calculator computes with the exact fortune).
  [gr-lex.gr.ch – StG 720.000](https://www.gr-lex.gr.ch/app/de/texts_of_law/720.000) ·
  in the repo: [`[GR-StG-64]`](legal-references.md#gr-stg-64-gr-fortune-tax),
  [tax-rules/fr-so-gr-ti.md (GR-3, GR-4)](tax-rules/fr-so-gr-ti.md)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getTaxableAmountRounding`, `isTopRateAppliedToWholeIncome`
- **ESTV calculator:** rounds the fortune down to 1'000 (≤ 2 CHF).

### 13. AG – Simple cantonal income tax rounded down to the franc

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "13."
- **Law:** StGV AG § 29 Abs. 1: "Bei der Einkommenssteuer sind die Beträge der einfachen
  Kantonssteuer auf den nächsten Franken abzurunden."
  [gesetzessammlungen.ag.ch](https://gesetzessammlungen.ag.ch/app/de/texts_of_law/651.100),
  [ESTV cantonal sheet AG](https://www.estv2.admin.ch/stp/kb/ag-de.pdf) ·
  in the repo: [`[AG-StGV-29]`](legal-references.md#ag-stgv-29-ag-rounding-of-the-simple-tax)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `isSimpleIncomeTaxRoundedDownToFranc`
- **ESTV calculator:** not rounded (≤ 1 CHF).

### 14. SH, TG – Tax credit per child

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "14."
- **Law:** SH StG Art. 192a (320 CHF per child, [ESTV cantonal sheet SH](https://www.estv2.admin.ch/stp/kb/sh-de.pdf));
  TG StG § 188a Abs. 2–3, § 203a, StV § 46c (100 CHF per child, no payout, "separat auszuweisen",
  [rechtsbuch.tg.ch – StG 640.1](https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1)) ·
  in the repo: [`[SH-StG-192a] [TG-StG-188a]`](legal-references.md#sh-stg-192a-tg-stg-188a-tax-credits-per-child)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getChildTaxCredit`,
  [`lib/taxes/income/index.ts`](../lib/taxes/income/index.ts): result fields `taxesCredit` and
  `taxesTotalNet` (`taxesTotal` stays the gross sum like the ESTV TotalTax)
- **ESTV calculator:** reports the credit as TaxCredit (also when no tax is due) and does not
  deduct it from TotalTax. The amounts are identical; we limit the credit to the cantonal,
  municipal and church taxes.

### 15. BS – Fortune tax reduction for low incomes

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "15."
- **Law:** StG BS § 51 Abs. 1: for taxable incomes up to 14'000 CHF (20'000 CHF for married couples
  or with children) the fortune tax is reduced by 75 % (fortune up to 100'000), 50 % (up to
  200'000), 25 % (up to 400'000).
  [gesetzessammlung.bs.ch – StG 640.100](https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100) ·
  in the repo: [`[BS-StG-51]`](legal-references.md#bs-stg-51-bs-fortune-tax-reduction-for-low-incomes)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getLowIncomeFortuneTaxReduction`
- **ESTV calculator:** not covered by the reference cases, unknown whether applied.

### 16. SO, VS – Personal tax of single municipalities

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "16."
- **Source:** official municipal lists instead of the ESTV data:
  SO "Statistische Mitteilung Steuern und Gebühren" ([2026](https://so.ch/fileadmin/internet/vwd/vwd-agem/pdf/Gemeindefinanzen/Statistik/2026/Statistische_Mitteilung_Steuern_und_Gebuehren_2026_V3.0.pdf)),
  Evolène: [bulletin communal décembre 2025](https://www.commune-evolene.ch/data/documents/actualites/AP/CommuneEvolene_bulletininfo_dcembre2025_PROD.pdf) ·
  in the repo: [`[PERS-ESTV]`](legal-references.md#pers-estv-estv-brochure-personalsteuer--kopfsteuer),
  [tax-rules/personal-taxes-per-year.md](tax-rules/personal-taxes-per-year.md)
- **Our implementation:** data `data/raw/<year>/personalTaxes.json` (parsed to
  `data/parsed/<year>/personalTaxes.json`), [`lib/taxes/personnel/`](../lib/taxes/personnel/)
- **ESTV calculator:** Däniken (SO) 2026: 60 CHF instead of 50 CHF (ESTV itself shows 50 CHF in
  2022 and 2024); Evolène (VS) 2026: 24 CHF instead of 20 CHF.

### 17. TG – Rate of half the income with 4 decimals

- **Test:** [`estvDifferences.test.ts`](../lib/taxes/test/estvDifferences.test.ts), test "17."
- **Law / official practice:** TG StG § 37 Abs. 2 and Steuerpraxis StP 37 Nr. 1 Ziff. 4.2: the rate
  of half the income is rounded to 4 decimals and applied to the taxable income (example 120'000:
  4.7917 % → 5'750.05).
  [steuerpraxis.tg.ch – StP 37 Nr. 1](https://steuerpraxis.tg.ch/steuerpraxis/2026-09/stp-37-nr-1-berechnung-einkommenssteuer),
  [rechtsbuch.tg.ch – StG 640.1](https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1) ·
  in the repo: [`[TG-StP-37]`](legal-references.md#tg-stp-37-tg-rate-for-married-couples-and-single-parents)
- **Our implementation:** [`lib/taxes/cantonRules.ts`](../lib/taxes/cantonRules.ts) `getSplittingRateDecimals`,
  [`lib/taxes/tarif/index.ts`](../lib/taxes/tarif/index.ts) (rate method)
- **ESTV calculator:** rate not rounded (≤ 1 CHF).

## Rules where we follow the ESTV calculator

No legal source was found for these rules, the behavior of the ESTV calculator is applied (see
[legal-references.md – Rules taken from the ESTV calculator](legal-references.md#rules-taken-from-the-estv-calculator-no-legal-source-found)):

- splitting method per canton (tax of the divided income, rate method, exact division);
- no rounding of the taxable income in SO, GR, GE and of the fortune in SO, GE (the laws contain
  no rounding rule, ESTV does not round);
- BL: reduction of the fortune by 7'500 CHF per child for the reformed / christ catholic church tax;
- NE, GE: 10 CHF church personal tax for church members;
- ZG: family tarif for cohabiting parents (§ 35 Abs. 2 StG ZG is ambiguous).

## Not modeled (neither here nor in the ESTV calculator)

Rules that need inputs other than the taxable income and fortune (e.g. the wealth yield, the net
income or the children's confession): BE Art. 66 and BS § 52 (fortune tax limited by the wealth
yield), AG § 56, TI Art. 49a (wealth tax brake on request), real estate minimum taxes (NW, OW) and
church taxes of mixed-confession families depending on the children's confession (SZ, ZG, SO).
See [legal-references.md](legal-references.md#rules-which-cannot-be-modeled-with-the-inputs-taxable-income--fortune).
