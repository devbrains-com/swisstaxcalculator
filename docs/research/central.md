# Central Switzerland: LU (12), NW (14), SZ (19), ZG (25), UR (22), OW (15), tax year 2026

Scratch material (all under `scratchpad/research/`):
- Scraped sources: `central/` (`nw_stg.md`, `zg_stg.md`, `ow_stg.md`, `sz_stg.md`, `kb_{lu,nw,sz,zg,ur,ow}.md` = ESTV Kantonsblätter (as of February 2026), `zg_sozialabz.md`, `zg_wl2025.md`, `sz_kap.md`, `nw_kap.md`, `ur_wl2025.md`). LU and UR law texts were already scraped: `lushblur/lu_stg.md` (SRL 620, version of 01.10.2026) and `lushblur/ur_stg.md` (RB 3.2211, version 01.01.2026 to 31.12.2026) plus `ur_stg_2027.md`.
- Verification scripts: `central_scripts/capital.py` (output `capital_out.txt`) and `central_scripts/deductions.py` (output `deductions_out.txt`). Run them with `python3 -I <script>`. They read `data/fixtures/{capital,detailed}/2026.json` and `data/parsed/2026/{tarifs,factors}`.
- Law versions used: NW NG 521.1 (in force since 01.01.2026), ZG BGS 632.1 (since 01.01.2026), OW GDB 641.4 (since 01.01.2026), SZ SRSZ 172.200 PDF (with the amendment of 21 May 2025, GS 27-64), LU SRL 620 (since 01.10.2026), UR RB 3.2211 (01.01.2026 to 31.12.2026).

## Summary

| Canton | Pension capital: ESTV cases matched (canton / city / church) | Deductions: cases with every cantonal entry matched / taxableIncomeCanton / taxableFortuneCanton |
|---|---|---|
| LU | 22/22 · 22/22 · 22/22 | 14/14 · 14/14 · 14/14 |
| NW | 22/22 · 22/22 · 22/22 | 14/14 · 14/14 · 14/14 |
| SZ | 22/22 · 22/22 · 22/22 | 14/14 · 14/14 · 14/14 |
| ZG | 22/22 · 22/22 · 22/22 | 9/14 · 10/14 · 14/14 (only residual: the rent deduction is off by 2 CHF, see ZG) |
| UR | 22/22 · 22/22 · 22/22 | 14/14 · 14/14 · 14/14 |
| OW | 22/22 · 22/22 · 22/22 | 14/14 · 14/14 · 14/14 |

How to read the pension-capital results: `simple` is the simple tax ("einfache Steuer / Steuer je Einheit"). ESTV amounts are `round(simple × Steuerfuss/100)`, rounded half-up to whole francs, one rounding per component. The church amount uses `Σ share_i × IncomeRate<Confession>_i` (married couples: 0.5 per partner). The municipality uses `IncomeRateCity`.

Where the current implementation (`lib/taxes/pensionCapital/provider.ts`, "as of 2022") is wrong for 2026:
- LU is no longer 1/3 of the tariff.
- NW is 1/4, not 0.4, the minimum is 0.5 % (not 0.8 %), and it uses splitting.
- SZ has a 1.5 % cap (not 2.5 %), a married divisor of 1.9, and separate canton and municipal tariffs.
- ZG needs the 30 %/40 % split with an indexed threshold.
- OW and UR are correct as implemented.

---

### LU (12)

#### A. Pension capital
- **Rule 2025–2027:** `x = floor100(capital)`, `simple = 0.5 % × min(x, 40 000) + 1.4 % × max(x − 40 000, 0)`. Canton, municipality and church are each `simple × Steuerfuss`, with church units Σ share × church rate. There is no splitting, no child effect, and the same rule applies to every relationship. Social deductions are not granted.
  - In the ESTV data this is exactly the `VORSORGESTEUER` table of `data/parsed/2026/tarifs/12.json` (`{0, 0.5 %}`, `{40000, taxes 200, 1.4 %}`), applied as a `Tarif` type to `floor100(capital)`.
- **Legal basis:** § 58 Abs. 1–3 StG LU (SRL 620) together with the transitional rule § 259f. URL: https://srl.lu.ch/app/de/texts_of_law/620 (version in force since 01.10.2026).
  - § 58 Abs. 1: "Kapitalleistungen gemäss den §§ 24 Absatz 2 und 29 Absatz 1 sowie Zahlungen bei Tod oder für bleibende körperliche oder gesundheitliche Nachteile werden zusammengerechnet und gesondert besteuert. Sie unterliegen stets einer vollen Jahressteuer."
  - § 58 Abs. 2: "Die Steuer je Einheit beträgt 0,5 Prozent für die ersten 40 000 Franken und 1 Prozent ab 40 000 Franken."
  - § 58 Abs. 3: "Die Sozialabzüge nach § 42 werden nicht gewährt."
  - § 259f Abs. 1: "In Abweichung von § 58 Absatz 2 beträgt die Steuer je Einheit in den drei Steuerjahren nach Inkrafttreten der Änderung vom 18. März 2024 0,5 Prozent auf den ersten 40 000 Franken und 1,4 Prozent ab 40 000 Franken."
  - The change table lists "§ 58 Abs. 2 | 18.03.2024 | 01.01.2025 | geändert | G 2024-074" and "§ 259f | 18.03.2024 | 01.01.2025 | eingefügt | G 2024-074". The ESTV Kantonsblatt LU (February 2026) quotes the same texts: https://www.estv2.admin.ch/stp/kb/lu-de.pdf
- **Year and changes:**
  - 2025, 2026 and 2027: 0.5 % / 1.4 % (§ 259f).
  - From 2028: 0.5 % / 1 % (§ 58 Abs. 2).
  - 2022–2024: the earlier wording of § 58 Abs. 2 was **NOT FOUND in an official source**. Only a non-official summary (balmer-etienne.ch) says "zu einem Drittel des ordentlichen Einkommenssteuersatzes". The repo definition (1/3, minimum 0.5 %) is therefore unverified for 2022–2024.
- **Rounding:** `floor100(capital)`. Example: 1 234 567 gives 16 923.0 and canton 24 538, which matches ESTV. Unrounded capital would give 24 540 and miss.
- **Verification:** 22/22 canton, 22/22 city, 22/22 church (Doppleschwand; roman 40 %, christ 31 % and protestant 30 % all match).

