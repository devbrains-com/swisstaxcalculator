# AR / AI / GL / GR / TI: pension capital taxes and income tax deductions (tax year 2026)

Scripts (read only the repo data files): `/private/tmp/claude-501/-Users-mbo-Documents-Development-swisstaxcalculator/3dda5bf3-ed58-4290-a8f4-814c2ea11ef1/scratchpad/research/alpine_scripts/`
- `capital.py` reproduces `data/fixtures/capital/2026.json` (output `capital_out.txt`)
- `deductions.py` reproduces `data/fixtures/detailed/2026.json` (cantonal deduction entries, taxableIncomeCanton, taxableFortuneCanton)
- `detailed_dump.txt` and `deductions_dump.txt` are compact dumps of the ESTV entries and of `data/parsed/2026/deductions/<id>.json`

Scraped sources (markdown): `.../scratchpad/research/alpine/src/` (`kb-ar.md`, `kb-ai.md`, `kb-gl.md`, `kb-gr.md`, `kb-ti.md`, `ti-lt.md`, `ti-circ-2009-03.md`).

Main sources: the ESTV Kantonsblätter, edition "Stand: Februar 2026" ("Stato febbraio 2026" for TI). They quote the cantonal law, with the indexed 2026 amounts in **bold brackets**:
- AR https://www.estv2.admin.ch/stp/kb/ar-de.pdf
- AI https://www.estv2.admin.ch/stp/kb/ai-de.pdf
- GL https://www.estv2.admin.ch/stp/kb/gl-de.pdf
- GR https://www.estv2.admin.ch/stp/kb/gr-de.pdf
- TI https://www.estv2.admin.ch/stp/kb/ti-it.pdf
- TI law: Legge tributaria (LT) "stato 1° gennaio 2026", https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/12086
- TI Circolare 3/2009: https://m4.ti.ch/fileadmin/DFE/DC/DOC-CIRC/circ_2009_03.pdf

## Summary of results

| Canton | A: pension capital (canton/city/church, 22 cases each) | B: taxable income canton (14 cases each) | B: taxable fortune canton |
|---|---|---|---|
| AR | 22/22 | 13/14 | 13/14 (same case: 4 children) |
| AI | 22/22 | 14/14 | 14/14 |
| GL | 22/22 | 14/14 | 14/14 |
| GR | 22/22 | 14/14 | 14/14 |
| TI | 22/22 (only with the conversion factor 5.06 %, taken from the data) | 14/14 | 14/14 |

The pension-capital model in all five cantons is: simple tax (per canton below) × Steuerfuss canton / city / church (`factors/<id>.json` IncomeRate*). Married couples: church = simple × (rate1 + rate2)/2. Each component is rounded half-up to the franc. Bund is not part of this report.

**Two general ESTV findings (data, not law):**
1. **Percentage deductions are truncated (floor) to the franc**, not rounded: AI 1 000 + 5 % × 27 771 = 2 388.55 gives 2 388, and GL 3 % × 89 662 = 2 689.86 gives 2 689.
2. **The insurance deduction (TXT_49) is min(legal maximum, ESTV premium estimate).** The estimate is 4 560 per adult and 1 200 per minor child. This value is not in any law: GR, GL, TI (and ZG, SZ) all show exactly 4 560 for a single person and 9 120 for a married couple, below their legal maxima (GR 4 600/9 200, GL 4 650 without pillar 2, TI 5 500/10 900). With children, the legal maximum binds in GR and GL. In TI, the minor children get 1 200 each, the same as the legal amount. Adult children (19/22) do not hit the estimate (TI m[19,22] = legal max 13 300). Put another way: ESTV assumes actual premiums and caps the deduction at the law's maximum.

---

### AR (Appenzell Ausserrhoden, id 3)

#### A. Pension capital
- **Rule:** own separate tariff on the capital (simple tax), × Steuerfüsse. Married people and single parents use the married tariff. ESTV rounds the capital **down to 100** before applying the tariff (needed for 1 234 567: 49 728 / 37 297 / 6 781).
  ```
  simple = married/single parent: 0.75 % × min(C,417200) + 1.00 % × max(C-417200,0)
           others:               1.00 % × min(C,417200) + 1.3333 % × max(C-417200,0)      C = floor100(capital)
  canton = simple × 330 %, city = simple × 410 % (Herisau), church = simple × church rate (47 roman / 60 prot.)
  ```
  This is exactly the `VORSORGESTEUER` BUND table in `tarifs/3.json`. Group selection: single (no children) uses the LEDIG_OHNE_KINDER table; married, rp and single/concubine with children use the VERHEIRATET/LEDIG_MIT_KINDER table (c with 1 child: 123 400 × 0.75 % × 3.3 = 3 054 = ESTV).
