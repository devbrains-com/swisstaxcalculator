# ZH / SH / TG / SG: pension capital taxes and income tax deductions (tax year 2026)

Scripts: `scratchpad/research/east_scripts/capital.py` (output: `capital_out.txt`) and `east_scripts/deductions.py` (output: `deductions_out.txt`).
Scraped sources: `scratchpad/research/east/` (`kb_zh.md`, `kb_sh.md`, `kb_tg.md`, `kb_sg.md`, `zh_stg_121.md`, `zh_zstb22_1.md`, `tg_stg.md`, `tg_stp39_2.md`, `sg_stg.md`, `sg_stb52_1.md`, `sg_stb48_1.md`, `sh_stv.md`). The SH StG text is in `lushblur/sh_stg.md` (scraped by the LU/SH/BL/UR agent).
Ground truth: `data/fixtures/capital/2026.json` (22 cases per canton) and `data/fixtures/detailed/2026.json` (14 cases per canton). I re-read both at the end: still 572 and 364 cases, generatedAt 2026-12-02.

**Summary**

| | Pension capital (canton / city / church) | Deductions (entries / taxable income / taxable fortune) |
|---|---|---|
| ZH | 22/22 exact | 14/14 · 14/14 · 14/14 |
| SH | 22/22 exact | 14/14 · 14/14 · 14/14 |
| TG | 22/22 exact | 14/14 · 14/14 · 14/14 |
| SG | 22/22 exact | 14/14 · 14/14 · 14/14 |

Rounding used in every model: each output component (canton, city, church) is rounded half-up to whole francs once. Church tax = simple tax × church rate of each person; for married couples each person carries half (`IncomeRateRoman / Protestant / Christ` from the factors file). All four cantons use the same simple tax for canton, municipality and church. There is no separate church base.

About the Kantonsblätter (KB): they say "Stand: Februar 2026", and the amounts in them are marked "Gültig ab / Wird angewendet ab Steuerperiode 2026" where they changed. The cantonal laws below were taken in the version in force for 2026.

---

### ZH (26)

#### A. Pension capital

**Rule (ESTV, verified 22/22):**
```
K      = floor100(capital)
x      = floor100(K / 20)                                  # rate-determining annual amount
rate   = tarif_§35(x) / x    (Grundtarif single; Verheiratetentarif for married / rp / single parents with children)
simple = max(rate, 2 %) × K                                # minimum simple state tax 2 %
canton = round(simple × IncomeRateCanton%), city = round(simple × IncomeRateCity%), church = round(Σ_person simple × share × church rate%)
```
- **Legal basis:** § 37 Abs. 1 StG ZH (LS 631.1), wording per G vom 14.12.2020, in force since 1.1.2022 (footnote 106: "Fassung gemäss G vom 14. Dezember 2020 (OS 76, 189 …). In Kraft seit 1. Januar 2022.").
  > "1 Kapitalleistungen gemäss § 22 sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert zu dem Steuersatz berechnet, der sich ergäbe, wenn anstelle der einmaligen eine jährliche Leistung von einem Zwanzigstel der Kapitalleistung ausgerichtet würde; die einfache Staatssteuer beträgt jedoch mindestens 2 Prozent. Es wird stets eine volle Jahressteuer erhoben.
  > 2 Die Sozialabzüge gemäss § 34 werden nicht gewährt."
  - URL: https://www2.zhlex.zh.ch/appl/zhlex_r.nsf/WebView/083A485AA80549FDC12589D60021B5FA/$File/631.1_8.6.97_121.pdf. The same text is in KB ZH (Stand Feb. 2026): https://www.estv2.admin.ch/stp/kb/zh-de.pdf
- **Tarif per family status:** Zürcher Steuerbuch Nr. 22.1, Rz 4 (applies from tax period 2022):
  > "Die Jahressteuer wird zu dem Steuersatz berechnet, der sich ergäbe, wenn anstelle der Kapitalleistung(en) eine jährliche Leistung von einem Zwanzigstel der Kapitalleistung(en) ausgerichtet würde; die einfache Staatssteuer beträgt jedoch mindestens 2 Prozent (§ 37 Abs. 1 StG). Für Alleinstehende gilt der Grundtarif (§ 35 Abs. 1 StG), für in rechtlich und tatsächlich ungetrennter Ehe lebende Steuerpflichtige und für alleinstehende Eltern mit Kindern der Verheiratetentarif (§ 35 Abs. 2 und 2bis StG)."
  - URL: https://www.zh.ch/de/steuern-finanzen/steuern/treuhaender/steuerbuch/steuerbuch-definition/zstb-22-1.html (Rz 22: "Diese Weisung findet Anwendung ab Steuerperiode 2022.")
