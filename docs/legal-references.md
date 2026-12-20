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
- Amounts (indexed by the ordinances on the cold progression): none in 2010 (parents' tarif from
  2011), 2011: 250 (Bundesgesetz über die steuerliche Entlastung von Familien mit Kindern, AS 2010
  455), 2012-2022: 251 (AS 2011 4503; 2022: ESTV Kreisschreiben
  Nr. 30), 2023: 255 (AS 2022 575), 2024: 259 (AS 2023 493), 2025 and 2026: 263 (AS 2024 479),
  2027: 264 (ordinance of 11.9.2026, SR 642.119.2 version 2027).
- https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_36
- https://www.fedlex.admin.ch/eli/oc/2022/575/de, https://www.fedlex.admin.ch/eli/oc/2023/493/de,
  https://www.fedlex.admin.ch/eli/oc/2024/479/de, https://www.fedlex.admin.ch/eli/cc/2026/486/de
- Abs. 3 is applied to every year ("Steuerbeträge unter 25 Franken werden nicht erhoben"; the ESTV
  results have no federal tax between 1 and 24 CHF), to the final amount: the tarif amount in
  francs and cents less the reduction per child, compared with 25 before it is rounded to the
  franc (single 2022, taxable 17'700: 24.64 → 0, ESTV 0; 17'800: 25; married with 1 child 2026:
  55'900 → 0, 56'000 → 26, ESTV the same). Not applied to capital payments (Art. 38: one fifth of
  the Art. 36 tarif, no minimum).
- Code: `lib/taxes/income/index.ts` (`bundTaxReductionPerChild`, `federalMinimumTax`)

### [FED-DEPENDENT-CHILD] Children who count for the parent tariff and the child credits

- DBG Art. 36 Abs. 2bis: the parent tariff (married tariff and the reduction per child) is for
  persons who live with children **or persons in need of support whose maintenance they mainly
  pay for**. ESTV Kreisschreiben Nr. 30 of 21.12.2010: ch. 13.4.2 grants the parent tariff for
  minor children, ch. 13.4.3 for adult children in education («in Analogie zum Kinderabzug»,
  DBG Art. 35 Abs. 1 lit. a). An adult child who is not in education therefore gives neither the
  child deduction nor the parent tariff nor the reduction per child.
- Applied to the whole calculation: such a child is removed from the input before anything is
  calculated (`withDependentChildren`), so the cantonal rules that depend on dependent children
  (tariff for single parents, splitting per child, child credits of SH and TG, deductions per
  child) follow the same condition. Incapacity for work is not modelled.
- https://www.estv.admin.ch/dam/de/sd-web/2YuHXYYJMbn9/dbst-ks-2010-1-030-d-de.pdf#page=23
- https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_36
- Code: `lib/taxes/income/index.ts` (`withDependentChildren`)

### [JOINT-CHILDREN] Joint children of unmarried parents who live together

- Joint parental custody, no maintenance payments, the children live with both
  (`TaxInput.jointChildren`). Federal tax: ESTV Kreisschreiben Nr. 30
  ch. 14.8.1 (half child deduction and half insurance deduction of the child each), ch. 14.8.2
  (the tariff of parents to the parent who bears most of the maintenance, in general the one with
  the higher income); DBG Art. 35 Abs. 1 lit. a, Art. 36 Abs. 2bis.
- Cantons: one entry per canton with the quoted source and what was assumed (`open`), in
  `lib/taxes/jointChildren.ts` (`jointChildrenRules`)
  («The baseline: unmarried»). BE, FR, OW, TI and GE give the whole deduction to one parent
  where the other one has not the income the canton asks for (`sole`, `parentIncome`).
- Code: `lib/taxes/jointChildren.ts` (`getChildAllocation`), `lib/taxes/deduction/index.ts`
  (blending of the deductions with and without the children; `ownChildShare` for rules that
  count the children inside a ceiling or a threshold: VD, BE, OW)

### [GE-LIPP-41] [GE-LCP-377] GE: cohabiting persons, personal tax

- LIPP (D 3 08) art. 41 al. 3: the splitting also for single, widowed, divorced or separated
  persons «qui font ménage commun avec leurs enfants mineurs … et dont ils assurent pour
  l'essentiel l'entretien». A cohabiting person (`c`) with children of its own has it (as in the
  ESTV calculator). Parents of joint children who live together: the parent who bears most of
  the maintenance, «en règle générale, celui qui dispose du revenu net le plus élevé» (Guide de
  la déclaration 2025 p. 45); the «charge de famille» (art. 39) is shared, or whole for the
  parent who alone bears the maintenance (p. 46). See [JOINT-CHILDREN].
- LIPP art. 58 (wealth allowance, see the GE deductions): the double amount needs a household
  kept alone (ATA/560/2021): a cohabiting parent has the single amount plus the amount per child.
- LCP (D 3 05) art. 377 let. c: no personal tax for «les personnes sans fortune dont le
  revenu annuel n'excède pas» 3'400, or 5'000 with the splitting of LIPP art. 41 al. 2 and 3
  (4'500 with the partial splitting of art. 41 al. 4, added on 1.1.2024 by the law of 1.9.2023,
  L 13254; not an input here). The basis is the income of the year before the deductions, not
  the taxable income (ge.ch, «Taxe personnelle»: «vos revenus annuels»; legislative report
  PL 10199-A p. 230, cited second-hand, the PDF was not opened). In
  force since 1.1.2010 (law of 27.9.2009, L 10199; history table of the RSG), the same amounts
  in every year of the engine. Applied where every income is entered gross: gross salaries plus
  the rental value; «sans fortune»: no wealth and no own home (`isOwner`: an entered home or
  `housing: 'owner'`).
- https://silgeneve.ch/legis/data/rsg_d3_08.htm, https://silgeneve.ch/legis/data/rsg_d3_05.htm,
  https://www.ge.ch/document/41995/annexe/file/573038 (guide, p. 45–46)
- Code: `lib/taxes/jointChildren.ts` (`jointChildrenRules`), `lib/taxes/deduction/cantons/ge.ts`,
  `lib/taxes/cantonRules.ts` (`isPersonalTaxExempt`)

### [DBG-21-1b] [DBG-32-4] [DBG-33-1a] [StHG-9-2a] Own home (Wohneigentum)

- Imputed rental value as income: DBG Art. 21 Abs. 1 lit. b, StHG Art. 7 Abs. 1. Debt interest
  "im Umfang der nach den Artikeln 20, 20a und 21 steuerbaren Vermögenserträge und weiterer
  50 000 Franken": DBG Art. 33 Abs. 1 lit. a, StHG Art. 9 Abs. 2 lit. a. Maintenance costs, flat
  rate or actual costs by choice: DBG Art. 32 Abs. 2 and 4, Liegenschaftskostenverordnung
  (SR 642.116.2) Art. 5 (10 % up to 10 years, 20 % if older), StHG Art. 9 Abs. 3; cantonal rates
  from the ESTV deduction tables (`ImmoUnterhalt*_EK`). Wealth: StHG Art. 13, 14.
- In force until the tax year 2028: the abolition of the imputed rental value (vote of
  28.9.2025) takes effect on 1.1.2029 (Federal Council, 1.4.2026).
- https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_21,
  https://www.fedlex.admin.ch/eli/cc/1991/1256_1256_1256/de#art_9,
  https://www.estv2.admin.ch/stp/ds/f-besteuerung-eigenmietwerte-de.pdf
