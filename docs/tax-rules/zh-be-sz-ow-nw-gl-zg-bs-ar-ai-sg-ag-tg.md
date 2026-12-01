# Cantonal rules beyond tariff + Steuerfuss: ZH, BE, SZ, OW, NW, GL, ZG, BS, AR, AI, SG, AG, TG

Scope: rules that change the cantonal, municipal or church tax AMOUNT computed from taxable income
and taxable fortune (deductions already applied) for tax years 2022-2027.

Sources:
- ESTV Kantonsblätter (Stand Februar 2026), `https://www.estv2.admin.ch/stp/kb/<kt>-de.pdf`
  (local: `research2/german/kb_<kt>.md`, extracts `ex_<kt>.txt`)
- Official law texts (local copies from the cantonal law collections in
  `research2/rounding/law/<kt>.txt`; BS: `research2/german/bs_stg.md` from
  https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100, Stand 1.1.2026)
- Steuerpraxis TG StP 37 Nr. 1 (`research2/rounding/tg_stp37.md`)
- Fixtures: `data/fixtures/2026.json` (ESTV API_calculateSimpleTaxes)

Status labels: **implemented** | **GAP** (law not applied) | **not modelable** (needs inputs we do
not have) | ESTV applies? (from the fixtures)

---

## Summary of gaps (actionable)

| # | Canton | Rule | Size | ESTV applies? |
|---|---|---|---|---|
| 1 | TG | § 188a Abs. 2 StG: tax credit CHF 100 per minor child, set off against the cantonal + municipal + church tax bill (no payout, no carry-forward) | 100 CHF/child | Reported as `TaxCredit = -100 × children` but **not** subtracted from `taxesTotal` |
| 2 | BS | § 51 StG: fortune tax reduced by 75/50/25 % for low taxable income (≤ 14'000, or ≤ 20'000 married/with children) | up to 75 % of the fortune tax | not testable (no fixture case), probably not |
| 3 | SG | Art. 50 Abs. 2 StG: above 264'500 (2026) the simple tax is 8.5 % of the whole income | ESTV +4.1 CHF simple tax (single), +8.2 (married) → ~9-20 CHF total | no (ESTV continues the table) |
| 4 | NW | Art. 40 Abs. 1 Ziff. 18 StG: 2.75 % for income from 166'000 (2026) = whole income | ESTV −4 CHF simple tax (single), −7.3 (married, 1.2M) → ~10-35 CHF total | no |
| 5 | AR | Art. 39 Abs. 1 Ziff. 12 StG: above 260'800 / 417'200 (single / married tarif, since 2024) 2.6 % of the whole income | ±0.6 CHF simple tax → ~±5 CHF | no |
| 6 | SZ | § 36 / § 36a StG: above 258'800 (municipal tarif) 3.65 % / above 433'500 (cantonal tarif) 5 % of the whole income (2026 values) | ≤ 0.6 CHF simple tax → ≤ 1 CHF | no (difference negligible) |
| 7 | ZG | § 35 Abs. 2 StG: Mehrpersonentarif only for single persons living "allein mit eigenen Kindern" → cohabiting parents ('c' with children) get the Grundtarif | large (tarif change) | no (ESTV gives the family tarif to 'c' with children). Medium confidence, see ZG |
| 8 | AG | § 29 StGV: simple cantonal income tax rounded down to the franc | < 1 CHF | undeterminable |
| 9 | TG | StP 37 Nr. 1: married/single parents: rate = simple tax(I/2) / (I/2) in percent rounded to 4 decimals, applied to I (rate method) | < 1 CHF | undeterminable |

