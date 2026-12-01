# LU / SH / BL / UR: cantonal rules research (tax year 2026)

Validation script: `scratchpad/research/lushblur_scripts/validate.py`. It runs against `data/fixtures/2026.json` and `data/parsed/2026/{tarifs,factors}`. Its output is in `lushblur_scripts/validate_out.txt`.
Scraped sources are in `scratchpad/research/lushblur/` (`lu_stg.md`, `sh_stg.md`, `sh_stg_2027.md`, `bl_stg.md`, `bl_kirchg.md`, `refbl_finanzordnung.md`, `estv_kirchensteuern.md`, `ur_stg.md`, `ur_stg_2027.md`).

Rounding used in all models: ESTV amounts are rounded half-up to whole francs, one rounding per output component.

---

## 1. LU: Höchstbelastung (§ 62 StG LU), VERIFIED

**Source:** SRL 620 Steuergesetz, § 62 "Höchstbelastung", https://srl.lu.ch/app/de/texts_of_law/620 (version of 01.10.2026)

> 1 Der Gesamtbetrag der Einkommenssteuer des Staates, der Einwohner- und der Kirchgemeinden darf **22,8 Prozent (Tarif nach § 57 Abs. 1)** beziehungsweise **22,4 Prozent (Tarif nach § 57 Abs. 2)** des im Kanton Luzern steuerbaren Einkommens nicht übersteigen.
> 2 Der Gesamtbetrag der Vermögenssteuer des Staates, der Einwohner- und der Kirchgemeinden darf 3,0 Promille des im Kanton Luzern steuerbaren Vermögens nicht übersteigen.

- § 62 was last changed on 01.01.2011 (G 2009 321), so it applies to all years 2022-2027.
- Transitional § 259c: for 2020-2023 the fortune rate was 0.875 ‰ per unit and the fortune cap was 3.5 ‰. From 2024 the cap is 3.0 ‰ and the rate 0.75 ‰ (§ 60 Abs. 1).
- Meaning of the last tariff row (§ 57 Abs. 1 / 2): "Bei Einkommen über 2 096 800 Franken beträgt die Steuer je Einheit 5,7 Prozent des Einkommens" (single). For the § 57 Abs. 2 tariff (married or with children) the threshold is 1 425 500 and the rate 5,6 %. This is a flat average rate on the whole income. The tariff row `{amount 2096800, taxes 119517.6 (= 5.7 % × 2096800), percent 5.7}` gives exactly the same result when it is read as a marginal rate, so the tariff data needs no change. The same holds in every year 2022-2027.
- The cap is effectively 4.0 × the top rate (22.8 = 4 × 5.7 and 22.4 = 4 × 5.6). In Doppleschwand canton 1.45 + municipality 2.30 + church 0.40 = 4.15 units > 4.0, so the cap binds for church members at high income. In Büron (1.45 + 1.9 + 0.35) it does not bind.
- § 57 Abs. 2 also applies to single persons with children, so they use 22.4 % as well.

**Formula as ESTV applies it (reproduces all values):**
```
simple   = tariff(floor100(income))                      # § 57 Abs. 3
c_canton = round(simple * IncomeRateCanton/100)
c_city   = round(simple * IncomeRateCity/100)
c_church = round(simple * churchUnits/100)             # churchUnits = Σ share_i * rate_i (married: 0.5 per partner)
total    = c_canton + c_city + c_church
cap      = (22.8% if tariff §57/1 else 22.4%) * floor100(income)
if total > cap:  c_x = round(c_x * cap / total)   for each component   # proportional, applied to the already-rounded components
```
Example (single, roman catholic, Doppleschwand, 1.2M): components 97880 / 155257 / 27001, total 280138, cap 273600 → 95596 / 151634 / 26371, which matches ESTV exactly. Married roman/protestant: 96786 / 153522 / 23362, total 273670, cap 268800 → 95064 / 150790 / 22946, which matches.

