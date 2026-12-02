# Legal references

Register of the legal bases of the tax rules implemented in `lib/taxes/`. Every rule in the code
that is not part of the ESTV export data (tarifs, factors, deductions) references an ID of this
register (e.g. `[TI-LT-290]`).

**Principle:** where the law (or an official publication of the tax administration) is
unambiguous, the law is applied, even if the official ESTV calculator
(swisstaxcalculator.estv.admin.ch) deviates. Rules without a legal source found are taken from the
ESTV calculator and marked as such. Deviations of the ESTV calculator are listed at the end and in
`lib/taxes/test/estvKnownDeviations.ts`.

Detailed research notes with validations against the ESTV calculator: `docs/tax-rules/`.

## Federal (Bund)

### [FED-DBG-36-2BIS] Reduction of the federal tax per child

- DBG Art. 36 Abs. 2bis: the tax amount of the parents' tarif is reduced per child; DBG Art. 36
  Abs. 3: amounts below CHF 25 are not levied.
- Amounts (indexed by the ordinances on the cold progression): 2022: 251 (ESTV Kreisschreiben
  Nr. 30), 2023: 255 (AS 2022 575), 2024: 259 (AS 2023 493), 2025 and 2026: 263 (AS 2024 479),
  2027: 264 (ordinance of 11.9.2026, SR 642.119.2 version 2027).
- https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_36
- https://www.fedlex.admin.ch/eli/oc/2022/575/de, https://www.fedlex.admin.ch/eli/oc/2023/493/de,
  https://www.fedlex.admin.ch/eli/oc/2024/479/de, https://www.fedlex.admin.ch/eli/cc/2026/486/de
- Code: `lib/taxes/income/index.ts` (`bundTaxReductionPerChild`)

## Personal tax (Personal-/Kopfsteuer)

### [PERS-ESTV] ESTV brochure "Personalsteuer – Kopfsteuer"

- Overview of all cantons (amounts, married couples, exemptions), editions 2022–2025.
- https://www.estv2.admin.ch/stp/sm/personalsteuer-de-fr.pdf (2025),
  https://www.estv2.admin.ch/stp/sm/2024/personalsteuer-de-fr.pdf (and /2023/, /2022/)
- Per year 2022–2027 in `data/raw/<year>/personalTaxes.json` (details and sources:
  `docs/tax-rules/personal-taxes-per-year.md`):
  - canton amounts and married rules from the laws / ESTV brochures (unchanged 2022–2027, VS
    art. 177 LF: mandatory 12–24 until 2024, optional up to 24 since 2025);
  - SO municipal amounts from the official yearly "Statistische Mitteilung Steuern und Gebühren"
    (2022–2026), e.g. https://so.ch/fileadmin/internet/vwd/vwd-agem/pdf/Gemeindefinanzen/Statistik/2026/Statistische_Mitteilung_Steuern_und_Gebuehren_2026_V3.0.pdf;
  - VD "impôt personnel fixe" per commune from the official vd.ch tables (2023–2027);
  - VS (24 CHF; Evolène 20 CHF from 2026), SO church parish amounts (probed per year 2022–2026; the
    official municipal amounts match the ESTV calculator in all SO municipalities) and the GE / NE
    church amounts from the ESTV calculator (no official list).
  - 2027 values not yet published reuse the 2026 values.
- `yarn importdata <year> --download-personal-taxes` probes the ESTV calculator as a fallback.
- Code: `lib/taxes/personnel/`, `lib/taxes/dataDownloader.ts`

### [TI-LT-290] TI personal tax 40 CHF per person

- Legge tributaria TI Art. 290: "L'imposta personale ammonta a 40 franchi l'anno. I coniugi devono
  ciascuno l'intera imposta personale."
- https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580
- ESTV calculator deviation: 20 per person in most municipalities.
- Code: `lib/taxes/cantonRules.ts` (`getStatutoryPersonalTax`)