- **Legal basis:** Art. 41 Abs. 1 StG AR (kb ar-de.pdf, Stand Februar 2026):
  > "Kapitalleistungen gemäss Art. 25 sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert besteuert. Sie unterliegen stets einer vollen Jahressteuer. Der Satz der einfachen Steuer berechnet sich wie folgt: a) für gemeinsam steuerpflichtige Ehegatten sowie für verwitwete, gerichtlich oder tatsächlich getrennt lebende, geschiedene und ledige Steuerpflichtige, die mit Kindern oder unterstützungsbedürftigen Personen im gleichen Haushalt zusammenleben und deren Unterhalt zur Hauptsache bestreiten (Verheiratetentarif): 1. 0,7500 Prozent bis Fr. 400 000.– **(417 200.–)**\* und 2. 1,0000 Prozent für den übersteigenden Betrag b) für die übrigen steuerpflichtigen Personen (Alleinstehendentarif): 3. 1,0000 Prozent bis Fr. 400 000.– **(417 200.–)**\* und 4. 1,3333 Prozent für den übersteigenden Betrag" — "\* Der Teuerung angepasster Betrag gültig ab Steuerperiode 2024 (Anhang 1 zum StG)."
- **Changes 2022 → 2026:** threshold 400 000 (2022, 2023) → 417 200 (from 2024).
- **Rounding of the capital to 100:** NOT FOUND in an official text. It is ESTV behaviour (without floor100: 18/22).
- **Current implementation:** `{type:'Tarif'}` uses the VORSORGESTEUER table without floor100, so 4 of 22 values are off by ±1–3 CHF.
- **Verification:** 22/22 cases (canton, city and church all exact).

#### B. Deductions
| Deduction | Rule | Legal basis, quote, URL | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Other professional expenses (TXT_30/31) | 700 + 10 % of net wage, max 2 400 (floor) | Art. 18 Abs. 1 StV AR: "Für die übrigen notwendigen Berufskosten können Fr. 700.– zuzüglich 10 Prozent der Nettoeinkünfte, höchstens aber Fr. 2400.– abgezogen werden." (kb ar-de.pdf) | HauptErw_EK (STANDARDIZED,PERCENT,MAXIMUM 700/10 %/2 400) | yes 28/28 |
| Travel costs | actual costs, max 6 000; car 0.75/km from 2026 | Art. 29 Abs. 1 lit. a StG: "…bis zu einem Höchstbetrag von Fr. 6'000.–" | Fahrkosten_EK (max 6 000) | not in fixtures |
| Insurance / savings interest (TXT_49) | 5 400 married / 2 700 others, + 1 000 per child with a child deduction (no separate amount without pillar 2/3a) | Art. 35 Abs. 1 lit. g StG: "…bis zum Gesamtbetrag von Fr. 5 400.– für in ungetrennter Ehe lebende, und von Fr. 2 700.– für die übrigen steuerpflichtigen Personen. Für jedes Kind, für welches die steuerpflichtige Person einen Abzug gemäss Art. 38 geltend machen kann, erhöhen sich diese Abzüge um Fr. 1 000.–" | KKSpar*_EK (mit = ohne: 5 400 / 2 700), KKSparProKind_EK 1 000 | 13/14; **m with 4 children (2, 8, 15, 17): ESTV 8 400, law 9 400** |
| Second earner (TXT_34) | 10 % of the lower earned income (net wage − professional expenses), min 2 500, max 5 200 | Art. 35 Abs. 1 lit. h StG: "…vom niedrigeren Erwerbseinkommen … 10 Prozent, jedoch mindestens Fr. 2 400.– **(2 500.–)** und höchstens Fr. 5 000.– **(5 200.–)** abgezogen. Als Erwerbseinkommen gelten die steuerbaren Einkünfte aus unselbständiger oder selbständiger Erwerbstätigkeit abzüglich der Aufwendungen nach den Art. 29–33 und der allgemeinen Abzüge nach Art. 35 lit. d–f." (indexed from 2024) | ZweitVerdiener_EK (PERCENT,MIN,MAX 10 %/2 500/5 200) | yes (36 603 − 2 400 → 3 420; 54 243 − 2 400 → 5 184) |
| Childcare | actual, max 25 000 per child under 14 | Art. 35 Abs. 1 lit. i StG | FremdBetr_EK 25 000 | not in fixtures |
| Child deduction (TXT_53) | 5 300 up to the 4th birthday; 7 400 up to the 15th birthday; 11 600 above that and for adult children in education up to age 26 | Art. 38 Abs. 1 lit. a StG: "1. … bis zur Vollendung des 4. Altersjahres Fr. 5 000.– **(5 300.–)**; 2. … nach Vollendung des 4. Altersjahres bis zur Vollendung des 15. Altersjahres Fr. 7 000.– **(7 400.–)**; 3. … nach Vollendung des 15. Altersjahres bis zur Volljährigkeit sowie für jedes volljährige Kind in der beruflichen oder schulischen Ausbildung bis zur Vollendung des 26. Altersjahres Fr. 11 000.– **(11 600.–)**" | SozKinderAlterUnter5_EK 5 300, SozKinderAlterZwischen5und15_EK 7 400, SozKinderAlterUeber15_EK 11 600, SozvolljKinder_EK 11 600 | yes with ESTV's age bands **<5 / 5–15 / >15** (age 3 → 5 300, 5 → 7 400, 15 → 7 400, 17/19/22 → 11 600) |
| Married / single deduction on income | none in AR | — | — | — |
| Fortune: married / others (TXT_102/103) | 150 000 / 75 000 | Art. 51 Abs. 1 lit. a/b StG: "a) für Ehegatten, die in rechtlich und tatsächlich ungetrennter Ehe leben, Fr. 150 000.–; … b) für alle übrigen steuerpflichtigen Personen Fr. 75 000.–" | SozVerheiratet_VM 150 000, SozLedigMitOhneKinder_VM 75 000 | yes |
| Fortune: child (TXT_101) | 25 000 per **minor** child with a child deduction | Art. 51 Abs. 1 lit. c StG: "zusätzlich für jedes minderjährige Kind … Fr. 25 000.–" | SozKind_VM 25 000 | 13/14; **4 children: ESTV 75 000 (3×), law 100 000**; adult children 19/22 correctly get 0 |

