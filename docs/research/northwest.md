# BE / BL / BS / SO / AG: pension capital and income deductions (tax year 2026)

Working folder: `scratchpad/research/nw/`
- Sources (Firecrawl scrapes): `nw/src/` contains `kb_{be,bl,bs,so,ag}.md` (ESTV Kantonsblätter, "Stand: Februar 2026"), `be_stg.md`, `bl_stg.md`, `bs_stg.md`, `so_stg.md`, `ag_stg.md` and `ag_stgv.md` (official law collections).
- Scripts: `nw/scripts/lib.py`, `capA.py` (BE, BS, BL), `capB.py` (SO, AG) and `dedB.py` (deductions). Outputs are in `nw/scripts/capital_out.txt` and `nw/scripts/deductions_out.txt`.
- Run them with `python3 -I nw/scripts/capA.py nw/scripts` (same for `capB.py`) and `python3 -I nw/scripts/dedB.py`.
- Ground truth: `data/fixtures/capital/2026.json` (22 cases per canton) and `data/fixtures/detailed/2026.json`. The detailed file had 364 cases, 14 per canton, when I re-read it at the end (generatedAt 2026-12-02).
- Comparison rule: each ESTV amount is rounded half-up to the franc, and one rounding is applied per component.

## Summary of verification

| Canton | A: capital canton / city / church | B: taxable income / taxable fortune | B: single ESTV cantonal deduction entries |
|---|---|---|---|
| BE | 22/22 / 22/22 / 22/22 | 14/14 / 14/14 | 62/62 |
| BL | 22/22 / 22/22 / 22/22 | 14/14 / 14/14 | 31/31 |
| BS | 22/22 / 22/22 / 22/22 | 14/14 / 14/14 | 53/53 |
| SO | 22/22 / 22/22 / 22/22 | 14/14 / 14/14 | 39/39 |
| AG | 22/22 / 22/22 / 22/22 | 14/14 / 14/14 | 43/43 |

Differences from the current `lib/taxes/pensionCapital/provider.ts` ("as of 2022"):
- **BE:** `amountFree: 5200` is outdated. In 2026 it is 5300, and it is a Freigrenze (exemption threshold), not a Freibetrag (exempt amount). The 2026 tarif data already encodes it. The capital must be rounded down to 100.
- **BL:** do not round the capital. Reformed / christ-catholic church tax = church rate % × **capital / 5**. Roman catholic church tax = rate % × cantonal tax.
- **BS:** round the capital down to 100. ESTV church tax = 0.
- **SO:** use the divisor 1.9 for families. Do not round. Use the tarif table literally, without the "10.5 % of the whole income" top-rate rule.
- **AG:** round the capital down to 100. Use the rate of half the capital for families. Do **not** apply the StGV § 29 rounding of the simple tax to the franc.

---

### BE (Bern, 4)

#### A. Pension capital
**Rule:**
```
x      = floor100(capital)                         # Art. 44 Abs. 5
simple = VORSORGESTEUER tarif (Art. 44 Abs. 2 married / single with children; Abs. 3 all others)(x)
         # tarif data: row 0 % up to 5'300, so capital < 5'300 → 0 (Freigrenze, Abs. 4); at 5'300 the full tarif applies from the first franc
canton = simple × IncomeRateCanton% ; city = simple × IncomeRateCity% ; church = simple × Σ(share × church rate%)
```
- No social deductions apply (Art. 44 Abs. 1). The married tarif applies to married persons, registered partners and single persons or concubines with children. ESTV uses it for c + 1 child, which matches.
- **Legal basis:** StG BE (BSG 661.11), Art. 44, https://www.belex.sites.be.ch/app/de/texts_of_law/661.11. Version in force 01.01.2026–31.12.2026; ESTV Kantonsblatt BE, https://www.estv2.admin.ch/stp/kb/be-de.pdf.
  - Abs. 1: "Einer separaten Besteuerung unterliegen ohne Berücksichtigung von Sozialabzügen a Kapitalleistungen aus Vorsorge, b Zahlungen bei Tod sowie für bleibende körperliche und gesundheitliche Nachteile".
  - Abs. 2 (married / with children): "0,65 für die ersten 55'400 / 0,90 für die weiteren 55'400 / 1,15 … 110'800 / 1,30 … 110'800 / 1,50 … 221'500 / 1,80 … 332'300 / 1,90 … 553'900 / 2,00 für jedes weitere Einkommen", with the note "*Gültig ab Steuerperiode 2026."
  - Abs. 3 (others): "0,65 für die ersten 27'700 / 0,85 … 27'700 / 1,10 … 55'400 / 1,15 … 55'400 / 1,30 … 110'800 / 1,60 … 166'200 / 1,85 … 276'900 / 1,90 … 553'900 / 2,00 …".
  - Abs. 4: "Kapitalleistungen unter 5300 Franken sind steuerfrei. Mehrere Kapitalleistungen des gleichen Jahres werden für die Jahressteuer zusammengerechnet."
  - Abs. 5: "Restbeträge unter 100 Franken werden nicht berücksichtigt."
- **Church:** Kirchensteuergesetz (KStG) Art. 11 Abs. 1 (quoted in the KB): "Für die Kirchensteuern gelten die für die Kantonssteuern festgesetzten Einheitssätze, die mit der Steueranlage multipliziert werden." Art. 12 Abs. 1: "Die Steueranlage wird alljährlich in einem Bruchteil der einfachen Steuer festgesetzt."
- **Indexation:** StG BE Art. 3 Abs. 4: "Die Tarifstufen in den Artikeln 42 und 44 werden durch den Regierungsrat jährlich an den veränderten Geldwert angepasst." Tarif data per year (data, not law):

  | year | free limit | first brackets (single) | first brackets (married) |
  |---|---|---|---|
  | 2022–2023 | 5'200 | 26'500 / 53'000 | 52'800 / 105'600 |
  | 2024 | 5'300 | 27'100 | 54'100 |
  | 2025 | 5'300 | 27'600 | 55'100 |
  | 2026 | 5'300 | 27'700 | 55'400 |
  | 2027 | 5'300 | 27'600 (lower again, data) | 55'100 |

  A new StG version takes effect on 01.01.2027 (belex). I did not read it.