### [UR-StG-59] UR Kopfsteuer

- UR StG Art. 59 / Art. 1: Einwohnergemeinde 70 CHF (the spouse living in undivided marriage is
  exempt), members of a recognised church additionally 30 CHF (once per household). Recognised
  churches: roman catholic and evangelical reformed (Kantonsverfassung Art. 7); the ESTV calculator
  also charges christ catholics.
- https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211
- Code: personal tax data (`data/parsed/<year>/personalTaxes.json`)

### Other cantons

- ZH StG §§ 199–200: 24 CHF, spouses each the full amount.
- LU StG §§ 230–232: 50 CHF, married couples together once (https://srl.lu.ch/app/de/texts_of_law/620).
- NW: 50 CHF, spouse exempt. SH: 30 canton + 30 municipality, spouse exempt.
- SO: canton 30 CHF per person plus municipal / church parish amounts.
- VD: max. 10 CHF per municipality, 50 % exemption for each spouse. VS: max. 24 CHF, one spouse exempt.
- GE LCP art. 374–375: 25 CHF per household (https://silgeneve.ch/legis/data/rsg_d3_05.htm).
- NE: no personal tax; the 10 CHF shown by ESTV for church members is the base amount of the
  contribution ecclésiastique (no legal text found, taken from ESTV).

### Personal tax: adults only

- The personal tax is due by adults (TI LT Art. 290 cpv. 1 "hanno compiuto il 18.mo anno di età",
  LU StG § 230 Abs. 2, ESTV brochure "volljährig"): persons under 18 do not pay it.
- Code: `lib/taxes/cantonRules.ts` (`personalTaxMinimumAge`), `lib/taxes/personnel/index.ts`

### [TI-LT-38] TI pension capital

- LT TI Art. 38 cpv. 2 (in force since 1.1.2024): rate of the corresponding annual pension, "ritenuto
  un'aliquota minima del 2 per cento e un'aliquota massima del 3 per cento".
  https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/12086
- Code: `lib/taxes/pensionCapital/provider.ts` (`pensionCreditTaxDefinitionOverrides`)

## Rounding of the taxable amounts

### [ROUND] Rounding before applying the tarif

The ESTV calculator does not apply a global rule: it rounds per canton and follows the cantonal law
in 25 of 26 cantons (exception UR). Details and sources: `docs/tax-rules/rounding.md`.

| Canton | Income | Fortune | Legal basis |
| --- | --- | --- | --- |
| BE | 100 | 1'000 | StG Art. 42 Abs. 4 / Art. 65 Abs. 4 |
| LU | 100 | 1'000 | StG § 57 Abs. 3 / § 60 Abs. 2 |
| UR | 100 | 1'000 | StG Art. 40 Abs. 2 / Art. 55 Abs. 3 (ESTV does not round) |
| SZ | 100 | 1'000 | StG § 36 Abs. 3 / § 48 Abs. 2 |
| OW | 100 | 1'000 | StG Art. 38 Abs. 2 / Art. 55 Abs. 2 |
| NW | 100 | 1'000 | StV § 80 |
| GL | 100 | 1'000 | tarif in steps of 100 / StG Art. 46 Abs. 2 |
| ZG | 100 | 1'000 | VO § 43 Abs. 1 |
| FR | 100 | 1'000 | LICD Art. 37 al. 4 / Art. 62 al. 2 |
| BS | 100 | 1'000 | StG § 36 Abs. 3 / § 50 Abs. 3 |
| SH | 100 | 1'000 | StG Art. 38 Abs. 4 / Art. 49 Abs. 1 |
| AR | 100 | 1'000 | StG Art. 39 Abs. 2 / Art. 52 Abs. 3 |
| AI | 100 | 1'000 | StG Art. 38 Abs. 5 / Art. 45 Abs. 3 |
| SG | 100 | 1'000 | practice / StG Art. 65 Abs. 2 |
| AG | 100 | 1'000 | StG § 43 Abs. 3 / § 55 Abs. 2 |
| TI | 100 | 1'000 | LT Art. 35 cpv. 3 / Art. 49 cpv. 3 |
| VD | 100 | 1'000 | LI Art. 46 / Art. 59 al. 3 |
| VS | 100 | 1'000 | LF art. 32 al. 2 / art. 60 al. 2 |
| NE | 100 | 1'000 | LCdir art. 40 al. 4 / art. 53 al. 4 |
| JU | 100 | 1'000 | LI art. 150 |
| ZH, BL, TG | 100 | 1'000 | no rule in the law, administrative practice (ESTV) |
| SO, GR, GE | none | none | no rounding rule in the law (GR: official calculator does not round the fortune; ESTV rounds it) |

- Code: `lib/taxes/cantonRules.ts` (`getTaxableAmountRounding`)

### [UR-StG-40-55] UR rounding

- UR StG Art. 40: "Das steuerbare Einkommen wird für die Steuerberechnung auf die nächsten 100
  Franken abgerundet." Art. 55: "Das steuerbare Vermögen wird für die Steuerberechnung auf die
  nächsten 1'000 Franken abgerundet."
- https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211
- ESTV calculator deviation: no rounding.

## Cantonal rules

### [LU-StG-62] LU maximum burden (Höchstbelastung)

- LU StG § 62 Abs. 1: "Der Gesamtbetrag der Einkommenssteuer des Staates, der Einwohner- und der
  Kirchgemeinden darf 22,8 Prozent (Tarif nach § 57 Abs. 1) beziehungsweise 22,4 Prozent (Tarif nach
  § 57 Abs. 2) des im Kanton Luzern steuerbaren Einkommens nicht übersteigen."
- § 62 Abs. 2: fortune taxes max. 3,0 Promille of the taxable fortune; § 259c: 3,5 Promille in the
  tax years 2020–2023.
- https://srl.lu.ch/app/de/texts_of_law/620
- ESTV calculator deviation: the fortune cap (Abs. 2) is not applied.
- Code: `lib/taxes/cantonRules.ts` (`getMaximumIncomeTaxBurden`, `getMaximumFortuneTaxBurden`)

### [SH-StG-38] SH tarif above 210'100

- SH StG Art. 38 Abs. 1 lit. n: "Für Einkommen über Fr. 210'100.00 beträgt der Steuersatz
  einheitlich 9.9 Prozent" (unchanged in the 2027 version). For married couples the rate of the
  income divided by 1.9 applies (rate method).
- https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100
- ESTV calculator deviation: continues the tarif table on the full income (< 3 CHF at 1.2M).
- Code: `lib/taxes/cantonRules.ts` (`getUniformRateAboveThreshold`)

### [SG-StG-50] [NW-StG-40] [AR-StG-39] [SZ-StG-36] [SO-StG-44] Top rate on the whole income

- SG StG Art. 50 Abs. 2: "Für steuerbare Einkommen über Fr. 264 500.– (2026) beträgt die einfache
  Steuer für das ganze Einkommen 8,5 Prozent" (https://www.gesetzessammlung.sg.ch).
- NW StG Art. 40 Abs. 1 Ziff. 18: "2.75 Prozent für Einkommen ab Fr. 166'000.–" (2026,
  https://gesetze.nw.ch/app/de/texts_of_law/521.1); "ab": the threshold is inclusive (also SO).
- AR StG Art. 39 Abs. 1 Ziff. 12: above 260'800 (single) / 417'200 (married) "2,60 Prozent des
  steuerbaren Einkommens".
- SZ StG § 36 Abs. 1 / § 36a: "beträgt die einfache Steuer für das ganze Einkommen 3.65 Prozent"
  (municipal tarif, above 258'800) / 5 Prozent (cantonal tarif, above 433'500), 2026.
- SO StG § 44 Abs. 1: "ab 319'900 beträgt die Steuer 10,50 % des gesamten Einkommens" (2026).
- Same rule as [SH-StG-38]. The thresholds (indexed yearly) are taken from the tarif of the year.
- ESTV calculator deviation: continues the tarif table (a few CHF).
- Code: `lib/taxes/cantonRules.ts` (`isTopRateAppliedToWholeIncome`), `lib/taxes/tarif/index.ts`

### [GR-StG-64] GR fortune tax

- GR StG Art. 64 lit. h: 1.7 per mille of the whole fortune above the last bracket. No rounding rule
  for the taxable fortune (the official GR calculator computes with the exact fortune).
- ESTV calculator deviation: rounds the fortune to 1'000.
- https://www.gr-lex.gr.ch (720.000)

### [FR-LICD-37] FR income tax scale

- LICD FR Art. 37 al. 1: rate "fixé par classes, selon un barème détaillé"; within a band the rate
  increases per 100 CHF by a fixed step (linear step rounded up to 4 decimals). Verified with all
  4'091 rows of the official barème 2023 (test fixture `data/fixtures/official/fr-income-2023.json`,
  test `lib/taxes/test/officialFr.test.ts`).
- Art. 37 al. 3: married couples and taxpayers with children: "taux correspondant à 50 % ... Le
  taux minimal reste applicable".
- https://bdlf.fr.ch (631.1), barème: https://www.fr.ch/document/491766
- ESTV calculator deviation: linear interpolation of the rate (a few CHF); in 2022 and 2024 (one
  tarif with splitting) the minimal rate for families was missing.
- Code: `lib/taxes/cantonRules.ts` (`isSteppedRateScale`), `lib/taxes/tarif/index.ts`

### [TI-LT-35] TI income tarif 2026 / 2027

- LT TI Art. 35 lists per bracket the tax at the upper bound ("fino a 12'500 → 20.00; da 12'600 a
  17'400 5.232 % → 276.40 ..."); the brackets 2026 are those of 2025, only the top rate changes
  (Art. 309g/h: 14 % in 2026, 13.5 % in 2027).
- The ESTV export 2026 / 2027 shifts all thresholds by +100 CHF; verified with the official TI
  calculator (https://www4.ti.ch/dfe/dc/sportello/calcolatori-dimposta/iors).
- https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580
- Code: `lib/taxes/cantonRules.ts` (`getTarifThresholdCorrection`), `lib/taxes/tarif/provider.ts`

### [SH-StG-192a] [TG-StG-188a] Tax credits per child

- SH StG Art. 192a: "Steuerpflichtige Personen mit Wohnsitz im Kanton erhalten für jedes
  minderjährige oder in der beruflichen oder schulischen Ausbildung stehende Kind ... eine
  Steuergutschrift von Fr. 320.00" (since 2020; https://www.estv2.admin.ch/stp/kb/sh-de.pdf).
- TG StG § 188a Abs. 2–3: "eine Steuergutschrift von Fr. 100", no payout of a remaining credit;
  § 203a: allocated in proportion to the Steuerfüsse; StV § 46c: "Sie sind separat auszuweisen"
  (since 2020; https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1).
- SH: granted in full even if the tax is lower ("auch dann ungekürzt gewährt, wenn der
  Steuerbetrag ... weniger als 320 Franken beträgt", Bericht und Antrag zur Teilrevision StG,
  https://sh.ch/CMS/get/file/4c2bc9ac-cf2b-46c5-b25a-726e8ce0cc22), i.e. refundable.
- TG: minor children only (input `childrenUnder18`, default all children), limited to the cantonal,
  municipal and church taxes.
- Shown as `taxesCredit`, `taxesTotalNet` = `taxesTotal` − `taxesCredit`. The ESTV calculator reports
  them as TaxCredit.
- Code: `lib/taxes/cantonRules.ts` (`getChildTaxCredit`), `lib/taxes/income/index.ts`

### [BS-StG-51] BS fortune tax reduction for low incomes

- BS StG § 51 Abs. 1: "Für steuerpflichtige Personen mit einem steuerbaren Einkommen von nicht mehr
  als 14 000 Franken oder, wenn sie in rechtlich und tatsächlich ungetrennter Ehe leben oder ihnen
  für Kinder ... ein Abzug ... zusteht, von nicht mehr als 20 000 Franken ermässigt sich die
  Vermögenssteuer um 75% bei einem Vermögen bis zu CHF 100'000, 50% ... bis zu CHF 200'000, 25% ...
  bis zu CHF 400'000."
- https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100
- Code: `lib/taxes/cantonRules.ts` (`getLowIncomeFortuneTaxReduction`)

### [AG-StGV-29] AG rounding of the simple tax

- AG StGV § 29 Abs. 1: "Bei der Einkommenssteuer sind die Beträge der einfachen Kantonssteuer auf
  den nächsten Franken abzurunden."
- ESTV calculator deviation: not rounded (max. 1 CHF).
- Code: `lib/taxes/cantonRules.ts` (`isSimpleIncomeTaxRoundedDownToFranc`)

### [TG-StP-37] TG rate for married couples and single parents

- TG StG § 37 Abs. 2 (rate of the income divided by 2.0) and Steuerpraxis StP 37 Nr. 1 Ziff. 4.2
  (official practice of the TG tax administration): the rate is rounded to 4 decimals and applied
  to the taxable income (example 120'000: 4.7917 % → 5'750.05).
- https://steuerpraxis.tg.ch/steuerpraxis/2026-09/stp-37-nr-1-berechnung-einkommenssteuer
- ESTV calculator deviation: rate not rounded (≤ 1 CHF).
- Code: `lib/taxes/cantonRules.ts` (`getSplittingRateDecimals`)

### [BL-StG-34] BL child reduction of the tax amount

- BL StG § 34 Abs. 4: 750 CHF per child are deducted from the cantonal income tax; the municipal tax
  (§ 19) and the roman catholic church tax are percentages of the cantonal tax.
- https://bl.clex.ch/app/de/texts_of_law/331
- Code: `lib/taxes/cantonRules.ts` (`getChildTaxReduction`)

### [BL-KirchG-8a] BL church taxes

- Kirchengesetz BL § 8a / ESTV "Kirchensteuern": evangelisch-reformiert and christkatholisch: percent
  of the taxable income and per mille of the taxable fortune; römisch-katholisch: percent of the
  cantonal tax.
- https://bl.clex.ch/app/de/texts_of_law/191, https://www.estv2.admin.ch/stp/ds/d-kirchensteuern-de.pdf
- The reduction of the fortune by 7'500 CHF per child (church fortune tax) is applied by the ESTV
  calculator, no legal source found.
- Code: `lib/taxes/cantonRules.ts` (`getChurchTaxBase`)

### [UR-StG-42-57] UR church taxes

- UR StG Art. 42 / Art. 57: the simple church tax is 1 % of the taxable income and 0.3 per mille of
  the taxable fortune, multiplied by the church rate (Art. 2); mixed marriages pay proportionally
  (Art. 16).
- https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211
- Code: `lib/taxes/cantonRules.ts` (`getChurchTaxBase`)

### [JU-LREE-17] JU church taxes

- Loi concernant les rapports entre les Eglises et l'Etat (RSJU 471.1) art. 17 al. 1: "Les impôts
  ecclésiastiques sont perçus en pour cent des impôts de l'Etat".
- https://www.estv2.admin.ch/stp/kb/ju-fr.pdf
- Code: `lib/taxes/cantonRules.ts` (`getChurchTaxBase`)

### [NE-LCdir-40] NE splitting and child reduction

- LCdir NE art. 40b ter / quater al. 3: married couples and single parents: rate of 52 % of the
  income (since 2023; 55 % until 2022).
- LCdir NE art. 40c al. 1: 200 CHF per child are deducted from the cantonal income tax (since 2013).
- https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf
- Code: `lib/taxes/cantonRules.ts` (`getChildTaxReduction`); splitting from the ESTV tarif data

### [VS-LF] VS income tax

- LF VS art. 32 al. 4 / art. 178 al. 5: indexation of the rate determining income (compensation of
  the cold progression); official calculation method (vs.ch "Calcul de l'impôt cantonal / communal"):
  1. round the income down to 100, 2. divide by 1.10 per 10 % step and by 1.0x for the remainder,
  truncating to the franc after each step, 3. rate with 4 decimals (rounded), 4. rate applied to the
  income. Cantonal indexation: 2022 160 %, 2023 164 %, 2024 167 %, 2025–2027 173 %.
  - https://www.vs.ch/documents/508074/628286/Calcul_IC_site_FR.pdf/1b3253e2-8f6c-9115-a982-4b0c1fa4a2d8
  - https://www.vs.ch/documents/508074/628286/Calcul_COM_site_FR.pdf/22b1b25c-608c-2163-17a2-4d616b786ab0
  - Communal indexation per municipality 2022–2026:
    https://www.vs.ch/documents/508074/628286/Coefficients_Indexations_Communes_2022-2027.pdf
- LF VS art. 32 al. 3 lit. a / art. 178 al. 3 lit. a: family rebate 35 %, min/max (indexed, art. 236):
  2022 650/4'680, 2023 670/4'790, 2024 680/4'870, 2025–2026 680/4'900, 2027 690/4'970
  (vs.ch "déductions forfaitaires" of each year, e.g. https://www.vs.ch/documents/d/scc/deductions-forfaitaires-2026).
- LF VS art. 32 al. 3 lit. c: "Les déductions prévues aux lettres a et b ne sont pas accordées aux
  personnes vivant en union libre." ESTV calculator deviation: grants the rebate to cohabiting
  couples with children.
- LF VS art. 31a: 300 CHF per child deducted from the cantonal income tax (after the rebate).
- LF VS art. 32 al. 6: minimum cantonal tax 10 CHF.
- LREE VS art. 14 al. 2: church tax in percent of the communal income and fortune tax.
- https://www.estv2.admin.ch/stp/kb/vs-fr.pdf
- ESTV calculator deviation: divides exactly and does not round the rate (±1 CHF).
- Code: `lib/taxes/cantonRules.ts`, `lib/taxes/cantonData/vsCommunalIndexation.ts`

### [GE-LDIRPP-1] GE reduction of the income tax and centimes additionnels

- Loi relative à la diminution de l'impôt sur le revenu des personnes physiques (LDIRPP, D 3 06)
  art. 1: "L'impôt direct sur le revenu des personnes physiques, à l'exception des centimes
  additionnels communaux, est diminué de 12%."
- LCACant (D 3 25) art. 2 al. 1: 47.5 centimes additionnels cantonaux; al. 2: 1 centime additionnel
  (aide et soins à domicile) on the cantonal income and fortune taxes.
- Cantonal income tax = simple tax × (1.475 × 0.88 + 0.01) = simple tax × 1.308, as calculated by
  the cantonal tax administration (PL 12247-A, annexe 2: "Centime additionnel cantonal
  supplémentaire (aide à domicile) + 0,01 x IBR … Impôt cantonal sur le revenu = 1,308 x IBR",
  https://ge.ch/grandconseil/data/texte/PL12247A.pdf); cantonal fortune tax = simple tax × 1.485.
- https://www.estv2.admin.ch/stp/kb/ge-fr.pdf, https://silgeneve.ch/legis/data/rsg_d3_08.htm
- Identical to the ESTV calculator.
- Code: `lib/taxes/cantonRules.ts` (`getCantonIncomeTaxRate`, `getCantonFortuneTaxRate`)

### [GE-LIPP-59] GE supplementary fortune tax

- LIPP (D 3 08) art. 59 al. 2: impôt supplémentaire sur la fortune, no centimes additionnels;
  indexed tables in RCEPF art. 18 al. 2 (2024 and 2026 official, 2022/2023/2025 derived from the
  legal rates and the indexed bounds).
- https://silgeneve.ch/legis/data/rsg_d3_08.htm, https://www.lexfind.ch/tolv/234543/fr
- Code: `lib/taxes/cantonRules.ts` (`geSupplementaryFortuneTax`)

### [VD-LI-43] VD quotient familial

- LI VD art. 43: parts 1 (single), 1.8 (married), 1.3 (single parent with own household), + 0.5 per
  child; al. 3: the effect of the parts for children is limited.
- VD "Instructions générales" (code 820): above the threshold L(n) the rate determining income is
  income / base part minus a maximum deductible amount = round(L(n) × (1/base − 1/(base + 0.5 n))),
  2025 example: married 25'713, 46'925, 65'682, 82'953, 99'257 for 1–5 children.
  L(n) = first + step × (n − 1): 2022 201'100 / 22'300, 2023 206'600 / 22'900, 2024 210'100 /
  23'300, 2025 212'900 / 23'600.
- https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2022.pdf (…_2023,
  …_2024, …_2025.pdf)
- The 2026 / 2027 instructions are not published yet, the 2025 values are used provisionally.
- ESTV calculator deviation: applies thresholds of 200'900 + 22'300 per child (2025, 2026).
- Code: `lib/taxes/cantonRules.ts` (`getQuotientChildCapThreshold`)

### [VD-LICom-8] VD maximum burden

- Loi sur les impôts communaux (LICom) art. 8 al. 1: cantonal and communal income taxes max. 30 % of
  the taxable income.
- https://www.estv2.admin.ch/stp/kb/vd-fr.pdf
- Code: `lib/taxes/cantonRules.ts` (`getMaximumIncomeTaxBurden`)

### [VD-LRIPP] VD reduction of the cantonal tax

- LRIPP: cantonal income tax reduced by 3.5 % (2024), 4 % (2025), 5 % (2026).
- 2027: initiative "Baisse d'impôts pour tous" (accepted 27.9.2026): cantonal income and fortune tax
  reduced by 12 % (LRIPP 2027 cancelled).
- https://www.estv2.admin.ch/stp/kb/vd-fr.pdf
- Code: `lib/taxes/cantonRules.ts` (`vdCantonalIncomeFactors`, `vdCantonalFortuneFactors`)

## Rules taken from the ESTV calculator (no legal source found)

- Splitting: the taxable income (rounded by the canton rule) is divided by the divisor without
  rounding the divided income again; rate method (rate of the divided income rounded down to 100,
  applied to the whole income) in GL, NW, SH, SZ, VD, TG, SG, AI and NE (NE LCdir art. 40b: "taux
  correspondant au 52 % de son montant"). Verified with incomes that are not multiples of 200.
- BL formula tarif: the divided income is rounded to the franc; church fortune tax of reformed and
  christ catholic members on the exact (not rounded) fortune.
- FR barème 2011–2022: minimum simple income tax of 50 CHF, 2014–2022, "si, par l'effet des
  déductions sociales, le revenu imposable est inférieur au seuil d'imposition de 5'100.-"
  ([barème 2011–2022](https://www.fr.ch/sites/default/files/2022-01/bareme-revenu-20112022.pdf)).
  Gross / net incomes: applied only if the income before the social deductions reaches 5'100 CHF.
  Taxable incomes: the condition is not known, applied as the ESTV calculator (also without income).
- GE, NE: household church personal tax by the confession of the first person.
- Rounding: no rounding of the income in SO, GR, GE and of the fortune in SO, GE.
- BL: reduction of the fortune by 7'500 CHF per child for the reformed / christ catholic church tax.
- NE and GE: personal tax of 10 CHF for church members (church contributions).
- SZ, VS: separate municipal tarifs (part of the ESTV export).
- ZG § 35 Abs. 2: the family tarif applies to single persons living "allein mit eigenen Kindern";
  ESTV grants it to cohabiting parents as well. Not changed (interpretation uncertain).

## Rules which cannot be modeled with the inputs (taxable income / fortune)

- BE Art. 66 and BS § 52 (fortune tax limited by the wealth yield), AG § 56 (limitation to 70 % of
  the net income), TI Art. 49a (wealth tax brake on request), NW Art. 40 Abs. 4, AI Art. 45 Abs. 4,
  real estate minimum taxes (NW Art. 55–56, OW Art. 56).
- Church tax of mixed-confession families depending on the children's confession (SZ § 9 Abs. 4,
  ZG § 169 Abs. 2, SO § 249 Abs. 3).

## Deviations of the ESTV calculator from the law

| Rule | Law | ESTV calculator |
| --- | --- | --- |
| [TI-LT-290] | 40 CHF per person | 20 CHF in most municipalities |
| [UR-StG-40-55] | income /100, fortune /1'000 rounded down | no rounding |
| [LU-StG-62] Abs. 2 | fortune taxes max. 3.0 ‰ (2020–2023: 3.5 ‰) | not applied |
| [SH-StG-38] | uniform 9.9 % above 210'100 | tarif table continued |
| [VS-LF] art. 32 al. 3 lit. c | no family rebate for cohabiting couples | rebate granted with children |
| [VS-LF] calculation method | truncation per step, rate with 4 decimals | exact division |
| [VD-LI-43] | 212'900 + 23'600 per child (2025) | 200'900 + 22'300 per child |
| [SG-StG-50] [NW-StG-40] [AR-StG-39] [SZ-StG-36] [SO-StG-44] | top rate on the whole income | tarif table continued |
| [GR-StG-64] [ROUND] | fortune not rounded, 1.7 ‰ of the whole fortune | rounded to 1'000 |
| [FR-LICD-37] | stepped rate scale, minimal rate for families | linear interpolation |
| [TI-LT-35] | thresholds of Art. 35 LT | ESTV export 2026/2027 shifted by +100 CHF |
| [AG-StGV-29] | simple tax rounded down to the franc | not rounded |
| [TG-StP-37] | rate of half the income rounded to 4 decimals, tax to 5 Rappen | not rounded |
| [ROUND] FR | income rounded down to 100 (LICD Art. 37 al. 4) | not rounded |
| [ROUND] NE | fortune rounded down to 1'000 (LCdir art. 53 al. 4) | not rounded in 2022–2024 |
| [UR-StG-59] household | church personal tax if a spouse is a member | first person only |
| [PERS] SO | church parish personal tax per person | first person for both spouses |
| [UR-StG-59] | no church personal tax for christ catholics | +30 |

## Known data issues of the ESTV export

- The ESTV calculator uses the current ESTV data of past years (e.g. corrected Steuerfüsse 2024);
  `yarn importdata <year> --download` refreshes the raw data (re-imported for 2022–2026 on 1.12.2026).
- "Moutier (simulation provisoire)" (JU) is no longer part of the ESTV data 2025.

- 2027 (not yet released by ESTV): several staged tarifs are copies of older years (ZH = 2024,
  SZ = 2022, NW = 2023, BE / GL / SG / GE / NE / BL = 2025, SO = 2022–2025), NW factors 2027 show
  the 2025 cantonal rate. Re-import when ESTV releases 2027.
- NE 2022: the law (LCdir art. 40b) uses the rate of 55 % of the income (divisor 1.818) until 2022,
  the ESTV export has 1.923.