- **Open points AR:**
  - Child age bands: the law says "bis zur Vollendung des 4. Altersjahres" (i.e. under 4) and "nach Vollendung des 15. Altersjahres" (i.e. 15+). ESTV's ids and results use <5 and >15 (age 15 → 7 400). The fixtures do not include ages 4 or 15/16 for the lower boundary. I followed ESTV.
  - m with 4 children (2, 8, 15, 17): ESTV counts only 3 children for the insurance supplement (8 400) and the fortune child deduction (75 000), but 4 for the child deduction (31 700). There is no legal basis for this. It is unexplained ESTV behaviour (the other cantons count all 4).

---

### AI (Appenzell Innerrhoden, id 2)

#### A. Pension capital
- **Rule:** simple tax = ¼ of the ordinary income tax on the capital, rate of the ordinary tariff (Art. 38 Abs. 1–3, with half-income splitting for married people and single parents), minimum 0.5 % of the capital. ESTV rounds the capital **down to 100** (without it: 18/22). There is no explicit maximum: the 2 % reached at ≥ 250 000 is ¼ of the 8 % top rate.
  ```
  C = floor100(capital)
  t = married/single parent: C × rate(EINKOMMENSSTEUER, C/2)    (splitting 2 of tarifs/2.json)
      others:                tarif(C)
  simple = max(t / 4, 0.005 × capital)
  canton = simple × 96 %, city = simple × 56 %, church = simple × 10 %
  ```
- **Legal basis:** Art. 40 Abs. 1 StG AI (kb ai-de.pdf):
  > "Kapitalleistungen gemäss Art. 25 dieses Gesetzes, gleichartige Kapitalabfindungen des Arbeitgebers sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert besteuert. Sie unterliegen einer vollen Jahressteuer. Die einfache Steuer beträgt einen Viertel des Satzes gemäss Art. 38 Abs. 1 - 3 dieses Gesetzes, mindestens aber 0,5 Prozent. Die allgemeinen Abzüge und die Sozialabzüge werden nicht gewährt."
  
  Art. 38 Abs. 3 StG: "Für gemeinsam steuerpflichtige Ehegatten und für verwitwete, getrennt lebende, geschiedene und ledige Steuerpflichtige, die mit Kindern oder unterstützungsbedürftigen Personen zusammen leben und deren Unterhalt zur Hauptsache bestreiten, wird der Steuersatz des halben steuerbaren Einkommens angewendet."
- **Changes 2022 → 2026:** NOT FOUND (the Kantonsblatt 2026 shows no amendment note on Art. 40).
- **Current implementation:** `IncomeTaxFactor 0.25, min 0.005` is correct in principle, but it lacks floor100(capital).
- **Verification:** 22/22.