- Conditions of the cantonal flat rate (`flatMaintenanceConditions`): the age of the building at
  the start of the tax period (federal ordinance; AG: 1 January; other cantons not verified),
  at its end in AR ("Das Alter der Liegenschaft bestimmt sich nach dem für die Steuerperiode
  massgebenden Stichtag für die Vermögenssteuer", Art. 25 StV AR), TG ("für Gebäude, die am Ende
  der Steuerperiode bis zu zehn Jahre alt sind", § 9 Abs. 2 StV TG) and SH ("bei einem Alter des
  Gebäudes bis zu 10 Jahren am Ende der Steuerperiode", § 22 Abs. 1 StV SH). No flat rate for a
  property with a gross yield above SH 90'000 (§ 22 Abs. 2 StV SH), AR 100'000 (Merkblatt; the
  imputed rental value counts), GR indexed (Art. 35 Abs. 3 StG GR; Wegleitung 2022 p. 62
  145'000, 2023 p. 62 and 2024 p. 63 149'000, 2025 p. 62 153'000; 2026 not published: 153'000).
  TG § 10 Abs. 1 Ziff. 3 StV (50'000) repealed 28.6.2022, in force 1.7.2022 (ABl. 26/2022).
  https://ar.ch/fileadmin/user_upload/Departement_Finanzen/Steuerverwaltung/Bibliothek/Gesetzesweisungen-Merkblaetter/03_Merkblatt_steuerliche_Behandlung_des_Liegenschaftsunterhaltes__ab_2024_.pdf,
  https://www.rechtsbuch.tg.ch/api/de/versions/2927/pdf_file (StV TG, Stand 1.1.2025, § 9, § 10
  and the change table), https://steuerpraxis.tg.ch/steuerpraxis/2026-09/stp-34-nr-1-liegenschaftsunterhalt,
  https://rechtsbuch.sh.ch/app/de/texts_of_law/641.111 (Stand 1.1.2026),
  https://www.gr.ch/DE/institutionen/verwaltung/dfg/stv/steuererklaerung/einkommens_und_vermoegenssteuer/Seiten/wegleitungen_merkblaetter.aspx
- Details, assumptions and the ESTV comparison: [wohneigentum.md](wohneigentum.md). Code:
  `lib/taxes/ownHome.ts`, `lib/taxes/deduction/common.ts` (`maintenanceCosts`, debt interest)

### [DBG-21-REFORM] [StHG-7-REFORM] [DBG-32-REFORM] [StHG-9-3-REFORM] [DBG-33-1a-REFORM] [StHG-9-2a-REFORM] [DBG-33a-REFORM] [StHG-9b-REFORM] Own home from the tax year 2029

- Bundesgesetz über den Systemwechsel bei der Wohneigentumsbesteuerung of 20.12.2024 (BBl 2025
  23), in force on 1.1.2029 (Federal Council, 1.4.2026). The calculator applies the law of its
  tax year.
- [DBG-21-REFORM] [StHG-7-REFORM]: DBG art. 21 al. 1 let. b and al. 2 repealed, StHG art. 7
  al. 1 without the own use of real estate: no imputed rental value.
- [DBG-32-REFORM] [StHG-9-3-REFORM]: no maintenance deduction for the owner-used home. Federal:
  monument preservation stays (DBG art. 32 al. 2). Cantons "können" allow monument preservation
  (StHG art. 9 al. 3), energy saving and environmental protection "längstens aber bis 2050"
  (art. 78h al. 2) and demolition costs (art. 9b al. 5 with art. 9a al. 2). Not modelled.
- [DBG-33-1a-REFORM] [StHG-9-2a-REFORM]: private debt interest "im Verhältnis aller in der
  Schweiz [StHG: im Kanton] gelegenen unbeweglichen Vermögenswerte, mit Ausnahme der
  Liegenschaften ..., die der steuerpflichtigen Person ... für den Eigengebrauch zur Verfügung
  stehen, zu den gesamten Vermögenswerten". Without let property: 0.
- [DBG-33a-REFORM] [StHG-9b-REFORM]: first-time buyers, "im ersten Steuerjahr nach dem Erwerb"
  up to 10 000 francs (married couples) or 5 000 francs (others), "in den nachfolgenden
  Steuerjahren vermindert sich der maximal abziehbare Betrag jährlich um 10 Prozent des
  Höchstbetrags"; purchases of the ten years before the entry into force: DBG art. 205g, StHG
  art. 78h al. 1. The counting of the years is [UNCERTAIN] until the Liegenschaftskostenverordnung
  is final (draft in consultation until 4.3.2027, art. 10 al. 2): see
  [wohneigentum.md](wohneigentum.md#the-reform-of-2029).
- The start of the duration, the once-in-a-lifetime condition and the replacement home: draft
  Liegenschaftskostenverordnung art. 10 to 12 and its explanatory report,
  https://cms.news.admin.ch/fileservice/sdweb-docs-prod-nsbcch-files/files/2026/11/18/5115c804-0747-49b4-b6b0-5a05ad395ecc.pdf,
  https://cms.news.admin.ch/fileservice/sdweb-docs-prod-nsbcch-files/files/2026/11/18/e01cdfa1-46f7-4c70-942c-bfccc8183753.pdf
- [BE-StG-66-REFORM]: the wealth tax limit of Bern under the rules from 2029. Proposal of the
  Regierungsrat (Vortrag zur Steuergesetzrevision 2029, chapter 3.5 and 8.1.18): the costs of the
  yield are the costs of let property, the administration of movable wealth and the debt
  interest of the quota method; "Explizit nicht berücksichtigt ... Der Ersterwerberabzug".
  A proposal, not law.
  https://www.rrgr-service.apps.be.ch/api/rr/documents/document/6cd26376ada743e98e18fa8c8b2fccc9-332/10/Vortrag-14.10.2026-de.pdf#page=25
- Cantonal property tax on second homes: BV art. 127 al. 2bis (Bundesbeschluss of 20.12.2024,
  BBl 2025 17, accepted on 28.9.2025). Optional per canton, out of scope.
- https://www.fedlex.admin.ch/eli/fga/2025/23/de, https://www.fedlex.admin.ch/eli/fga/2025/17/de,
  https://www.admin.ch/de/newnsb/yGTqBPowRqyVh0zPokW-q,
  https://www.efd.admin.ch/de/wohneigentumsbesteuerung,
  https://www.efd.admin.ch/de/abstimmung-reform-wohneigentumsbesteuerung,
  https://www.efd.admin.ch/de/newnsb/cMRcBbv5OK0u

### [BE-StG-66] BE fortune tax limit (Vermögenssteuerbremse)

- Art. 66 StG BE: the fortune taxes of canton, municipality and church are reduced to 25 % of
  the net wealth yield (income of the movable and immovable wealth, the imputed rental value
  too, less the maintenance costs and the debt interest), at least 2.4 per mille of the taxable
  fortune. Official example 2: taxable 250'000, yield 20'000 − 4'000 − 14'500 = 1'500, limit
  375, minimum 600.
- https://www.sv.fin.be.ch/de/start/themen/steuern-berechnen/privatperson/vermoegenssteuerbremse.html
- Applied where the full yield is known: the own home is the only wealth (`TaxInput.fortune`
  exactly 0; a negative other net wealth can hide assets with a yield), yield = imputed rental value − deducted maintenance − deducted debt interest of
  the canton. Otherwise not applied (the yield of other wealth is not an input). The reduction is
  proportional over the components in whole francs (as the LU cap).
- Code: `getFortuneTaxYieldLimit` (`lib/taxes/cantonRules.ts`), `lib/taxes/factor/index.ts`,
  `getKnownWealthYield` (`lib/taxes/income/index.ts`)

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
- Until 2015: 20 CHF per person, due from the age of 20 (Direttive ai municipi 2013/1, 4.3,
  https://m4.ti.ch/fileadmin/DFE/DC/DOC-DIRMUNICIPI/dirmu_2013_01.pdf#page=13); from 2016: 40 CHF
  from the age of 18 (Direttive 2017/1, 4.3: "a partire dal 01.01.2016",
  https://m4.ti.ch/fileadmin/DFE/DC/DOC-DIRMUNICIPI/dirmu_2017_01.pdf#page=13; the age limit of
  2014-2015 is not in a published circular and assumed to change with the amount).
- ESTV calculator deviation (from 2016): 20 per person in most municipalities.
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
- Code: `lib/taxes/pensionCapital/provider.ts` (`getPensionCapitalDefinition`)

## Rounding of the taxable amounts

### [ROUND] Rounding before applying the tarif

The ESTV calculator does not apply a global rule: it rounds per canton and follows the cantonal law
in 25 of 26 cantons (exception UR). Details and sources: `docs/tax-rules/rounding.md`.

| Canton     | Income | Fortune | Legal basis                                                                                      |
| ---------- | ------ | ------- | ------------------------------------------------------------------------------------------------ |
| BE         | 100    | 1'000   | StG Art. 42 Abs. 4 / Art. 65 Abs. 4                                                              |
| LU         | 100    | 1'000   | StG § 57 Abs. 3 / § 60 Abs. 2                                                                    |
| UR         | 100    | 1'000   | StG Art. 40 Abs. 2 / Art. 55 Abs. 3 (ESTV does not round)                                        |
| SZ         | 100    | 1'000   | StG § 36 Abs. 3 / § 48 Abs. 2                                                                    |
| OW         | 100    | 1'000   | StG Art. 38 Abs. 2 / Art. 55 Abs. 2                                                              |
| NW         | 100    | 1'000   | StV § 80                                                                                         |
| GL         | 100    | 1'000   | tarif in steps of 100 / StG Art. 46 Abs. 2                                                       |
| ZG         | 100    | 1'000   | VO § 43 Abs. 1                                                                                   |
| FR         | 100    | 1'000   | LICD Art. 37 al. 4 / Art. 62 al. 2                                                               |
| BS         | 100    | 1'000   | StG § 36 Abs. 3 / § 50 Abs. 3                                                                    |
| SH         | 100    | 1'000   | StG Art. 38 Abs. 4 / Art. 49 Abs. 1                                                              |
| AR         | 100    | 1'000   | StG Art. 39 Abs. 2 / Art. 52 Abs. 3                                                              |
| AI         | 100    | 1'000   | StG Art. 38 Abs. 5 / Art. 45 Abs. 3                                                              |
| SG         | 100    | 1'000   | practice / StG Art. 65 Abs. 2                                                                    |
| AG         | 100    | 1'000   | StG § 43 Abs. 3 / § 55 Abs. 2                                                                    |
| TI         | 100    | 1'000   | LT Art. 35 cpv. 3 / Art. 49 cpv. 3                                                               |
| VD         | 100    | 1'000   | LI Art. 46 / Art. 59 al. 3                                                                       |
| VS         | 100    | 1'000   | LF art. 32 al. 2 / art. 60 al. 2                                                                 |
| NE         | 100    | 1'000   | LCdir art. 40 al. 4 / art. 53 al. 4                                                              |
| JU         | 100    | 1'000   | LI art. 150                                                                                      |
| ZH, BL, TG | 100    | 1'000   | no rule in the law, administrative practice (ESTV)                                               |
| SO, GR, GE | none   | none    | no rounding rule in the law (GR: official calculator does not round the fortune; ESTV rounds it) |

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
- Version of 2010 (Stand 1.1.2010, https://srl.lu.ch/api/de/versions/626/pdf_file#page=27), § 62
  Abs. 1: income taxes max. 23 Prozent of the taxable income, "diejenige durch die Vermögenssteuer
  bei einem Reinvermögen von über 200000 Franken 3,3 Promille dieses Vermögens"; Abs. 2: "Übersteigt
  ... der Gesamtbetrag der Einkommens- und der Vermögenssteuer ... 30 Prozent des gesamten
  Reineinkommens, wird die Mehrbelastung um die Hälfte ... herabgesetzt. Die Gesamtbelastung ...
  darf 45 Prozent des Reineinkommens nicht übersteigen, muss aber mindestens 4,5 Promille des
  steuerbaren Vermögens betragen." Replaced on 1.1.2011 by 22,8 / 22,4 Prozent and 3,0 Promille of
  the taxable fortune (G 2009 321, Stand 1.1.2011:
  https://srl.lu.ch/api/de/versions/329/pdf_file#page=28).
- 2010 here: the fortune taxes at most 3,3 Promille of the net wealth (the fortune entered, with
  the own home) when it exceeds 200'000; the combined relief where the Reineinkommen is known
  (gross / net incomes: income before the social deductions), all six components reduced
  proportionally. Not applied to taxable incomes (Reineinkommen unknown).
- ESTV calculator: 2010 the same (Hasle, gross fortune 1 Mio, taxable 950'000: fortune taxes 3'064,
  not capped; gross 60'000 with 3 / 3.5 Mio: income taxes reduced by the Abs. 2 relief, 5 Mio: not,
  4,5 Promille minimum). 2011-2019 3,0 Promille, also applied here. The fortune cap (Abs. 2) is
  not applied by ESTV in 2022-2026 (accepted deviation).
- Code: `lib/taxes/cantonRules.ts` (`getMaximumIncomeTaxBurden`, `getMaximumFortuneTaxBurden`,
  `getCombinedBurdenRelief`), applied in `lib/taxes/factor/index.ts`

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
- Families of more than one confession (no confession included): Vereinbarung der Landeskirchen vom 23. Mai 2000 (gestützt auf § 8a Abs. 3 Kirchengesetz), https://www.ref-bl.ch/rechtstext/5.16.
  § 1 Abs. 1: spouses without children "je die Hälfte der gesamten Steuer" (lit. a); the spouses
  "und die Gesamtheit der ihrer elterlichen Sorge anvertrauten Kinder: je einen Drittel" (lit. b);
  a single, divorced or widowed parent and the children "je die Hälfte" (lit. c). Abs. 2: within
  the children's share "nach der Zahl der den einzelnen Konfessionen angehörenden Kinder". § 2:
  each share by the rules of its church.
- The share of the children is applied to pension capital, with the confessions of the children
  (`childrenConfessions`). Without them the children follow their parents (assumption, the
  agreement names no default; the children of a couple of two confessions half each), which gives
  half per spouse: the result of the ESTV calculator, which has no confession of the children. The
  income and wealth tax shares between the persons only.
- Code: `lib/taxes/cantonRules.ts` (`getChurchTaxBase`), `lib/taxes/pensionCapital/index.ts`
  (`getPensionCapitalChurchShares`)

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

- LCdir NE art. 40bbis / ter / quater al. 3: married couples and single parents: rate of 52 % of
  the income (since 2021, art. 40bbis al. 3 "avec effet au 1er janvier 2021"; 55 % until 2020,
  art. 40 / 40a / 40b al. 3). The splitting is taken from the ESTV tarif data (1/0.55 until 2020,
  1/0.52 from 2021).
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
- https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2022.pdf (…\_2023,
  …\_2024, …\_2025.pdf)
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

## Pension capital (Kapitalleistungen aus Vorsorge)

Rules of 2026, implemented in `lib/taxes/pensionCapital/provider.ts` (`getPensionCapitalDefinition`), compared with the ESTV capital set (`data/fixtures/capital/2026.json`). Sources with verbatim quotes: [docs/research/](research/README.md), section "A. Pension capital", and the [law audit](research/law-audit-2026.md). Earlier years: definitions by first year of application from 2010, read in the official versions of each year (validity periods: [Pension capital: versions 2010–2026](#pension-capital-versions-20102026)) and compared with the ESTV capital sets 2013, 2019 and 2022.

Beneficiaries: `persons[].capital` gives the amount received by each person (default: the whole `fortune` to person 1). TI and VS convert each payment with the age and sex of its beneficiary (federal conversion table, `lib/taxes/pensionCapital/conversionTable.ts`; unknown sex: male column, assumption); BS and BL tax the payments of the spouses separately; all other cantons and the federal tax add them up.

### [FED-DBG-38] Federal tax on pension capital

- DBG Art. 38 Abs. 2: one fifth of the Art. 36 tarif.
- https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_38

### [ZH-StG-37] ZH pension capital

- Rule: Rate of 1/20 of the capital (Verheiratetentarif for married persons and persons with children), simple state tax min 2 %. Capital and annual amount rounded down to 100 (ZStB 173.1 Rz 45), rate truncated to 3 decimals (Rz 67), simple state tax rounded down to the franc (Rz 71); the payable amounts (Rz 78: CHF 0.05) are output in whole francs (convention).
- Legal basis: [ZH-StG-37] § 37 Abs. 1 StG (since 2022); ZStB 22.1 Rz 4; [ZH-ZStB-173.1] https://www.zh.ch/de/steuern-finanzen/steuern/treuhaender/steuerbuch/steuerbuch-definition/zstb-173-1.html
- Source: https://www2.zhlex.zh.ch/appl/zhlex_r.nsf/WebView/083A485AA80549FDC12589D60021B5FA/$File/631.1_8.6.97_121.pdf

### [BE-StG-44] BE pension capital

- Rule: VORSORGESTEUER tarif (Abs. 2 married/with children, Abs. 3 others, Freigrenze 5 300 in the data), capital rounded down to 100.
- Legal basis: [BE-StG-44] Art. 44 Abs. 2–5 StG
- Source: https://www.belex.sites.be.ch/app/de/texts_of_law/661.11

### [LU-StG-58] LU pension capital

- Rule: 2025–2027: 0.5 % first 40 000, 1.4 % above (VORSORGESTEUER table); capital rounded down to 100 (§ 57 Abs. 3, general rule). 2010–2024: 1/3 of the rate, min 0.5 % (identical in every version since 2010) (official versions 2022 https://srl.lu.ch/api/de/versions/3866/pdf_file, 2023 …/3961/pdf_file, 2024 …/4138/pdf_file).
- Legal basis: [LU-StG-58] § 58 Abs. 2, § 259f Abs. 1 StG
- Source: https://srl.lu.ch/app/de/texts_of_law/620

### [UR-StG-45] UR pension capital

- Rule: 1.9 % canton and municipality, church 0.5 % of the capital; capital rounded down to 100 for all three bases (Art. 40 Abs. 2, no exemption for Art. 45 found; ESTV: not rounded).
- Legal basis: [UR-StG-45] Art. 45 Abs. 2 StG; [UR-StG-40] Art. 40 Abs. 2
- Source: https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211

### [SZ-StG-38] SZ pension capital

- Rule: Rate of 1/25 (married: divisor 1.9), canton § 36a tarif, municipality and church § 36 tarif, top rate on the whole income; max 2.5 % (2022–2025), 1.5 % (from 2026). Capital rounded down to 100 (§ 36 Abs. 3); annual amount and amount after the divisor rounded down to 100 and the maximum of the unrounded capital: convention (ESTV). The tax administration assesses with 2.5 % while the appeal is pending (cantonal notice).
- Legal basis: [SZ-StG-38] § 38 Abs. 1 (version 21.5.2025, § 250j Abs. 3); [SZ-StG-36] § 36, § 36a
- Source: https://www.sz.ch/public/upload/assets/29694/172_200.pdf

### [OW-StG-40] OW pension capital

- Rule: 2/5 of the tarif (flat 1.8 %), capital rounded down to 100.
- Legal basis: [OW-StG-40] Art. 40 Abs. 2, Art. 38 Abs. 2 StG
- Source: https://gdb.ow.ch/app/de/texts_of_law/641.4

### [NW-StG-42] NW pension capital

- Rule: 1/4 of the Art. 40 rates (divisor 1.85 for married persons and persons with children), min 0.5 %, top rate 2.75 % on the whole income from 166 000. Capital rounded down to 100 (StV § 80); rate amount rounded down to 100 after the divisor: convention (ESTV), kept provisionally.
- Legal basis: [NW-StG-42] Art. 42 Abs. 3; [NW-StG-40] Art. 40 Abs. 1 Ziff. 18 / Abs. 2 StG
- Source: https://gesetze.nw.ch/app/de/texts_of_law/521.1

### [GL-StG-36] GL pension capital

- Rule: Flat 4 %.
- Legal basis: [GL-StG-36] Art. 36 Abs. 1 StG
- Source: https://www.estv2.admin.ch/stp/kb/gl-de.pdf

### [ZG-StG-37] ZG pension capital

- Rule: 30 % of the tarif up to the threshold, 40 % above (bracket-wise), min 1 %; threshold 2010–2011 216 000, 2012–2022 218 200, 2023 223 200, 2024 227 400, 2025 230 400, 2026 230 600, 2027 231 600 (Steuerverwaltung Zug, «Sozialabzüge ab 2001 bis 2027»); § 35 Abs. 2 tarif for married persons and persons with children. Capital rounded down to 100 (VO § 43).
- Legal basis: [ZG-StG-37] § 37 Abs. 2, § 45 Abs. 1 StG
- Source: https://bgs.zg.ch/app/de/texts_of_law/632.1 ; https://cdn.zg.ch/dam/jcr:736ef31a-f3e3-48f3-ad5d-9870761a47c1/Sozialabz%C3%BCge%20ab%202001-2026.pdf

### [FR-LICD-39] FR pension capital

- Rule: From 2023: 1/2/3/4 % per 50 000, 5 % above; deduction 10 000 for families; exempt if the net capital is below 10 000; cantonal coefficient not applied (100 %). 2022: 40 000 at 2 %, 40 000 at 3 %, 50 000 at 4 %, 60 000 at 5 %, rest 6 %, deduction 5 000 for families, exempt below 5 000, fixed rates (art. 2; https://bdlf.fr.ch/api/fr/versions/7058/pdf_file). Net capital rounded down to 100 (art. 37 al. 4, statutory interpretation).
- Legal basis: [FR-LICD-39] art. 39 al. 2, 2bis, 4; art. 2 al. 2 LICD
- Source: https://bdlf.fr.ch/app/fr/texts_of_law/631.1

### [SO-StG-47] SO pension capital

- Rule: 1/4 of the § 44 tax, divisor 1.9 for families, 10.5 % of the whole income from 319 900; no rounding.
- Legal basis: [SO-StG-47] § 47 Abs. 2; [SO-StG-44] § 44 Abs. 1/2 StG
- Source: https://bgs.so.ch/app/de/texts_of_law/614.11

### [BS-StG-39] BS pension capital

- Rule: 3/4/6/8 % (VORSORGESTEUER table), the same for everybody, payments of the spouses taxed separately ("ohne Zusammenrechnung unter Ehegatten"); applied to the actual capital (published § 39 tarif from CHF 0; ESTV: rounded down to 100). Church tax: church rate × simple tax (ordinances: percentage of the cantonal income tax; ESTV: none), shared by the couple (half per spouse: ERK IV D 1 § 3 Abs. 1 "Gehört nur ein Ehegatte der Kirche an, wird die Hälfte der vollen Steuer erhoben", the same in the Roman Catholic Steuerordnung § 3; no share of the children), whoever receives the payment.
- Legal basis: [BS-StG-39] § 39 Abs. 1 StG; Roman Catholic Steuerordnung §§ 1, 37; Reformed ordinance IV D 1
- Source: https://www.gesetzessammlung.bs.ch/api/de/versions/6834/pdf_file ; https://www.rkk-bs.ch/media/files/8AR4L98T/6.10_Steuerordnung.pdf?dl=1 ; https://www.erk-bs.ch/rechtstext/IV+D+1

### [BL-StG-36] BL pension capital

- Rule: 2 % / 6 % from 400 000, max 4.5 %; payments of jointly assessed persons not added up (§ 36), each beneficiary taxed separately; no rounding (convention (ESTV)). Church: roman catholic % of the cantonal tax; reformed and christ catholic: church rate × 1/5 of the capital (christ catholic: Steuerreglement of the parish § 3, regulation filed by Niederdorf). Shared in the family: half per spouse; with `childrenConfessions` one third for each spouse and for the children as a group, half each for a single parent and the children (agreement of the churches of 23 May 2000 § 1).
- Legal basis: [BL-StG-36] § 36 Abs. 2 StG; [BL-KirchG-8a] Finanzordnung ref. Kirche Anhang I § 1 Abs. 4, Vereinbarung vom 23. Mai 2000 § 1
- Source: https://bl.clex.ch/app/de/texts_of_law/331 ; https://refbl.ch/de/media/download/33eae7953e6a7b68b83aab4498d7ff010e5c2f75 ; https://niederdorf.ch/sites/default/files/2017-11/Christkatholische%20Kirchgemeinde%20BL-%20Vertrag%20Steuereinzug-3500.05.pdf#page=3 ; https://www.ref-bl.ch/rechtstext/5.16

### [SH-StG-40] SH pension capital

- Rule: 1/5 of the Art. 38 tarif, divisor 1.9 (rate amount rounded down to 100: convention (ESTV), kept provisionally), capital rounded down to 100 (Art. 38 Abs. 4), uniform 9.9 % above 210 100.
- Legal basis: [SH-StG-40] Art. 40 Abs. 2; [SH-StG-38] Art. 38 Abs. 1 lit. n, Abs. 2, Abs. 4 StG
- Source: https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100

### [AR-StG-41] AR pension capital

- Rule: Own tarif 0.75 % / 1 % (married/with children), 1 % / 1.3333 % (others), threshold in the data. Capital rounded down to 100 (Art. 39 Abs. 2, general rule).
- Legal basis: [AR-StG-41] Art. 41 Abs. 1 StG
- Source: https://www.estv2.admin.ch/stp/kb/ar-de.pdf

### [AI-StG-40] AI pension capital

- Rule: 1/4 of the rate (rate of half the capital for families), min 0.5 % of the capital as paid (convention (ESTV)). Capital rounded down to 100 (Art. 38 Abs. 5, interpretation).
- Legal basis: [AI-StG-40] Art. 40 Abs. 1, Art. 38 Abs. 3 StG
- Source: https://www.estv2.admin.ch/stp/kb/ai-de.pdf

### [SG-StG-52] SG pension capital

- Rule: 2.0 % families, 2.2 % others; no rounding (convention (ESTV)).
- Legal basis: [SG-StG-52] Art. 52 Abs. 2/3 StG
- Source: https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1

### [GR-StG-40a] GR pension capital

- Rule: Rate of 1/15 (VORSORGESTEUER tarif, divisor 1.9 for families), rate min 1.5 %, max 2 %; exempt below the indexed Freigrenze (5 800 2019–2022, 6 000 2023–2024, 6 200 from 2025; see the versions below). Annual amount 1/15 of the capital, not rounded (ESTV: rounded down to 100).
- Legal basis: [GR-StG-40a] Art. 40a Abs. 1/4, Art. 39 Abs. 2/3 StG
- Source: https://www.estv2.admin.ch/stp/kb/gr-de.pdf

### [AG-StG-45] AG pension capital

- Rule: 30 % of the tarif (rate of half the capital for families), min 1 %, capital rounded down to 100; simple tax rounded down to the franc after 30 % and the minimum (StGV § 29 Abs. 1, better supported reading; ESTV: not rounded).
- Legal basis: [AG-StG-45] § 45 Abs. 1, § 43 Abs. 2/3 StG; [AG-StGV-29] https://gesetzessammlungen.ag.ch/api/de/versions/3915/pdf_file
- Source: https://gesetzessammlungen.ag.ch/app/de/texts_of_law/651.100

### [TG-StG-39] TG pension capital

- Rule: 2.0 % families, 2.4 % others. Capital rounded down to 100: convention (ESTV), kept provisionally.
- Legal basis: [TG-StG-39] § 39 Abs. 2 StG; StP 39 Nr. 2
- Source: https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1

### TI pension capital

- Rule: Rate of the annual benefit (art. 35 tarif, cpv. 2 for families), min 2 %, max 3 % (from 2024). Annual benefit: each payment × coefficient of its beneficiary (federal table by age and sex), individual annuities truncated to the franc (convention), summed, rounded down to 100 once (Art. 35 cpv. 3). ESTV: 5.06 % of the capital.
- Legal basis: [TI-LT-38] Art. 38 cpv. 2 LT; [TI-CIRC-3-2009] Circolare 3/2009
- Source: https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/12086 ; https://m4.ti.ch/fileadmin/DFE/DC/DOC-CIRC/circ_2009_03.pdf#page=6

### [VD-LI-49] VD pension capital

- Rule: Since 2022: 1/5 of the art. 47 rates, quotient 1.8 for spouses, no LRIPP reduction (2024–2026); 2027: 12 % reduction applies. Capital and rate amount rounded down to 100 (art. 46).
- Legal basis: [VD-LI-49] art. 49 al. 2/4 LI; [VD-LRIPP] art. 4 LRIPP
- Source: https://www.lexfind.ch/tolv/249853/fr ; https://www.lexfind.ch/tolv/258025/fr

### [VS-LF-33b] VS pension capital

- Rule (SCC procedure): capital rounded down to 100; annual benefit = annuity of each beneficiary (federal table by age and sex), rounded down to 100; de-indexed by steps of 10 % with franc truncation after each division; rate in percent with 4 decimals applied to the rounded capital; minimum 2 % of the simple tax; maximum 4 % of the effective cantonal / municipal tax after the municipal coefficient, before the family reduction; family reduction 2 %, max 2 340 (2022), 2 395 (2023, observed in the SCC calculator), 2 430 (2024, published schedule; the SCC calculator implies 2 435), 2 450 (2025–2026), 2 485 (2027); church % of the municipal tax. ESTV: 50.77 ‰ for everybody, exact de-indexation.
- Legal basis: [VS-LF-33b] art. 33b al. 1/4, art. 236 LF; vs.ch Déductions forfaitaires; SCC calculation method and capital calculator
- Source: https://lex.vs.ch/app/fr/texts_of_law/642.1 ; https://www.vs.ch/documents/d/scc/deductions-forfaitaires-2026 ; https://taxcalculator.apps.vs.ch/home/benefit ; https://www.vs.ch/documents/508074/628286/Calcul_IC_site_FR.pdf/1b3253e2-8f6c-9115-a982-4b0c1fa4a2d8

### [GE-LIPP-45] GE pension capital

- Rule: 1/5 of the art. 41 scale, rate of half the capital for families; cantonal rate 1.475 × 0.88 + 0.01 ([GE-LDIRPP-1]); no rounding (convention (ESTV)).
- Legal basis: [GE-LIPP-45] art. 45 al. 2/3 LIPP
- Source: https://silgeneve.ch/legis/data/rsg_d3_08.htm

### [NE-LCdir-42] NE pension capital

- Rule: 1/4 of the scale on the original capital (no rounding), 52 % rate for families at floor100(0.52 × capital), min 2.5 % of the original capital, last tranche rounded down to CHF 0.05 (official calculator `computePrestation`, https://sccoonlinecalculatorpp.ne.ch/). ESTV: capital rounded down to 100.
- Legal basis: [NE-LCdir-42] art. 42 LCdir; art. 40bquater al. 3
- Source: https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf

### [JU-LI-37] JU pension capital

- Rule: Own scale (art. 35 al. 1: married persons and single parents; concubinage with children = others), church % of the cantonal tax. Capital rounded down to 100 (art. 150 LI).
- Legal basis: [JU-LI-37] art. 37 LI, ADLI 2026 art. 2; [JU-LREE-17]
- Source: https://rsju.jura.ch/fr/viewdocument.html?idn=20113&id=39355&v=1&Download=1&Fn=641.111.24_01.01.2026.pdf

### Pension capital: versions 2010–2026

The provision in force in each tax year, read in the official version of that year (cantonal law
collections with version history; where they start later, the PDF archive of
[LexFind](https://www.lexfind.ch), `tolv/<id>` = the version of that date). «ESTV» = the ESTV
capital sets [`2013`](../data/fixtures/capital/2013.json),
[`2019`](../data/fixtures/capital/2019.json), [`2022`](../data/fixtures/capital/2022.json): equal
or explained ([estv-differences.md](estv-differences.md#pension-capital-2026)). Rows marked
_assumption_ are procedural details that the law leaves to the practice and were only documented
for recent years. Research notes: provider comments (`lib/taxes/pensionCapital/provider.ts`).

| Canton | Years             | Rule (change)                                                                                                                                                                                                                                              | Source of the version                                                                                                                                           |
| ------ | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bund   | 2010–2026         | 1/5 of the Art. 36 tarif (2011–2013 "Art. 214 Abs. 1 und 2": single parents still with the married tarif, KS 30 Ziff. 13.4.11; never the reduction per child)                                                                                              | AS 2010 453, AS 2013 2397; https://www.lexfind.ch/tolv/147157/de (2010), /147159/de (2011), /147171/de (2014)                                                   |
| ZH     | 2010–2021         | rate of an annual benefit of **1/10**, min 2 %; ZStB 173.1 of 9.12.2008 (rounding)                                                                                                                                                                         | § 37 Abs. 1 original version, Nachtrag 069 / 103: https://www2.zhlex.zh.ch/appl/zhlex_r.nsf/WebView/D588EC3507AE6848C125774C00485DF7/$File/631.1_8.6.97_69.pdf  |
| ZH     | 2022–             | 1/20, min 2 %                                                                                                                                                                                                                                              | G 14.12.2020 (OS 76, 189), Nachtrag 115                                                                                                                         |
| BE     | 2010              | law brackets 0.8–2.5 % (Abs. 2 version of 24.2.2008, Abs. 3 version of 23.11.2004), Freigrenze 5 000 (ESTV 2010 data: no family table, two wrong bracket widths: law applied)                                                                              | https://www.lexfind.ch/tolv/110028/de                                                                                                                           |
| BE     | 2011              | 0.65–2.0 %, Freigrenze 5 200 (ESTV table)                                                                                                                                                                                                                  | BAG 10-113, https://www.lexfind.ch/tolv/110036/de                                                                                                               |
| BE     | 2012–2023 / 2024– | brackets indexed (BAG 11-99), Freigrenze 5 200; 5 300 from 2024 (ESTV tables equal to the law in every year)                                                                                                                                               | https://www.lexfind.ch/tolv/110067/de; belex 2866 (2024)                                                                                                        |
| LU     | 2010–2024         | 1/3 of the § 57 rate, min 0.5 %                                                                                                                                                                                                                            | https://srl.lu.ch/api/de/versions/626/pdf_file (2010) … /3866 (2022)                                                                                            |
| LU     | 2025–2027         | § 259f: 0.5 % / 1.4 %                                                                                                                                                                                                                                      | https://srl.lu.ch/api/de/versions/4359/pdf_file                                                                                                                 |
| UR     | 2010              | Art. 50 StG of 1.1.2009: 1.9 % / 1.9 % / church 0.5 %; no rounding rule in that law (ordinance not checked): no rounding                                                                                                                                   | https://www.lexfind.ch/tolv/89115/de                                                                                                                            |
| UR     | 2011–             | Art. 45 revised StG, capital rounded down to 100 (Art. 40 Abs. 2)                                                                                                                                                                                          | https://www.lexfind.ch/tolv/89121/de                                                                                                                            |
| SZ     | 2010–2014         | 1/25, divisor 1.9 (married), **max 2 %**, one tarif for canton and municipalities (3.65 % above 225 800)                                                                                                                                                   | https://www.lexfind.ch/tolv/84212/de; https://www.sz.ch/public/upload/assets/16601/Rechtsgrundlagen_Gueltig_fuer_2013.pdf?fp=4                                  |
| SZ     | 2015–2025 / 2026– | max 2.5 % (version 21.5.2014), cantonal tarif § 36a / max 1.5 % (version 21.5.2025, appeal pending)                                                                                                                                                        | https://www.lexfind.ch/tolv/84227/de; https://www.lexfind.ch/tolv/258125/de                                                                                     |
| OW     | 2010–             | 2/5 of the tarif, unchanged                                                                                                                                                                                                                                | https://gdb.ow.ch/app/de/texts_of_law/641.4 (change table)                                                                                                      |
| NW     | 2010–2020         | **2/5** of the Art. 40 rates, **min 0.8 %**, divisor 1.85; top rate 3.0 % from 300 000 (2010), 2.75 % (2011–)                                                                                                                                              | change table "Art. 42 Abs. 3 … 01.01.2021"; ESTV Kantonsblatt 2020                                                                                              |
| NW     | 2021–             | 1/4, min 0.5 %                                                                                                                                                                                                                                             | https://gesetze.nw.ch/app/de/texts_of_law/521.1                                                                                                                 |
| GL     | 2010–             | 4 % (since 1.1.2010)                                                                                                                                                                                                                                       | https://www.estv2.admin.ch/stp/kb/gl-de.pdf                                                                                                                     |
| ZG     | 2010–             | 30 % / 40 % above the threshold, min 1 %; threshold 216 000 (2010–2011), 218 200 (2012–2022), … 231 600 (2027)                                                                                                                                             | § 37 Abs. 2 (version 1.1.2010); https://bgs.zg.ch/app/de/texts_of_law/632.1                                                                                     |
| FR     | 2010–2022 / 2023– | 2/3/4/5/6 %, deduction and exemption 5 000 / 1–5 % per 50 000, 10 000                                                                                                                                                                                      | https://bdlf.fr.ch/api/fr/versions/7058/pdf_file (text identical 2010–2022)                                                                                     |
| SO     | 2010–             | 1/4 of the § 44 tax, unchanged                                                                                                                                                                                                                             | https://bgs.so.ch/app/de/texts_of_law/614.11                                                                                                                    |
| BS     | 2010–             | 3/4/6/8 %, spouses separately, unchanged                                                                                                                                                                                                                   | https://www.gesetzessammlung.bs.ch/api/de/versions/6834/pdf_file                                                                                                |
| BL     | 2010–2013         | rate of the annual benefit (§ 34 Abs. 1 basic tarif), min 2 %, spouses not added up. **Not supported**: the conversion table (BL KM 356 of 2002 or the federal table of 2006) and its rounding were not found (the BL Steuerbuch refuses automated access) | archived official text https://web.archive.org/web/20110916021940/http://www.baselland.ch/331-0-htm.274322.0.html                                               |
| BL     | 2014–             | 2 % / 6 % above 400 000, max 4.5 %                                                                                                                                                                                                                         | GS 38.209, https://bl.clex.ch/api/de/versions/1004/pdf_file                                                                                                     |
| SH     | 2010–             | 1/5 of the Art. 38 tarif, divisor 1.9, unchanged                                                                                                                                                                                                           | https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100                                                                                                            |
| AR     | 2010–             | own tarif; threshold 400 000 (2010–2023), 417 200 (2024–)                                                                                                                                                                                                  | https://ar.clex.ch/api/de/versions/1634/pdf_file                                                                                                                |
| AI     | 2010              | **1/3** of the rate, half rate for **married persons only**, min 0.5 %                                                                                                                                                                                     | https://ai.clex.ch/api/de/versions/575/pdf_file                                                                                                                 |
| AI     | 2011–             | 1/4, married persons and single parents                                                                                                                                                                                                                    | https://ai.clex.ch/api/de/versions/576/pdf_file                                                                                                                 |
| SG     | 2010–2015 / 2016– | 1.5 % / 1.7 % up to 50 000, +0.1 % per 50 000, max 4 % / flat 2.0 % / 2.2 % (both in the ESTV tables)                                                                                                                                                      | https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1                                                                                                    |
| GR     | 2010–2020         | 1/15, divisor 1.9 (married and single parents); **min 1.5 % / max 2.6 % for spouses only, 2 % / 4 % for the others**                                                                                                                                       | https://www.gr-lex.gr.ch/api/de/versions/573/pdf_file                                                                                                           |
| GR     | 2021–             | min 1.5 % / max 2 % for everybody                                                                                                                                                                                                                          | 2021-007, https://www.gr-lex.gr.ch/api/de/versions/3144/pdf_file                                                                                                |
| GR     | Freigrenze        | 5 600 indexed (Art. 4: 3 % steps, rounded up to 100): 5 800 2010–2015 (_derived_), 5 600 2016–2018 (2016: Steuerverwaltung GR), 5 800 2019–2022 (2019–2020: ESTV Kantonsblatt 2021; 2021–2022 _derived_), 6 000 2023–2024 (Kantonsblatt 2023), 6 200 2025– | https://www.gr.ch/DE/institutionen/verwaltung/dfg/stv/ueberuns/aktuelles/Documents/Teilrevision_Stg_Verabschiedung.pdf; ESTV Kantonsblatt GR 2021 / 2023 / 2026 |
| AG     | 2010–2013         | **40 %** of the tarif, **no minimum**                                                                                                                                                                                                                      | https://gesetzessammlungen.ag.ch/api/de/versions/345/pdf_file                                                                                                   |
| AG     | 2014–             | 30 %, min 1 %                                                                                                                                                                                                                                              | 2012/7-05, https://gesetzessammlungen.ag.ch/api/de/versions/1937/pdf_file                                                                                       |
| TG     | 2010–             | 2 % / 2.4 % (since 1.1.2008)                                                                                                                                                                                                                               | https://www.rechtsbuch.tg.ch/api/de/versions/52/pdf_file                                                                                                        |
| TI     | 2010–2023 / 2024– | rate of the annual benefit, min 2 % (since 2001), Circolare 3/2009 / max 3 %                                                                                                                                                                               | https://www.lexfind.ch/tolv/99426/it; BU 2024, 186                                                                                                              |
| VD     | 2010              | **1/3** of the art. 47 rates; quotient 1.8 also for a single parent living with a child (art. 43 al. 2 let. c; concubinage partner: _assumption_ not included)                                                                                             | https://www.lexfind.ch/tolv/113296/fr                                                                                                                           |
| VD     | 2011–2021 / 2022– | 1/3, quotient 1.8 for spouses only (law of 14.12.2010) / 1/5 (law of 14.12.2021)                                                                                                                                                                           | https://www.lexfind.ch/tolv/113365/fr; /215373/fr                                                                                                               |
| VS     | 2010–2015         | min 2 % / max 4 %, **no family reduction** (al. 4 does not exist)                                                                                                                                                                                          | https://www.lexfind.ch/tolv/97494/fr                                                                                                                            |
| VS     | 2016–2023         | family reduction 2 %, max **2 340** (not indexed: art. 236 covers art. 33b al. 4 only since 2024; the SCC calculator shows 2 395 for 2023)                                                                                                                 | https://lex.vs.ch/api/fr/versions/354/pdf_file                                                                                                                  |
| VS     | 2024–             | 2 430 (2024), 2 450 (2025–2026), 2 485 (2027)                                                                                                                                                                                                              | RO/AGS 2024-152; vs.ch Déductions forfaitaires 2025–2027                                                                                                        |
| VS     | 2010–2021         | SCC procedure (conversion table, rounding, rate decimals, maximum of the effective tax): _assumption_, no dated publication found                                                                                                                          | –                                                                                                                                                               |
| NE     | 2010–2020 / 2021– | 1/4, min 2.5 %, family rate **55 %** / 52 % (the calculator conventions before 2022: _assumption_)                                                                                                                                                         | https://www.lexfind.ch/tolv/57175/fr; RSN état 2021 art. 40bbis al. 3                                                                                           |
| GE     | 2010–             | 1/5 of the art. 41 scale (LIPP in force since 2010); not modelled: art. 41 al. 4 (since 2024) 55.56 % for a single parent sharing custody                                                                                                                  | https://www.lexfind.ch/tolv/179572/fr; /234838/fr                                                                                                               |
| JU     | 2010–             | own scale, tranche by ADLI: 53 000 (2010), 53 200, 53 300 (2012), 53 100 (2013–2015), 52 400, 52 500, 52 600, 53 200 (2019), 53 600 (2020–2022), 55 000, 55 900, 56 700 (2025–2026). 2012: law brackets (ESTV data lack the table of the others)           | ADLI 641.111.09–.24, https://rsju.jura.ch                                                                                                                       |

Not checked before 2022: the church bases (VS, JU, TG, NE, GE, BL) and the practice notes of TG
(single parents at 2 %, StP 39 Nr. 2 of 2023): assumed unchanged.

## Income and fortune tax deductions (employed persons)

Rules of 2026, implemented in `lib/taxes/deduction/cantons/<xx>.ts` (federal rules: `lib/taxes/deduction/common.ts`), amounts from the ESTV deduction tables of the tax year; amounts outside the tables are law amounts dated by their first tax year (years without a source are marked NOT FOUND in the code). Corrections of the [law audit 2026](research/law-audit-2026.md): statutory rules and official practice take precedence over the ESTV calculator. Verified against the ESTV gross income set (`data/fixtures/detailed/2026.json`). Sources with verbatim quotes: [docs/research/](research/README.md), section "B. Deductions".

Estimates used as defaults when the fact is not entered (no legal basis, [facts table](estv-differences.md#gross-incomes-deductions-2026)): insurance premiums 4'560 per adult and 1'200 per minor child (not for the flat amounts of AG, BS, FR); pension contributions inferred from a positive salary; rent 25 % of the net salaries (VD, ZG); children without `childrenAges`: minors aged 10; adult children are in education unless `childrenInEducation` says otherwise; GR / SG school stage from the age; childcare total split between the children under 14. Shared rules: childcare costs per child under 14 (DBG Art. 33 Abs. 3, StHG Art. 9 Abs. 2 m), own care coordinated per child; no child deduction for an adult child not in education.

### [AG-StG-40] [AG-StG-42] [AG-StG-54] AG deductions

- prof. expenses 3 % (2'000–4'000); insurance flat amount 7'600/3'800, not limited by the premiums (§ 40 lit. g "als Pauschalbetrag"); 2nd earner 600 (§ 40 lit. h); child <14 9'300, <18 10'300, adult 12'400 (§ 42 Abs. 1 lit. a); low income steps 12'000…1'000 below 15'000…35'000 (§ 42 Abs. 1bis); fortune 260'000/130'000 + 16'000 per child (§ 54)
- Source: https://www.estv2.admin.ch/stp/kb/ag-de.pdf

### [AI-StG-37] [AI-StG-45] [AI-StKB-12] [AI-StKB-6] AI deductions

- 1'000 + 5 % max. 5'000 (Art. 6 StKB); insurance 5'800/2'900 +1'000/500 without, +600/child (Art. 12 StKB); 2nd earner 500 (Art. 35 Abs. 2); child 6'000 1st/2nd, 8'000 from 3rd (Art. 37); fortune 50'000 per taxpayer + 20'000 per minor (Art. 45)
- Source: https://www.estv2.admin.ch/stp/kb/ai-de.pdf

### [AR-StG-35] [AR-StG-38] [AR-StG-51] [AR-StV-18] AR deductions

- 700 + 10 % max. 2'400 (Art. 18 StV); insurance 5'400/2'700 + 1'000 per child (Art. 35 lit. g); 2nd earner 10 % 2'500–5'200 (lit. h); child <4 5'300, 4–14 7'400, ≥15 11'600, adults in education until the 26th birthday (Art. 38, law ages); until 2019: 5'000 under 7, 6'000 from 7 (ESTV items SozKinderAlterUnter7_EK / Ueber6_EK, law text of these years not found); insurance child supplement only for children with a child deduction; fortune 150'000/75'000 + 25'000 per minor (Art. 51)
- Source: https://www.estv2.admin.ch/stp/kb/ar-de.pdf

### [BE-StG-38] [BE-StG-40] [BE-StG-64] BE deductions

- 3 %; insurance 4'900/2'450, without 7'200/3'600, +700/child (Art. 38 lit. g); 2nd earner 2 % of both incomes max. 9'500 (Art. 38 Abs. 2); 5'300 per taxpayer (married 10'600) (Art. 40 Abs. 1); own household 2'400 single persons only (Abs. 2); child 8'300 (Abs. 3 a); single parent 1'300/child (Abs. 3 c); low income 1'100/2'200 + 600/child (2027: 2'200/4'400), limits 15'000/20'000 (2022–2023), 16'700/22'300 (from 2024), −150/−300 per full 2'000, countable income incl. 10 % of taxable fortune (Abs. 6/7); fortune 18'000 married + 18'000/child (Art. 64), from 2027 at least 9'000 per separately assessed person (Art. 64 Abs. 1 lit. c, law amount over the ESTV item `SozLedig_VM`)
- [BE-StG-65] Art. 65 Abs. 3 (from 2027, BAG 26-055, https://www.belex.sites.be.ch/api/de/versions/3502/pdf_file): no fortune tax if the rate-determining fortune is below 100'000 (separately assessed persons; until 2026 everybody, part of the ESTV tarif) or below 200'000 (spouses): `getFortuneTaxExemptionLimit` (`lib/taxes/cantonRules.ts`), `lib/taxes/factor/index.ts`
- Source: https://www.estv2.admin.ch/stp/kb/be-de.pdf

### [BL-StG-29] [BL-StG-50] [BL-StG-8] BL deductions

- flat 500 (§ 29 Abs. 1 a); insurance 4'000/2'000 + 450/child (§ 29 k); 2nd earner max. 1'000 (§ 8 Abs. 3); no income child deduction (tax credit, cantonRules); fortune 180'000 married/persons with children, 90'000 others (§ 50)
- Source: https://bl.clex.ch/app/de/texts_of_law/331, https://www.estv2.admin.ch/stp/kb/bl-de.pdf

### [BS-StG-27] [BS-StG-32] [BS-StG-35] [BS-StG-49] BS deductions

- flat 4'200 (§ 27 Abs. 2); insurance flat amount 8'400/4'200, not limited by the premiums (§ 32 g "im Pauschalbetrag"); 2nd earner 1'100 (§ 32 Abs. 2); child 9'000 (§ 35 a); 38'000 married / 32'600 single parent (not cohabiting) / 19'500 others, not cumulative (§ 35 c–e, § 42 StV); fortune 150'000 married/single parent, 75'000 others, 15'000 per minor (§ 49)
- Source: https://www.estv2.admin.ch/stp/kb/bs-de.pdf

### [FR-LICD-61] [FR-OFP-6] [FR-OPAMA-1] FR deductions

- 3 % (art. 6 OFP); health premiums as flat amounts 4'810 adult (spouses 9'620) / 4'210 young adult in training / 1'140 child, less premium subsidies, not limited by the premiums (art. 34 g LICD "forfaitairement", art. 1 OPAMA, code 4.110); 2nd earner 500 (art. 34 al. 2); child 8'600/9'600 − 100 per started 1'000 above 62'700 + 10'100 per further child (2022: 62'000 + 10'000; 2027: 66'000 + 10'600), min. 7'100/8'100 (art. 36 al. 1 a); low income 4'100/20'300, 5'100/24'300 with dependants (2022: 4'000/20'000, 5'000/24'000; 2027: 4'300/21'400, 5'400/25'600), −200 per started 1'000, income after the child deductions (art. 36 al. 2); fortune 105'000 up to 125'000 −20'000 per started 35'000 (2027: 110'600 up to 131'600), others 55'000/75'000 −10'000 per 25'000 (art. 61; 2010-2020: 70'000 / 35'000 with the same limits and steps, derived from the ESTV calculator, law text of these years not found)
- Source: https://www.estv2.admin.ch/stp/kb/fr-fr.pdf, https://bdlf.fr.ch

### [GE-LIPP-32] [GE-LIPP-36] [GE-LIPP-39] [GE-LIPP-58] [GE-RCEPF-6] GE deductions

- 3 % 641–1'817 (art. 6 RCEPF); health premiums up to 2× average premium per age class (art. 32 a LIPP); 2nd earner 1'054 (art. 36 LIPP); 13'698 per charge, 10'536 for a child with childcare costs (2026) (art. 39 LIPP); fortune 87'872 / 175'743 (unmarried: only with a minor child) + 43'936 per charge (art. 58 LIPP)
- Source: https://www.estv2.admin.ch/stp/kb/ge-fr.pdf

### [GL-BKV-A1] [GL-StG-31] [GL-StG-33] [GL-StG-45] GL deductions

- 3 %; insurance 6'200/3'100, +50 % without, +1'000/child (Art. 31 Ziff. 7); 2nd earner 10 % 3'600–10'300 (Art. 31 Abs. 2); child 7'200 (Art. 33); fortune 77'400 / 154'700 married and single persons living alone with children + 25'800 per minor (Art. 45)
- Source: https://www.estv2.admin.ch/stp/kb/gl-de.pdf

### [GR-StG-31] [GR-StG-36] [GR-StG-38] [GR-StG-63] GR deductions

- 10 % 1'400–3'300 (Art. 31 c); insurance 9'200/4'600 +2'400/1'200 without, +1'000/child (Art. 36 h); 2nd earner 2'200 (Art. 38 b); child in preschool incl. kindergarten 9'900 (`childrenSchoolStage`, default under 7), older 13'700 (Art. 38 d, practice 038-01); fortune 138'000/69'000 + 28'000 per child (Art. 63)
- Source: https://www.estv2.admin.ch/stp/kb/gr-de.pdf

### [JU-LI-24] [JU-LI-31] [JU-LI-32] [JU-LI-34] [JU-LI-47] JU deductions

- 20 % max. 4'100 (art. 24 LI); insurance 6'800/3'400 + 790 per spouse without, 1'020 per child, 3'400 per child from 19 (art. 31 d); 2nd earner 2'700 (art. 32); married 3'700 (art. 34 i); single parent with earned income 2'700 (art. 34 h); child 5'700, 6'400 each from 3 children (art. 34 d); fortune 57'000/28'500 + 28'500 per child (art. 47)
- Source: https://www.estv2.admin.ch/stp/kb/ju-fr.pdf

### [LU-StG-40] [LU-StG-42] [LU-StG-52] [LU-StV-11] LU deductions

- 3 %; insurance 5'200/2'600 +1'500/700 without, +700/child (§ 40 g); 2nd earner 5'000 (§ 40 Abs. 2, § 13 StV); child 8'100 (§ 42 a; until 2024 two amounts, the lower one until the 6th birthday; ESTV: under 7); own childcare 2'000 per child <14 without third-party costs (§ 42 b); childcare max. 20'200 per child (2026, § 40); low income 14 % × (50'400 / 80'700 − Reineinkommen) (§ 42 e/f); fortune 125'000/62'500 + 12'500 per child (§ 52)
- Source: https://srl.lu.ch/app/de/texts_of_law/620, https://www.estv2.admin.ch/stp/kb/lu-de.pdf

### [NE-LCdir-36] [NE-LCdir-38] [NE-LCdir-39d] [NE-RELCdir-29] NE deductions

- 3 % (art. 29 RELCdir); insurance 4'900/2'500 +25 % without, +800 per dependant (art. 36 g); 2nd earner 25 % max. 1'200 (art. 36 al. 2); low income 3'800 above 48'000 −200 (married and persons with children) / 2'100 above 26'000 −100 per started 1'000 (2022: 3'600 / 2'000) (art. 38); child <4 6'200, 4–14 6'700, ≥15 8'200 (art. 39d); no fortune deductions
- Source: https://www.estv2.admin.ch/stp/kb/ne-fr.pdf

### [NW-StG-35] [NW-StG-36] [NW-StG-39] [NW-StG-53] NW deductions

- 5 % max. 7'000 (§ A1-8 StV); insurance 3'700/1'800 +50 % without, +700/child (Art. 35 Ziff. 7); 2nd earner 1'200 (Art. 36); child 6'400 (Art. 39 Ziff. 1); own care 3'200 per child <14 (Ziff. 3); fortune 70'000/35'000 + 15'000 per minor (Art. 53)
- Source: https://www.estv2.admin.ch/stp/kb/nw-de.pdf

### [OW-ABBerufskosten-3] [OW-StG-35] [OW-StG-37] [OW-StG-54] OW deductions

- 3 %; insurance 3'300/1'700 +50 % without, +700/child (Art. 35 g); 2nd earner 3'400; married / single parent living alone with children 20 % of Reineinkommen 4'300–10'000 (Art. 37 a); child 6'200 (b); 10'000 for everyone (e); low income 10 % × (100'000 with children / 75'000 married / 50'000 − Reineinkommen) (f; from 2012, the ESTV calculator 2010–2011 does not grant it); fortune 50'000/25'000 + 10'000 per child (Art. 54)
- Source: https://www.estv2.admin.ch/stp/kb/ow-de.pdf

### [SG-StG-45] [SG-StG-48] [SG-StG-64] [SG-StV-21] SG deductions

- 700 + 10 % max. 2'400 (Art. 21 StV); insurance 6'800/3'400 +1'100/500 without, +1'100/child (Art. 45 g); 2nd earner 500; child not school age 7'600, school age 10'800, school age from the kindergarten (`childrenSchoolStage`, default from 5) (Art. 48 a, StB 48 Nr. 1); fortune 75'000 per taxpayer + 20'000 per minor (Art. 64)
- Source: https://www.estv2.admin.ch/stp/kb/sg-de.pdf, https://www.sg.ch/content/dam/sgch/steuern-finanzen/steuern/steuerbuch/art-29-52-stg/048_1.pdf

### [SH-StG-35] [SH-StG-37] [SH-StG-48] [SH-StV-18] SH deductions

- 3 %; insurance 7'500/3'750 + 1'000/child (Art. 35 g); 2nd earner 800 (h); child 8'400 (Art. 37 b) + 3'000 under 5 (a); Entlastungsabzug 7'050/25'200 married, 3'525/16'800 others, −150 per started 800 of Reineinkommen (Art. 37 d Ziff. 2, 2022–2029); fortune 100'000/50'000 + 30'000 per minor (Art. 48)
- Source: https://www.estv2.admin.ch/stp/kb/sh-de.pdf, https://www.lexfind.ch/tolv/247338/de

### [SO-StG-41] [SO-StG-43] [SO-StG-71] SO deductions

- 3 % (§ 6 StV13); insurance 5'200/2'600 + 700/child, all +50 % without (§ 41 Abs. 2/3); 2nd earner 1'000; child 9'300 (§ 43 a); fortune 100'000 married / single persons living alone with children, 60'000 others, 20'000 per child (§ 71)
- Source: https://www.estv2.admin.ch/stp/kb/so-de.pdf

### [SZ-StG-28] [SZ-StG-33] [SZ-StG-35] [SZ-StG-47] SZ deductions

- 20 % max. 6'900 (§ 28 Abs. 2); insurance 8'400/4'200 +50 % without, +500/child (§ 33 g); 2nd earner 2'100; 8'400 married / 4'200 others (§ 35 a/b); child 10'000 minor, 12'000 adult until the 28th birthday (c/d); single parent 7'800 while a child is a minor, to the parent receiving the child deduction, also cohabiting (e, Wegleitung § 6.1), 2015–2025 increased for employed single parents with a child under 14 by the earned income up to 3'200 less childcare costs (Merkblatt N 44–45; the ESTV calculator 2010–2025 deducts only 6'300 «Abzug Alleinstehende mit Kindern» for single parents: neither the single deduction nor the increase); Entlastungsabzug 30 % × (70'000/35'000 + 25'000 per child − Reineinkommen − 10 % of the fortune) (§ 35 Abs. 1a); fortune 250'000/125'000 + 30'000 per child (§ 47)
- Source: https://www.estv2.admin.ch/stp/kb/sz-de.pdf

### [TG-BKV-4a] [TG-StG-34] [TG-StG-36] [TG-StG-53] TG deductions

- 3 % (§ 4a BKV); insurance 7'000/3'500 + 1'000/child (§ 34 Ziff. 9); no 2nd earner; child 7'400, in education from 16 8'500, from 20 until 26 10'600 (§ 36 Abs. 2 Ziff. 1); fortune 200'000/100'000 + 100'000 per minor (§ 53)
- Source: https://www.estv2.admin.ch/stp/kb/tg-de.pdf

### [TI-LT-25] [TI-LT-32] [TI-LT-34] [TI-LT-48] TI deductions

- flat 3'500 (art. 25 cpv. 2 LT); insurance 10'900/5'500 +4'500/2'300 without, +1'200/child (art. 32 g, 1bis); 2nd earner 8'100; child 11'500 (art. 34 a); fortune married 60'000 + 30'000 per minor (art. 48)
- Source: https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/12086, https://www.estv2.admin.ch/stp/kb/ti-it.pdf

### [UR-StG-38] [UR-StG-41] [UR-StG-56] UR deductions

- 3 % (RRB Berufskosten Ziff. 3); insurance 3'700/1'800 +50 % without, +700/child (Art. 38 g); 2nd earner: part of the lower income above 15'300 (2022: 14'500), max. 3'700 (Art. 38 Abs. 2); child 8'500 (Art. 41 a); 26'900 married / 21'200 single persons living alone with children / 15'300 others (e–g); fortune 211'700/105'800 + 31'800 per minor (Art. 56)
- Source: https://www.estv2.admin.ch/stp/kb/ur-de.pdf

### [VD-LI-37] [VD-LI-39] [VD-LI-42] [VD-LI-42a] VD deductions

- [VD-LI-58] art. 58: no fortune tax below 50'000, "doublé pour les époux vivant en ménage commun" (table 2026: 60'000 / 120'000); single parents are taxed by the fortune tarif of the single persons (`isFortuneTarifWithoutChildren`, `lib/taxes/income/index.ts`); the ESTV export 2027 puts them into the table of the spouses
- 3 %; insurance 9'900/5'000 + 1'300/child (art. 37 g); 2nd earner 1'700 (art. 37 al. 2); rent above 20 % of the net income, max. 6'800, rent counted max. 11'100 / 13'700 (married, single parent) + 3'700/child (art. 39); low income 17'000 + 5'700 married / 3'200 single parent / 3'500 per child, limit + 99, −100 per started 200, income after the rent deduction (art. 42); family deduction 1'300 married / 2'800 single parent + 1'000/child (also for cohabiting parents, code 725 example 3), reduced by 100 per completed 2'100 (2022: 2'000) above 126'400 and per completed 1'000 above 164'200 (art. 42a); rent deduction not rounded; no child deduction (quotient familial), no fortune deductions
- Source: https://www.estv2.admin.ch/stp/kb/vd-fr.pdf

### [VS-LF-29] [VS-LF-31] [VS-LF-59] [VS-LF-32-3d] VS deductions

- AVS pensioners living alone (art. 32 al. 3 let. d, since 2026, RO/AGS 2024-152): 3'000 / 2'000 / 1'000 up to a net income (after let. b) of 30'000 / 40'000 / 50'000 (2027: 3'040 / 2'020 / 1'010 up to 30'440 / 40'590 / 50'730), taxable fortune below 100'000; applied to single persons without children at or past the AHV reference age at the end of the year (an early AVS pension is not an input); not in the ESTV data
- 3 %; insurance 7'600/3'800 + 1'130/child (art. 29 g); 2nd earner max. 7'000 (al. 2); own childcare 3'130 per child <14 without third-party costs (art. 29 l); child <6 7'860, 6–15 8'940, 16+ 11'930 (SCC guide), +1'240 per child from the 3rd (art. 31 b); single persons without children 21'250 −2'125 per started 1'580, 0 above 35'470 (art. 32 al. 3 b/c, schedule per year 2022–2027); fortune 45'000 / 90'000, cohabiting parents 45'000 each from 2025 (art. 59 al. 1 abis)
- Source: https://www.estv2.admin.ch/stp/kb/vs-fr.pdf

### [ZG-StG-30] [ZG-StG-33] [ZG-StG-44] ZG deductions

- 3 %; insurance 9'200/4'600 +50 % without, +1'600/child (§ 30 g); 2nd earner 4'600 (h); 24'000 married and persons with children / 12'000 others (§ 33 Ziff. 1); child 12'600, from 15 24'800 (Ziff. 2); own care 12'200 per child <15 without third-party costs (§ 33 Abs. 2); rent 30 % max. 10'800, tenants only (§ 33 Ziff. 5 a); until 2020 (version before the revision accepted on 7.3.2021, https://kr-geschaefte.zug.ch/dokumente/8727/3091-2-16308_Steuergesetz.pdf): 20 % of the rent max. (7'900) up to a Reineinkommen of 70'000 (indexed, § 45: 76'000 in 2010-2011, 76'400 in 2012-2020; Steuermäppchen ZG 2010 p. 10, Bericht ZG 2012 p. 12, ESTV calculator 2010 / 2012 / 2020), or 4'000 (married, persons with children) / 2'000 (others) up to 180'000 / 90'000, indexed: 2012 180'000 / 90'000, 2013-2019 180'400 / 90'200 (Formular SV 2019 p. 4), 2020 181'000 / 90'500 (Wegleitung 2020 p. 43, code 407; ESTV calculator the same), the higher one (lump sums from 2012 in the ESTV data); own care until 2011 for children under 16 (2012: under 15) only up to the same indexed limit of 76'000 (Steuermäppchen 2010 p. 10, ESTV calculator 2010-2012); third-party childcare until 2011 also for children of 15; fortune 408'000/204'000 + 102'000 per minor (§ 44)
- Source: https://www.estv2.admin.ch/stp/kb/zg-de.pdf

### [ZH-StG-31] [ZH-StG-34] ZH deductions

- 3 % (VPBU Ziff. I/3); insurance 5'800/2'900 +50 % without, +1'300/child (§ 31 g); 2nd earner 6'200 (§ 31 Abs. 2); child 9'400 (§ 34 a); no fortune deductions
- Source: https://www.estv2.admin.ch/stp/kb/zh-de.pdf

### [AR-HUNDWIL-2013] Hundwil AR, municipal multiplier 2013

- The ESTV export 2013 has `IncomeRateCity` 43 for Hundwil (BFS 3002); `FortuneRateCity` of the
  same record is 430, the municipal multiplier is 430 in 2012 and 470 in 2014.
- Kanton Appenzell Ausserrhoden, Rechenschaftsbericht 2013, p. 75 («Steuerkraft der Gemeinden»,
  «Zahlen in Klammern = Steuerfüsse 2013»): Hundwil (4,30).
  https://ar.ch/fileadmin/user_upload/Regierungsrat/Rechenschaftsberichte/RechenschaftsBericht2013.pdf
- The engine calculates with 430 %; the export file stays as ESTV publishes it and the correction
  applies only while the export has 43. The ESTV calculator returns a tenth of the municipal
  income tax (17 cases of the coverage set 2013, pinned).
- Code: `lib/taxes/factor/provider.ts` (`taxFactorCorrections`); known deviation `AR-HUNDWIL-2013`

## Rules taken from the ESTV calculator (no legal source found)

- Splitting: the taxable income (rounded by the canton rule) is divided by the divisor without
  rounding the divided income again; rate method (rate of the divided income rounded down to 100,
  applied to the whole income) in GL, NW, SH, SZ, VD, TG, SG, AI and NE (NE LCdir art. 40b: "taux
  correspondant au 52 % de son montant"). Verified with incomes that are not multiples of 200.
- BL formula tarif: the divided income is rounded to the franc; church fortune tax of reformed and
  christ catholic members on the exact (not rounded) fortune.
- BS city of Basel: StG § 2 Abs. 3 "In der Stadt Basel werden keine kommunalen Steuern erhoben";
  the canton levies 100 % of the cantonal tax there, while Riehen and Bettingen levy their own
  municipal taxes and their residents pay 50 % of the cantonal tax (§ 2 Abs. 1). The ESTV data
  (factors canton 50 / city 50 for BFS 2701) and calculator show the Basel tax as a canton and a
  city half, each rounded; the engine keeps that split, the sum is the full cantonal tax
  (https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100).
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

| Rule                                                        | Law                                                            | ESTV calculator                           |
| ----------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------- |
| [TI-LT-290]                                                 | 40 CHF per person                                              | 20 CHF in most municipalities             |
| [UR-StG-40-55]                                              | income /100, fortune /1'000 rounded down                       | no rounding                               |
| [LU-StG-62] Abs. 2                                          | fortune taxes max. 3.0 ‰ (2020–2023: 3.5 ‰)                    | not applied                               |
| [SH-StG-38]                                                 | uniform 9.9 % above 210'100                                    | tarif table continued                     |
| [VS-LF] art. 32 al. 3 lit. c                                | no family rebate for cohabiting couples                        | rebate granted with children              |
| [VS-LF] calculation method                                  | truncation per step, rate with 4 decimals                      | exact division                            |
| [VD-LI-43]                                                  | 212'900 + 23'600 per child (2025)                              | 200'900 + 22'300 per child                |
| [SG-StG-50] [NW-StG-40] [AR-StG-39] [SZ-StG-36] [SO-StG-44] | top rate on the whole income                                   | tarif table continued                     |
| [GR-StG-64] [ROUND]                                         | fortune not rounded, 1.7 ‰ of the whole fortune                | rounded to 1'000                          |
| [FR-LICD-37]                                                | stepped rate scale, minimal rate for families                  | linear interpolation                      |
| [TI-LT-35]                                                  | thresholds of Art. 35 LT                                       | ESTV export 2026/2027 shifted by +100 CHF |
| [AR-HUNDWIL-2013]                                           | municipal multiplier of Hundwil 2013: 430 %                    | 43 % in the export                        |
| [AG-StGV-29]                                                | simple tax rounded down to the franc                           | not rounded                               |
| [TG-StP-37]                                                 | rate of half the income rounded to 4 decimals, tax to 5 Rappen | not rounded                               |
| [ROUND] FR                                                  | income rounded down to 100 (LICD Art. 37 al. 4)                | not rounded                               |
| [ROUND] NE                                                  | fortune rounded down to 1'000 (LCdir art. 53 al. 4)            | not rounded in 2022–2024                  |
| [UR-StG-59] household                                       | church personal tax if a spouse is a member                    | first person only                         |
| [PERS] SO                                                   | church parish personal tax per person                          | first person for both spouses             |
| [UR-StG-59]                                                 | no church personal tax for christ catholics                    | +30                                       |

## Known data issues of the ESTV export

- The ESTV calculator uses the current ESTV data of past years (e.g. corrected Steuerfüsse 2024);
  `yarn importdata <year> --download` refreshes the raw data (re-imported for 2022–2026 on 1.12.2026).
- "Moutier (simulation provisoire)" (JU) is no longer part of the ESTV data 2025.
- Hundwil AR 2013: municipal income multiplier 43 instead of 430, corrected at load
  ([AR-HUNDWIL-2013]).

- 2027 (not yet released by ESTV): several staged tarifs are copies of older years (ZH = 2024,
  SZ = 2022, NW = 2023, BE / GL / SG / GE / NE / BL = 2025, SO = 2022–2025), NW factors 2027 show
  the 2025 cantonal rate. Re-import when ESTV releases 2027.
- NE 2022: the law (LCdir art. 40b) uses the rate of 55 % of the income (divisor 1.818) until 2022,
  the ESTV export has 1.923.