- Tarifs: `data/parsed/2026/tarifs/26.json` EINKOMMENSSTEUER (type ZUERICH: brackets as percent and width). Table 0 is the Grundtarif, table 1 the Verheiratetentarif (§ 35 Abs. 1 / 2, 2026 amounts as in KB ZH). Concubinage with a child (`c`, 1 child) uses the Verheiratetentarif in ESTV.
- Rounding: floor100 of the capital and floor100 of the 1/20 amount are **ESTV behaviour**. I did NOT FIND them in § 37 StG or in ZStB 22.1. Without floor100(K), 4 cases are off by 1–3 CHF. With unrounded K/20, 3 cases are off by up to 16 CHF.
- Changes 2022–2026: the 1/20 rule and the 2 % minimum apply from 2022 (OS 76, 189). I did NOT verify the rule before 2022 (the old ZStB 22.1 PDF "gültig bis Steuerperiode 2021" exists but I did not read it). For 2022–2026 only the § 35 tarif amounts change (inflation adjustment).
- Comparison with the code: `provider.ts` `{RentIncomeFactor, rentIncomeFactor 0.05, minTaxFactor 0.02}` is the right method. The difference: the code floors K/20 to 100 but multiplies the rate and the minimum with the unrounded capital. ESTV uses floor100(capital) for both.

**Verification:** 22/22 cases exact (canton, city, church), with ESTV values up to 5 000 000 CHF (single 430 369 / 416 778).

#### B. Deductions (cantonal)

| Deduction | Rule | Legal basis + quote + URL | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Übrige Berufskosten (TXT_30/31) | 3 % of the net salary, min 2 000, max 4 000, per earner. ESTV **truncates** to the franc (89 662 × 3 % = 2 689.86 → 2 689) | § 26 Abs. 1 lit. c StG; Ziff. I/3 VPBU: "Für weitere Berufsauslagen wie Berufskleider, Berufswerkzeuge (inkl. EDV-Hard- und -Software), Fachliteratur, privates Arbeitszimmer, Beiträge an Berufsverbände … 3% des Nettolohns, mindestens jedoch Fr. 2000 und höchstens Fr. 4000" (KB ZH) | `HauptErw_EK` (pct 3, min 2000, max 4000) | yes 14/14 |
| Fahrkosten | effective costs, max 5 200 | § 26 Abs. 1 lit. a StG: "die notwendigen Kosten bis zu einem Höchstbetrag von Fr. 5200 für Fahrten zwischen Wohn- und Arbeitsstätte" (KB ZH) | `Fahrkosten_EK` max 5200 | not in fixtures |
| Verpflegung | § 26 Abs. 1 lit. b StG ("die notwendigen Mehrkosten für Verpflegung ausserhalb der Wohnstätte und bei Schichtarbeit"). The amounts are in the VPBU; the KB shows them only as an image, so the amounts are NOT FOUND in text | KB ZH | `VerpflOhneVerb_EK` 3200 / `VerpflMitVerb_EK` 1600 (data) | not in fixtures |
| Nebenerwerb | 20 %, min 800, max 2 400 | Ziff. I/4 VPBU: "20% der Einkünfte aus der Nebenbeschäftigung, mindestens jedoch Fr. 800 und höchstens Fr. 2400" | `NebenErw_EK` | not in fixtures |
| Versicherungsprämien / Sparzinsen (TXT_49) | married 5 800, others 2 900; **+50 %** without contributions to pillar 2/3a (8 700 / 4 350); +1 300 per child | § 31 Abs. 1 lit. g StG: "… bis zum Gesamtbetrag von Fr. 5800 für in ungetrennter Ehe lebende Steuerpflichtige und von Fr. 2900 für die übrigen Steuerpflichtigen. Für Steuerpflichtige ohne Beiträge gemäss lit. d und e erhöhen sich diese Abzüge um die Hälfte. Zudem erhöhen sich diese Abzüge um Fr. 1300 für jedes Kind oder jede unterstützungsbedürftige Person, für die der Steuerpflichtige einen Abzug gemäss § 34 Abs. 1 geltend machen kann." (KB ZH) | `KKSparzVerhMitBVGS3a_EK` 5800, `KKSparVerhOhneBVGS3a_EK` 8700, `KKSparLedigMitBVGS3a_EK` 2900, `KKSparLedigOhneBVGS3a_EK` 4350, `KKSparProKind_EK` 1300 | yes 14/14. Gross 20 000 single (bvg = 0) → 4 350 |
| Zweitverdiener (TXT_34) | 6 200 from the earned income of the second spouse (married / rp, both employed) | § 31 Abs. 2 StG: "Leben Ehegatten in rechtlich und tatsächlich ungetrennter Ehe, werden vom Erwerbseinkommen, das ein Ehegatte unabhängig von Beruf, Geschäft oder Gewerbe des anderen Ehegatten erzielt, Fr. 6200\* abgezogen …" (\*gültig ab Steuerperiode 2026, KB ZH) | `ZweitVerdiener_EK` max 6200 | yes |
| Kinderabzug (TXT_53) | 9 400 per minor child, or adult child in first education (no age split) | § 34 Abs. 1 lit. a StG: "für minderjährige Kinder unter elterlicher Sorge oder Obhut des Steuerpflichtigen sowie für volljährige Kinder, die in der beruflichen Erstausbildung stehen … je Fr. 9400.–\*" (\*gültig ab 2026) | `SozKind_EK` 9400 | yes (ages 2–22, the 19 and 22 year olds are treated as in education) |
| Unterstützungsabzug | 2 800 per person | § 34 Abs. 1 lit. b StG (KB ZH: "je Fr. 2800.–") | none | not in fixtures |
| Kinderdrittbetreuung | max 25 300 per child under 14 | § 31 Abs. 1 lit. j StG: "… jedoch höchstens Fr. 25 300\*, für die Drittbetreuung jedes Kindes, das das 14. Altersjahr noch nicht vollendet hat …" | `FremdBetr_EK` 25300 | not in fixtures |
| Single / single parent / low income | none. Single parents get the Verheiratetentarif (§ 35 Abs. 2), not a deduction | § 35 Abs. 2 StG (KB ZH) | – | – |
| Fortune social deductions | none. ZH builds the exemption into the tarif (§ 47: 0 ‰ for the first 81 000 Grundtarif) | § 47 Abs. 1 StG (KB ZH) | VERMOEGENSSTEUER items: none | yes, taxable fortune = net fortune 14/14 |