#### B. Deductions
| Deduction | Rule | Legal basis, quote, URL | ESTV item id | Reproduces |
|---|---|---|---|---|
| Other professional expenses | 1 000 + 5 % of net income (gross − AHV/ALV/BVG), max 5 000, floor | Art. 6 Abs. 1 StKB Steuern: "…pauschal im Betrag von Fr. 1'000.— zuzüglich 5 % der Nettoeinkünfte, insgesamt höchstens Fr. 5'000.— abgezogen werden. Die Nettoeinkünfte umfassen die Bruttoeinkünfte abzüglich Prämien und Beiträge gemäss Art. 35 Abs. 1 lit. d und f StG." (kb ai-de.pdf) | HauptErw_EK (STANDARDIZED,PERCENT,MAXIMUM 1 000/5 %/5 000) | yes 28/28 (with floor) |
| Insurance | 5 800 married / 2 900 others; +1 000 / +500 without pillar 2/3a contributions; +600 per child | Art. 12 StKB Steuern: "Der Abzug … beträgt Fr. 5'800.— für gemeinsam steuerpflichtige Ehegatten, Fr. 2'900.— für übrige Steuerpflichtige und Fr. 600.— für jedes Kind, für das der Steuerpflichtige einen Kinderabzug geltend machen kann. Der Abzug erhöht sich um Fr. 1'000.— für Ehegatten und um Fr. 500.— für übrige Steuerpflichtige ohne Beiträge nach Art. 35 lit. d und e StG." | KKSparzVerhMit 5 800, KKSparVerhOhne 6 800, KKSparLedigMit 2 900, KKSparLedigOhne 3 400, KKSparProKind 600 | yes 14/14 (gross 20 000 without BVG → 3 400) |
| Second earner | flat 500 | Art. 35 Abs. 2 StG: "…vom Erwerbseinkommen, das der zweitverdienende Ehegatte … erzielt, Fr. 500.– abgezogen" | ZweitVerdiener_EK max 500 | yes |
| Childcare | max 18 000 per child under 14 | Art. 35 Abs. 1 lit. k StG | FremdBetr_EK | not in fixtures |
| Child deduction | 6 000 each for the 1st and 2nd child, 8 000 from the 3rd; adult children in vocational training included; +8 000 for training away from home | Art. 37 Abs. 1 lit. a StG: "als Kinderabzug Fr. 6'000.– für das erste und zweite und Fr. 8'000.– für jedes weitere unter der elterlichen Sorge oder Obhut stehende Kind sowie für jedes volljährige, in der beruflichen Ausbildung stehende Kind…"; lit. b: "…erhöht sich um Fr. 8'000.– für jedes Kind, das … sich hierfür ständig am auswärtigen Ausbildungsort aufhalten muss…" | SozKinderAnzahl1Oder2_EK 6 000, SozKinderAnzahlUeber2_EK 8 000, SozKinderAuswAusbildung_EK 8 000 | yes (4 children → 28 000; 19/22 → 12 000) |
| Fortune | 50 000 per taxpayer (married 100 000); +20 000 per minor child | Art. 45 Abs. 1 StG: "a) für jeden Steuerpflichtigen Fr. 50'000.–; … b) für jedes minderjährige … Kind, für das er einen Kinderabzug … beanspruchen kann, zusätzlich Fr. 20'000.–." | SozVerheiratet_VM 100 000, SozLedigMitOhneKinder_VM 50 000, SozKind_VM 20 000 | yes (adult children: 0) |

- **Open points AI:** none in the fixtures. Art. 7 StKB (students with income ≤ 17 000 owe no tax) is not modelled.

---

### GL (Glarus, id 9)

#### A. Pension capital
- **Rule:** simple tax = 4 % of the capital (flat, for all relationships), × Steuerfüsse (canton 59.7 %, city 63 %, church 8 %).
- **Legal basis:** Art. 36 Abs. 1 StG GL (kb gl-de.pdf):
  > "Kapitalleistungen gemäss Artikel 22 dieses Gesetzes, gleichartige Kapitalabfindungen des Arbeitgebers sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert besteuert. Es wird stets eine volle Jahressteuer erhoben. Die einfache Steuer beträgt 4 Prozent."
- Data: `tarifs/9.json` VORSORGESTEUER FLATTAX 4 %. Changes 2022 → 2026: NOT FOUND (no amendment note).
- **Current implementation** (`Flattax`) is correct. **Verification:** 22/22.

