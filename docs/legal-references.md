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
- Municipal amounts (SO, VD, VS) are probed per location with the ESTV calculator
  (`yarn importdata <year> --download-personal-taxes`), as no complete official list exists for VS.
  SO publishes an official list per municipality:
  https://so.ch/fileadmin/internet/vwd/vwd-agem/pdf/Gemeindefinanzen/Statistik/2026/Statistische_Mitteilung_Steuern_und_Gebuehren_2026_V3.0.pdf
- Code: `lib/taxes/personnel/`, `lib/taxes/dataDownloader.ts`

### [TI-LT-290] TI personal tax 40 CHF per person

- Legge tributaria TI Art. 290: "L'imposta personale ammonta a 40 franchi l'anno. I coniugi devono
  ciascuno l'intera imposta personale."
- https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580
- ESTV calculator deviation: 20 per person in most municipalities.
- Code: `lib/taxes/cantonRules.ts` (`getStatutoryPersonalTax`)

### [UR-StG-59] UR Kopfsteuer

- UR StG Art. 59 / Art. 1: Einwohnergemeinde 70 CHF (the spouse living in undivided marriage is
  exempt), members of a recognised church additionally 30 CHF.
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

## Rounding of the taxable amounts

### [ROUND] Rounding before applying the tarif

- Income rounded down to 100 CHF, fortune to 1'000 CHF: UR StG Art. 40 / Art. 55 [UR-StG-40-55],
  LU StG § 57 Abs. 3 / § 60 Abs. 2, SH StG Art. 38 Abs. 4 / Art. 49, VS LF art. 179 al. 1 (fortune),
  TI, VD, BS (ESTV cantonal brochures https://www.estv2.admin.ch/stp/kb/).
- No legal source found for SO, GR, GE: the ESTV calculator does not round the income (SO, GR, GE)
  and the fortune (SO, GE); this behavior is applied.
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
- Cantonal income tax = simple tax × (1 + 0.475 + 0.01) × (1 − 0.12) = simple tax × 1.3068;
  cantonal fortune tax = simple tax × 1.485.
- https://www.estv2.admin.ch/stp/kb/ge-fr.pdf, https://silgeneve.ch/legis/data/rsg_d3_08.htm
- ESTV calculator deviation: does not reduce the centime for the aide à domicile (× 1.308).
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
- VD "Instructions générales 2025" (code 820): above 212'900 (1 child), 236'500 (2), 260'100 (3),
  283'700 (4), 307'300 (5) the rate determining income is income / base part minus a maximum
  deductible amount (married: 25'713, 46'925, 65'682, 82'953, 99'257; single parent: 45'491,
  79'097, 107'184; base 1.0: 70'967, 118'250, 156'060) = round(L(n) × (1/base − 1/(base + 0.5 n))).
- https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2025.pdf
- The 2026 instructions are not published yet, the 2025 values are used.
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

- Splitting method per canton (tax / rate / exact), verified with the ESTV calculator.
- Rounding: no rounding of the income in SO, GR, GE and of the fortune in SO, GE.
- BL: reduction of the fortune by 7'500 CHF per child for the reformed / christ catholic church tax.
- NE and GE: personal tax of 10 CHF for church members (church contributions).
- SZ, VS: separate municipal tarifs (part of the ESTV export).

## Deviations of the ESTV calculator from the law

| Rule | Law | ESTV calculator |
| --- | --- | --- |
| [TI-LT-290] | 40 CHF per person | 20 CHF in most municipalities |
| [UR-StG-40-55] | income /100, fortune /1'000 rounded down | no rounding |
| [LU-StG-62] Abs. 2 | fortune taxes max. 3.0 ‰ (2020–2023: 3.5 ‰) | not applied |
| [SH-StG-38] | uniform 9.9 % above 210'100 | tarif table continued |
| [VS-LF] art. 32 al. 3 lit. c | no family rebate for cohabiting couples | rebate granted with children |
| [VS-LF] calculation method | truncation per step, rate with 4 decimals | exact division |
| [GE-LDIRPP-1] | 12 % reduction including the centime for the aide à domicile | centime not reduced |
| [VD-LI-43] | 212'900 + 23'600 per child (2025) | 200'900 + 22'300 per child |