#### B. Deductions
Sources:
- Law: SRL 620, https://srl.lu.ch/app/de/texts_of_law/620 (version of 01.10.2026).
- 2026 amounts: ESTV Kantonsblatt LU, https://www.estv2.admin.ch/stp/kb/lu-de.pdf ("Gültig für Steuerperiode 2026").

| Deduction | Rule 2026 | Legal basis + quote | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Other professional costs | 3 % of net wage, min 2 000, max 4 000, per earner, floored | § 33 Abs. 2 StG + § 11 StV (applies the federal Berufskostenverordnung): "3 % des Nettolohns, mindestens Fr. 2000.- im Jahr, höchstens im Jahr Fr. 4000.-" (KB LU, Anhang 1 Berufskostenverordnung EFD) | `HauptErw_EK` (3 %, 2000, 4000) | TXT_30/31: yes |
| Insurance premiums / savings interest | Cap 5 200 married / 2 600 others. Without pillar 2/3a contributions: +1 500 married / +700 others. +700 per child | § 40 Abs. 1 Bst. g: "…bis zum Gesamtbetrag von 5200 Franken für verheiratete Personen…; 2600 Franken für die übrigen Steuerpflichtigen; die Abzüge … erhöhen sich um 1500 Franken beziehungsweise 700 Franken für steuerpflichtige Personen ohne Beiträge gemäss Absatz 1d und 1e sowie um 700 Franken für jedes im Sinn von § 42 Absatz 1a abzugsberechtigte Kind" | `KKSparzVerhMitBVGS3a_EK` 5200, `KKSparVerhOhneBVGS3a_EK` 6700, `KKSparLedigMitBVGS3a_EK` 2600, `KKSparLedigOhneBVGS3a_EK` 3300, `KKSparProKind_EK` 700 | TXT_49: yes. ESTV gives 3 300 to the single person at 20k gross (no BVG), i.e. the "ohne" amount. |
| Second earner | 5 000 from the lower income, at most the remaining income | § 40 Abs. 2: "…werden vom Erwerbseinkommen, das ein Ehegatte unabhängig vom Beruf … des andern Ehegatten erzielt, 5000 Franken abgezogen." § 13 Abs. 3 StV: "Liegt das kleinere der beiden Erwerbseinkommen … unter dem in § 40 Absatz 2 StG vorgesehenen Betrag, kann nur der verbleibende Betrag abgezogen werden." | `ZweitVerdiener_EK` 5000 | TXT_34: yes (5 000) |
| Child deduction | 8 100 per minor child or child in education. 13 200 instead if the child stays permanently at an external place of education | § 42 Abs. 1 Bst. a: "für jedes minderjährige oder in Ausbildung stehende Kind … 1. 8 100 Franken, 2. …, 3. 13 200 Franken, wenn das Kind … sich dafür ständig am auswärtigen Ausbildungsort aufhalten muss". (The KB still shows the obsolete phrase "wenn das Kind das sechste Altersjahr noch nicht vollendet hat"; the srl text of 2026 has no age condition.) | `SozKind_EK` 8100, `SozKinderAuswAusbildung_EK` 13200 | TXT_53: yes for all ages 2–22 |
| Own childcare | 2 000 per child under 14 living in the household. Replaced by third-party care costs up to 20 200 | § 42 Abs. 1 Bst. b: "für jedes im eigenen Haushalt lebende Kind, welches das 14. Altersjahr noch nicht vollendet hat, 2000 Franken für die eigene Betreuung; der Abzug erhöht sich auf höchstens 20 200 Franken für die ungedeckten Kosten der Drittbetreuung" | `EigenBetr_EK` 2000. `FremdBetr_EK` = 18 200, which differs from the 20 200 in the law. 18 200 is the figure of § 14b StV for separately taxed parents ("mehr als 18 200 Franken"). **Open point:** which cap applies to jointly taxed parents (law text: 20 200) | TXT_58: yes (ages 2, 3, 5, 6, 8, 10, 12 count; 15, 17, 19, 22 do not) |
| Degressive low-income deduction | 14 % × (threshold − Reineinkommen), floored. Threshold 50 400 for the § 57 Abs. 1 tariff (single without children), 80 700 for the § 57 Abs. 2 tariff (married, and single or concubinage with children). Reineinkommen = net wage − professional costs − insurance deduction − second-earner deduction | § 42 Abs. 1 Bst. e/f: "14 Prozent der Differenz zwischen 50 400 Franken und dem Reineinkommen bei Personen, die zum Einkommenssteuertarif nach § 57 Absatz 1 besteuert werden" / "…80 700 Franken … nach § 57 Absatz 2" | `SozBeschEK_EK` (14 %), `EntlAlleinstehendeSchwellwert_EK` 50400, `EntlVerheirateteSchwellwert_EK` 80700 | TXT_461: yes (floor; e.g. 31 757 × 14 % = 4 445.98 gives 4 445) |
| Fortune | 125 000 married, 62 500 others, 12 500 per child with a § 42 Abs. 1a deduction (adult children in education included) | § 52 Abs. 1: "a. für in ungetrennter Ehe lebende Steuerpflichtige 125 000 Franken, b. für die übrigen Steuerpflichtigen 62 500 Franken, c. für jedes im Sinn von § 42 Absatz 1a abzugsberechtigte Kind 12 500 Franken." | `SozVerheiratet_VM`, `SozLedigMitOhneKinder_VM`, `SozKind_VM` | TXT_102/103/101: yes |

Other 2026 amounts (in the KB, not used in the fixtures): support deduction 2 800 (§ 42 Abs. 1 Bst. d), education costs 13 000 (§ 40 Abs. 1 Bst. m), Fahrkosten max 6 500 (`Fahrkosten_EK`).
- Open points: none for the fixture cases. The fixtures do not cover children aged 13 or 14 (boundary of the 14-year limit). Rule: "das 14. Altersjahr noch nicht vollendet", i.e. age < 14 at the end of the year.

---

### NW (14)