#### B. Deductions
| Deduction | Rule | Legal basis, quote | ESTV item id | Reproduces |
|---|---|---|---|---|
| Other professional expenses | 3 % of net wage, min 2 000, max 4 000 (floor) | Art. A1–3 BKV: "Die Pauschale für die übrigen Berufskosten (Art. 6 Abs. 1) beträgt 3 Prozent des Nettolohnes, mindestens jedoch 2000 und höchstens 4000 Franken im Jahr." | HauptErw_EK (3 %/2 000/4 000) | yes 28/28 |
| Insurance | 6 200 married / 3 100 others; × 1.5 without pillar 2/3a; +1 000 per child | Art. 31 Abs. 1 Ziff. 7 StG: "…bis zum Gesamtbetrag von 6200 Franken für in ungetrennter Ehe lebende Steuerpflichtige und von bis zu 3100 Franken für die übrigen Steuerpflichtigen. Für Steuerpflichtige ohne Beiträge gemäss den Ziffern 4 und 5 erhöhen sich diese Ansätze um die Hälfte. Zudem erhöhen sich diese Abzüge um 1000 Franken für jedes Kind, für das der Steuerpflichtige einen Kinderabzug geltend machen kann" | KKSparzVerhMit 6 200, KKSparVerhOhne 9 300, KKSparLedigMit 3 100, KKSparLedigOhne 4 650, KKSparProKind 1 000 | yes; gross 20 000 without BVG: law 4 650, ESTV 4 560 (= ESTV premium estimate) |
| Second earner | 10 % of the lower earned income (net wage − professional expenses), min 3 600, max 10 300 | Art. 31 Abs. 2 StG: "…so werden vom niedrigeren Erwerbseinkommen 10 Prozent, jedoch mindestens 3600 Franken und höchstens 10 300 Franken abgezogen. Als Erwerbseinkommen gelten die steuerbaren Einkünfte … abzüglich der Aufwendungen nach den Artikeln 26–29 und der allgemeinen Abzüge nach Absatz 1 Ziffern 4–6." | ZweitVerdiener_EK (10 %/3 600/10 300) | yes (34 603 → 3 600 min; 52 243 → 5 224) |
| Childcare | max 25 800 per child under 14 | Art. 31 Abs. 1 Ziff. 10 StG | FremdBetr_EK | — |
| Child deduction | 7 200 per minor child or adult child in education; +7 200 if in education outside the canton | Art. 33 Abs. 1 Ziff. 1 StG: "a. für minderjährige Kinder … sowie für volljährige Kinder, die in der schulischen oder beruflichen Ausbildung stehen …, je 7200 Franken; b. … ständig am Ausbildungsort ausserhalb des Kantons …; zusätzlich je 7200 Franken" | SozKind_EK 7 200, SozKinderAuswAusbildung_EK 7 200 | yes |
| Single AHV/IV pensioners | 2 100 if rate-determining income ≤ 30 000 and fortune ≤ 300 000 | Art. 33 Abs. 1 Ziff. 2 StG | SozAHVIVRentner_EK 2 100 | not in fixtures |
| Fortune | 77 400 single; 154 700 married **and single persons living alone with children**; +25 800 per **minor** child | Art. 45 Abs. 1 StG: "1. 77 400 (77 300\*) Franken für alleinstehende Steuerpflichtige; 2. 154 700 (154 600\*) Franken für gemeinsam steuerpflichtige Ehegatten sowie verwitwete, gerichtlich oder tatsächlich getrennt lebende, geschiedene und ledige Steuerpflichtige, die allein mit Kindern … zusammenleben" ("\* Gültig bis Steuerperiode 2025"); Ziff. 3: "25 800 Franken für jedes minderjährige … Kind" | SozLedigOhneKinder_VM 77 400, SozAlleinerzieher_VM 154 700 (TXT_104, used for s **and c** with children), SozVerheiratet_VM 154 700, SozKind_VM 25 800 | yes (adult children: 0) |

- **Open points GL:** the Wegleitung 2024 says: "Für Teilzeitbeschäftigte mit einem Jahreseinkommen bis Fr. 20'000 beträgt der Abzug 10% des Nettoeinkommens." ESTV does not apply this (gross 20 000, net 18 640 → ESTV 2 000 = minimum). Follow ESTV.

---

### GR (Graubünden, id 10)

#### A. Pension capital
- **Rule:** the rate of an annual benefit of 1/15 of the capital, from the VORSORGESTEUER tariff (= income tariff). Married people and single parents use the divisor 1.9 (`splitting: 1.9`). Rate min 1.5 %, max 2 %. Capital below 6 200: no tax.
  ```
  x = floor100(capital/15); rate = tarif(x/s)/(x/s) with s = 1.9 (married, rp, s/c with children) else tarif(x)/x
  simple = capital × min(max(rate, 1.5 %), 2 %)       (0 if capital < 6 200)
  canton = simple × 92 %, city × 70 %, church × 15 % roman / 13 % prot.
  ```
  (floor100 of capital/15 makes no difference in the fixtures.)