- **Verification:** 22/22 canton, 22/22 city, 22/22 church. Example: c, 1 child, 123'456 → x = 123'400 → simple 1'003.70 → canton 2'986, which matches ESTV. Without floor100 the result would be 2'988.

#### B. Deductions (cantonal, ESTV data `deductions/4.json`)
| deduction | rule 2026 | legal basis (KB BE quotes, https://www.estv2.admin.ch/stp/kb/be-de.pdf) | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| Professional expenses, other | 3 % of the net wage, rounded down to the franc, min 2'000, max 4'000, per earner | Art. 31 Abs. 2 StG; Art. 9 Abs. 3 BKV: "Abziehbar sind die Kosten gemäss der Teilpauschale nach Artikel 6 Absatz 2"; Anhang BKV EFD: "3 % des Nettolohns, mindestens im Jahr Fr. 2000.-, höchstens im Jahr Fr. 4000.-" | `HauptErw_EK` | yes (TXT_30/31) |
| Travel costs | actual costs, max 7'000 | Art. 31 Abs. 1 Bst. a: "bis zu einem Maximalbetrag von 7000 Franken" | `Fahrkosten_EK` | not in fixtures |
| Meals | federal flat rates (3'200 / 1'600) | Art. 6 Abs. 2 BKV (EFD rates) | `VerpflOhneVerb_EK` / `VerpflMitVerb_EK` | not in fixtures |
| Secondary employment | 20 %, min 800, max 2'400 | Art. 13 BKV + Anhang | `NebenErw_EK` | not in fixtures |
| Insurance premiums / savings interest | married 4'900, others 2'450. Without pillar 2 / 3a contributions: married 7'200, others 3'600. Plus 700 per child with a child deduction | Art. 38 Abs. 1 Bst. g: "1. für Verheiratete … zusammen 4900 Franken, 2. für die übrigen steuerpflichtigen Personen 2450 Franken, 3. für Steuerpflichtige, die keine Beiträge an Einrichtungen der beruflichen Vorsorge oder an anerkannte Formen der gebundenen Selbstvorsorge abziehen, erhöht sich der Abzug für Verheiratete auf höchstens 7200 Franken und für die übrigen … auf höchstens 3600 Franken, 4. für jedes Kind, für das ein Kinderabzug zulässig ist, können 700 Franken abgezogen werden." | `KKSparzVerhMitBVGS3a_EK` 4'900, `KKSparVerhOhneBVGS3a_EK` 7'200, `KKSparLedigMitBVGS3a_EK` 2'450, `KKSparLedigOhneBVGS3a_EK` 3'600, `KKSparProKind_EK` 700 | yes. "Without" applies when no person has BVG contributions, e.g. s 20k → 3'600 |
| Second earner | 2 % of the employment income of both spouses, max 9'500, and not more than the smaller income after its costs | Art. 38 Abs. 2: "können vom Erwerbseinkommen beider Ehegatten zwei Prozent, jedoch höchstens 9500 Franken, abgezogen werden, a wenn beide Ehegatten unabhängig voneinander erwerbstätig sind; dieser Abzug darf unter Berücksichtigung der Gewinnungskosten … nicht mehr als das kleinere Erwerbseinkommen betragen" | `ZweitVerdiener_EK` (PERCENT 2, MAX 9'500) | yes. ESTV: floor(2 % × (net1 + net2)), e.g. 117'306 → 2'346 |
| Childcare | max 16'000 per child under 14 | Art. 38 Abs. 1 Bst. l | `FremdBetr_EK` | not in fixtures |
| General deduction (single persons and concubines) | 5'300 | Art. 40 Abs. 1: "Selbstständig veranlagte, natürliche Personen können von ihrem Reineinkommen 5300 Franken abziehen." | `SozLedig_EK` | yes (TXT_60) |
| Married | 5'300 per spouse = 10'600 | Art. 40 Abs. 1: "Bei rechtlich und tatsächlich ungetrennter Ehe können für jeden Ehegatten 5300 Franken abgezogen werden." | `SozVerheiratet_EK` 5'300 + `SozZusAbzug_EK` 5'300 | yes (TXT_57 = 10'600) |
| Own household (single persons, also with children; **not concubines**) | 2'400 | Art. 40 Abs. 2: "Verwitwete, geschiedene oder ledige Personen … können weitere 2400 Franken abziehen, sofern sie allein, mit eigenen Kindern oder unterstützungsbedürftigen Personen einen selbstständigen Haushalt führen." | `SozAlleinEigenemHaushalt_EK` | yes (TXT_69, given to s but not to c) |
| Child | 8'300 per child who is a minor or in education (all ages in the fixtures, including 19 and 22) | Art. 40 Abs. 3 Bst. a: "8300 Franken für jedes minderjährige oder in der beruflichen oder schulischen Ausbildung stehende Kind" | `SozKind_EK` | yes (TXT_53) |
| Education away from home | max 6'400 per child | Art. 40 Abs. 3 Bst. b | `SozKinderAuswAusbildung_EK` | not in fixtures |
| Single parent (single persons only, not concubines) | 1'300 per child | Art. 40 Abs. 3 Bst. c: "1300 Franken pro Kind für Alleinstehende (verwitwete, geschiedene oder ledige Personen sowie getrennt veranlagte Ehegatten), die mit eigenen Kindern … einen eigenen Haushalt führen." | `SozKindAlleinerzieher_EK` | yes (TXT_68, s only) |
| Support | 4'800 | Art. 40 Abs. 5 | (no item) | not in fixtures |
| Small to medium incomes | single 1'100, married 2'200, plus 600 per child. Full amount while the countable income ≤ 16'700 (single) or ≤ 22'300 (married). Reduced by 150 (single) or 300 (married) per **full** 2'000 above that. Countable income = taxable income without this deduction + 10 % of taxable fortune. Formula: `max(0, base − floor((anr − limit)/2000) × step)` | Art. 40 Abs. 6: "Selbstständig veranlagte natürliche Personen können 1100 Franken abziehen, sofern ihr anrechenbares Einkommen 16'700 Franken nicht übersteigt. Für jedes Kind … erhöht sich der Abzug um 600 Franken. Pro 2000 Franken Mehreinkommen wird der Abzug um 150 Franken vermindert. Das anrechenbare Einkommen setzt sich zusammen aus: a dem steuerbaren Einkommen ohne den Abzug und b zehn Prozent des steuerbaren Vermögens." Abs. 7: "… 2200 Franken …, sofern das anrechenbare Einkommen 22'300 Franken nicht übersteigt … Pro 2000 Franken Mehreinkommen wird der Abzug um 300 Franken vermindert." | `SozBeschEKledig_EK` 1'100, `SozBeschEKverheiratet_EK` 2'200, `SozBeschEKKind_EK` 600 (the data has no limits or steps; these come from the law) | yes. m, 1 child, 45k: anr = 14'513 + 26'400 = 40'913 → 2'800 − 9 × 300 = **100** (TXT_461). s 20k: anr 35'340 → 0. `ceil` would give 0 and miss |
| Fortune: married | 18'000 | Art. 64 Abs. 1 Bst. a: "18'000 Franken bei rechtlich und tatsächlich ungetrennter Ehe" | `SozVerheiratet_VM` | yes |
| Fortune: child | 18'000 per child | Art. 64 Abs. 1 Bst. b: "18'000 Franken für jedes Kind, für das der Abzug nach Artikel 40 Absatz 3 Buchstabe a beansprucht werden kann." | `SozKind_VM` | yes. Single persons get no fortune deduction |

- **Open points:** none for the fixture cases. The concubine treatment (no 2'400 and no 1'300) is ESTV practice and matches the law's "Alleinstehende … eigener Haushalt".

---

### BL (Basel-Landschaft, 5)

#### A. Pension capital
**Rule:**
```
x      = capital                                   # NO rounding (ESTV: 1'234'567 → 55'556 = 4.5 % × 1'234'567; floor100 gives 55'553)
simple = min( 2 % × min(x, 400'000) + 6 % × max(0, x − 400'000),  4.5 % × x )     # VORSORGESTEUER data: 2 % / 6 % from 400'000
canton = simple × IncomeRateCanton% (100) ; city = simple × IncomeRateCity%
church: roman            = share × IncomeRateRoman% × canton
        reformed / christ = share × IncomeRate{Prot,Christ}% × (x / 5)
```
- The same rate applies to everyone: there is no splitting, and married persons and children make no difference. Spouses' capital payments are not added together.
- **Legal basis:** StG BL (SGS 331), § 36, https://bl.clex.ch/app/de/texts_of_law/331 (version in force since 01.01.2023); KB BL https://www.estv2.admin.ch/stp/kb/bl-de.pdf.
  - Abs. 1: "Kapitalleistungen aus beruflicher Vorsorge und aus anerkannten Formen der gebundenen Selbstvorsorge … werden gesondert besteuert."
  - Abs. 2: "Der auf die Kapitalleistung anwendbare Steuersatz beträgt: a. für die ersten CHF 400'000: 2% b für über CHF 400'000 liegende Beträge: 6% insgesamt aber nicht mehr als 4,5%."
  - Abs. 3: "Die Sozialabzüge gemäss § 33 und § 34 Absatz 4 werden nicht gewährt. … Kapitalleistungen von gemeinsam veranlagten Personen werden untereinander nicht zusammengerechnet."
  - No rounding rule for § 36 was found, which is consistent with ESTV.
- **Church, reformed:** Finanzordnung Anhang I of the Evangelisch-reformierte Kirche BL, 2020 synod draft (church source, not cantonal law), https://refbl.ch/de/media/download/33eae7953e6a7b68b83aab4498d7ff010e5c2f75 (scraped in `research/lushblur/refbl_finanzordnung.md`), § 1 Abs. 4: "Kapitalleistungen aus Vorsorge sowie Liquidationsgewinne bei Aufgabe der selbständigen Erwerbstätigkeit (§§ 36 und 36bis Steuergesetz) werden zu einem Fünftel des Einkommenssteuersatzes gesondert besteuert."
- **Church, christ-catholic:** **NOT FOUND**. ESTV applies the same 1/5 rule (data: 500'000 christ → 700 = 0.7 % × 100'000).
- **Church, roman catholic:** a percentage of the cantonal tax. ESTV Steuermäppchen "Kirchensteuern" (see `lushblur.md` §3b): "in Prozent der geschuldeten (Kantons-)Steuer (röm.-kath. Kirche)".
- **Years:** tarif data has 2 % / 6 % / 400'000 unchanged in 2022–2027 (data). The 4.5 % cap comes from law text in force since 2023. Earlier versions were not checked.
- **Verification:** 22/22 canton, 22/22 city, 22/22 church (without rounding). With floor100: 18/22.

#### B. Deductions (`deductions/5.json`)
| deduction | rule 2026 | legal basis (KB BL https://www.estv2.admin.ch/stp/kb/bl-de.pdf; StG https://bl.clex.ch/app/de/texts_of_law/331) | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| Professional expenses: flat amount | 500 per employed earner (actual costs on top) | § 29 Abs. 1 Bst. a: "… sowie eine zusätzliche Pauschale von CHF 500" | `HauptErw_EK` (MAX 500) | yes (TXT_30/31 = 500 each) |
| Travel costs | max 6'000 | § 29 Abs. 1 Bst. a: "… bis zu einem jährlichen Maximalbetrag von CHF 6'000" | `Fahrkosten_EK` | not in fixtures |
| Meals | 15 per day, max 3'200 | § 3 Abs. 1 Bst. a Ziff. 3 StV: "(CHF 15 pro Tag, jedoch höchstens CHF 3'200 pro Jahr)" | `VerpflOhneVerb_EK` | not in fixtures |
| Secondary employment | 20 %, min 800, max 2'400 | § 3 Abs. 3 StV | `NebenErw_EK` | not in fixtures |
| Insurance premiums / savings interest | 2'000 single, 4'000 married, + 450 per child with the § 34 Abs. 4 credit. No difference with or without pillar 2 / 3a | § 29 Abs. 1 Bst. k: "… jedoch im Ganzen höchstens CHF 2000 für ledige, verwitwete, getrennte und geschiedene und CHF 4000 für verheiratete Steuerpflichtige. Diese Höchstbeträge erhöhen sich um CHF 450 für jedes Kind, für das ein Kinderabzug beansprucht werden kann (§ 34 Absatz 4)" | `KKSpar*` (2'000 / 4'000), `KKSparProKind_EK` 450 | yes. Adult children in education (19, 22) count |
| Second earner | the lower employment income, max 1'000 | § 8 Abs. 3: "… so vermindert sich das steuerbare Gesamteinkommen um das niedrigere Erwerbseinkommen, höchstens aber um CHF 1'000." | `ZweitVerdiener_EK` | yes (TXT_34) |
| Childcare | max 10'000 per child under 14 | § 29 Abs. 1 Bst. c | `FremdBetr_EK` | not in fixtures |
| Child | **no income deduction**. Instead the income tax is reduced by 750 per child (tax credit) | § 34 Abs. 4: "Der gemäss den Absätzen 1, 2 und 5 ermittelte Einkommenssteuerbetrag ermässigt sich um 750 Franken pro Steuerjahr für jedes minderjährige, erwerbsunfähige oder in beruflicher Ausbildung stehende Kind …" | `StErmässigungProKind_EK` (already in `cantonRules` [BL-StG-34]) | not an entry. Taxable income matches |
| Adult child living away from home | 2'000 (data) | not researched | `SozvolljKinderAusserHaus_EK` | not in fixtures |
| AHV/IV pensioners | 40 % (single) / 60 % (married) of income up to the max AHV pension. Reduced by 1 % per 100 / per 250 above that | § 33 Abs. 1 Bst. c (quoted in the KB) | `SozAHVIVRentner*` | not in fixtures |
| Support | 2'000 | § 33 Abs. 1 Bst. a/b | (no item) | not in fixtures |
| Fortune: married, or a person entitled to the reduced rate (single persons and **concubines** with children) | 180'000 | § 50 Abs. 1 Bst. a: "für in ungetrennter Ehe lebende Steuerpflichtige sowie für Steuerpflichtige, welche die satzbestimmende Reduktion gemäss § 34 Abs. 2 geltend machen können CHF 180'000" | `SozVerheiratet_VM`, `SozAlleinerzieher_VM` | yes. ESTV gives c + child 180'000 |
| Fortune: others | 90'000 | § 50 Abs. 1 Bst. b: "für alle anderen Steuerpflichtigen CHF 90'000." | `SozLedigOhneKinder_VM` | yes |

- **Open points:** the legal source for the christ-catholic 1/5 rule on capital is NOT FOUND (ESTV applies it). `SozvolljKinderAusserHaus_EK` was not researched.

---

### BS (Basel-Stadt, 6)

#### A. Pension capital
**Rule:**
```
x      = floor100(capital)               # ESTV behaviour (c 1 child 123'456 → 3'311 needs 123'400); see open point
simple = 3 % × first 25'000 + 4 % × next 25'000 + 6 % × next 50'000 + 8 % × rest      (same for everyone)
canton = simple × 50 % ; city = simple × 50 %   (Basel city: factor file, IncomeRateCanton 50 / IncomeRateCity 50)
church = 0  (ESTV)
```
- **Legal basis:** StG BS (SG 640.100), § 39, https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100 (version in force since 01.01.2026); KB BS https://www.estv2.admin.ch/stp/kb/bs-de.pdf.
  - Abs. 1: "Kapitalleistungen nach § 23 Abs. 1 und 2 … werden getrennt vom übrigen Einkommen und ohne Zusammenrechnung unter Ehegatten wie folgt besteuert: die ersten CHF 25'000 mit 3%, die nächsten CHF 25'000 mit 4%, die nächsten CHF 50'000 mit 6%, alle weiteren Beträge mit 8%."
  - Abs. 2: "Mehrere Kapitalleistungen, die in der gleichen Steuerperiode ausgerichtet werden, werden zusammengerechnet. Die allgemeinen Abzüge und die Sozialabzüge werden nicht gewährt."
- **Rounding:** § 36 Abs. 3 says "Für die Berechnung der Steuer nach diesen Tarifen werden die Frankenbeträge des steuerbaren Einkommens auf die nächsten 100 Franken abgerundet". It refers to the § 36 tarifs. **No explicit rounding rule for § 39 was found.** ESTV rounds down to 100 (data).
- **Church:** the Steuerordnungen of the ref. and r.-k. churches (quoted in the KB, § 1 SEK / SRK): "erhebt von ihren Mitgliedern … Kirchensteuern auf dem Einkommen. Das massgebende steuerbare Einkommen bestimmt sich gemäss den §§ 17 ff. des Gesetzes über die direkten Steuern"; § 37: "Die Synode … setzt jährlich die Kirchensteuer als Prozentsatz der kantonalen Steuer auf dem Einkommen fest." **ESTV returns 0 church tax on capital in all 22 cases.** Whether the church ordinances exempt capital payments taxed under § 39 is **NOT FOUND** (the full SEK/SRK texts were not read). Follow ESTV: 0.
- **Years:** tarif data is unchanged in 2022–2027 (data).
- **Verification:** 22/22 canton, 22/22 city, 22/22 church (= 0).

#### B. Deductions (`deductions/6.json`)
The amounts in brackets are the indexed amounts "ab Steuerperiode 2025 gemäss Anhang 1 StG". They are valid for 2026 (KB BS, Feb 2026).

| deduction | rule 2026 | legal basis (KB BS https://www.estv2.admin.ch/stp/kb/bs-de.pdf) | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| Professional expenses: flat amount | 4'200 per employed earner, regardless of income (ESTV does not reduce it for low or part-time income) | § 27 Abs. 2: "Anstelle der nachgewiesenen tatsächlichen Berufskosten gemäss Abs. 1 kann ein Pauschalbetrag von 4'000 (4'200)* Franken abgezogen werden. … Wird die Erwerbstätigkeit nur während eines Teils des Jahres oder als Teilzeitarbeit ausgeübt, ist der Pauschalabzug angemessen zu kürzen." | `HauptErw_EK` (MAX 4'200) | yes |
| Travel costs | max 3'200 | § 27 Abs. 1 lit. a: "bis zu einem Maximalbetrag von 3'000 (3'200)* Franken" | `Fahrkosten_EK` | not in fixtures |
| Secondary employment | max 800 (data) | not researched | `NebenErw_EK` | not in fixtures |
| Insurance premiums / savings interest | 8'400 married, 4'200 others. No child supplement and no difference with or without BVG | § 32 Abs. 1 lit. g: "… im Pauschalbetrag von 8'000 (8'400)* Franken für in rechtlich und tatsächlich ungetrennter Ehe lebende Ehegatten bzw. von 4'000 (4'200)* Franken für alle übrigen Steuerpflichtigen" | `KKSpar*` | yes |
| Second earner | 1'100 from the lower income | § 32 Abs. 2: "… so werden vom niedrigeren Erwerbseinkommen 1'000 (1'100)* Franken abgezogen" | `ZweitVerdiener_EK` | yes |
| Childcare | max 26'000 (data) | § 32 Abs. 1 lit. i (not quoted) | `FremdBetr_EK` | not in fixtures |
| Child | 9'000 per child who is a minor or in education (19 and 22 included) | § 35 Abs. 1 lit. a: "8'600 (9'000)* Franken für jedes minderjährige, erwerbsunfähige oder in der beruflichen oder schulischen Ausbildung stehende Kind" | `SozKind_EK` | yes |
| Married | 38'000 | § 35 Abs. 1 lit. d: "36'100 (38'000)* Franken für in rechtlich und tatsächlich ungetrennter Ehe lebende Ehegatten"; Abs. 2: "Die Abzüge nach Abs. 1 lit. c, d und e … können nicht miteinander kumuliert werden." | `SozVerheiratet_EK` | yes |
| Single parent (not in concubinage) | 32'600, replaces lit. c | § 35 Abs. 1 lit. e: "30'900 (32'600)* Franken für Alleinstehende mit eigenem Haushalt, sofern sie allein mit minderjährigen, erwerbsunfähigen oder der beruflichen Ausbildung obliegenden Kindern in häuslicher Gemeinschaft leben"; § 42 StV: "… und nicht im Konkubinat mit dem anderen Elternteil oder einer andern Person lebt." | `SozAlleinerzieher_EK` | yes (TXT_61 for s with children; c with children gets 19'500) |
| All other persons (single, concubines) | 19'500 | § 35 Abs. 1 lit. c: "18'500 (19'500)* Franken für alle steuerpflichtigen Personen, denen kein Abzug nach lit. d oder e zusteht" | `SozLedig_EK` | yes (TXT_464) |
| Single pensioners | +3'500 | § 35 Abs. 1 lit. f | `SozAHVIVRentnerOhneKinder_EK` | not in fixtures |
| Adult child living away from home | 5'800 (data). The law has lit. b, support "500 - 5'500 (5'800)" | § 35 Abs. 1 lit. b | `SozvolljKinderAusserHaus_EK` | not in fixtures |
| Concubine partner support (with children) | up to 19'500, only if the partner's income is below 19'500 | § 35 Abs. 1 lit. h | (no item) | ESTV does not apply it (c, 60k: only lit. c) |
| Taxable income | not below 0 | – | – | yes (several cases → 0) |
| Fortune: married and single parents (lit. e) | 150'000 | § 49 Abs. 1 lit. a: "150'000 Franken für in rechtlich und tatsächlich ungetrennter Ehe lebende Ehegatten sowie für Alleinstehende im Sinne von § 35 Abs. 1 lit. e" | `SozVerheiratet_VM`, `SozAlleinerzieher_VM` | yes |
| Fortune: others (including c with children) | 75'000 | § 49 Abs. 1 lit. b | `SozLedigOhneKinder_VM` | yes |
| Fortune: child | 15'000 per **minor** child only | § 49 Abs. 1 lit. c: "15 000 Franken für jedes minderjährige Kind" | `SozKind_VM` | yes. m with children aged 19 and 22: no deduction |

- **Open points:** BS church tax on capital (ESTV = 0, legal basis not found). The § 39 capital rounding is ESTV behaviour only. The BS low-income tax relief (§ 51, already in `cantonRules`) is a tax reduction, not a deduction.

---

### SO (Solothurn, 18)

#### A. Pension capital
**Rule:**
```
x      = capital                          # no rounding
d      = 1.9 for married / RP / single or concubine with children (§ 44 Abs. 2), else 1
simple = ( tarif(x/d) / (x/d) × x ) / 4   # tarif = EINKOMMENSSTEUER table used LITERALLY (see top-rate note)
canton = simple × IncomeRateCanton% ; city = simple × IncomeRateCity% ; church = simple × Σ(share × church rate%)
```
- **Legal basis:** StG SO (BGS 614.11), § 47, https://bgs.so.ch/app/de/texts_of_law/614.11 (version in force since 01.01.2025); KB SO https://www.estv2.admin.ch/stp/kb/so-de.pdf.
  - Abs. 2: "Mehrere Einkünfte nach Absatz 1 werden zusammengerechnet. Sie unterliegen zusammen einer vollen Jahressteuer. … Die Steuer beträgt ein Viertel der nach § 44 berechneten Steuer."
  - Abs. 3: "Die Sozialabzüge nach § 43 werden nicht gewährt."
  - Abs. 4: "Die Steuer wird nach Massgabe des Gesamtsteuerfusses des Staates, der Einwohner- und der Kirchgemeinde berechnet und zwischen dem Staat und diesen Gemeinden entsprechend aufgeteilt." So church uses the same simple tax × the church Steuerfuss.
  - § 44 Abs. 2: "Für die Bestimmung des Steuersatzes wird das gesamte Einkommen durch den Divisor 1,9 geteilt a) für in ungetrennter Ehe lebende Steuerpflichtige, b) für … ledige Steuerpflichtige, die mit Kindern … zusammen leben …".
- **Top rate:** § 44 Abs. 1 says "Für Einkommen ab 310'000 (319'900)* Franken beträgt die Steuer 10,50% des gesamten Einkommens." **ESTV does not apply this literally to capital.** The ESTV table row at 319'900 is `taxes 33'590.5`, which is 1 franc above 10.5 % × 319'900 = 33'589.5, with a marginal 10.5 % above it. That makes the tax 0.105·x + 1. With the table taken literally: 22/22. With the "10.5 % of the whole income" rule (as in `cantonRules` [SO-StG-44] for ordinary income): city only **17/22**, every miss −1 CHF (1'234'567 s/m: 36'296 vs ESTV 36'297; married 3M / 5M: 88'200 / 147'000 vs 88'201 / 147'001).
- **Verification:** 22/22 canton, 22/22 city, 22/22 church. 10'000 → 0, because tarif(10'000) = 0 (free up to 12'400).

#### B. Deductions (`deductions/18.json`)
Amounts in brackets are "Indexierter Betrag für Steuerperiode 2026 gemäss StV20" (KB SO).

| deduction | rule 2026 | legal basis (KB SO https://www.estv2.admin.ch/stp/kb/so-de.pdf) | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| Professional expenses, other | 3 % of the net wage, rounded down, min 2'000, max 4'000 | § 6 Abs. 1 StV13: "Als übrige für die Ausübung des Berufes erforderliche Kosten können pauschal 3 % des Nettolohnes, mindestens 2'000 Franken und höchstens 4'000 Franken, abgezogen werden." | `HauptErw_EK` | yes |
| Travel costs / meals / secondary employment | max 7'200 / 3'200 / 20 % with 800–2'400 (data) | § 33 StG, StV13 (not quoted) | `Fahrkosten_EK`, `Verpfl*`, `NebenErw_EK` | not in fixtures |
| Insurance premiums / savings interest | married 5'200, others 2'600, + 700 per child. **× 1.5 without pillar 2 / 3a contributions** (7'800 / 3'900 / 1'050) | § 41 Abs. 2: "a) bis zu 5'000 (5'200)* Franken für Steuerpflichtige, die in rechtlich und tatsächlich ungetrennter Ehe leben; b) bis zu 2'500 (2'600)* Franken für alle andern Steuerpflichtigen; c) zusätzlich bis zu 650 (700)* Franken für jedes Kind, für das ein Abzug nach § 43 Absatz 1 Buchstabe a gewährt wird." Abs. 3: "Für Steuerpflichtige, die keine Einlagen, Prämien oder Beiträge im Sinne von Absatz 1 Buchstabe h oder i leisten, erhöhen sich die Abzüge nach Absatz 2 um die Hälfte." | `KKSparzVerhMitBVGS3a_EK` 5'200, `KKSparVerhOhneBVGS3a_EK` 7'800, `KKSparLedigMit…` 2'600, `KKSparLedigOhne…` 3'900, `KKSparProKindMitBVGS3a_EK` 700, `KKSparProKindOhneBVGS3a_EK` 1'050 | yes (s 20k without BVG → 3'900) |
| Second earner | 1'000 from the lower income | § 41 Abs. 1 Bst. c: "1000 Franken vom niedrigeren Erwerbseinkommen bei in rechtlich und tatsächlich ungetrennter Ehe lebenden Ehegatten, wenn beide Ehegatten unabhängig voneinander ein Erwerbseinkommen erzielen" | `ZweitVerdiener_EK` | yes |
| Childcare | max 25'800 per child under 14 | § 41 Abs. 1 Bst. d: "… höchstens jedoch 25'000 (25'800)* Franken je Kind" | `FremdBetr_EK` | not in fixtures |
| Child | 9'300 per child who is a minor or in vocational education (19 and 22 included) | § 43 Abs. 1 Bst. a: "9'000 (9'300)* Franken für jedes minderjährige oder in beruflicher Ausbildung stehende Kind, für dessen Unterhalt der Steuerpflichtige sorgen muss." § 23 Abs. 2 VVStG: the child's taxable income must not exceed 11'400 | `SozKind_EK` | yes |
| Married / single deduction | **none** (ESTV TXT_57 cantonal = 0) | – | – | yes |
| Support / care / AHV pensioners with insufficient income | 2'100 / 4'300 / up to 5'200 (reduced 1:1 above 38'199 or 29'999 of net income) | § 43 Abs. 1 Bst. d, e, f; § 25 VVStG | `SozAHVIVRentner_EK` 5'200 | not in fixtures |
| Fortune: married and "single persons who live alone with children" | 100'000 | § 71 Abs. 1 Bst. a: "100'000 Franken für in ungetrennter Ehe lebende Steuerpflichtige sowie für verwitwete, getrennt lebende, geschiedene und ledige Steuerpflichtige, die allein mit Kindern zusammenleben, für die ein Abzug nach § 43 Absatz 1 Buchstabe a gewährt wird" | `SozVerheiratet_VM`, `SozAlleinerzieher_VM` | yes. **ESTV gives this to c + child as well**, although the law says "allein" |
| Fortune: others | 60'000 | § 71 Abs. 1 Bst. b | `SozLedigOhneKinder_VM` | yes |
| Fortune: child | 20'000 per child (half when the child deduction is split) | § 71 Abs. 1 Bst. c | `SozKind_VM` | yes |

- **Open points:** ESTV's treatment of concubines with children (fortune 100'000 and divisor 1.9) arguably deviates from "allein mit Kindern". Follow ESTV.

---

### AG (Aargau, 1)

#### A. Pension capital
**Rule:**
```
x      = floor100(capital)                                    # § 43 Abs. 3
family = married / RP / single or concubine with children    # § 43 Abs. 2
rate   = tarif(x/2)/(x/2) if family else tarif(x)/x           # EINKOMMENSSTEUER (Zürich bands, splitting 2)
simple = max( 30 % × rate × x ,  1 % × x )                    # § 45 Abs. 1
canton = simple × IncomeRateCanton% ; city = simple × IncomeRateCity% ; church = simple × Σ(share × church rate%)
# NOT applied by ESTV to capital: StGV § 29 "einfache Kantonssteuer auf den nächsten Franken abzurunden" (with it: 8/22)
```
- **Legal basis:** StG AG (SAR 651.100), https://gesetzessammlungen.ag.ch/app/de/texts_of_law/651.100 (version in force since 01.01.2025, "Stand 01.01.2025"); KB AG https://www.estv2.admin.ch/stp/kb/ag-de.pdf.
  - § 45 Abs. 1: "Der getrennt vom übrigen Einkommen berechneten Jahressteuer zu 30 % des Tarifs, mindestens aber zum Satz von 1 %, unterliegen: a) Kapitalzahlungen aus beruflicher Vorsorge 2. Säule; b) Kapitalzahlungen aus gebundener Vorsorge Säule 3a; …"
  - § 45 Abs. 2: "Die allgemeinen Abzüge und die Sozialabzüge werden nicht berücksichtigt. Sämtliche im gleichen Jahr ausgerichteten Kapitalzahlungen an alleinstehende oder gemeinsam steuerpflichtige Personen … sind zusammen zu versteuern." Abs. 4: an exemption of 200'000 per event for death / disability payments, except pillars 2 and 3a.
  - § 43 Abs. 2: "Für Verheiratete … sowie für … ledige Steuerpflichtige, die mit Kindern im gleichen Haushalt zusammenleben …, ist der Steuersatz des halben steuerbaren Einkommens anzuwenden."
  - § 43 Abs. 3: "… Restbeträge des Einkommens unter Fr. 100.– fallen ausser Betracht."
- **Rounding of the simple tax:** StGV (SAR 651.111) § 29 Abs. 1, https://gesetzessammlungen.ag.ch/app/de/texts_of_law/651.111: "Bei der Einkommenssteuer sind die Beträge der einfachen Kantonssteuer auf den nächsten Franken abzurunden." It sits under "1. Tarif (§ 43 StG)". ESTV does not apply it to § 45. With it, canton matches only 8/22.
- **Church:** § 155 Abs. 1 (chapter 7.1 "Einwohner-, Ortsbürger-, Kirchgemeinden"): "Die Gemeinden setzen … jährlich den Steuerfuss in Prozenten der einfachen Kantonssteuer fest." § 154 Abs. 3: mixed-confession families pay "nach der Zahl der Angehörigen jeder Konfession" (ESTV: 0.5 per spouse).
- **Years 2022–2026:** NOT verified. I read only the 2025/2026 law version. The repo definition (0.3, min 1 %) matches it.
- **Verification:** 22/22 canton, 22/22 city, 22/22 church. Without floor100: 18/22 (1'234'567 and 123'456 cases).

#### B. Deductions (`deductions/1.json`)
| deduction | rule 2026 | legal basis (KB AG https://www.estv2.admin.ch/stp/kb/ag-de.pdf) | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| Professional expenses, other | 3 % of the net wage, rounded down, min 2'000, max 4'000 | § 35 Abs. 2 StG (flat rates set by ordinance); Wegleitung 2025 (quoted in the KB): "Zur Abgeltung der allgemeinen Berufskosten des Haupterwerbs wird ein Pauschalabzug von 3 % des Nettolohnes gewährt. Der Abzug beträgt pro Jahr mindestens Fr. 2'000 und maximal Fr. 4'000." | `HauptErw_EK` | yes |
| Travel costs / meals / secondary employment | max 7'000 / 3'200 / 20 % with 800–2'400 (data) | § 35 StG, §§ 13, 15 StGV (not quoted) | `Fahrkosten_EK`, `Verpfl*`, `NebenErw_EK` | not in fixtures |
| Insurance premiums / savings interest | flat amount: 7'600 married, 3'800 others (2026). No child supplement and no BVG distinction | § 40 Abs. 1 lit. g: "1. Fr. 6'000 (7'600)* für verheiratete Personen …; 2. Fr. 3'000 (3'800)* für die übrigen Steuerpflichtigen" "* Die Beträge gelten für die Steuerperiode 2026." Abs. 3: "… das Ergebnis auf Fr. 100.– auf- oder abzurunden … Der Abzug für Verheiratete beträgt stets das Doppelte." | `KKSpar*` (7'600 / 3'800) | yes |
| Second earner | 600 | § 40 Abs. 1 lit. h: "Fr. 600.– vom Erwerbseinkommen, das der eine Eheteil unabhängig vom Beruf, Geschäft oder Gewerbe des andern Eheteils erzielt." | `ZweitVerdiener_EK` | yes |
| Childcare | max 25'000 (data) | § 40 Abs. 1 lit. n (not quoted) | `FremdBetr_EK` | not in fixtures |
| Child, **age-dependent** | under 14: 9'300. 14 up to 18: 10'300. Adult in education: 12'400 | § 42 Abs. 1 lit. a StG; Progressionsverordnung 2025: "1. für jedes Kind unter elterlicher Sorge bis zum vollendeten 14. Altersjahr Fr. 9'300.– 2. für jedes Kind unter elterlicher Sorge bis zum vollendeten 18. Altersjahr Fr. 10'300.– 3. sowie für jedes volljährige Kind in Ausbildung, für dessen Unterhalt die Steuerpflichtigen zur Hauptsache aufkommen Fr. 12'400.–" | `SozKinderAlterUnter14_EK` 9'300, `SozKinderAlterZwischen14und17_EK` 10'300, `SozvolljKinder_EK` 12'400 | yes ([2,8,15,17] → 39'200; [19,22] → 24'800) |
| Support / disability / care | 2'600 / 3'200 / 3'200 | § 42 Abs. 1 lit. b, c, d | (no items) | not in fixtures |
| **Additional social deduction for low incomes** (step function on net income after the Abs. 1 social deductions) | x = net income − § 42 Abs. 1 deductions. Deduction: 12'000 if x ≤ 14'999; 7'500 if 15'000–19'999; 3'000 if 20'000–24'999; 2'000 if 25'000–29'999; 1'000 if 30'000–34'999; 0 above | § 42 Abs. 1bis: "Zusätzlich werden von dem um die Sozialabzüge gemäss Absatz 1 verminderten Reineinkommen abgezogen: a) bis zum so ermittelten Einkommen von Fr. 14'999.– Fr. 12'000.– b) zwischen Fr. 15'000.– und Fr. 19'999.– Fr. 7'500.– c) zwischen Fr. 20'000.– und Fr. 24'999.– Fr. 3'000.– d) zwischen Fr. 25'000.– und Fr. 29'999.– Fr. 2'000.– e) zwischen Fr. 30'000.– und Fr. 34'999.– Fr. 1'000.–" | **no ESTV data item** (amounts from the law) | yes (TXT_67 "Sozialabzug": s 30k 21'971 → 3'000; s 1 child 30'323 → 1'000; s 20k 12'840 → 12'000; m 1 child 22'113 → 3'000) |
| Married / single income deduction | none (TXT_57 cantonal = 0) | – | – | yes |
| Fortune: married | 260'000 | § 54 Abs. 1 lit. a: "für gemeinsam steuerpflichtige Verheiratete: Fr. 260'000.–" | `SozVerheiratet_VM` | yes |
| Fortune: all others (single persons and concubines, with or without children) | 130'000 | § 54 Abs. 1 lit. b: "für alle übrigen steuerpflichtigen Personen: Fr. 130'000.–" | `SozLedigMitOhneKinder_VM` | yes |
| Fortune: child | 16'000 per child with a child deduction | § 54 Abs. 1 lit. c: "zusätzlich für jedes Kind, für das ein steuerfreier Betrag nach § 42 Abs. 1 lit. a gewährt worden ist: Fr. 16'000.–" | `SozKind_VM` | yes |

- **Open points:** the KB cites the "Progressionsverordnung 2025" for the child amounts, but they equal the ESTV 2026 data. The 2026 Progressionsverordnung itself was not read. The low-income thresholds of § 42 Abs. 1bis appear unindexed in the law text; check whether the Progressionsverordnung indexes them (NOT FOUND). Whether the 2026 thresholds are reached exactly at boundaries (≤ 14'999 vs < 15'000) is not tested by the fixtures; the law uses whole-franc limits.

---

## Notes for implementation (all verified numerically, see the scripts)
1. **Rounding of the capital:** BE (Art. 44 Abs. 5), AG (§ 43 Abs. 3) and BS (ESTV) round down to 100. BL and SO do not round.
2. **Splitting for capital:** SO uses the divisor 1.9 and AG the rate of half the income, both for families including concubines with children. BE uses a separate married tarif. BS and BL apply the same rate to everyone.
3. **Church base for capital:** BE, SO and AG use the cantonal simple tax × church Steuerfuss. BL: roman = % of cantonal tax; ref / ck = % of capital / 5. BS: 0.
4. **Deduction specifics not yet in the generic code:**
   - BE: low-income deduction with the fortune term; 2'400 own-household deduction for s only; 1'300 single-parent deduction for s only; second-earner deduction of 2 % of both incomes (max 9'500).
   - BL: fixed 500 professional expenses; insurance + 450 per child.
   - BS: 4'200 professional expenses flat; personal deductions 19'500 / 32'600 / 38'000, not cumulative; fortune child deduction for minors only.
   - SO: insurance ×1.5 without BVG; fortune 100'000 for single persons and concubines with children.
   - AG: age-dependent child deduction; low-income step deduction (no ESTV item).
