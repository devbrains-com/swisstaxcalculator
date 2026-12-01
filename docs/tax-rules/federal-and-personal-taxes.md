# Federal child reduction, personal tax, income rounding: research notes (tax years 2022-2027)

Raw scrapes are in `research/fedpers/`. Legend: **CONFIRMED** = the text was read in an official source. **PARTIAL** = an official source points this way but does not state it fully. **NOT FOUND** = no official source was located.

---

## Q1. Federal tax (DBG Art. 36)

### 1a. Reduction of the tax amount per child or supported person (Art. 36 Abs. 2bis DBG)

| Tax year | Official amount | Repo value | Status | Source |
|---|---|---|---|---|
| 2022 | **251** | 251 | CONFIRMED | ESTV Kreisschreiben Nr. 30 §13.4.1 ("Abzug vom Steuerbetrag in der Höhe von maximal 251 Franken pro Kind") https://www.estv.admin.ch/dam/de/sd-web/2YuHXYYJMbn9/dbst-ks-2010-1-030-d-de.pdf . 251 was in force from 2011 until the first VKP for 2023. TI tax office: "Dal 2012 ... CHF 251" https://www4.ti.ch/dfe/dc/sportello/calcolatori-dimposta/iors |
| 2023 | **255** | 255 | CONFIRMED | VKP of the EFD, 16 Sept 2022, AS 2022 575, Art. 2 Abs. 3, in force 1.1.2023: https://www.fedlex.admin.ch/eli/oc/2022/575/de |
| 2024 | **259** | 259 | CONFIRMED | VKP of the EFD, 1 Sept 2023, AS 2023 493, in force 1.1.2024: https://www.fedlex.admin.ch/eli/oc/2023/493/de |
| 2025 | **263** | 263 | CONFIRMED | VKP of the EFD, 22 Aug 2024, AS 2024 479, Art. 2 Abs. 3, in force 1.1.2025: https://www.fedlex.admin.ch/eli/oc/2024/479/de |
| 2026 | **263** | 263 | CONFIRMED | The VKP of 10 Sept 2025 (AS 2025 579, https://www.fedlex.admin.ch/eli/cc/2025/579/de) changed only Art. 36 Abs. 1 and 2, not 2bis. DBG as of 2.9.2026 still reads 263, footnote 114: "Fassung gemäss Art. 2 Abs. 3 der V des EFD vom 22. Aug. 2024", https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_36 . ESTV Rundschreiben 2-220 also lists 2026 = 263. |
| 2027 | **264** | **263 (WRONG)** | CONFIRMED | VKP of the EFD, 11 Sept 2026 (SR 642.119.2, as of 1.1.2027), Art. 2 Abs. 3: "ermässigt sich um 264 Franken", https://www.fedlex.admin.ch/eli/cc/2026/486/de . ESTV Rundschreiben Nr. 220 (22.9.2026), table row "Abzug vom Steuerbetrag pro Kind (Art. 36 Abs. 2bis DBG) 2026: 263 / 2027: 264": https://www.estv.admin.ch/dam/de/sd-web/sqbIsYvx0tZg/2-220-D-2026-de.pdf |

Other 2027 changes from the same ordinance and Rundschreiben 220, for cross-checking 2027 data:
- Married tariff tax-free up to 29,900 (was 29,700). Single tariff tax-free up to 15,300.
- Kinderdrittbetreuungsabzug 25,900 (was 25,800). Kinderabzug unchanged at 6,800.
- Lump-sum taxation minimum (Aufwand) 437,000.

### 1b. Is the tax floored at 0 after the reduction?
- **PARTIAL.** KS 30 §13.4.1 says the married-tariff tax "wird ... zusätzlich um **maximal** 251 Franken pro Kind reduziert". "maximal" means the reduction cannot exceed the tax, so the result is floored at 0 and there is no negative tax. No source states the floor explicitly in other words.
- Related: under partial (proportional) tax liability the reduction is pro-rated (KS 30 examples: `(2 × 251) × 146'000 / 250'000`). Art. 14 Abs. 4 DBG (lump-sum taxation) excludes the Abs. 2bis reduction.

### 1c. Minimum tax and rounding
- **CONFIRMED:** Art. 36 Abs. 3 DBG says "Steuerbeträge unter 25 Franken werden nicht erhoben." Abs. 3 sits in Art. 36 after Abs. 1 (single), Abs. 2 (married) and Abs. 2bis (parents). It therefore applies to **all three tariffs**, not only the single tariff. Under the parent tariff, it applies to the amount after the child reduction ("Steuerbeträge", i.e. the amount owed). Source: https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_36 . This explains the zero federal tax in the fixtures for small amounts.
- **NOT FOUND:** a DBG article that rounds the tax amount to 5 Rappen. The DBG tariff gives amounts in Rappen (for example 1 502.95).
- Rounding the taxable income to 100 (federal): see Q3.

---

## Q2. Personal tax (Personal-/Kopfsteuer)

Main sources are the ESTV Steuermäppchen "Personalsteuer – Kopfsteuer":
- 2022: https://www.estv2.admin.ch/stp/sm/2022/personalsteuer-de-fr.pdf
- 2023: https://www.estv2.admin.ch/stp/sm/2023/personalsteuer-de-fr.pdf
- 2024: https://www.estv2.admin.ch/stp/sm/2024/personalsteuer-de-fr.pdf
- 2025 (dated 26.11.2025): https://www.estv2.admin.ch/stp/sm/personalsteuer-de-fr.pdf
- 2026: `/stp/sm/2026/...` returns **404**. No 2026 or 2027 brochure exists yet.

The tables are identical for 2022-2025 apart from the VS and GE changes noted below. The Confederation levies no personal tax. Cantons with **no personal tax**: BE, SZ, OW, GL, ZG, FR, BS, BL, AR, AI, SG, GR, AG, TG, NE, JU.

| Canton | Amount (CHF) | Married couple | Church component | Exemptions | Legal basis | Status |
|---|---|---|---|---|---|---|
| ZH | 24 (municipal, mandatory) | **each spouse** pays 24 (§199 Abs. 2) | none | people unable to work with no income and no wealth (§65 StV) | StG ZH §§187, 199, 200 | CONFIRMED 2022-2025. Matches the repo (24 per person). |
| LU | 50 (cantonal; 70% to the canton, 30% to the municipality) | **one per couple** (§230 Abs. 3) | none | people known to be in need; under 18 | StG LU §§230-232 | CONFIRMED. Matches the repo (50 per household). |
| UR | 70 (municipal) + **30 church** for members of a recognised Landeskirche | **one per couple** (Art. 59 Abs. 1) | +30 | none listed besides the spouse | StG UR Art. 1, 59 | CONFIRMED. Matches the repo (70 + 30 per household). |
| NW | 50 (cantonal law, revenue goes to the political municipality) | **one per couple** (Art. 58 Ziff. 1) | none | under 18; permanent public assistance; members of religious orders | StG NW Art. 57-60 | CONFIRMED. Matches the repo. |
| SO | canton 30 per adult + optional municipal amount + optional Bürgergemeinde and Kirchgemeinde amounts | **each spouse** pays (§37 Abs. 1 VVStG) | Kirchgemeinden **may** levy (§2 Abs. 3 StG) | full amount even for partial-year liability | StG SO §§1, 2, 5, 73; VVStG §37 | CONFIRMED. Municipal amounts: see the list below. |
| SH | 30 canton + 30 municipality | **one per couple** (Art. 50 Abs. 2); both pay if assessed separately (§34 StV) | none | none (owed even with no income) | StG SH Art. 2, 50; StV §34 | CONFIRMED. Matches the repo (60 per household). |
| TI | **40 per year** (municipal, mandatory, flat in law) | **each spouse** pays the full amount (Art. 290 cpv. 3 LT) | none | none (age 18+) | LT TI Art. 274 lett. d, Art. 290 (amended by the law of 16.12.2015, in force 1.1.2016; still in force as of 1.1.2026) https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580 | CONFIRMED (40 per person). **The repo's probe (20 per person in most municipalities, 40 in 4) has no basis in the law.** The law has no municipal option to lower the amount. This looks like ESTV-calculator behaviour, perhaps 40 per household split over 2 persons, and is UNRESOLVED. Treat it as a known calculator deviation, not a rule. |
| VD | **max. 10** (municipal, optional, set in each municipality's arrêté d'imposition) | 50% exemption for each spouse or registered partner who is not self-employed, so a couple normally pays 2 × 5 = 10 | none | people in need; the municipal arrêté may add exemptions | LICom Art. 1 al. 1 let. f, Art. 21 | CONFIRMED. Fits the repo (0-10 per household). |
| VS | **2022-2024: 12 to 24** (municipal, pro rata temporis). **2025 brochure: up to 24** ("jusqu'à 24") | one spouse exempt (2022-24 wording: "les femmes mariées non séparées de corps"; 2025: "un des conjoints") | none | people supported by others; adult apprentices and students; people with no income and no wealth of their own | LF VS Art. 175 al. 1 let. a, Art. 177 | CONFIRMED. The minimum dropped from 12 to 0 between the 2024 and 2025 brochures. Example: Evolène 20 (municipal website https://www.commune-evolene.ch/fr/impots-99.html). |
| GE | 25 (cantonal) | **one per couple** or registered partnership (Art. 374 al. 2 LCP) | none in law | minors; low income without wealth (≤3,400, ≤5,000, and ≤4,500 from 2025 for Art. 41 al. 4); people on social assistance (2025: LASLP of 23.6.2023, before: LIASI); people over 60 and disabled people supported by their parents; categories of unemployed | LCP Art. 374, 375, 377; RDLCP Art. 26-27 | CONFIRMED 25. The "+10 for church" is NOT FOUND in GE law. GE church tax is a voluntary contribution collected by the canton, so +10 is probably not a personal tax. |
| NE | no personal tax | - | The Reformed church EREN describes a "taxe de base de solidarité de Frs 10.- [qui] s'ajoute pour tous" as part of the **voluntary contribution ecclésiastique**: https://www.eren.ch/nous-soutenir/contribution-ecclesiastique/ (church source, not cantonal law) | - | - | PARTIAL. The 10 in ESTV output for church members is most likely this CHF 10 base charge in the voluntary church contribution. It is not a personal tax. |

### Official per-municipality lists (to avoid probing the calculator)

| Canton | List | Status |
|---|---|---|
| **SO** | Amt für Gemeinden, "Steuerfüsse und Gebühren 2026 der Solothurner Gemeinden", §2.3.1 "Tabelle: Steuerbezug Personalsteuern (natürliche Personen)", columns 2025 and 2026 per municipality. 67 of 104 municipalities levy it, range 10-50 per person. Chapter 4.4 has the Kirchgemeinde tax table. https://so.ch/fileadmin/internet/vwd/vwd-agem/pdf/Gemeindefinanzen/Statistik/2026/Statistische_Mitteilung_Steuern_und_Gebuehren_2026_V3.0.pdf . Earlier years are on the index page https://so.ch/verwaltung/volkswirtschaftsdepartement/amt-fuer-gemeinden/gemeindefinanzen/statistik/steuerfuesse-und-gebuehren/ . Each edition gives the previous year too. | **CONFIRMED.** Use it for municipal amounts 2022-2026. Church parish personal tax: the city of Solothurn's Catholic Kirchgemeinden show "CHF 20.00 Personalsteuer zusätzlich" (https://www.stadt-solothurn.ch/_docn/7045150/Steuers%C3%A4tze_Kirchgemeinden.pdf). Check whether §4.4 lists church personal taxes. |
| **VD** | État de Vaud, "Tableaux des taux des impôts communaux (arrêtés d'imposition)": https://www.vd.ch/etat-droit-finances/communes/finances-communales/arretes-dimposition-et-tableaux-des-impots-communaux . Each municipality's arrêté has an "Impôt personnel fixe" line (example: https://levaud.ch/wp-content/uploads/2026/09/arrete_imposition_R636N7-D887FG_27042026160648.pdf). | Found, but the table content was not scraped. |
| **VS** | The SCC page https://www.vs.ch/web/scc/baremes-canton-communes has "Coefficients et indexations des Communes 2022 à 2027" (https://www.vs.ch/documents/508074/628286/Coefficients_Indexations_Communes_2022-2027.pdf). | Checked. It **does not contain** impôt personnel. NOT FOUND: no official cantonal list of VS personal tax amounts per municipality; only individual municipal websites. Probing the calculator is still needed. |
| **TI** | Not needed if the law is followed: a flat 40 per person, with no municipal variation. Municipal multipliers: https://www4.ti.ch/dfe/dc/sportello/moltiplicatori-comunali | See the TI row above. |
| ZH, LU, UR, NW, SH, GE | Flat amounts set in cantonal law. No list needed. | CONFIRMED |

---

## Q3. Rounding the taxable income before applying the tariff

| Level | Rule | Status | Source |
|---|---|---|---|
| Federal (DBG) | No explicit "Abrundung" article was found in the DBG (Art. 36, 214 checked). The Art. 36 tariff is defined only at whole 100-franc steps ("für je weitere 100 Franken Einkommen ... mehr"), so in practice income is rounded down to 100. This matches ESTV practice (e.g. a BL cantonal court: taxable income "auf die nächsten 100 Franken abgerundet ... direkte Bundessteuer 2011", https://entscheidsuche.ch/docs/BL_Gerichte/BL_KG_001_710-14-17_2014-08-28.pdf). | PARTIAL, implicit from the tariff structure | https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_36 |
| UR | "Das steuerbare Einkommen wird für die Steuerberechnung auf die nächsten 100 Franken abgerundet." | CONFIRMED | StG UR (RB 3.2211) https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211 |
| BS | "werden die Frankenbeträge des steuerbaren Einkommens auf die nächsten 100 Franken abgerundet" | CONFIRMED | StG BS (SG 640.100) https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100 ; ESTV Kantonsblatt BS https://www.estv2.admin.ch/stp/kb/bs-de.pdf |
| SH | "Das steuerpflichtige Einkommen wird für die Steuerberechnung auf die nächsten hundert Franken abgerundet." Wealth is rounded down to 1,000. | CONFIRMED | StG SH (local scrape lushblur/sh_stg.md, line 1335) |
| VD | "les fractions inférieures à 100 francs sont abandonnées" (applies to taxable income and to income for the rate) | CONFIRMED | LI VD Art. 46 (vdneju/li_vd.md) |
| VS | "Les fractions inférieures à 100 francs sont négligées. Un barème ... par échelons de 100 francs" | CONFIRMED | LF VS, ESTV Kantonsblatt VS (vsge/kb-vs.md) |
| TI | "Le frazioni di reddito inferiori a 100 franchi non sono computate." Wealth: fractions under 1,000. | CONFIRMED | LT TI (Art. 35 area, ti_lt.md line 963); ESTV Foglio cantonale TI https://www.estv2.admin.ch/stp/kb/ti-it.pdf |
| GE | No rounding clause found in the GE Kantonsblatt (LIPP uses a formula tariff). | NOT FOUND, consistent with the repo's FORMEL (no rounding) | vsge/kb-ge.md |
| Other cantons | Not checked (Firecrawl budget). | NOT FOUND | Each canton's ESTV Kantonsblatt states the rule in its "Tarif" section: `https://www.estv2.admin.ch/stp/kb/<kt>-de.pdf` (or `-fr`/`-it`). No ESTV Steuermäppchen covers income rounding across cantons; the Steuermäppchen index has no such brochure. |

The repo applies `dineroRound100Down` to every tariff except type FORMEL. This agrees with every confirmed canton above.

---

## Action items for the repo
1. **Federal 2027 child reduction must be 264, not 263** (fedlex cc/2026/486; ESTV Rundschreiben 220).
2. TI personal tax by law is 40 per person and each spouse pays. Keep the probed 20/40 only as an ESTV-calculator deviation.
3. VS: the range is 12-24 for 2022-2024 and 0-24 from 2025; one spouse is exempt (so per household). There is no cantonal list, so keep probing.
4. SO: replace probing with the Amt für Gemeinden table (municipal amount per person, plus canton 30 per person).
5. NE +10 and GE +10 for church members come from voluntary church contributions, not personal tax. Only NE (EREN base charge of CHF 10) has support in a church source.