#### A. Pension capital
- **Rule:** `x = floor100(capital)`. The divisor `div` is 1.85 for married persons and for single or concubinage persons living with children, otherwise 1. `ri = floor100(x / div)` (= x when div = 1). `rate = tariff_Art40(ri) / ri`. `simple = max(rate / 4, 0.5 %) × x`. Canton, municipality and church are each `simple × Steuerfuss`. The tariff is the `EINKOMMENSSTEUER` table of type ZUERICH with group ALLE in `tarifs/14.json` (splitting 1.85).
- **Legal basis:** Art. 42 StG NW (NG 521.1), https://gesetze.nw.ch/app/de/texts_of_law/521.1 (version in force since 01.01.2026).
  - Abs. 1: "Kapitalleistungen gemäss Art. 20 Abs. 2 und Art. 25 sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert besteuert. Sie unterliegen stets einer vollen Jahressteuer."
  - Abs. 2: "Fallen in der gleichen Steuerperiode mehrere Kapitalleistungen an, so bestimmt sich der Steuersatz nach dem Gesamtbetrag der Kapitalleistungen."
  - Abs. 3: "Die Steuer wird zu einem Viertel der Steuersätze nach Art. 40 berechnet; der Steuersatz beträgt jedoch mindestens 0.5 Prozent."
  - Abs. 4: "Die Sozialabzüge gemäss Art. 39 werden nicht gewährt."
  - Art. 40 Abs. 2: "Für die Ermittlung des Steuersatzes von gemeinsam steuerpflichtigen Ehegatten wird das steuerbare Einkommen durch den Divisor 1.85 geteilt. Der gleiche Steuersatz gilt auch für verwitwete, getrennt lebende, geschiedene und ledige Steuerpflichtige, die mit Kindern zusammenleben und deren Unterhalt zur Hauptsache bestreiten."
  - The cantonal tax office says the same (https://www.steuern-nw.ch/privatpersonen/besteuerung-von-kapitalleistungen-aus-bvg/): "…zu einem Viertel des für dieses Einkommen allein massgebenden Tarifs besteuert, mindestens aber zu 0,5 Prozent (Grundtarif)."
- **Year and changes:** the change table lists "Art. 42 Abs. 3 | 26.06.2019 | 01.01.2021 | geändert". The rule (1/4, minimum 0.5 %) is therefore unchanged for 2022–2026. The Art. 40 tariff brackets changed on 01.01.2023 and 01.01.2026 (data-driven). The repo definition (0.4, minimum 0.8 %) does not match this law for any year from 2022.
- **Verification:** 22/22 · 22/22 · 22/22 (Beckenried). The concubinage case with 1 child (123 456) needs the 1.85 divisor (1 726 vs 2 075 without it). Married 100k reaches the 0.5 % minimum: 500 × 2.61 = 1 305.

#### B. Deductions
Sources: NG 521.1 (URL above, 2026). Ordinance amounts from the ESTV Kantonsblatt NW (February 2026), https://www.estv2.admin.ch/stp/kb/nw-de.pdf

| Deduction | Rule 2026 | Legal basis + quote | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Other professional costs | 5 % of net wage, max 7 000, no minimum, floored | Art. 29 Abs. 2 StG; § 19 StV; Anhang § A1-8: "Die Pauschale für übrige Berufskosten beträgt 5 Prozent des Nettolohnes, höchstens jedoch Fr. 7'000.– je Jahr." | `HauptErw_EK` (5 %, max 7000) | TXT_30/31: yes (e.g. 27 771 gives 1 388; 18 640 gives 932) |
| Insurance premiums | Linked to the DBG: 3 700 married / 1 800 others. +50 % without pillar 2/3a contributions (5 550 / 2 700). +700 per child | Art. 35 Ziff. 7: "a) für verheiratete Personen … im jeweils geltenden Umfang von Art. 33 Abs. 1 lit. g Ziff. 1 … DBG; b) für die übrigen Steuerpflichtigen im jeweils geltenden Umfang von Art. 33 Abs. 1 lit. g Ziff. 2 DBG; c) für Steuerpflichtige ohne Beiträge gemäss den Ziff. 4 und 5 erhöhen sich diese Abzüge um die Hälfte. Diese Abzüge erhöhen sich für jedes Kind … im jeweils geltenden Umfang von Art. 33 Abs. 1bis lit. b DBG" | `KKSpar*` 3700/5550/1800/2700, `KKSparProKind_EK` 700 | TXT_49: yes |
| Second earner | 1 200, at most the income after costs | Art. 36: "…Fr. 1'200.– abgezogen; … Der Abzug darf das betreffende Einkommen nach Abzug der Gewinnungskosten nicht übersteigen." | `ZweitVerdiener_EK` 1200 | TXT_34: yes |
| Third-party childcare | ≤ 8 400 per child < 14 | Art. 35 Ziff. 8 | `FremdBetr_EK` 8400 | not in the fixtures |
| Child deduction | 6 400 per minor child or child in education | Art. 39 Abs. 1 Ziff. 1: "als Kinderabzug: Fr. 6'400.– für jedes minderjährige oder in der beruflichen oder schulischen Ausbildung stehende Kind…" | `SozKind_EK` 6400 | TXT_53: yes |
| Education supplement | +1 800 if in school education outside the canton. +5 800 for the first and +8 000 for each further child living at the place of education | Art. 39 Abs. 1 Ziff. 2 a–c (verbatim amounts as stated) | `SozKinderAuswAusbOhneWochenaufentausKt_EK` 1800, `…MitWochenaufenthAnzahl1_EK` 5800, `…AnzahlUeber1_EK` 8000 | not in the fixtures |
| Own childcare | 3 200 per child < 14 at the end of the year | Art. 39 Abs. 1 Ziff. 3: "Fr. 3'200.– für jedes am Ende der Steuerperiode weniger als 14 Jahre alte Kind…" | `EigenBetr_EK` 3200 | TXT_58: yes |
| Age deduction | 4 000 for single persons over 65, reduced by 5 % of Reineinkommen | Art. 39 Abs. 1 Ziff. 5 | `AbzAlleinstUeber65Jahre_EK` 4000 | not in the fixtures |
| Fortune | 70 000 married, 35 000 others, 15 000 per child under parental custody (**minors only**) | Art. 53 Abs. 1: "1. Fr. 70'000.– für Ehegatten…; 2. Fr. 35'000.– für alle übrigen Steuerpflichtigen; 3. Fr. 15'000.– für jedes nicht selbstständig besteuerte Kind, das unter der elterlichen Sorge oder Obhut der steuerpflichtigen Person steht." | `Soz*_VM` 70000/35000/15000 | yes. ESTV gives no child amount for the children aged 19 and 22. |

- There is no low-income deduction in NW. Open points: none.

---

### SZ (19)

#### A. Pension capital
- **Rule as ESTV applies it for 2026:**
  - `annuity = floor100(capital / 25)`. For married persons only, `ri = floor100(annuity / 1.9)`; otherwise `ri = annuity`. Single parents and concubinage parents get no divisor.
  - `x = floor100(capital)`.
  - Canton: `simple_canton = min(tariff_canton(ri) / ri × x, 1.5 % × capital)`, where tariff_canton is the § 36a table (no target in `tarifs/19.json`; it includes the extra 7 % bracket).
  - Municipality and church: `simple_municipal = min(tariff_municipal(ri) / ri × x, 1.5 % × capital)`, where tariff_municipal is the § 36 table (target `GEMEINDE`).
  - Canton = `round(simple_canton × IncomeRateCanton)`. City = `round(simple_municipal × IncomeRateCity)`. Church = `round(simple_municipal × churchUnits)`.
  - The rate is applied to the capital rounded down to 100, but the 1.5 % cap uses the **unrounded** capital: 1 234 567 gives 18 518.5, i.e. canton 20 370.
- **Legal basis:**
  - § 38 StG SZ (SRSZ 172.200), Abs. 1 in the version of 21 May 2025, https://www.sz.ch/public/upload/assets/29694/172_200.pdf : "Kapitalleistungen gemäss § 23 sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert zu dem Steuersatz besteuert, der sich ergäbe, wenn an Stelle der einmaligen eine jährliche Leistung von 1/25 der Kapitalleistung ausgerichtet würde. Die einfache Steuer beträgt maximal 1.5 Prozent." Abs. 2: "Die Sozialabzüge gemäss § 35 werden nicht gewährt."
  - § 250j Abs. 3 (KB SZ, https://www.estv2.admin.ch/stp/kb/sz-de.pdf): "§ 38 Abs. 1 findet Anwendung auf alle Kapitalleistungen, die nach dem 31. Dezember 2025 fällig werden." The KB adds: "Gültig ab Steuerperiode 2026."
  - § 36 Abs. 1 (tariff "für Bezirke, Gemeinden und Kirchgemeinden"), § 36 Abs. 2: "Für gemeinsam steuerpflichtige Ehepaare wird der Steuersatz ermittelt, indem das steuerbare Einkommen durch den Divisor 1.9 geteilt wird." Abs. 3: "Das steuerbare Einkommen wird für die Steuerberechnung auf die nächsten hundert Franken abgerundet."
  - § 36a: "§ 36 gilt auch für die Kantonssteuer. Hinzu kommt eine zusätzliche Tarifstufe von 7 Prozent für die weiteren 174 700 Franken. Für steuerbare Einkommen über 433 500 Franken beträgt die einfache Steuer für das ganze Einkommen 5 Prozent."
- **Changes / caveat:**
  - Up to 2025, § 38 Abs. 1 ended with "Die einfache Steuer beträgt maximal 2.5 Prozent." Quoted in the Verwaltungsgericht SZ decision II 2024 48 of 20.06.2025, https://entscheidsuche.ch/dok/SZ_Verwaltungsgericht/SZ_VG_002_II-2024-48_2025-06-20.pdf : "…von 1/25 der Kapitalleistung ausgerichtet würde. Die einfache Steuer beträgt maximal 2.5 Prozent."
  - The SZ tax administration currently assesses with the **old** rule. https://www.sz.ch/…/steuerkalkulator-fuer-kapitalleistungen.html : "Gegen die vom Kantonsrat am 21. Mai 2025 beschlossene Änderung der Besteuerung von Kapitalabfindungen (Steuergesetzteilrevision 2026) wurde beim Bundesgericht Beschwerde erhoben. Bis dessen Entscheid vorliegt, werden Kapitalleistungen, die ab 01.01.2026 fällig werden, zum bisherigen teuerungsbereinigten Steuertarif besteuert."
  - **ESTV applies the new 1.5 % cap**: e.g. 500 000 single gives 7 500 = 1.5 %, canton 8 250. To match ESTV, use 1.5 % from 2026. Before 2026 the cap was 2.5 %.
  - The repo's `RentIncomeFactor 0.04, max 0.025` misses the married divisor and the separate canton/municipal tariff.
- **Verification:** 22/22 · 22/22 · 22/22 (Einsiedeln). Both `floor100(floor100(K/25)/1.9)` and `floor100(K/25/1.9)` match.

#### B. Deductions
Source: SRSZ 172.200 (PDF URL above, version with the amendment of 21.05.2025, valid for 2026).

| Deduction | Rule 2026 | Legal basis + quote | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Professional costs (flat rate) | 20 % of net wage, max 6 900, per earner, floored | § 28 Abs. 2: "…mit einer Gewinnungskostenpauschale steuerlich in Abzug gebracht werden. Der Abzug beträgt 20 Prozent des durch Lohnausweis bestätigten Nettolohnes, maximal 6900 Franken." Abs. 6: per earner | `HauptErw_EK` (20 %, max 6900) | TXT_30/31: yes |
| Fahrkosten | max 8 000 | § 27 Abs. 1 a | `Fahrkosten_EK` 8000 | n/a |
| Insurance premiums | 8 400 married / 4 200 others. ×1.5 without BVG/3a. +500 per child with a § 35 Abs. 1 deduction | § 33 Abs. 1 g: "…bis zum Gesamtbetrage von 8400 Franken für in ungetrennter Ehe lebende Steuerpflichtige und von 4200 Franken für die übrigen… erhöhen sich diese Ansätze um die Hälfte. Zudem erhöhen sich diese Abzüge um 500 Franken für jedes Kind…" | `KKSpar*` 8400/12600/4200/6300, `KKSparProKind_EK` 500 | TXT_49: yes. At 20k gross ESTV gives 4 560 < the 6 300 cap; that is ESTV's assumed premium (see the ESTV premium note under ZG). |
| Second earner | 2 100 | § 33 Abs. 2: "…2100 Franken abgezogen" | `ZweitVerdiener_EK` 2100 | TXT_34: yes |
| Third-party childcare | ≤ 8 000 per child < 14 | § 33 Abs. 3 e | `FremdBetr_EK` 8000 | n/a |
| Personal deduction | 8 400 married, 4 200 others (also for single parents) | § 35 Abs. 1 a/b: "a) 8400 Franken bei den in ungetrennter Ehe lebenden Ehepaaren; b) 4200 Franken bei den übrigen Steuerpflichtigen" | `SozVerheiratet_EK` 8400, `SozLedig_EK` 4200 | TXT_57 / TXT_60: yes |
| Child, minor | 10 000 per minor child | § 35 Abs. 1 c | `SozminderjKinder_EK` 10000 | TXT_53: yes |
| Child, adult in education | 12 000 per adult child up to age 28 in education | § 35 Abs. 1 d: "12 000 Franken für jedes volljährige Kind bis zur Vollendung des 28. Altersjahres, das in Aus- oder Weiterbildung steht…" | `SozvolljKinder_EK` 12000 | TXT_457: yes (19 and 22) |
| Single parent | +7 800 while a child is a minor | § 35 Abs. 1 e: "7800 Franken zusätzlich für eine alleinerziehende Person, solange ein Kind noch nicht volljährig ist" | `SozAlleinerzieher_EK` 7800 | TXT_61: yes. ESTV grants it also to the concubinage parent (relationship c), together with TXT_60. |
| Relief deduction (low income) | 30 % × max(0, B), with B = (70 000 married / 35 000 others) + 25 000 × children(§ 35 Abs. 1 c+d) − Reineinkommen − 10 % × Reinvermögen. Floored | § 35 Abs. 1a: "Alle Steuerpflichtigen haben Anspruch auf einen Entlastungsabzug vom Reineinkommen. Er beträgt 30 Prozent der massgebenden Bemessungsgrundlage…: a) … Differenz zwischen 70 000 Franken und dem Reineinkommen; b) … 35 000 Franken …; c) für jedes Kind … erhöht sie sich um 25 000 Franken; d) für alle Steuerpflichtigen vermindert sie sich um 10 Prozent des Reinvermögens." | `EntlVerheirateteSchwellwert_EK` 70000, `EntlAlleinstehendeSchwellwert_EK` 35000, `EntlKindSchwellwert_EK` 25000. The 30 % and the 10 % of fortune are not in the data. | TXT_497: yes. Married with 4 children: 30 % × (170 000 − 90 302 − 30 000) = 14 909. Married with 1 child: 11 936. |
| AHV/IV pensioners | 20 % × (60 000 − Reineinkommen), max 4 000 | § 35 Abs. 1 f | `SozAHVIVRentner_EK` 4000 | n/a |
| Fortune | 250 000 married, 125 000 others, 30 000 per child with a § 35 Abs. 1 deduction (adult children in education included) | § 47 Abs. 1: "a) …250 000 Franken; b) …125 000 Franken; c) für jedes Kind, für das ein Kinderabzug gemäss § 35 Abs. 1 gemacht werden kann: 30 000 Franken." | `Soz*_VM` | yes |

- Open points: none for the fixtures. Reineinkommen for the relief deduction = net wage − professional costs − insurance deduction − second-earner deduction, which is what reproduces ESTV.

---

### ZG (25)

#### A. Pension capital
- **Rule:**
  - `x = floor100(capital)`, `a = min(x, threshold)`, with threshold 2026 = **230 600** (indexed).
  - `simple = max(0.3 × T(a) + 0.4 × (T(x) − T(a)), 1 % × x)`, where T is the ordinary tariff: § 35 Abs. 1 for single persons; § 35 Abs. 2 (the `VERHEIRATET` table in `tarifs/25.json`) for married persons and single parents. ESTV also applies it to a concubinage parent with 1 child (1 246, against 1 858 with the single tariff).
  - Each bracket of the tariff is weighted with 30 % or 40 % (marginal split, not a rate split). Canton, municipality and church are each `simple × Steuerfuss`.
- **Legal basis:** § 37 StG ZG (BGS 632.1), https://bgs.zg.ch/app/de/texts_of_law/632.1 (version since 01.01.2026).
  - Abs. 1: "Kapitalleistungen gemäss § 21 sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden gesondert besteuert. Sie unterliegen stets einer vollen Jahressteuer."
  - Abs. 2: "Die Steuer beträgt für die ersten 216 000 Franken 30 Prozent und für den 216 000 Franken übersteigenden Betrag 40 Prozent des massgebenden Tarifs. Die einfache Kantonssteuer beträgt jedoch mindestens 1 Prozent. Die Sozialabzüge gemäss § 33 werden nicht gewährt."
  - Indexation, § 45 Abs. 1: "Die kantonale Steuerverwaltung passt die Tarifstufen bei der Einkommenssteuer … jährlich an den Landesindex der Konsumentenpreise an…"
  - Official indexed threshold, Steuerverwaltung Zug, "Sozialabzüge Kantonssteuern gültig Steuerperiode 2026", https://cdn.zg.ch/dam/jcr:736ef31a-f3e3-48f3-ad5d-9870761a47c1/Sozialabz%C3%BCge%20ab%202001-2026.pdf : "Kapitalleistungen aus Vorsorge gültig Steuerperioden 2026 … § 37 Abs. 2 | Grenzbetrag | 30% der Steuertarife gemäss § 35 bis | 230'600 | 40% der Steuertarife gemäss § 35 über | 230'600".
  - The same document gives the earlier thresholds: 2022 218 200 · 2023 223 200 · 2024 227 400 · 2025 230 400 · 2026 230 600.
  - Note: the ESTV Kantonsblatt ZG (February 2026) still prints "216 000 (230 400)* … Gültig ab Steuerperiode 2025". ESTV's calculator uses 230 600, and only 230 600 reproduces all 22 cases.
- **Married couples:** § 35 Abs. 2: "Für Eheleute, die in rechtlich und tatsächlich ungetrennter Ehe leben, sowie bei … ledigen steuerpflichtigen Personen, die allein mit eigenen Kindern … zusammenleben…, beträgt die Einkommenssteuer: …" (double tariff).
- **Changes:** § 37 Abs. 2 unchanged since 01.01.2010 (GS 30, 307). Only the threshold is indexed yearly (values above).
- **Verification:** 22/22 · 22/22 · 22/22 (Baar). A grid search over thresholds 229 000–232 000 and both split methods: only "marginal + 230 600" gives 22/22.

#### B. Deductions
Sources:
- BGS 632.1 (URL above): base amounts, indexed under § 45.
- 2026 indexed amounts: Steuerverwaltung Zug PDF (URL above).
- Wegleitung 2025: https://cdn.zg.ch/dam/jcr:17c572af-908f-43a5-96b0-0fd25983f924/Wegleitung_2025_StKtZug_A4_20251119.pdf

| Deduction | Rule 2026 | Legal basis + quote | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Other professional costs | 3 % of net wage, min 2 000, max 4 000 | § 25 Abs. 1 c / Abs. 2 StG. Wegleitung 2025: "Der Abzug beträgt 3 % des Nettolohnes, mindestens Fr. 2 000.– und höchstens Fr. 4 000.– pro Jahr." | `HauptErw_EK` | TXT_30/31: yes |
| Insurance premiums | 9 200 married / 4 600 others. ×1.5 without BVG/3a (13 800 / 6 900). +1 600 per child | § 30 Bst. g: "…bis zum Gesamtbetrag von: 9200 Franken für verheiratete Personen…; 4600 Franken für die übrigen steuerpflichtigen Personen. Für steuerpflichtige Personen ohne Beiträge … erhöhen sich diese Ansätze um die Hälfte. Diese Abzüge erhöhen sich um 1600 Franken für jedes Kind…" | `KKSpar*`, `KKSparProKind_EK` 1600 | TXT_49: yes as min(premiums, cap). **ESTV assumed premiums (data, not law):** 4 560 per adult and 1 200 per child under 19. Examples: single 4 560; married 9 120; married with 2 children 11 520. Adult children push the total to the cap: married with children 19/22 gives 12 400 = 9 200 + 2 × 1 600. |
| Second earner | 4 600 (law: "bis zu 4000 Franken", indexed) | § 30 Bst. h: "bis zu 4000 Franken pro Jahr vom niedrigeren der beiden Erwerbseinkommen…". ZG PDF 2026: "Zweitverdienerabzug | 4'600" | `ZweitVerdiener_EK` 4600 | TXT_34: yes |
| Third-party childcare | ≤ 25 400 (indexed from 25 000) per child < 14 | § 30 Bst. l. ZG PDF 2026: "Fremdbetreuungskostenabzug | 25'400" | `FremdBetr_EK` 25400 | n/a |
| Personal deduction | 24 000 married and single parents ("mit Kindern … zusammenleben"), 12 000 others | § 33 Abs. 1 Ziff. 1 a/b (base 22 400 / 11 200). ZG PDF 2026: "Persönlicher Abzug für Verheiratete | 24'000; … Alleinstehende | 12'000" | `SozVerheiratet_EK` 24000, `SozAlleinerzieher_EK` 24000, `SozLedig_EK` 12000 | TXT_57 / TXT_61 / TXT_60: yes. Concubinage parents also get TXT_61; the law text "die mit Kindern … zusammenleben" has no "allein". |
| Child deduction | 12 600 per child. +12 200 from the tax period in which the child turns 15, i.e. 24 800 for age ≥ 15 at the end of the year | § 33 Abs. 1 Ziff. 2: "(Dieser Abzug erhöht sich ab der Steuerperiode, in der das Kind das 15. Altersjahr vollendet, um 12 000 Franken) a) für minderjährige … oder für volljährige und in der beruflichen Ausbildung stehende Kinder…: Fr. 12 000.–". ZG PDF 2026: "Kinderabzug | 12'600; Kinderabzug zusätzlich ab 16. Altersjahr | 12'200" | `SozKinderAlterUnter15_EK` 12600, `SozKinderAlterUeber14_EK` 24800 | TXT_53: yes (age 15 gets 24 800) |
| Own childcare | 12 200 (indexed from 12 000) per child < 15 at the end of the year. Not cumulative with third-party care | § 33 Abs. 2: "Für jedes am Ende der Steuerperiode weniger als 15 Jahre alte Kind … können 12 000 Franken für die eigene Betreuung abgezogen werden." § 33 Abs. 2bis. ZG PDF: "Eigenbetreuungskostenabzug | 12'200" | `EigenBetr_EK` 12200 | TXT_58: yes |
| Rent deduction | 30 % of net rent (excluding service charges), max 10 800 (indexed from 10 000), for one's own home in ZG | § 33 Abs. 1 Ziff. 5 a: "30 Prozent der Wohnungsmiete (exkl. Nebenkosten), höchstens jedoch 10 000 Franken im Jahr." ZG PDF: "Mietzinsabzug, 30 % der Nettomiete, max. | 10'800" | `MaxAbzMiete_EK` 10800 | TXT_59: the cap matches. The rent amount is an **ESTV assumption**: 25 % of net wages reproduces 9/14 cases; the other 5 (single parents, two-earner couples) are 2 CHF lower than ESTV. **Residual, unresolved.** |
| AHV/IV pensioners | 6 000 per person (Reinvermögen ≤ 400 000, Reineinkommen ≤ 120 000 / 60 000) | § 33 Abs. 1 Ziff. 3 | `SozAHVIVRentner_EK` 6000, `…Schwellwert_EK` 120000/60000 | n/a |
| Fortune | 408 000 married, 204 000 others, 102 000 per **minor** child (law 400 000 / 200 000 / 100 000, indexed) | § 44 Abs. 1. ZG PDF: "Vermögensabzug für Verheiratete | 408'000; … Alleinstehende | 204'000; Vermögenskinderabzug | 102'000" | `Soz*_VM` | yes |

- Open points: the TXT_59 residual of 2 CHF in 5 cases. It comes from ESTV's unknown rent model (input data, not a rule). Without it, every ZG entry and taxable fortune matches.

---

### UR (22)

#### A. Pension capital
- **Rule:**
  - Canton: `simple = 1.9 % × capital` (unrounded capital), × the canton Steuerfuss.
  - Municipality: the same 1.9 % × `IncomeRateCity`.
  - Church: `simple_church = 0.5 % × capital` × church rate (Σ share × rate).
  - No splitting, no child effect, the same rule for everyone.
- **Legal basis:** Art. 45 StG UR (RB 3.2211), https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211 (version 01.01.2026 to 31.12.2026).
  - Abs. 1: "Kapitalleistungen nach den Artikeln 19 und 27 sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile nach Artikel 28 Buchstabe b werden gesondert besteuert. Sie unterliegen stets einer vollen Jahressteuer."
  - Abs. 2: "Die einfache Steuer für ein Steuerjahr beträgt: a) für den Kanton 1.9 Prozent der steuerbaren Kapitalleistung; b) für die Einwohnergemeinden 1.9 Prozent der steuerbaren Kapitalleistung; c) für die Landeskirchen oder deren Kirchgemeinden 0.5 Prozent der steuerbaren Kapitalleistung."
  - Abs. 3: "Die Sozialabzüge nach Artikel 41 werden nicht gewährt."
  - The KB UR (February 2026) quotes the same text.
- **Changes:** the change table has no entry for Art. 45, so the rule is unchanged 2022–2026. The 2027 version (decided 10.11.2026) has the identical Art. 45. The repo definition (Flattax, taxFactorChurch 0.005) is correct.
- **Rounding:** unrounded capital. 1 234 567 × 1.9 % = 23 456.77 gives 23 457, which matches ESTV; floor100 would give 23 456.
- **Verification:** 22/22 · 22/22 · 22/22 (Altdorf). Roman 82 %: 0.5 % × 250 000 × 82 % = 1 025. Christ = 0 (no rate).

#### B. Deductions
Sources: RB 3.2211 (URL above, 2026). RRB über die Bemessung der Berufskosten of 1 October 2024 (valid from 2025), quoted in the KB UR, https://www.estv2.admin.ch/stp/kb/ur-de.pdf

| Deduction | Rule 2026 | Legal basis + quote | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Other professional costs | 3 % of net wage, min 2 000, max 4 000. 10 % for part-time work with net wage < 20 000 | Art. 31 Abs. 1 c / Abs. 2 StG. Ziff. 3 RRB: "Der Abzug beträgt 3 Prozent des Nettolohns aus unselbstständiger Erwerbstätigkeit, mindestens 2'000 Franken und höchstens 4'000 Franken im Jahr. Bei Teilzeitarbeit mit einem Nettolohn unter 20'000 Franken beträgt der Abzug 10 Prozent." | `HauptErw_EK` | TXT_30/31: yes. At net 18 640 ESTV applies the 2 000 minimum, not 10 %. |
| Fahrkosten | max 13 000 | Art. 31 Abs. 1 a | `Fahrkosten_EK` 13000 | n/a |
| Insurance premiums | 3 700 married / 1 800 others. ×1.5 without BVG/3a. +700 per child | Art. 38 Abs. 1 g: "1. 3'700 Franken für Ehepaare…; 2. 1'800 Franken für die übrigen…; 3. Für steuerpflichtige Personen ohne Beiträge … erhöhen sich diese Ansätze um die Hälfte. Diese Abzüge erhöhen sich um 700 Franken für jedes Kind…" | `KKSpar*` 3700/5550/1800/2700, `KKSparProKind_EK` 700 | TXT_49: yes |
| Second earner | min(3 700, lower income − 15 300). Income = earnings − professional costs − Art. 38 Abs. 1 d–f contributions | Art. 38 Abs. 2: "Ehegatten … können vom 15'300 Franken übersteigenden Teil des niedrigeren Erwerbseinkommens höchstens 3'700 Franken abziehen…" | `ZweitVerdiener_EK` 3700 (the 15 300 threshold is not in the data) | TXT_34: yes (3 700) |
| Third-party childcare | ≤ 25 800 per child < 14 | Art. 38 Abs. 1 h | `FremdBetr_EK` 25800 | n/a |
| Child deduction | 8 500 per minor child or child in education | Art. 41 Abs. 1 a: "8'500 Franken für jedes minderjährige oder in der beruflichen oder schulischen Ausbildung stehende Kind…" | `SozKind_EK` 8500 | TXT_53: yes |
| Education supplements | +4 600 (external meals) / +13 500 (external meals and lodging) after compulsory school | Art. 41 Abs. 1 b/c | `SozKinderAuswAusbOhneWochenaufent_EK` 4600, `…MitWochenaufenth_EK` 13500 | n/a |
| Personal deduction | 26 900 married. 21 200 for single persons living **alone** with children. 15 300 others | Art. 41 Abs. 1 e–g: "e) 26'900 Franken für Ehepaare…; f) 21'200 Franken für verwitwete, getrennt lebende, geschiedene und ledige Personen, die alleine mit minderjährigen oder in … Ausbildung stehenden Kindern … zusammenleben…; g) 15'300 Franken für die übrigen steuerpflichtigen Personen…" | `SozVerheiratet_EK`, `SozAlleinerzieher_EK`, `SozLedig_EK` | TXT_57 / TXT_61 / TXT_60: yes. The concubinage parent gets 15 300 (TXT_60), consistent with "alleine". |
| Support | 3 200 | Art. 41 Abs. 1 d | (not in the data list) | n/a |
| Data item without a legal basis found | `SozvolljKinder_EK` 3200 "Kinderabzug, volljährige Kinder" | **NOT FOUND** in Art. 41. The amount equals the Art. 41 Abs. 1 d support deduction. ESTV does not apply it (children 19/22 get only 8 500 each). | `SozvolljKinder_EK` | ESTV entry: none |
| Fortune | 211 700 married, 105 800 others, 31 800 per child not taxed separately (ESTV: **minors only**) | Art. 56 Abs. 1: "a) 211'700 Franken für Ehepaare…; b) 105'800 Franken für alle übrigen…; c) 31'800 Franken für jedes nicht selbstständig besteuerte Kind" | `Soz*_VM` | yes. Married with children 19/22: no child amount, which gives 88 300. |

- There is no low-income deduction in UR. Open points: the `SozvolljKinder_EK` item (see table).

---

### OW (15)

#### A. Pension capital
- **Rule:** `simple = 2/5 × 1.8 % × floor100(capital) = 0.72 % × floor100(capital)`. Canton, municipality and church are each `simple × Steuerfuss`. No splitting, no child effect (the OW income tax is a flat 1.8 % for everyone).
- **Legal basis:** GDB 641.4, https://gdb.ow.ch/app/de/texts_of_law/641.4 (version since 01.01.2026).
  - Art. 40 Abs. 1: "Kapitalleistungen nach Art. 24 dieses Gesetzes, gleichartige Kapitalabfindungen des Arbeitgebers sowie Zahlungen bei Tod und für bleibende körperliche oder gesundheitliche Nachteile werden für sich allein besteuert. Fallen in der gleichen Steuerperiode mehrere Kapitalleistungen an, so bestimmt sich der Steuersatz nach dem Gesamtbetrag der Kapitalleistungen."
  - Art. 40 Abs. 2: "Die Steuerberechnung erfolgt zu zwei Fünfteln des Tarifs, der für ein Einkommen in der Höhe der steuerbaren Kapitalabfindung anzuwenden wäre."
  - Art. 40 Abs. 3: "Die Sozialabzüge nach Art. 37 dieses Gesetzes werden nicht gewährt."
  - Art. 38: "1 Die einfache Steuer vom steuerbaren Einkommen für ein Steuerjahr beträgt 1,8 Prozent. 2 Diese Ansätze gelten jeweils für den ganzen steuerbaren Einkommensbetrag. Restbeträge unter Fr. 100.– werden nicht berücksichtigt."
- **Changes:** Art. 40 Abs. 2 last changed before 2001 (Abs. 1 in 2001, Abs. 1a inserted 2019). Art. 38 Abs. 1 last changed 01.01.2008. Unchanged 2022–2026; the repo definition (0.4 × tariff) is correct.
- **Verification:** 22/22 · 22/22 · 22/22 (Alpnach). Example: 1 234 567 gives 1 234 500 × 0.72 % × 3.25 = 28 887, which matches.

#### B. Deductions
Sources:
- GDB 641.4 (URL above, 2026).
- ABBerufskosten (Ausführungsbestimmungen über die Berufskosten), Anhang Ziff. 3, quoted in the KB OW, https://www.estv2.admin.ch/stp/kb/ow-de.pdf

| Deduction | Rule 2026 | Legal basis + quote | ESTV item id | Reproduces ESTV |
|---|---|---|---|---|
| Other professional costs | 3 % of net wage, min 2 000, max 4 000 | Art. 28 Abs. 1 g / Abs. 3 StG. Anhang Ziff. 3 ABBerufskosten: "3. Übrige Berufskosten 3% des Nettolohns mindestens im Jahr Fr. 2 000.– höchstens im Jahr 4 000.–" | `HauptErw_EK` | TXT_30/31: yes |
| Insurance premiums | 3 300 married / 1 700 others. ×1.5 without BVG/3a. +700 per child | Art. 35 Abs. 1 g: "…bis zum Gesamtbetrag von Fr. 3 300.– für Ehepaare … und Fr. 1 700.– für die übrigen Steuerpflichtigen. Die Abzüge erhöhen sich: 1. um die Hälfte für Steuerpflichtige ohne Beiträge…; 2. um Fr. 700.- für jedes Kind…" | `KKSpar*` 3300/4950/1700/2550, `KKSparProKind_EK` 700 | TXT_49: yes |
| Second earner | 3 400 from the lower income | Art. 35 Abs. 2: "…Fr. 3 400.– abgezogen…" | `ZweitVerdiener_EK` 3400 | TXT_34: yes |
| Third-party childcare | ≤ 10 000 per child < 14 | Art. 35 Abs. 1 l | `FremdBetr_EK` 10000 | n/a |
| Married / single parent deduction | 20 % of Reineinkommen, min 4 300, max 10 000, floored. For married persons, and for single persons living **alone** with children | Art. 37 Abs. 1 a: "für Ehepaare…, sowie für … ledige Steuerpflichtige, die allein mit Kindern … im gleichen Haushalt zusammenleben…, 20 Prozent des Reineinkommens, mindestens Fr. 4 300.–, höchstens Fr. 10 000.–" | `SozVerheiratet_EK`, `SozAlleinerzieher_EK` (PERCENT 20, min 4300, max 10000) | TXT_57 / TXT_61: yes (7 002 at 35 013; 8 204 at 41 023). The concubinage parent gets none. |
| Child deduction | 6 200 per minor child or child in education | Art. 37 Abs. 1 b | `SozKind_EK` 6200 | TXT_53: yes |
| External education | +5 100 | Art. 37 Abs. 1 c | `SozKinderAuswAusbildung_EK` 5100 | n/a |
| Support | 2 400 | Art. 37 Abs. 1 d | `SozvolljUnterstpflKinderImHaus_EK` 2400 | n/a |
| Social deduction | 10 000 for everyone | Art. 37 Abs. 1 e: "1. Fr. 10 000.– für Ehepaare…; 2. Fr. 10 000.– für die übrigen Steuerpflichtigen" | `SozZusAbzug_EK` 10000 | TXT_67: yes |
| Special low-income deduction | 10 % × (threshold − Reineinkommen), floored. Threshold 100 000 with children (also for concubinage parents), 75 000 for married persons without children, 50 000 for others | Art. 37 Abs. 1 f: "1. für Steuerpflichtige, die mit Kindern … zusammenleben und über ein Reineinkommen von unter Fr. 100 000.– verfügen, 10 % der Differenz…; 2. für Ehepaare … ohne Kinder … unter Fr. 75 000.–…; 3. für die übrigen Steuerpflichtigen … unter Fr. 50 000.–…" | **no data item** (the thresholds and 10 % are not in `deductions/15.json`) | TXT_461: yes (2 592, 4 133, 5 015, 5 897, 172, 3 591, 6 498) |
| Fortune | 50 000 married, 25 000 others, 10 000 per child with an Art. 37 Abs. 1 b deduction (adult children in education included) | Art. 54 Abs. 1: "a. … Fr. 50 000.–; b. … Fr. 10 000.– für jedes Kind; c. für alle andern Steuerpflichtigen Fr. 25 000.–." | `Soz*_VM` | yes |

- Reineinkommen for Art. 37 = net wage − professional costs − insurance deduction − second-earner deduction (Art. 28–35). Open points: none.

---

## Cross-canton notes for the implementation
- **Data items that `lib/taxes/deduction/index.ts` does not handle yet** (needed for these cantons):
  - `KKSpar*OhneBVGS3a_EK`: the "without pillar 2/3a" caps in every canton. ESTV uses them when a person has bvg = 0 (gross 20k).
  - SZ `SozminderjKinder_EK` / `SozvolljKinder_EK` and the `Entl*Schwellwert_EK` relief deduction.
  - ZG `SozKinderAlterUnter15_EK` / `SozKinderAlterUeber14_EK` (the threshold is age ≥ 15 at the end of the year) and `MaxAbzMiete_EK`.
  - LU `SozBeschEK_EK` + `Entl*Schwellwert_EK`.
  - OW `SozZusAbzug_EK`, the percent-format `SozVerheiratet_EK` / `SozAlleinerzieher_EK`, and the OW special deduction (no item).
  - UR: the second-earner threshold of 15 300 (no item).
- **Child counted for the fortune deduction:** minors only in NW, ZG and UR. Every child with an income child deduction in LU, SZ and OW.
- **Rounding:** the percentage deductions (LU degressive, OW 20 % and 10 %, SZ relief, NW 5 %, 3 % professional costs) are all **floored** to whole francs in ESTV.
- **Concubinage parent (relationship c):**
  - Treated as a single parent: SZ TXT_61, ZG TXT_61, LU 80 700 threshold, OW 100 000 threshold, NW pension-capital splitting, ZG married tariff for pension capital.
  - Not treated as a single parent where the law says "allein": UR TXT_61, OW TXT_61.
- The detailed fixture was re-read at the end (02.12.2026, 364 cases, still 14 per canton, no new child ages yet). Re-run `central_scripts/deductions.py` when it is extended; it checks every cantonal entry plus taxableIncomeCanton and taxableFortuneCanton.