- **Legal basis:** Art. 40a StG GR (kb gr-de.pdf):
  > "1 Kapitalleistungen nach Artikel 29 Absatz 1 Litera d sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert zu dem Satz besteuert, der sich ergäbe, wenn anstelle der Kapitalleistung eine jährliche Leistung von einem Fünfzehntel der Kapitalleistung ausgerichtet würde. Die Kapitalleistungen unterliegen stets einer vollen Jahressteuer. Die Jahressteuer wird mindestens zum Satz von 1,5 Prozent erhoben. Die Maximalbelastung beträgt 2 Prozent. 2 Die Sozialabzüge und die allgemeinen Abzüge werden nicht gewährt. 3 Im gleichen Jahr ausgerichtete Kapitalleistungen werden zusammengerechnet. 4 Kapitalleistungen unter 5600 **(6200)**\* Franken werden nicht besteuert." — "\* Indexierter Betrag gültig ab Steuerperiode 2025."
  
  Art. 39 Abs. 2/3 StG: "Zur Ermittlung des Steuersatzes von gemeinsam steuerpflichtigen Ehegatten wird das steuerbare Einkommen durch den Divisor von 1.9 geteilt." Abs. 3 extends this to taxpayers living with children.
- **Changes 2022 → 2026:** exemption threshold 5 600 → 6 200 from 2025.
- **Current implementation** (`RentIncomeFactorOwn 1/15, min 1.5 %, max 2 %`) matches, but the < 6 200 exemption is missing (not covered by the fixtures, smallest capital 10 000).
- **Verification:** 22/22.

#### B. Deductions
| Deduction | Rule | Legal basis, quote | ESTV item id | Reproduces |
|---|---|---|---|---|
| Other professional expenses | 10 % of earned income, min 1 400, max 3 300 | Art. 31 Abs. 1 lit. c StG: "…im Umfang von zehn Prozent der Erwerbseinkünfte, mindestens 1200 **(1400)** Franken, jedoch höchstens 3000 **(3300)** Franken" (indexed from 2025) | HauptErw_EK (10 %/1 400/3 300) | yes (18 640 → 1 864; 27 771 → 2 777) |
| Secondary employment | 20 % of net wage, min 800, max 2 400 | Praxisfestlegung Ziff. 8 | NebenErw_EK | — |
| Insurance | 9 200 married / 4 600 others; +2 400 / +1 200 without pillar 2/3a; +1 000 per minor child or child in education | Art. 36 Abs. 1 lit. h StG: "1. 8400 **(9200)** Franken für verheiratete Personen …; 2. 4200 **(4600)** Franken für die übrigen Steuerpflichtigen; 3. für Steuerpflichtige ohne Beiträge gemäss Litera e und f erhöhen sich diese Abzüge um 2200 **(2400)** Franken für gemeinsam steuerpflichtige Ehegatten und um 1100 **(1200)** Franken für die übrigen Steuerpflichtigen; 4. die Abzüge erhöhen sich um 900 **(1000)** Franken für jedes minderjährige oder in beruflicher Ausbildung stehende Kind" | KKSparzVerhMit 9 200, KKSparVerhOhne 11 600, KKSparLedigMit 4 600, KKSparLedigOhne 5 800, KKSparProKind 1 000 | yes with the ESTV premium cap: without children ESTV 4 560 / 9 120 (law 4 600 / 9 200; at gross 20 000 without BVG law 5 800); with children the law max binds (5 600, 10 200, 11 200, 13 200) |
| Second earner | flat 2 200 | Art. 38 Abs. 1 lit. b StG: "2000 **(2200)** Franken, wenn beide gemeinsam veranlagten Ehegatten ein Erwerbseinkommen erzielen" (indexed for 2026) | ZweitVerdiener_EK max 2 200 | yes |
| Childcare | max 27 300 per child under 14 | Art. 36 Abs. 1 lit. l StG | FremdBetr_EK 27 300 | — |
| Child deduction | 9 900 per pre-school child; 13 700 for older minor children and children in education; 24 600 if staying at the place of education during the week | Art. 38 Abs. 1 lit. d StG: "1. 9000 **(9900)** Franken für jedes Kind im Vorschulalter …; 2. 12 500 **(13 700)** Franken für ältere minderjährige Kinder sowie Kinder in schulischer oder beruflicher Ausbildung …; 3. Der Abzug erhöht sich auf 22 500 **(24 600)** Franken, wenn sich das Kind während der Woche am Ausbildungsort aufhält" | SozKinderAlterUnter7_EK 9 900 (TXT_454), SozKinderAlterUeber6_EK 13 700 (TXT_468), SozKinderAuswAusbildung_EK 24 600 | yes; ESTV reads "Vorschulalter" as **age < 7** (age 6 → 9 900, age 8 → 13 700) |
| Support of needy persons | 5 500 | Art. 38 Abs. 1 lit. f StG | — | — |
| Married / single deduction on income | none | — | — | — |
| Fortune | 138 000 married / 69 000 others; +28 000 per child **for whom a child deduction is claimed** (adult children in education count) | Art. 63 Abs. 1 StG: "a) für in ungetrennter Ehe lebende Ehegatten gesamthaft: Fr. 126 000 **(138 000.–)**; … c) für jeden andern Steuerpflichtigen: Fr. 63 000 **(69 000.–)**"; "b) für jedes Kind, für das ein Kinderabzug beansprucht wird: Fr. 25 000 **(28 000.–)**" (indexed from 2025) | SozVerheiratet_VM 138 000, SozLedigMitOhneKinder_VM 69 000, SozKind_VM 28 000 | yes (m[19,22]: 300 000 − 138 000 − 56 000 = 106 000) |