- TXT_57 (federal 2 800, cantonal 0) is the federal married deduction; it is not a cantonal item.
- **Open points:** the floor100 rounding of pension capital is not in the law (ESTV behaviour). The VPBU Verpflegung amounts are NOT FOUND in text. The "without pillar 2/3a" test is approximated in the script by `bvg == 0` (the scenario has no 3a input).

---

### SH (17)

#### A. Pension capital

**Rule (ESTV, verified 22/22):**
```
K      = floor100(capital)
fam    = married / rp / with children
ri     = floor100(K / 1.9) if fam else K                   # rate-determining income (Art. 38 Abs. 2 divisor 1.9)
if ri <= 210100: rate = tarif_Art38(ri) / ri
else:            rate = tarif_Art38(K) / K                 # ESTV: table row on the full K (see below)
simple = K × rate / 5                                      # one fifth of the Art. 38 tarif
```
- **Legal basis:** Art. 40 StG SH (SHR 641.100), version 2026 (the 2027 version has the same text according to the LU/SH/BL/UR agent):
  > "Art. 40 Kapitalleistungen aus Vorsorge
  > 1 Kapitalabfindungen aus einer mit dem Arbeitsverhältnis verbundenen Vorsorgeeinrichtung sowie Kapitalleistungen aus einer anerkannten Form der gebundenen Selbstvorsorge, gleichartige Kapitalabfindungen des Arbeitgebers bzw. der Arbeitgeberin sowie einmalige Zahlungen bei Tod oder für bleibende körperliche oder gesundheitliche Nachteile werden gesondert besteuert. Sie unterliegen stets einer vollen Jahressteuer.
  > 2 Die Steuer wird zu einem Fünftel des Tarifs nach Art. 38 berechnet.
  > 3 Die Sozialabzüge nach Art. 37 werden nicht gewährt."
  - Art. 38 Abs. 2: "Für Ehegatten, die in rechtlich und tatsächlich ungetrennter Ehe leben, sowie für … ledige Steuerpflichtige, die mit Kindern oder unterstützungsbedürftigen Personen im gleichen Haushalt zusammenleben …, ist für die Ermittlung des satzbestimmenden Einkommens das steuerbare Gesamteinkommen durch den Divisor 1.9 zu teilen."
  - Art. 38 Abs. 1 lit. n: "Für Einkommen über Fr. 210'100.00 beträgt der Steuersatz einheitlich 9.9 Prozent". Art. 38 Abs. 4: "Das steuerpflichtige Einkommen wird für die Steuerberechnung auf die nächsten hundert Franken abgerundet."
  - URL: https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100