**Fortune cap (§ 62 Abs. 2): ESTV does not apply it.** In Doppleschwand, 12M with roman catholic church membership gives 13050 + 20700 + 3600 = 37350 > 3.0 ‰ × 12M = 36000, yet ESTV returns the uncapped values. In 30 fixture cases the cap would bind, and every one matches ESTV only without the cap. Recommendation: leave the fortune cap out to match ESTV, and document this as a known ESTV deviation from the law.

| Validation (LU, 161 non-zero fixture rows) | match |
|---|---|
| income canton / city / church **with § 62 cap** | 161/161 each |
| income canton / city / church without cap (current behaviour) | 155/161 (the 6 misses are the Doppleschwand 1.2M church cases) |
| fortune canton+city+church without fortune cap | 161/161 |

---

## 2. SH: top bracket (Art. 38 StG SH), VERIFIED (ESTV formula), law differs slightly

**Source:** SHR 641.100 Gesetz über die direkten Steuern, Art. 38, https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100 (version of 2026). The 2027 version, https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100/versions/2079, has the same text.
- Abs. 1: brackets 0 % up to 6'300 … 12 % for the next 69'100 (cumulated to 210'100). Lit. n: "**Für Einkommen über Fr. 210'100.00 beträgt der Steuersatz einheitlich 9.9 Prozent**".
- Abs. 2: for married persons and single persons with children the rate-determining income is the taxable income ÷ **1.9**.
- Abs. 4: "Das steuerpflichtige Einkommen wird für die Steuerberechnung auf die nächsten hundert Franken abgerundet." Art. 49: fortune is rounded down to 1'000. Fortune above 1'750'000 is taxed at a uniform 2.3 ‰ of the whole fortune.
- Art. 38 Abs. 1 has been unchanged since 2010. The amounts have been the same in every year 2022-2027.

By the letter of the law, any income (or rate-determining income) above 210'100 is taxed at 9.9 % × income. At 1.2M that is 118'800, which gives canton 90'288. **ESTV does not do this.** ESTV returns 118'797.1, which is the tariff table continued as a marginal rate on the *full* income: `20797 + 9.9 % × (1'200'000 − 210'100)`. ESTV returns this same value for married persons and singles with children. Our current approach, the rate method `tariff(631500)/631500 × 1.2M`, gives 118'794.5.

**ESTV-compatible formula (160/160):**
```
x  = floor100(income)
ri = family ? floor100(x / 1.9) : x          # rate-determining income, also rounded down to 100
if ri > 210100 (top threshold):  simple = tariffTable(x)          # full income, no splitting
else:                            simple = tariffTable(ri) / ri * x
```
- `floor100(x/1.9)` matters at medium incomes. For example, married at 120k needs ri = 63'100, which gives 7'607.0. The unrounded 63'157.9 gives 7'611 and misses.
- In the 2022 tariff data the row is `{210200, 20809.8}`, which is 9.9 % × 210'200. For x ≥ 210'200 the same table formula then gives exactly 9.9 % × x, i.e. the legal rule. From 2023 the row is `{210200, 20806.9}`. Using the table keeps the result data-driven for every year.

| Validation (SH, 160 rows) | canton | city | church |
|---|---|---|---|
| law: 9.9 % × whole income when ri > 210100 | 120 | 120 | 158 |
| rate method everywhere (current) | 136 | 136 | 152 |
| **ESTV: tariffTable(full income) when ri > 210100, ri = floor100(x/1.9)** | **160** | **160** | **160** |

---

## 3. BL: child deduction from the tax amount and church tax

### (a) Kinderabzug vom Steuerbetrag, CHF 750: VERIFIED
**Source:** SGS 331 Steuergesetz BL, **§ 34 Abs. 4**, https://bl.clex.ch/app/de/texts_of_law/331 (current version, in force since 01.01.2023): "Der gemäss den Absätzen 1, 2 und 5 ermittelte Einkommenssteuerbetrag ermässigt sich um **CHF 750** pro Steuerjahr für jedes minderjährige, erwerbsunfähige oder in beruflicher Ausbildung stehende Kind …".
- Changed on 01.01.2008 (GS 36.416). bl.clex.ch lists no later change, so it applies to 2022-2026. 2027 is presumably the same, but no 2027 version was found.
- It reduces only the income tax, not the fortune tax. Municipal tax (§ 19 StG BL: "in Prozenten der normalen Staatssteuer") and roman catholic church tax are percentages of the reduced cantonal amount.
- Validated: canton 2839 = 4339 − 2 × 750, city = round(2839 × 56 %) = 1590, roman catholic church = round(2839 × 8.2 %) = 233.
- Fortune deduction (§ 50): 90'000 single / 180'000 married. Tariff (§ 51): 1.1 / 2.9 / 3.3 ‰. Fortune under 10'000 is tax-free.

### (b) Church tax basis: VERIFIED
- **Kirchengesetz BL SGS 191**, https://bl.clex.ch/app/de/texts_of_law/191, § 8a: the parishes levy income and fortune tax; the basis is the cantonal assessment; each parish sets the "Steuermass" every year. For mixed-confession families the tax is levied proportionally.
- **ESTV Steuermäppchen "Kirchensteuern"**, https://www.estv2.admin.ch/stp/ds/d-kirchensteuern-de.pdf: BL natural persons pay "in Prozent des steuerbaren Einkommens und in Promille des steuerbaren Vermögens (evang.-ref. Kirche und christkath. Kirche) bzw. in Prozent der geschuldeten (Kantons-)Steuer (röm.-kath. Kirche)".
- Reformed church BL, Finanzordnung Anhang I (2020 draft for the synod), https://refbl.ch/de/media/download/33eae7953e6a7b68b83aab4498d7ff010e5c2f75, § 1:
  - The tax is a percentage of taxable income and of taxable fortune.
  - **Child deduction = 10 % of the state amount (i.e. CHF 75 per child off the church tax)**.
  - **Income plus fortune church tax is capped at 15 % of the Staatssteuer.**
  - "Wer keine Staatssteuer bezahlt, bezahlt auch keine Kirchensteuer".
- **ESTV applies none of these three refbl rules.** Income church tax is the same with and without children. Example: m christ 25k/30k has Staatssteuer income 0 and fortune 33, yet ESTV church income is 88 and church fortune 15, far above 15 %.
- Formula, matching ESTV 160/160:
  `income church = Σ share × (roman: Rate% × cantonIncomeTax ; prot/christ: Rate% × taxableIncome)`.

### (c) Child reduction of fortune for the ref./ck. church tax: EMPIRICAL, no legal source found
ESTV appears to reduce taxable fortune by **7'500 per child**, not 7'000, before applying the ‰ rate for reformed and christ-catholic members. Roman catholic church tax follows the cantonal fortune tax, which has no child reduction.
- With 7'000: 156/160. With **7'500: 160/160**.
- The 7'000 model fails at Aesch 200k (68 vs 69), 500k (196 vs 197), 12M (5202 vs 5203) and Böckten 12M (5958 vs 5959).
- Range that fits every case: 7'233 – 7'733 per child. 7'500 is the only round number in that range.
- No official source was found for the 7'500. The refbl rule is CHF 75 off the tax amount, which ESTV does not apply. UNRESOLVED as to legal basis; ESTV behaviour VERIFIED.

### (d) The 1-CHF difference: RESOLVED
Case: Aesch, married roman/protestant, 2 children, fortune 200'000, canton fortune tax 310.
`0.5 × 8.2 % × 310 = 12.71`, plus `0.5 × 0.6 ‰ × (200'000 − 2 × 7'500) = 55.50`, gives 68.21 → **68**. This matches ESTV.
With 7'000: 12.71 + 55.80 = 68.51 → 69, which is our current value. The difference is the per-child amount, not the rounding. Rounding is one half-up rounding of the summed church amount; christ-catholic cases at x.5 round up (e.g. 92.5 → 93).

| Validation (BL, 160 rows) | match |
|---|---|
| income church (rk % of cantonal tax after Kinderabzug; ref/ck % of income; no child reduction) | 160/160 |
| fortune church, fortune − 7'000/child | 156/160 |
| **fortune church, fortune − 7'500/child** | **160/160** |

---

## 4. UR: church tax and Kopfsteuer, VERIFIED
**Source:** RB 3.2211 Steuergesetz UR, https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211 (2026 version). The 2027 version, …/versions/1172, has the same text in these articles.
- **Art. 2:** the taxes computed with the statutory rates are "einfache Steuern zu 100 %". Canton, municipalities **and Landeskirchen/Kirchgemeinden** set their Steuerfuss in % of the simple tax. Tax = simple tax × Steuerfuss.
- **Art. 42 (income):** simple tax is 7.1 % for the canton, 7.1 % for the municipalities, and **1 % of taxable income for the Landeskirchen**.
- **Art. 57 (fortune):** 1.0 ‰ canton, 1.0 ‰ municipality, **0.3 ‰ church**.
- **Art. 16:** mixed marriages pay church tax proportionally to the number of family members belonging to the church. ESTV uses 0.5 per spouse.
- **Art. 59 Kopfsteuer:** Abs. 1 is **70 CHF** to the municipality per person aged 18 or over; married couples pay only one. Abs. 2: "Die Mitglieder einer anerkannten Landeskirche entrichten **zusätzlich 30 Franken**".
- The ESTV PDF confirms this: "einfache Steuer der Landeskirchen 1 % des steuerbaren Einkommens und 0.3 ‰ des Vermögens. Zusätzlich Kopfsteuer CHF 30."
- Unchanged since 2011, so it applies to 2022-2027.
- ESTV specifics:
  - Married roman/protestant pays **100**, not 70 + 2 × 30.
  - Married christ-catholic (church rate 0 in UR) also pays 100.
  - So ESTV adds 30 once if any partner belongs to rk/ref/ck.

Formulas (160/160 each):
- `church income = floor100(inc) × 1 % × Σ share × rate%`
- `church fortune = floor1000(fortune) × 0.03 % × Σ share × rate%`
- `personnel = 70 + (30 if any church member)`

---

## 5. Rounding of the tax base and of tax amounts
| Canton | taxable income | taxable fortune | source |
|---|---|---|---|
| LU | down to 100 ("Restbetrag < 100 fällt ausser Betracht") | down to 1'000 | § 57 Abs. 3, § 60 Abs. 2 StG LU |
| SH | down to 100; the rate-determining income ÷ 1.9 is also floored to 100 (empirical, see above) | down to 1'000 | Art. 38 Abs. 4, Art. 49 StG SH |
| UR | down to 100 | down to 1'000 | Art. 40, Art. 55 StG UR |
| BL | no rounding rule in the StG; the formula tariff (FORMEL) is used without rounding, consistent with commit 3c66880 | none found | SGS 331 (no "abgerundet" outside Quellensteuer) |

Tax amounts: none of the four laws prescribes 5-Rappen rounding for the assessment. ESTV outputs whole francs, rounded half-up per component. For the LU cap, rounding happens before and after the proportional reduction, as in section 1.

---

## Status summary
- **Verified (law + all fixtures):** LU § 62 income cap and its distribution formula; SH top-bracket handling (ESTV variant); BL § 34 Abs. 4 CHF 750; BL church basis (rk % of cantonal tax, ref/ck % of income and ‰ of fortune); UR church 1 % / 0.3 ‰ × Steuerfuss; UR Kopfsteuer 70 + 30.
- **ESTV deviates from the law (follow ESTV):**
  - LU fortune cap § 62 Abs. 2 (3.0 ‰) is not applied.
  - SH top bracket: law says 9.9 % × income; ESTV uses the table on the full income (about 2.9 CHF less simple tax).
  - BL reformed rules not applied: CHF 75 per child off church tax, 15 % cap, no church tax without Staatssteuer.
  - UR church Kopfsteuer is counted once per couple.
- **Unresolved:** legal source for BL's 7'500 per child fortune reduction for ref./ck. church tax (empirically exact on 160/160). BL StG version for 2027 not found.
- Side note: the BL 2027 FORMEL top-row formula in `data/parsed/2027/tarifs/5.json` equals the 2025 one (`235484.5479 + …(x−1265000)`), not the 2026 one. This looks like staged data; check it.