- **Open points GR:** none. The insurance deduction without children is the ESTV premium estimate (4 560 per adult), not a legal amount.

---

### TI (Ticino, id 21)

#### A. Pension capital
- **Rule:** the rate of the ordinary income tariff (art. 35 cpv. 1 single, cpv. 2 married/with children, the two EINKOMMENSSTEUER tables of `tarifs/21.json`) that applies to the "corresponding annual benefit", min 2 %, max 3 % (since 2024). No social deductions. No church tax in the ESTV results (church rates 0).
  ```
  x = capital × 5.06 %   (corresponding annual benefit, ESTV conversion, see below)
  rate = tarif(x)/x; simple = capital × min(max(rate, 2 %), 3 %)
  canton = simple × 100 %, city = simple × 91 % (Arbedo-Castione)
  ```
- **Legal basis:** Art. 38 LT (stato 1° gennaio 2026):
  > "1 Le prestazioni in capitale secondo l'articolo 21 e i versamenti analoghi di cui all'articolo 16 capoverso 2, come anche le somme versate in seguito a decesso, danno corporale permanente o pregiudizio durevole della salute secondo l'articolo 22 lettera b) sono imposte separatamente con un'imposta annua intera. 2 L'imposta è calcolata con l'aliquota che sarebbe applicabile se al posto della prestazione unica fosse versata una prestazione annua corrispondente, ritenuto un'aliquota minima del 2 per cento e un'aliquota massima del 3 per cento. 3 Le deduzioni sociali di cui all'articolo 34 non sono ammesse."
  
  Footnote 121: "Cpv. modificato dalla L 12.12.2023; in vigore dal 1.1.2024 - BU 2024, 186". **Note:** the ESTV Kantonsblatt ti-it.pdf (Stato febbraio 2026) still quotes the old wording "L'aliquota minima è del 3 per cento". That is outdated: the law and the ESTV results use min 2 % / max 3 %.
- **Conversion into an annual benefit:** Circolare 3/2009, cap. 2.1: "Per la trasformazione del capitale in rendita vitalizia si utilizza l'apposita "Tabella per la conversione delle prestazioni in capitale in rendite vitalizie" che viene regolarmente aggiornata dall'Amministrazione federale delle contribuzioni". The factor depends on **age and sex** (example: man aged 60 → 43.78 ‰). The ESTV calculator has no age input. **The factor 5.06 % (50.6 ‰) is derived from the data:** for s / 500 000 only x = 25 300 reproduces 12 871 / 11 712 (25 200 gives 12 844, 25 400 gives 12 897). The other 21 cases fall on the 2 % or 3 % limits and do not depend on the factor. Which age/sex ESTV assumes: NOT FOUND (the table annexed to the circular could not be extracted from the PDF).
- **Changes 2022 → 2026:** 2022–2023: min 2 %, no maximum. From 2024: max 3 % (already in provider.ts as an override).
- **Current implementation:** `RentIncomeFactor 0.068` is wrong for ESTV (gives 15 000 instead of 12 871). Use 0.0506.
- **Verification:** 22/22 with 5.06 % (20/22 with 6.8 %).