- Tarif data: `tarifs/17.json` EINKOMMENSSTEUER (type BUND, splitting 1.9). Its last rows are `{210100: 20797, 9.9 %}` and `{210200: 20806.9, 9.9 %}`.
- **Top bracket (ESTV variant, verified):** the law gives a uniform 9.9 % (×1/5 = 1.98 %). ESTV instead evaluates the table on the full K: 20 806.9 + (K − 210 200) × 9.9 %, which is about 2.9 CHF of tax less than a flat 9.9 %. For families in the top bracket it uses the **single-person table on K** (not on K/1.9). With a flat 9.9 % only 9/22 match (city +1). With the rate of floor100(K/1.9) for families, 16/22 match (canton −1). The 22/22 model matches the LU/SH/BL/UR agent's finding for ordinary income ("ESTV uses the table on the full income").
- Comparison with the code: `{IncomeTaxFactor, 0.2}`. One fifth is right. To check in the code: floor100(K), the 1.9 divisor rate for families, and the top bracket handling above.

**Verification:** 22/22 exact (canton, city, church; Gächlingen, church rates roman 14 / protestant 13 / christ 13.5).

#### B. Deductions (cantonal)

| Deduction | Rule | Legal basis + quote + URL | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Übrige Berufskosten (30/31) | 3 % of net salary, min 2 000, max 4 000 (truncated) | Art. 28 Abs. 1 lit. c StG; § 18 Abs. 1 StV (federal ordinance applies); Wegleitung 2025: "… mit einem Pauschalabzug von 3% des Nettolohnes, mindestens CHF 2'000.– und höchstens CHF 4'000.– abgegolten." (KB SH https://www.estv2.admin.ch/stp/kb/sh-de.pdf) | `HauptErw_EK` | yes |
| Fahrkosten | max 6 000 | Art. 28 Abs. 1 lit. a StG: "die notwendigen Kosten bis zu einem Maximalbetrag von Fr. 6'000.00 für Fahrten zwischen Wohn- und Arbeitsstätte" | `Fahrkosten_EK` 6000 | not in fixtures |
| Nebenerwerb | 20 %, min 800, max 2 400 | Wegleitung 2025 (KB SH) | `NebenErw_EK` | not in fixtures |
| Versicherungsprämien (49) | married 7 500, others 3 750, +1 000 per child; **no** increase without pillar 2/3a | Art. 35 Abs. 1 lit. g StG: "1. Fr. 7'500.00 für Verheiratete … 2. Fr. 3'750.00 für die übrigen Steuerpflichtigen 3. Diese Abzüge erhöhen sich um Fr. 1'000.00 für jedes Kind oder jede unterstützungsbedürftige Person, für die die steuerpflichtige Person einen Abzug nach Art. 37 Abs. 1 lit. b oder c geltend machen kann" | `KKSpar*` 7500/3750 (Mit = Ohne), `KKSparProKind_EK` 1000 | yes |
| Zweitverdiener (34) | up to 800 from the lower of the two earned incomes | Art. 35 Abs. 1 lit. h StG: "… bis zu Fr. 800.00 vom geringeren der beiden Erwerbseinkommen …" | `ZweitVerdiener_EK` 800 | yes |
| Kinderabzug (53) | 8 400 per minor child or child in education | Art. 37 Abs. 1 lit. b StG: "Fr. 8'400.00 für jedes minderjährige oder in der beruflichen oder schulischen Ausbildung stehende Kind …" | `SozKind_EK` 8400 | yes |
| Kleinkinderabzug (454) | +3 000 per child that has **not completed its 5th year** (age < 5) at the end of the period | Art. 37 Abs. 1 lit. a StG: "Fr. 3'000.00 für jedes Kind, das am Ende der Steuerperiode das 5. Altersjahr noch nicht vollendet hat und für das ein Abzug gemäss lit. b geltend gemacht werden kann" | `SozKinderAlterUnter5_EK` 3000 | yes (ages 2, 3 → yes; age 5 → no) |
| **Entlastungsabzug (461, low income)** | not AHV/IV: married 7 050 up to a net income (Reineinkommen) of 25 200, single 3 525 up to 16 800; minus 150 per 800 above. **ESTV:** (a) the reduction steps are **ceil**((R − limit)/800) × 150; (b) single parents and concubines with children get the **married** amounts (7 050 / 25 200); (c) R = net salaries − Berufskosten − insurance − second-earner deduction (before the child deductions) | Art. 37 Abs. 1 lit. d Ziff. 2 StG: "für die übrigen Steuerpflichtigen, Fr. 7'050.00 für in ungetrennter Ehe lebende Steuerpflichtige mit einem Reineinkommen bis Fr. 25'200.00, Fr. 3'525.00 für Alleinstehende mit einem Reineinkommen bis Fr. 16'800.00. Für je Fr. 800.00 Reineinkommen mehr beträgt der Abzug Fr. 150.00 weniger". Art. 240 Abs. 2: "Art. 37 Abs. 1 lit. d in der Fassung vom 8. November 2021 kommt für die Steuerperioden 2022 bis 2029 zur Anwendung; ab der Steuerperiode 2030 gilt wieder die Fassung vom 16. März 2009." Ziff. 1 (AHV/IV): 14 100 / 7 050, minus 300 per 800 | **no item in the ESTV data file** (only as entry TXT_461) | yes, 6/6 non-zero cases (s 20 000 → 3 525; s 30 000 → 2 475; s[10] 70 000 → 1 200; c[5] → 2 850; s[3] → 4 500; m[6] → 6 000) and 0 for the others |
| Kinderdrittbetreuung | max 9 400 per child under 14 | Art. 35 Abs. 1 lit. n StG | `FremdBetr_EK` 9400 | not in fixtures |
| Weiterbildung, Pauschale | § 28a StV: "Ohne Nachweis der tatsächlichen Kosten können Steuerpflichtige, die in der gleichen Steuerperiode Einkünfte aus unselbständiger Erwerbstätigkeit erzielen, einen Pauschalabzug von Fr. 500.00 geltend machen." (KB SH, under Art. 35 Abs. 1 lit. p) | – | no item; ESTV does not apply it | – |
| Fortune: married / others / child | 100 000 / 50 000 / +30 000 per child | Art. 48 Abs. 1 StG: "a) Fr. 100'000.00 für verheiratete Personen … b) Fr. 50'000.00 für die übrigen Steuerpflichtigen c) Fr. 30'000.00 zusätzlich für jedes nicht selbständig besteuerte Kind, für das ein Kinderabzug gewährt wird". Art. 49 Abs. 1: rounded down to 1 000 | `SozVerheiratet_VM` 100000, `SozLedigMitOhneKinder_VM` 50000, `SozKind_VM` 30000 | yes 14/14 when the child deduction counts only **minor** children (adult children 19/22 are taxed on their own, so they are "selbständig besteuert") |

- **Open points:** (1) Single parents getting the married Entlastungsabzug: NOT FOUND in the law or the StV (Stand 1.11.2024, https://www.lexfind.ch/tolv/247338/de). The law text says "in ungetrennter Ehe lebende" / "Alleinstehende". It is ESTV behaviour and reproduces all cases. (2) The ceil step ("für je Fr. 800 mehr") is ESTV's reading; a floor gives 150 CHF more. (3) Top bracket of pension capital: see A.

---

### TG (20)

#### A. Pension capital

**Rule (ESTV, verified 22/22):** `simple = floor100(capital) × (2.0 % for married / rp / single parents and concubines with children, else 2.4 %)`. The simple tax × Steuerfuss gives canton, municipality and church.
- **Legal basis:** § 39 StG TG (RB 640.1), version in force 01.01.2025–31.12.2026:
  > "1 Kapitalleistungen aus Vorsorgeeinrichtungen gemäss § 24 sowie Zahlungen bei Tod oder für bleibende körperliche oder gesundheitliche Nachteile werden gesondert besteuert. Sie unterliegen stets einer vollen Jahressteuer für das Kalenderjahr, in dem sie zugeflossen sind.
  > 2 Die einfache Steuer beträgt 2 Prozent für Verheiratete in ungetrennter Ehe und 2,4 Prozent für die übrigen Steuerpflichtigen.
  > 3 Die Sozialabzüge gemäss § 36 werden nicht gewährt."
  - URL: https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1 (also KB TG https://www.estv2.admin.ch/stp/kb/tg-de.pdf)
- Steuerpraxis StP 39 Nr. 2 (2023-07):
  > "Die einfache Steuer auf Kapitalleistungen aus Vorsorge beträgt für Verheiratete in ungetrennter Ehe einheitlich 2%. Dies gilt ebenfalls für am Ende der Steuerperiode in ungetrennter Partnerschaft lebenden Personen. Unter bestimmten Voraussetzungen kommt dieser Steuersatz auch bei Alleinerziehenden zur Anwendung (vgl. StP 37 Nr. 1 …). Für alle übrigen Steuerpflichtigen beträgt die einfache Steuer einheitlich 2,4%."
  > "Für die Berechnung der insgesamt geschuldeten Staats- und Gemeindesteuern wird die einfache Steuer jeweils mit dem Steuerfuss der Wohnsitzgemeinde multipliziert."
  - URL: https://steuerpraxis.tg.ch/steuerpraxis/2023-07/stp-39-nr-2-berechnung-der-steuer-auf-kapitalleist
- Data: `tarifs/20.json` VORSORGESTEUER FLATTAX 2.4 % (single group) / 2.0 % (married group).
- Rounding: floor100(capital) is **ESTV behaviour**. It is NOT in § 39 or StP 39 Nr. 2 (the StP example uses the exact 765 000). Without it 18/22 match, and 1 234 567 / 123 456 differ by 1–3 CHF.
- The `IncomeRateChrist` of TG is 0, so ESTV gives no church tax for christ (christ-catholic).
- Comparison with the code: `{Flattax}` with the VORSORGESTEUER table is right; floor100(capital) is missing.

**Verification:** 22/22 exact.

#### B. Deductions (cantonal)

| Deduction | Rule | Legal basis + quote + URL | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Übrige Berufskosten (30/31) | 3 %, min 2 000, max 4 000 (truncated) | § 29 Abs. 1 Ziff. 3 StG; § 4a Abs. 1 BKV: "… beträgt der Pauschalabzug 3 Prozent des Nettolohnes, mindestens Fr. 2 000.– und höchstens Fr. 4 000.–." (KB TG) | `HauptErw_EK` | yes |
| Fahrkosten | max 6 000 | § 29 Abs. 1 Ziff. 1 StG: "… bis zu einem Maximalbetrag von Fr. 6 000.– …" | `Fahrkosten_EK` 6000 | not in fixtures |
| Nebenerwerb | 20 %, min 800, max 2 400 | § 4b BKV (KB TG) | `NebenErw_EK` | not in fixtures |
| Versicherungsprämien (49) | married 7 000, others 3 500, +1 000 per minor child or child in education; no increase without pillar 2/3a | § 34 Abs. 1 Ziff. 9 StG: "a. Fr. 7'000 für verheiratete Personen, die in ungetrennter Ehe leben; b. Fr. 3'500 für die übrigen Steuerpflichtigen; c. zusätzlich Fr. 1'000 für jedes minderjährige oder in Ausbildung stehende Kind, für dessen Unterhalt der Steuerpflichtige aufkommt" | `KKSpar*` 7000/3500, `KKSparProKind_EK` 1000 | yes |
| Zweitverdiener | **none** in § 34 StG TG | – | no item | yes (ESTV cantonal 0) |
| Kinderabzug (53) | 7 400 per child; 8 500 per child **in education after its 16th birthday**; 10 600 after its 20th birthday, up to its 26th birthday | § 36 Abs. 2 Ziff. 1 StG: "a. je Kind Fr. 7'400 b. der Abzug erhöht sich für jedes in Ausbildung stehende Kind nach Vollendung des 16. Altersjahres auf Fr. 8'500 c. und nach Vollendung des 20. Altersjahres bis höchstens zum vollendeten 26. Altersjahr auf Fr. 10'600" | `SozminderjKinder_EK` 7400, `SozKinderAlter18oder19_EK` 8500, `SozKinderAlterUeber19_EK` 10600 | yes with ESTV's age split (<18 → 7 400; 18–19 → 8 500; ≥20 → 10 600). **Difference from the law:** a child aged 16 or 17 in education should get 8 500 under § 36; ESTV gives the 17-year-old 7 400 (the scenario has no education flag) |
| Entlastungsabzug | 4 200 only for AHV-age, unable to work or widowed persons, reduced by 200 per 1 000 above 16 900 / 24 300 | § 36 Abs. 2 Ziff. 3 StG | no item | not applicable to employees |
| Kinderdrittbetreuung | max 10 100 per child under 14 | § 34 Abs. 1 Ziff. 13 StG | `FremdBetr_EK` pct 75 max 10100 (data; the 75 % is NOT FOUND in the law text) | not in fixtures |
| Fortune: married / others / child | 200 000 / 100 000 / +100 000 per child | § 53 Abs. 1 StG: "1. bei Steuerpflichtigen in ungetrennter Ehe Fr. 200'000 2. bei allen übrigen Steuerpflichtigen Fr. 100'000 3. für jedes nicht selbständig besteuerte Kind zusätzlich Fr. 100'000" | `SozVerheiratet_VM`, `SozLedigMitOhneKinder_VM`, `SozKind_VM` | yes 14/14 (minor children only) |
| Tax credit (not a deduction) | 100 CHF per minor child | § 188a Abs. 2 StG (KB TG) | – | not checked |

- Indexation: § 40 StG adjusts the tarif and the § 36 social deductions every year to the CPI. The law text (Stand 01.01.2025) and ESTV 2026 both show 7 400 / 8 500 / 10 600.
- **Open points:** the 75 % in `FremdBetr_EK` is NOT FOUND. The education condition for 16–17 year olds differs from ESTV's age split. floor100 of pension capital is ESTV behaviour.

---

### SG (16)

#### A. Pension capital

**Rule (ESTV, verified 22/22):** `simple = capital × (2.0 % married / rp / single parents and concubines with children, else 2.2 %)`, **without rounding the capital**. With floor100 only 18/22 match.
- **Legal basis:** Art. 52 StG SG (sGS 811.1), Stand 01.01.2026:
  > "1 Kapitalleistungen nach Art. 35 dieses Erlasses, gleichartige Kapitalabfindungen des Arbeitgebers sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile nach Art. 36 Bst. b dieses Erlasses werden gesondert besteuert. Sie unterliegen einer vollen Jahressteuer.
  > 2 Die einfache Steuer beträgt 2,0 Prozent für gemeinsam steuerpflichtige Ehegatten und 2,2 Prozent für die übrigen Steuerpflichtigen.
  > 3 Der Steuersatz für Ehegatten nach Abs. 2 dieser Bestimmung wird auch für verwitwete, getrennt lebende, geschiedene und ledige Steuerpflichtige angewendet, die mit Kindern oder unterstützungsbedürftigen Personen zusammen leben und deren Unterhalt zur Hauptsache bestreiten.
  > 4 Die allgemeinen Abzüge und die Sozialabzüge werden nicht gewährt."
  - URL: https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1
- StB 52 Nr. 1: "Seit dem 1. Januar 2016 gilt im Kanton St. Gallen für die Kapitalleistungsbesteuerung ein linearer Satz. Die einfache Steuer auf Kapitalleistungen mit Vorsorgecharakter beträgt 2 Prozent für gemeinsam steuerpflichtige Ehegatten bzw. 2,2 Prozent für die übrigen Steuerpflichtigen (Art. 52 Abs. 2 StG)." URL: https://www.sg.ch/content/dam/sgch/steuern-finanzen/steuern/steuerbuch/art-29-52-stg/052_1.pdf
- Data: `tarifs/16.json` VORSORGESTEUER FLATTAX 2.2 % / 2.0 %. Changes 2022–2026: none found (linear since 2016; the StB example uses 2024).
- Comparison with the code: `{Flattax}` is right as it is (no rounding).

**Verification:** 22/22 exact (church roman 24, protestant 16, christ 24).

#### B. Deductions (cantonal)

| Deduction | Rule | Legal basis + quote + URL | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Übrige Berufskosten (30/31) | **700 + 10 % of the net income, max 2 400** per earner | Art. 39 Abs. 1 Bst. c StG; Art. 21 Abs. 1 StV: "Für übrige notwendige Berufskosten werden Fr. 700.– zuzüglich 10 Prozent der Nettoeinkünfte, höchstens Fr. 2400.– abgezogen." (KB SG https://www.estv2.admin.ch/stp/kb/sg-de.pdf) | `HauptErw_EK` (STANDARDIZED 700 + PERCENT 10, MAXIMUM 2400) | yes. All fixtures are capped at 2 400 (net 18 640 → 700 + 1 864 = 2 564 → 2 400); incomes below a net of 17 000 would show the formula |
| Fahrkosten | max 8 000 (Art. 39 Abs. 1 Bst. a StG: "… bis zum Betrag von Fr. 8000") | KB SG | `Fahrkosten_EK` 8000 | not in fixtures |
| Nebenerwerb | federal flat rates | Art. 22 Abs. 1 StV: "Bei unselbständiger Nebenerwerbstätigkeit werden die notwendigen Berufskosten nach den für die direkte Bundessteuer massgebenden Pauschalansätzen abgezogen." | `NebenErw_EK` | not in fixtures |
| Versicherungsprämien (49) | married 6 800, others 3 400; **without pillar 2/3a +1 100 (married) / +500 (others)**; +1 100 per child with a child deduction | Art. 45 Abs. 1 Bst. g StG: "… bis zum Gesamtbetrag von Fr. 6800.– für gemeinsam steuerpflichtige Ehegatten und von Fr. 3400.– für die übrigen Steuerpflichtigen. Diese Abzüge erhöhen sich um Fr. 1100.– für gemeinsam steuerpflichtige Ehegatten und um Fr. 500.– für die übrigen Steuerpflichtigen, wenn keine Beiträge nach Bst. d und e dieser Bestimmung abgezogen werden. Sie erhöhen sich um Fr. 1100.– für jedes Kind, für das der Steuerpflichtige einen Kinderabzug geltend machen kann" | `KKSparzVerhMitBVGS3a_EK` 6800, `KKSparVerhOhneBVGS3a_EK` 7900, `KKSparLedigMitBVGS3a_EK` 3400, `KKSparLedigOhneBVGS3a_EK` 3900, `KKSparProKind_EK` 1100 | yes (single with gross 20 000, bvg 0 → 3 900) |
| Zweitverdiener (34) | 500 | Art. 45 Abs. 2 StG: "Bei gemeinsam steuerpflichtigen Ehegatten werden vom Erwerbseinkommen, das ein Ehegatte unabhängig vom Beruf, Geschäft oder Gewerbe des andern Ehegatten erzielt, Fr. 500.– abgezogen …" | `ZweitVerdiener_EK` 500 | yes |
| Kinderabzug, not school-age (454) | 7 600 per child that is **not yet school-age** | Art. 48 Abs. 1 Bst. a Ziff. 1 StG: "Fr. 7600.– für jedes unter der elterlichen Sorge oder Obhut des Steuerpflichtigen stehende Kind, das noch nicht schulpflichtig ist". StB 48 Nr. 1 Ziff. 2.1.2: "Die Schulpflicht … ergibt sich aus Art. 45 Abs. 1 des Volksschulgesetzes (sGS 213.1). Danach wird ein Kind am 1. August nach Vollendung des 4. Altersjahres, d.h. mit Eintritt in den Kindergarten schulpflichtig." (https://www.sg.ch/content/dam/sgch/steuern-finanzen/steuern/steuerbuch/art-29-52-stg/048_1.pdf, version 01.01.2021) | `SozKinderAlterUnter7_EK` 7600 | ESTV gives 7 600 to ages 2, 3, 5 and 6 (the item is "unter 7"). **Under StB 48 Nr. 1, ages 5 and 6 at the end of 2026 are school-age (Kindergarten) and should get 10 800.** The script follows ESTV (<7) to reproduce the fixtures |
| Kinderabzug, school / education (53) | 10 800 per child in school or vocational education (minor or adult) | Art. 48 Abs. 1 Bst. a Ziff. 2 StG: "Fr. 10 800.– für jedes … stehende oder volljährige Kind, das in der schulischen oder beruflichen Ausbildung steht" | `SozKinderAlterUeber6_EK` 10800 | yes (ages 8–22) |
| Ausbildungskosten | effective education costs above 3 200, max a further 13 800 | Art. 48 Abs. 1 Bst. a Ziff. 3 StG: "höchstens weitere Fr. 13 800.– für Ausbildungskosten … soweit sie der Steuerpflichtige selbst trägt und sie Fr. 3200.– übersteigen." | `SozKinderZusAusb_EK` 13800, `SozKinderZusAusbEigenbeitrag_EK` 3200 | not in fixtures (needs cost input) |
| Kinderdrittbetreuung | max 26 800 per child under 14 | Art. 45 Abs. 1 Bst. h StG | `FremdBetr_EK` 26800 | not in fixtures |
| Low income / single person deductions | none (Art. 48 Abs. 1 Bst. b and c repealed: "b) ... c) ...") | sGS 811.1 | – | – |
| Fortune | 75 000 **per taxpayer** (married 150 000); +20 000 per **minor** child with a child deduction | Art. 64 Abs. 1 StG: "a) für jeden Steuerpflichtigen Fr. 75 000.–; b) für jedes minderjährige, unter der elterlichen Sorge oder Obhut des Steuerpflichtigen stehende Kind, für das er einen Kinderabzug gemäss Art. 48 Abs. 1 lit. a dieses Gesetzes beanspruchen kann, zusätzlich Fr. 20 000.–." | `SozVerheiratet_VM` 150000, `SozLedigMitOhneKinder_VM` 75000, `SozKind_VM` 20000 | yes 14/14 |

- **Open points:** (1) School-age threshold: ESTV (<7) differs from StB 48 Nr. 1 (school-age from 1 August after the 4th birthday). By the Steuerbuch, a child aged ≥ 5 at the end of the year is school-age. A child aged 4 is school-age if its 4th birthday was before 1 August (born before 1.8.2022 for 2026). (2) StB 48 Nr. 1 is the version of 01.01.2021 (it still shows 7 200 / 10 200). The amounts come from the 2026 law, the age rule from that Steuerbuch.

---

### Cross-canton notes for the implementation
- Missing ESTV data items that ESTV still applies: SH `TXT_461` Entlastungsabzug (Art. 37 Abs. 1 lit. d Ziff. 2). Every other entry in the four cantons maps to an existing item id.
- Pension capital rounding of the capital: ZH and TG floor100 (ESTV); SH floor100 (Art. 38 Abs. 4); SG none.
- Fortune child deductions: SH, TG and SG count only **minor** children. Adult children in education get the income child deduction but no fortune deduction (SH/TG wording "nicht selbständig besteuertes Kind", SG "minderjährige").
- Berufskosten flat rate: ESTV truncates 3 % of the net salary to the franc (ZH/SH/TG). For SG all cases are capped.