Not modelable (need wealth yield, net income, income composition or real estate values): BE Art. 66,
BS § 52, AG § 56, NW Art. 40 Abs. 4 / Art. 55-56, OW Art. 56, AI Art. 45 Abs. 4, SZ § 9 Abs. 4 and
ZG § 169 Abs. 2 (church tax ratio depends on the children's confession).

Side finding (data, not law): the staged 2027 tarif files are older tables, e.g.
ZH 2027 = ZH 2024, SZ 2027 = SZ 2022, NW 2027 = NW 2023, BE/GL/SG 2027 = 2025, although the 2026 law
(Kantonsblatt "gültig ab Steuerperiode 2026") already has higher indexed brackets. Indexed brackets
cannot go down, so the 2027 tarifs for these cantons are wrong (ESTV placeholder data). NW 2027 factors
also show the 2025 cantonal rate (266) instead of 2026 (261).

---

## ZH

| Rule | Reference | Status |
|---|---|---|
| Grundtarif / Verheiratetentarif for married and for single persons "die mit Kindern ... zusammenleben" (also cohabiting parents; § 35 Abs. 2bis: the parent who mainly pays for the child) | StG ZH § 35 Abs. 1-2bis (Kantonsblatt ZH p. "Steuertarif") "Für Ehegatten ... sowie für ... ledige Steuerpflichtige, die mit Kindern im Sinn von § 34 Abs. 1 lit. a zusammenleben, beträgt die Einkommenssteuer (Verheiratetentarif)" | implemented (ESTV tarif groups); ESTV: yes |
| Fortune tarif, separate married tarif | § 47 Abs. 1-2 | implemented (tarif) |
| Rounding: income /100, fortune /1000 | § 35/§ 47 tarif steps; repo [ROUND] | implemented |
| Municipal and church tax in % of the einfache Staatssteuer | § 188 "Steuerfuss in Prozenten der einfachen Staatssteuer"; §§ 201-203 | implemented |
| Mixed marriages: church tax half each; only one spouse member: half | § 202 Abs. 1-2 "wird die Kirchensteuer je zur Hälfte erhoben ... zur Hälfte erhoben" | implemented (rate / persons); ESTV: yes |
| Personal tax 24 CHF, each spouse | §§ 199-200 | implemented |
| No cap, no rebate, no minimum tax for natural persons | — | — |

No gaps.

## BE

| Rule | Reference | Status |
|---|---|---|
| Separate tarifs: Verheiratete und Einelternfamilien / Alleinstehende | StG BE Art. 42 Abs. 1-2 | implemented (tarif) |
| Rounding: "Restbeträge unter 100 Franken werden nicht berücksichtigt"; fortune 1000 | Art. 42 (law line 4292), Art. 65 ("Restbeträge unter 1000 Franken") | implemented |
| Fortune tax Freigrenze: "Die Vermögenssteuer wird nicht erhoben, wenn das satzbestimmende Vermögen kleiner ist als 100'000 Franken" | Art. 65 Abs. 3 | implemented in the ESTV table (row 0 % below 100'000, then 32.50 at 100'000); ESTV: yes |
| Höchstbelastung: fortune taxes (canton, municipality, church) reduced to 25 % of the wealth yield, but not below 2.4 ‰ of the taxable fortune | Art. 66 Abs. 1 "ermässigt sich die Vermögenssteuer auf diesen Betrag, höchstens jedoch auf 2,4 Promille des steuerbaren Vermögens" | **not modelable** (needs Vermögensertrag). Formula if a yield Y were given: F' = max(min(F, 0.25·Y), 0.0024·fortune) when F > 0.25·Y |
| Church tax = Einheitssatz × Steueranlage (simple tax) | KStG Art. 11-12 | implemented |
| No personal tax | ESTV Personalsteuer brochure | implemented |

No modelable gaps.

## SZ

| Rule | Reference | Status |
|---|---|---|
| Two tarifs: § 36 (Bezirke, Gemeinden, Kirchgemeinden) and § 36a (Kanton = § 36 plus an extra 7 % step) | StG SZ § 36, § 36a (Kantonsblatt SZ, "gültig ab 2026") | implemented (separate municipal tarif; church uses the municipal base) |
| Uniform rate above threshold: "Für steuerbare Einkommen über 258 800 Franken beträgt die einfache Steuer für das ganze Einkommen 3.65 Prozent"; Kanton: "Für steuerbare Einkommen über 433 500 Franken ... 5 Prozent" | § 36 Abs. 1, § 36a (2026; 2022-2025: 230'400 / 385'900) | **GAP (negligible)**: the ESTV table continues with the flat rate as marginal rate. Cumulated tax at the threshold differs by −0.2 (municipal 2026) / 0 (canton 2026) / −0.5 (canton 2022-25) CHF simple tax. Formula: simple = rate × rateIncome × (income / rateIncome) for rateIncome > threshold |
| Married: rate of income / 1.9 (rate method), only "gemeinsam steuerpflichtige Ehepaare" (no splitting for single parents) | § 36 Abs. 2 "Für gemeinsam steuerpflichtige Ehepaare wird der Steuersatz ermittelt, indem das steuerbare Einkommen durch den Divisor 1.9 geteilt wird" | implemented ('rate', group VERHEIRATET only); ESTV: yes (s+2 children = s+0 in fixtures) |
| Fortune 0.6 ‰, rounded down to 1000 | § 48 Abs. 1-2 | implemented |
| Church tax of families: "sind die Kirchensteuern anteilmässig nach der Anzahl zugehöriger Mitglieder zu entrichten" (children count) | § 9 Abs. 4 | **not modelable** (children's confession unknown). ESTV: ignores children (same church tax with 0 and 2 children) |
| No personal tax | — | implemented |

## OW

| Rule | Reference | Status |
|---|---|---|
| Flat income tax 1.8 %, "Restbeträge unter Fr. 100.– werden nicht berücksichtigt" | StG OW Art. 38 Abs. 1-2 | implemented |
| Flat fortune tax 0.2 ‰, "Restbeträge unter Fr. 1 000.–" | Art. 55 | implemented |
| No splitting (married and single same rate) | Art. 38 | implemented; ESTV: yes |
| Cantonal Steuerfuss 3.15 units + 0.1 (Art. 326: "Für die Steuerjahre 2020 bis 2024 wird der Steuerfuss der Kantonssteuer um 0,1 Einheiten erhöht") + earmarked Staatssteuer Hochwassersicherheit Sarneraatal (GDB 740.2 Art. 8) = 3.35 (2022-2024), 3.25 (2025-) | Art. 2 Abs. 3, Art. 326 | implemented via ESTV factors (335 / 325) |
| Possible rebates: canton max. 0.3 units (Art. 2 Abs. 5), municipalities (Abs. 4a) | Art. 2 Abs. 4a, 5 | via factors (if ESTV includes them); no separate rule needed |
| Minimum tax on real estate 2 ‰ of the net tax value, if higher than the ordinary taxes | Art. 56 | **not modelable** (real estate value) |

## NW

| Rule | Reference | Status |
|---|---|---|
| Tarif; married and single parents: rate of income / 1.85 | StG NW Art. 40 Abs. 2 "durch den Divisor 1.85 geteilt. Der gleiche Steuersatz gilt auch für ... ledige Steuerpflichtige, die mit Kindern zusammenleben" | implemented ('rate') |
| Top bracket: "18. 2.75 Prozent für Einkommen ab Fr. 166'000.–" (law Stand 1.1.2026; Kantonsblatt misprints 166'300) — lower than the previous marginal rate 3.30 %, i.e. 2.75 % of the whole (rate determining) income; in 2022 the table is continuous at exactly 2.75 % (threshold 155'800) | Art. 40 Abs. 1 Ziff. 18 | **GAP (small)**: ESTV table = 4'561 + 2.75 % × (x − 166'000) = 2.75 % · x − 4. Law: simple = 2.75 % × income for rateIncome ≥ 166'000. Fixtures 2026 (s, 1.2M): ESTV simple 32'996 vs law 33'000; (m, 1.2M) 32'992.7 vs 33'000. ESTV: no |
| 20 % reduction for other income from movable property | Art. 40 Abs. 4 | **not modelable** (income composition) |
| Fortune 0.25 ‰ (0.2 ‰ for qualifying participations) | Art. 54 | implemented (flat); participation rate not modelable |
| Minimum tax on real estate 0.3 ‰ | Art. 55-56 | **not modelable** |
| Rebates on the Steuerfüsse possible ("Rabatte mit der Wirkung für das folgende Jahr") | Art. 3a | via ESTV factors (canton 2026: 261 vs 266) |
| Personal tax 50 CHF, one per couple | Art. 57-60 | implemented |

## GL

| Rule | Reference | Status |
|---|---|---|
| Tarif (BUND type, 100-franc steps); married and single parents: satzbestimmendes Einkommen = income / 1.7 | StG GL Art. 34 Abs. 1-2 "ist für die Ermittlung des satzbestimmenden Einkommens das steuerbare Gesamteinkommen durch den Divisor 1,7 zu teilen" | implemented ('rate') |
| Fortune 3 ‰, "Restbeträge des steuerbaren Vermögens unter 1000 Franken fallen ... ausser Betracht" | Art. 46 | implemented |
| Church tax: Gemeindezuschläge on the simple tax; mixed marriages half / half | Art. 207; church law "Gehört nur ein Ehegatte ... wird die Kirchensteuer zur Hälfte erhoben" (law line 13258-13268) | implemented |
| No personal tax, no cap | — | — |

No gaps.

## ZG

| Rule | Reference | Status |
|---|---|---|
| Grundtarif / Mehrpersonentarif (doubled brackets) | StG ZG § 35 Abs. 1-2 | implemented (tarif) |
| Mehrpersonentarif for unmarried persons only "die **allein** mit eigenen Kindern oder unterstützungsbedürftigen Personen im gleichen Haushalt zusammenleben und deren Unterhalt zur Hauptsache bestreiten" | § 35 Abs. 2 | **GAP (medium confidence)**: the word "allein" excludes persons living with a partner (Konkubinat). Formula: relationship 'c' with children → Grundtarif (LEDIG_KONKUBINAT/LEDIG_ALLEINE table), no Mehrpersonentarif. ESTV: no (fixtures ZG 'c'+2 children = 'm'+2). Verify with the Zuger Steuerbuch before changing |
| Fortune tarif 0.425-1.7 ‰ (indexed) | § 44 Abs. 2 | implemented |
| Church tax of mixed marriages "im Verhältnis der Zugehörigkeit der Familienmitglieder" | § 169 Abs. 2 | **not modelable** (children's confession); ESTV ignores the children |
| Bürgergemeinde tax on Ortsbürger | § 170 | not modelable (citizenship); ESTV: no |
| No personal tax, no cap | — | — |

## BS

| Rule | Reference | Status |
|---|---|---|
| Tarif A (single) / Tarif B (married and "Alleinstehende, die mit Kindern ... zusammenleben"); income rounded down to 100 | StG BS § 36 Abs. 1-3 | implemented |
| Fortune Tarif A / B, rounded down to 1000 | § 50 Abs. 1-3 | implemented |
| Riehen / Bettingen: canton levies 50 %, municipality its Steuerfuss; Basel city: no communal tax | § 2, § 228 | implemented via factors |
| Church tax only on income, "als Prozentsatz der kantonalen Steuer auf dem Einkommen" | SEK / SRK § 37 | implemented (fortune church rate 0; 8 % of the simple tax matches fixtures) |
| **Low income fortune tax reduction**: "Für steuerpflichtige Personen mit einem steuerbaren Einkommen von nicht mehr als 14 000 Franken oder, wenn sie in rechtlich und tatsächlich ungetrennter Ehe leben oder ihnen für Kinder und Angehörige ein Abzug nach § 35 Abs. 1 lit. a oder b zusteht, von nicht mehr als 20 000 Franken ermässigt sich die Vermögenssteuer um 75% bei einem Vermögen bis zu CHF 100'000, 50% bei einem Vermögen bis zu CHF 200'000, 25% bei einem Vermögen bis zu CHF 400'000." Unchanged since 2001 (no entry in the change table) | § 51 Abs. 1, https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100 | **GAP (modelable)**. Formula: limit = (m/rp or children > 0) ? 20'000 : 14'000; if taxableIncome ≤ limit: f = taxableFortune ≤ 100'000 ? 0.75 : ≤ 200'000 ? 0.5 : ≤ 400'000 ? 0.25 : 0; fortune taxes (canton + municipality) × (1 − f). "Vermögen" read as taxable fortune (rounded); stepped, not marginal. ESTV: no fixture case to check |
| Wealth with low yield: fortune tax + income tax on the yield max. 50 % of the yield, but not below 5 ‰ | § 52 | **not modelable** (yield) |
| No personal tax | — | — |

## AR

| Rule | Reference | Status |
|---|---|---|
| Verheiratetentarif (married and single parents) / Alleinstehendentarif | StG AR Art. 39 Abs. 1 lit. a-b | implemented (tarif) |
| Top: "über 400 000 (417 200): 2,60 Prozent des steuerbaren Einkommens"; single "über 250 000 (260 800)" (indexed values since 2024) | Art. 39 Abs. 1 Ziff. 12 (law lines 3219, 3437) | **GAP (negligible)**: ESTV table at 2026 thresholds is off by −0.6 (single) / +0.5 (married) CHF simple tax; fixtures 1.2M: 31'199.4 / 31'200.6 vs law 31'200. Formula: simple = 2.6 % × income above the threshold |
| Rounding 100 / 1000 | Art. 39 (law line 3450), Art. 52 Abs. 3 | implemented |
| Fortune 0.50 ‰ up to 250'000, 0.55 ‰ above | Art. 52 | implemented (table) |
| Church: "Gehört nur ein Ehegatte der römisch-katholischen Kirchgemeinde an, wird die Steuer zur Hälfte erhoben" | ORK Art. 4 Abs. 3 | implemented |
| No personal tax | — | — |

## AI

| Rule | Reference | Status |
|---|---|---|
| Tarif; "Für steuerbare Einkommen über Fr. 200 000.– beträgt die einfache Steuer für das ganze Einkommen acht Prozent" | StG AI Art. 38 Abs. 1-2 | implemented: ESTV table is exactly continuous (8.000 % at 200'000), no difference |
| Vollsplitting: "wird der Steuersatz des halben steuerbaren Einkommens angewendet" (married and single parents) | Art. 38 Abs. 3 | implemented ('tax' method; differs from the rate wording only when income/2 is not a multiple of 100) |
| Income "auf die nächsten hundert Franken abgerundet"; fortune 1.5 ‰ "auf die nächsten Tausend Franken abgerundet" | Art. 38 (law line 3434), Art. 45 Abs. 3 | implemented |
| Income tax on participation income credited against the fortune tax on those participations | Art. 45 Abs. 4 | **not modelable** |
| Church tax mixed marriages: half / half | church provision (law line 203) | implemented |

## SG

| Rule | Reference | Status |
|---|---|---|
| Tarif; "Für steuerbare Einkommen über Fr. 264 500.– beträgt die einfache Steuer für das ganze Einkommen 8,5 Prozent" (2026) | StG SG Art. 50 Abs. 2 (law line 3751) | **GAP (small)**: ESTV table gives 8.5 % · x + 4.1 (2026). Fixtures 1.2M: ESTV simple 102'003.8 (s) / 102'008.6 (m) vs law 102'000. Formula: if rateIncome > threshold: simple = 8.5 % × income (married: rate of half income → also 8.5 % × income). Threshold = sum of the brackets of the year's table (2026: 264'500; 2022: 250'000, continuous) |
| Married and single parents: "Steuersatz des halben steuerbaren Einkommens" | Art. 50 Abs. 3-4 | implemented ('tax' method; see AI remark) |
| Fortune 1.7 ‰; "Restbeträge des steuerbaren Vermögens unter Fr. 1000.–" | Art. 65, law line 4293 | implemented |
| Church in % of the simple tax | Art. 3, 5, 6 | implemented |
| No personal tax, no cap | — | — |

## AG

| Rule | Reference | Status |
|---|---|---|
| Tarif; married and single parents: "ist der Steuersatz des halben steuerbaren Einkommens anzuwenden"; amounts in the Anhang (Tarife A und B); "Restbeträge des Einkommens unter Fr. 100.– fallen ausser Betracht" | StG AG § 43 Abs. 1-3 | implemented |
| "Bei der Einkommenssteuer sind die Beträge der einfachen Kantonssteuer auf den nächsten Franken abzurunden" | StGV AG § 29 Abs. 1 (Kantonsblatt AG) | **GAP (< 1 CHF)**: simple = floor(simple). Fixtures cannot distinguish (rounding of the final amounts hides it) |
| Fortune tarif, "Restbeträge des Vermögens unter Fr. 1'000.–" | § 55 | implemented |
| **Höchstbelastung**: "Die periodisch geschuldeten Einkommens- und Vermögenssteuern von Kanton, Gemeinde und Kirche werden auf 70 % des Reineinkommens herabgesetzt, jedoch höchstens auf die Hälfte der geschuldeten Vermögenssteuern" (+ Reineinkommen increased by extraordinary deductions such as pension buy-ins) | § 56 Abs. 1 | **not modelable** from taxable income (needs Reineinkommen, which is ≥ taxable income; using taxable income would overstate the relief). Formula when net income N is known: T = income + fortune taxes (canton, municipality, church); reduction = min(max(T − 0.7·N, 0), 0.5 × fortune taxes). ESTV: no case triggers it |
| Church in % of the simple tax | — | implemented |

## TG

| Rule | Reference | Status |
|---|---|---|
| Tarif; married and single parents: "wird der Steuersatz ermittelt, indem das steuerbare Einkommen durch den Divisor 2,0 geteilt wird" | StG TG § 37 Abs. 2 | implemented ('tax' method) |
| Official calculation: rate = simple tax(I/2) × 100 / (I/2), rounded to 4 decimals (example 120'000: 4.7917 % → 5'750.05) | StP 37 Nr. 1 Ziff. 4.2 (https://steuerpraxis.tg.ch/steuerpraxis/2026-09/stp-37-nr-1-berechnung-einkommenssteuer) | **GAP (< 1 CHF)**: use 'rate' with 4 rate decimals (like VS `indexedRateDecimals`) |
| Fortune 1.1 ‰ | § 54 | implemented |
| **Child tax credit**: "Steuerpflichtige Personen mit Wohnsitz im Kanton erhalten für jedes minderjährige Kind, für das sie einen Abzug nach § 36 Abs. 2 Ziff. 1 geltend machen können, mit der Schlussrechnung eine Steuergutschrift von Fr. 100." Abs. 3: "Verbleibt nach Verrechnung der Steuergutschrift kein Steuerbetrag, erfolgt keine Auszahlung des Differenzbetrags. Nicht ausgeschöpfte Steuergutschriften können nicht auf die Folgeperioden vorgetragen werden." In force since 1.1.2020 (ABl. 38/2019) → all years 2022-2027. § 203a: "Die Steuergutschriften gemäss § 188a Abs. 2 werden im Verhältnis der Steuerfüsse auf den Kanton, die beteiligten Politischen Gemeinden sowie die Schul- und Kirchgemeinden aufgeteilt." StV § 46c: "vom geschuldeten Steuerbetrag in Abzug gebracht. Sie sind separat auszuweisen." | StG TG § 188a Abs. 2-3, § 203a; StV § 46b-46c (https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1) | **GAP**. Formula: S = income + fortune taxes of canton, municipality (political + school) and church; C = min(100 × children, S); allocate C to the components in proportion to their Steuerfüsse (canton IncomeRateCanton, municipality IncomeRateCity, church effective church rate), e.g. component_i −= C × rate_i / Σ rates (equivalently proportional to the amounts, since all use the same simple tax). Children assumed minor. ESTV: reports `TaxCredit = -100 × children` (also when the tax is 0) but does not deduct it from `taxesTotal` |
| Church: Landeskirchen, % of the simple tax | StV § 55 | implemented |

---

## Personal taxes (all 13 cantons)

Only ZH (24 CHF per person, §§ 199-200) and NW (50 CHF per household, Art. 57-60) levy one;
BE, SZ, OW, GL, ZG, BS, AR, AI, SG, AG, TG: none (ESTV Personalsteuer brochures 2022-2025,
`research/fedpers.md`). Implemented, no year changes.

## Splitting summary

| Canton | Law | Repo | Note |
|---|---|---|---|
| ZH, BE, ZG, BS, AR | separate married tarif | ESTV tarif groups | ok |
| SZ | rate of I/1.9, married only | 'rate', VERHEIRATET only | ok |
| NW | rate of I/1.85, married + single parents | 'rate' | ok |
| GL | rate of I/1.7, married + single parents | 'rate' | ok |
| AI, SG, AG | "Steuersatz des halben Einkommens" | 'tax' (default) | identical to the rate wording except when I/2 is not a multiple of 100 (rate method without rounding I/2 = 'exact'); ESTV was verified with 'tax' |
| TG | rate of I/2.0, rate rounded to 4 decimals | 'tax' | < 1 CHF |
| OW | flat rate, no splitting | — | ok |

Cohabitation with children: ESTV applies the family tarif / splitting in all 13 cantons except SZ
(no splitting for single parents by law). Only ZG § 35 Abs. 2 ("allein mit eigenen Kindern")
excludes cohabiting parents in the wording of the tarif provision.