#### B. Deductions
| Deduction | Rule | Legal basis, quote | ESTV item id | Reproduces |
|---|---|---|---|---|
| Other professional expenses | **flat 3 500 from 2026** (halved if < 6 months or < 50 %) | Art. 25 cpv. 2 LT: "Per le spese professionali secondo il capoverso 1 lettera c) è stabilita una deduzione complessiva di 3'500 franchi. Il contribuente può giustificare spese più elevate. Le deduzioni complessive sono dimezzate se l'attività lucrativa dipendente è esercitata per meno di 6 mesi all'anno o con un grado di occupazione inferiore al 50%." ("Applicato a partire dal periodo fiscale 2026") | HauptErw_EK (MAXIMUM 3 500; to be applied as a fixed amount) | yes 28/28 (also net 18 640 → 3 500) |
| Secondary employment | 800 flat | Art. 8 DIPF | NebenErw_EK 800 | — |
| Insurance | 10 900 married / 5 500 others; +4 500 / +2 300 without pillar 2/3a; +1 200 per child (or needy person) | Art. 32 cpv. 1 lett. g LT: "…fino a concorrenza di una somma globale di 10'900 franchi per i coniugi … e di 5'500 franchi per gli altri contribuenti; per i contribuenti che non versano contributi … queste somme sono aumentate di 4'500 franchi per i coniugi … e di 2'300 franchi per gli altri contribuenti."; cpv. 1bis: "…aumentate di 1'200 franchi per ogni figlio o persona bisognosa…" | KKSparzVerhMit 10 900, KKSparVerhOhne 15 400, KKSparLedigMit 5 500, KKSparLedigOhne 7 800, KKSparProKind 1 200 | yes with the ESTV premium cap (4 560 per adult, 1 200 per minor child): s 4 560, m 9 120, m+4 children 13 920 (law 15 700); m[19,22] 13 300 = law max |
| Second earner | flat 8 100 | Art. 32 cpv. 2 LT: "…sono dedotti 8'100 franchi dal reddito lavorativo che uno dei coniugi consegue…" | ZweitVerdiener_EK 8 100 | yes |
| Childcare | max 26 200 per child under 14 | Art. 32a LT | FremdBetr_EK 26 200 | — |
| Child deduction | 11 500 per minor child or child in training/studies up to age 28 | Art. 34 cpv. 1 lett. a LT: "per ogni figlio minorenne, a tirocinio o agli studi fino al 28.mo anno di età, al cui sostentamento il contribuente provvede, 11'500 franchi" | SozKind_EK 11 500 | yes |
| Child in education (extra) | 1 300 / 2 000 / 4 800 / 6 600 / 13 900 depending on the school and its location | Art. 34 cpv. 1 lett. c LT; Art. 11 DIPF | SozKinderAuswAusb*_EK (2 000, 4 800, 6 600, 13 900; the 1 300 tier has no id) | not applied by ESTV in the fixtures |
| AVS/AI pensioners | 8 000 up to 21 000 / 27 000, −1 000 per 3 000 above | Art. 34 cpv. 2 LT | — | not in fixtures |
| Married / single deduction on income | none | — | — | — |
| Fortune | married 60 000; +30 000 per **minor** child; single: nothing; fortune < 200 000 exempt | Art. 48 LT: "a) per i coniugi viventi in comunione domestica 60'000 franchi. b) per ogni figlio minorenne al cui sostentamento il contribuente provvede, 30'000 franchi."; Art. 49 cpv. 2: "La sostanza inferiore a 200'000 franchi è esente dall'imposta." | SozVerheiratet_VM 60 000, SozKind_VM 30 000 | yes (single: 300 000; adult children: 0) |

- **Open points TI:** none for deductions.

---

## Notes for the implementation (`lib/taxes/deduction/index.ts`)
Missing or wrong for these cantons:
- Child ids by age: AR `SozKinderAlterUnter5_EK` / `Zwischen5und15` / `Ueber15` / `SozvolljKinder_EK`; GR `SozKinderAlterUnter7_EK` / `SozKinderAlterUeber6_EK`. AI uses ids by rank: `SozKinderAnzahl1Oder2_EK` / `SozKinderAnzahlUeber2_EK`.
- Insurance "ohne BVG/3a" variants (`KKSpar*OhneBVGS3a_EK`) when no person pays pillar 2 (gross below the BVG threshold).
- `SozKind_VM` only for minor children in AR, AI, GL and TI. GR also counts adult children in education.
- GL: `SozAlleinerzieher_VM` for s **and c** with children (ESTV TXT_104).
- `ZweitVerdiener_EK` base = the lower net wage − professional expenses (AR, GL).
- Percent deductions are floored to the franc.
- TI `HauptErw_EK` (format MAXIMUM 3 500) is a fixed flat amount since 2026.
- To match ESTV, the insurance deduction is capped at 4 560 per adult and 1 200 per minor child (ESTV premium assumption, not law).

Fixture re-read: `data/fixtures/detailed/2026.json` (modified 06:31, 14 cases per canton here, child ages 2–22, gross 20 000–250 000) and `data/fixtures/capital/2026.json` (22 cases per canton) were re-read when this report was finished, and the results above are from that state.
