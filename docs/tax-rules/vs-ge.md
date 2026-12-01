# VS (Wallis/Valais, canton 24) and GE (Genève, canton 8): cantonal rules, tax year 2026

All formulas below were checked against the ESTV fixture `data/fixtures/2026.json`:
- **VS: 1152/1152 values match to the franc** (income/fortune × canton/city/church, Brig-Glis and Vouvry, every scenario).
- **GE: 768/768 values match to the franc** (income/fortune × canton/city, Aire-la-Ville and Le Grand-Saconnex). Church and personal tax also match (see GE.4/GE.5).

Validation scripts (they read the repo's fixture, tariff and factor files): `vsgecalc/{common.py,vs.py,ge.py}`. Run `python3 vs.py` and `python3 ge.py`.
Downloaded sources: `.../scratchpad/research/vsge/` (kb-vs.md, kb-ge.md, lipp.md, lcp.md, lle.md, vs-calcul-ic.md, vs-calcul-com.md, vs-coef.md, vs-baremes.md).

Rounding used everywhere: compute exactly, then round each reported amount half-up to the franc. The only intermediate rounding is taxable income down to 100 (VS income, GE income tariff input) and VS fortune down to 1000.

---

## VS (Valais)

The ESTV tariff files (`tarifs/24.json`) hold the **non-indexed base tariffs** (canton: the LF annex 1 rate formulas; commune: art. 178 LF). VS compensates cold progression by **indexing the rate-determining income**, not by changing the tariff or the multiplier. That is the main reason all VS numbers are off.

### VS.1 Rate-determining income through indexation (canton and commune). VERIFIED
Source: vs.ch, Service cantonal des contributions, "Calcul d'impôts Canton Communes": https://www.vs.ch/web/scc/baremes-canton-communes
- "Calcul de l'impôt cantonal dès 2026" (https://www.vs.ch/documents/508074/628286/Calcul_IC_site_FR.pdf/1b3253e2-8f6c-9115-a982-4b0c1fa4a2d8): "the formulas are valid for non-indexed incomes (100 %). Indexed incomes must first be brought back to 100 %: 1. round income down to 100, 2. compute the rate-determining income in steps of 10 %, 3. compute the rate (4 decimals), 4. apply this rate to the taxable income." Worked example: 100 000 at 173 % gives /1.10 seven times, then /1.03, giving 49 818. Rate = 7.4 + (49 818 − 40 000)/100 × 0.013 = 8.6763 %.
- Communal equivalent (same steps, then × coefficient): https://www.vs.ch/documents/508074/628286/Calcul_COM_site_FR.pdf/22b1b25c-608c-2163-17a2-4d616b786ab0
- Legal basis: art. 32 al. 4 LF (canton) and art. 178 al. 5 LF (communes): "each time the CPI rises by 3 %, the rates apply to incomes increased by 3 %". The commune may decide partial compensation. Source: ESTV Feuille cantonale VS, https://www.estv2.admin.ch/stp/kb/vs-fr.pdf
- **Cantonal indexation 2026: 173 %** (vs.ch: "Indexation du canton dès 2026: 173 %").
- **Communal indexation and coefficient 2026**: https://www.vs.ch/documents/508074/628286/Coefficients_Indexations_Communes_2022-2027.pdf. Brig-Glis: coefficient 1.00, 176 %. Vouvry: coefficient 1.25, 158 %. The coefficient is already in factors as IncomeRateCity/FortuneRateCity (100 / 125). **The indexation % is not in the ESTV export.** It is needed per commune, from this PDF (2022–2027, all communes), and the commune maximum is 176 % from 2025.

Formula (index p in %):
```
inc   = floor(taxableIncome / 100) * 100
k     = 1.10^floor((p-100)/10) * (1 + ((p-100) mod 10)/100)    // 173% → 1.1^7·1.03 = 2.00717; 176% → 1.1^7·1.06 = 2.06563; 158% → 1.1^5·1.08 = 1.73937
x     = inc / k                                                  // ESTV: exact division, no truncation
rate  = FREIBURG-interpolated percent of the base table at x     // canton: target none; commune: target GEMEINDE
simple = inc * rate / 100                                         // rate applied to the FULL income
```
**ESTV quirk:** ESTV divides exactly by k and does not round the rate. The vs.ch method truncates each step to the franc and rounds the rate to 4 decimals. With the vs.ch method, 1124/1152 values match (differences of ±1 CHF). With exact division, 1152/1152 match. Use exact division to match ESTV.

Note: the ESTV Feuille cantonale prints a 2026 LF annex table ("classes 500–254 100", rates 2.0–14.0 with decimals like 2.7992). Applied directly to the taxable income, it does **not** match ESTV (for example 8 708 vs ESTV 5 904 at 80 000). ESTV and the vs.ch calculation sheet both use base formulas + 173 % indexation. Ignore that table.

### VS.2 Family rebate (married / registered partners / single parent). VERIFIED
Art. 32 al. 3 lit. a LF (canton) and art. 178 al. 3 lit. a LF (commune), with amounts indexed since 2025. Source: kb vs-fr.pdf, "Réduction personnelle". "The tax is reduced by 35 %, at least 680 and at most 4 900 francs." The half-amount variant (340 / 2 450) applies to separated parents who share custody (not in the fixtures).
```
rebate = min(max(0.35 * tax, 680), 4900);  tax = max(tax - rebate, 0)
```
- Applies separately to the cantonal tax (after VS.1) and to the communal tax **after the coefficient** (Vouvry m/25 000: 1 090 − 680 = 410 = ESTV).
- Replaces splitting: the VS tariff has `splitting: 0`. Married people use the single tariff + this rebate.
- ESTV grants it to `m`, `rp`, and to `s`/`c` **with children**. Law (art. 32 al. 3 lit. c): not for "union libre", but ESTV gives c+children the same as s+children.

### VS.3 Child reduction on the cantonal tax. VERIFIED
Art. 31a LF (kb vs-fr.pdf, "Déduction pour enfant de l'impôt sur le revenu"): "for each child … up to 300 francs is deducted from the cantonal income tax. The deduction is made after the rebate of art. 32 al. 3 lit. a." **Canton only, not the commune** (fixtures: commune m/0 = m/2).
```
cantonTax = max(cantonTax - 300 * children, 0)
```

### VS.4 Minimum tax. VERIFIED
Art. 32 al. 6 LF: "A taxpayer not reached by the income tax owes a minimum tax of 10 francs." Cantonal only. ESTV applies it also at income 0, and whenever the tax after the rebate and child reduction is below 10.
```
cantonTax = max(cantonTax, 10)
```

### VS.5 Church tax = % of the COMMUNAL tax. VERIFIED
Art. 14 al. 2 LREE (kb vs-fr.pdf, "Impôts … dans les paroisses"): "The tax is computed as a percentage of the income and wealth tax … that the commune levies." Base = communal tax **including the coefficient and after the family rebate**, for income and fortune.
```
churchIncome  = cityIncomeTax  * churchRate%   (married, one member: /2)
churchFortune = cityFortuneTax * churchRate%
```
Vouvry roman 4 %: 7 220 × 4 % = 289 and 475 × 4 % = 19 (ours was 380 × 4 % = 15).

### VS.6 Fortune. Already correct
Canton = BUND table on fortune rounded down to 1000 (art. 179 al. 1 LF) × 100 %. Commune = the same × coefficient. No indexation and no family rebate on fortune.

### VS.7 Things ESTV does NOT apply (taxable income is an input)
- Art. 32 al. 3 lit. b LF "déduction pour contribuables à revenu modeste": 21 250, reduced by 2 125 per 1 580 above 21 250, gone above 35 470. It is a deduction from net income, so it belongs in the taxable-income computation, not the tax formula. It is not visible in the fixtures, since ESTV receives taxable income. Add it to the deductions if not already there.
- Personal tax 24 (art. 177 LF, per commune): the fixtures show 24 and the fixture validation reproduces it. No change needed.

### VS validation (all 1152 VS values match). Each cell shows the formula result, which equals the ESTV value; a mismatch would show as **formula≠ESTV**. c/rp rows are omitted: c equals s, rp equals m.
| Location | rel | ch | income | fortune | conf | IncCanton | IncCity | IncChurch | FortCanton | FortCity | FortChurch |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Brig-Glis | s | 0 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Brig-Glis | s | 2 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Brig-Glis | s | 0 | 25000 | 30000 | other/other | 810 | 770 | 0 | 39 | 39 | 0 |
| Brig-Glis | s | 2 | 25000 | 30000 | other/other | 10 | 90 | 0 | 39 | 39 | 0 |
| Brig-Glis | s | 0 | 80000 | 200000 | other/other | 5904 | 5338 | 0 | 380 | 380 | 0 |
| Brig-Glis | s | 2 | 80000 | 200000 | other/other | 3238 | 3470 | 0 | 380 | 380 | 0 |
| Brig-Glis | s | 0 | 120000 | 500000 | other/other | 12201 | 9486 | 0 | 1100 | 1100 | 0 |
| Brig-Glis | s | 2 | 120000 | 500000 | other/other | 7331 | 6166 | 0 | 1100 | 1100 | 0 |
| Brig-Glis | s | 0 | 250000 | 1500000 | other/other | 34057 | 23276 | 0 | 4125 | 4125 | 0 |
| Brig-Glis | s | 2 | 250000 | 1500000 | other/other | 28557 | 18376 | 0 | 4125 | 4125 | 0 |
| Brig-Glis | s | 0 | 1200000 | 12000000 | other/other | 168000 | 120000 | 0 | 36000 | 36000 | 0 |
| Brig-Glis | s | 2 | 1200000 | 12000000 | other/other | 162500 | 115100 | 0 | 36000 | 36000 | 0 |
| Brig-Glis | m | 0 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Brig-Glis | m | 2 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Brig-Glis | m | 0 | 25000 | 30000 | other/other | 130 | 90 | 0 | 39 | 39 | 0 |
| Brig-Glis | m | 2 | 25000 | 30000 | other/other | 10 | 90 | 0 | 39 | 39 | 0 |
| Brig-Glis | m | 0 | 80000 | 200000 | other/other | 3838 | 3470 | 0 | 380 | 380 | 0 |
| Brig-Glis | m | 2 | 80000 | 200000 | other/other | 3238 | 3470 | 0 | 380 | 380 | 0 |
| Brig-Glis | m | 0 | 120000 | 500000 | other/other | 7931 | 6166 | 0 | 1100 | 1100 | 0 |
| Brig-Glis | m | 2 | 120000 | 500000 | other/other | 7331 | 6166 | 0 | 1100 | 1100 | 0 |
| Brig-Glis | m | 0 | 250000 | 1500000 | other/other | 29157 | 18376 | 0 | 4125 | 4125 | 0 |
| Brig-Glis | m | 2 | 250000 | 1500000 | other/other | 28557 | 18376 | 0 | 4125 | 4125 | 0 |
| Brig-Glis | m | 0 | 1200000 | 12000000 | other/other | 163100 | 115100 | 0 | 36000 | 36000 | 0 |
| Brig-Glis | m | 2 | 1200000 | 12000000 | other/other | 162500 | 115100 | 0 | 36000 | 36000 | 0 |
| Vouvry | s | 0 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | s | 0 | 0 | 0 | roman/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | s | 2 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | s | 2 | 0 | 0 | roman/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | s | 0 | 25000 | 30000 | roman/other | 810 | 1090 | 44 | 39 | 49 | 2 |
| Vouvry | s | 2 | 25000 | 30000 | roman/other | 10 | 410 | 16 | 39 | 49 | 2 |
| Vouvry | s | 0 | 80000 | 200000 | roman/other | 5904 | 7220 | 289 | 380 | 475 | 19 |
| Vouvry | s | 2 | 80000 | 200000 | roman/other | 3238 | 4693 | 188 | 380 | 475 | 19 |
| Vouvry | s | 0 | 120000 | 500000 | roman/other | 12201 | 12539 | 502 | 1100 | 1375 | 55 |
| Vouvry | s | 2 | 120000 | 500000 | roman/other | 7331 | 8151 | 326 | 1100 | 1375 | 55 |
| Vouvry | s | 0 | 250000 | 1500000 | roman/other | 34057 | 29804 | 1192 | 4125 | 5156 | 206 |
| Vouvry | s | 2 | 250000 | 1500000 | roman/other | 28557 | 24904 | 996 | 4125 | 5156 | 206 |
| Vouvry | s | 0 | 1200000 | 12000000 | roman/other | 168000 | 150000 | 6000 | 36000 | 45000 | 1800 |
| Vouvry | s | 2 | 1200000 | 12000000 | roman/other | 162500 | 145100 | 5804 | 36000 | 45000 | 1800 |
| Vouvry | m | 0 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | m | 0 | 0 | 0 | roman/prote | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | m | 2 | 0 | 0 | other/other | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | m | 2 | 0 | 0 | roman/prote | 10 | 0 | 0 | 0 | 0 | 0 |
| Vouvry | m | 0 | 25000 | 30000 | other/other | 130 | 410 | 0 | 39 | 49 | 0 |
| Vouvry | m | 0 | 25000 | 30000 | roman/prote | 130 | 410 | 8 | 39 | 49 | 1 |
| Vouvry | m | 2 | 25000 | 30000 | other/other | 10 | 410 | 0 | 39 | 49 | 0 |
| Vouvry | m | 2 | 25000 | 30000 | roman/prote | 10 | 410 | 8 | 39 | 49 | 1 |
| Vouvry | m | 0 | 80000 | 200000 | other/other | 3838 | 4693 | 0 | 380 | 475 | 0 |
| Vouvry | m | 0 | 80000 | 200000 | roman/prote | 3838 | 4693 | 94 | 380 | 475 | 10 |
| Vouvry | m | 2 | 80000 | 200000 | other/other | 3238 | 4693 | 0 | 380 | 475 | 0 |
| Vouvry | m | 2 | 80000 | 200000 | roman/prote | 3238 | 4693 | 94 | 380 | 475 | 10 |
| Vouvry | m | 0 | 120000 | 500000 | other/other | 7931 | 8151 | 0 | 1100 | 1375 | 0 |
| Vouvry | m | 0 | 120000 | 500000 | roman/prote | 7931 | 8151 | 163 | 1100 | 1375 | 28 |
| Vouvry | m | 2 | 120000 | 500000 | other/other | 7331 | 8151 | 0 | 1100 | 1375 | 0 |
| Vouvry | m | 2 | 120000 | 500000 | roman/prote | 7331 | 8151 | 163 | 1100 | 1375 | 28 |
| Vouvry | m | 0 | 250000 | 1500000 | other/other | 29157 | 24904 | 0 | 4125 | 5156 | 0 |
| Vouvry | m | 0 | 250000 | 1500000 | roman/prote | 29157 | 24904 | 498 | 4125 | 5156 | 103 |
| Vouvry | m | 2 | 250000 | 1500000 | other/other | 28557 | 24904 | 0 | 4125 | 5156 | 0 |
| Vouvry | m | 2 | 250000 | 1500000 | roman/prote | 28557 | 24904 | 498 | 4125 | 5156 | 103 |
| Vouvry | m | 0 | 1200000 | 12000000 | other/other | 163100 | 145100 | 0 | 36000 | 45000 | 0 |
| Vouvry | m | 0 | 1200000 | 12000000 | roman/prote | 163100 | 145100 | 2902 | 36000 | 45000 | 900 |
| Vouvry | m | 2 | 1200000 | 12000000 | other/other | 162500 | 145100 | 0 | 36000 | 45000 | 0 |
| Vouvry | m | 2 | 1200000 | 12000000 | roman/prote | 162500 | 145100 | 2902 | 36000 | 45000 | 900 |


---

## GE (Genève)

### GE.1 Cantonal income tax = simple × (1.475 × 0.88 + 0.01) = simple × 1.308. VERIFIED (192/192)
Sources (ESTV Feuille cantonale GE, https://www.estv2.admin.ch/stp/kb/ge-fr.pdf, section "Multiple annuel"):
- Art. 2 al. 1 LCACant (rsGE D 3 07): "47.5 centimes are levied per franc … on the cantonal income and wealth taxes of natural persons."
- Art. 2 al. 2 LCACant: "1 additional centime … (maintien, aide et soins à domicile) on the cantonal income and wealth taxes."
- Art. 1 LDIRPP (loi sur la diminution de l'impôt sur le revenu des personnes physiques): "The direct income tax of natural persons, except the communal centimes additionnels, is reduced by 12 %."
- Base tariff: art. 41 LIPP (rsGE D 3 08, https://silgeneve.ch/legis/data/rsg_d3_08.htm), indexed 2026 by art. 17 RCEPF. Married and family households: rate of 50 % of income (art. 41 al. 2/3 LIPP). Our data and splitting already reproduce the simple tax: the city tax matches exactly with simple × 50 %.

```
cantonIncomeTax = simple * 1.475 * 0.88 + simple * 0.01      // = simple * 1.308
```
**ESTV quirk:** ESTV applies the 12 % reduction to base + 47.5 cts, but **not** to the 1 ct aide à domicile. Read literally, the law would reduce that too: (1.485 × 0.88 = 1.3068), which matches only 64/192 values. 1.308 matches 192/192.
Implementation: the export's IncomeRateCanton = 147.5, so the factor on our current canton tax is 1.308/1.475 = 0.886780 (the observed 0.8868).
Note: art. 41 al. 4 LIPP (separated parent sharing custody: rate of 55.56 % of income) is not covered by the fixtures.

### GE.2 Cantonal fortune tax = simple × 1.485 + impôt supplémentaire (no centimes). VERIFIED (192/192)
- Art. 59 al. 1 LIPP base tariff (indexed 2026: art. 18 al. 1 RCEPF). This is the ESTV VERMOEGENSSTEUER table and is correct.
- Centimes: 47.5 + 1 (art. 2 al. 1–2 LCACant). **No 12 % reduction** (LDIRPP covers income only).
- **Art. 59 al. 2 LIPP "impôt supplémentaire sur la fortune"**, indexed 2026 by art. 18 al. 2 RCEPF (kb ge-fr.pdf). "No centime additionnel is levied on this supplementary tax." Hence there is no communal tax on it either: city fortune = simple × IncomeRateCity matches already. It is **missing from the ESTV export** and must be hard-coded as a progressive table (per-mille rates per tranche, with the published cumulative totals):

| from (fortune >) | cumulative tax at start | rate ‰ |
|---|---|---|
| 0 | 0.00 | 0 |
| 118 722 | 0.00 | 0.0956 |
| 237 443 | 11.35 | 0.1169 |
| 356 165 | 25.25 | 0.2550 |
| 474 886 | 55.50 | 0.2763 |
| 712 330 | 121.10 | 0.4463 |
| 949 772 | 227.05 | 0.4781 |
| 1 187 215 | 340.55 | 0.6800 |
| 1 424 658 | 502.00 | 0.7225 |
| 1 780 823 | 759.35 | 0.9563 |
| 3 561 646 | 2 462.35 | 1.1475 |

(The kb prints the column as "%", but the law and the totals show per mille. Using the published cumulative totals instead of summing tranches exactly is needed for 2 cases at 1.5M, a 0.5 CHF rounding difference.)
```
cantonFortuneTax = simpleFortune * 1.485 + supplementary(fortune)
```
Note: the ESTV fortune input is not rounded (the fixture fortunes are round numbers anyway).
- Art. 60 LIPP "bouclier fiscal": income + fortune taxes (cantonal + communal centimes) ≤ 60 % of net taxable income, with fortune yield at least 1 % of fortune. The reduction is taken from the fortune taxes. It is **not triggered** in the fixtures (worst case 1.2M income / 12M fortune: canton+commune income+fortune tax ≈ 463k < 60 % × 1.2M = 720k). Whether ESTV's simple API applies it is untested. UNVERIFIED, not needed for fixtures.

### GE.3 Communal tax. Already correct
simple × IncomeRateCity% (communal centimes on the base tax, not reduced by 12 %, and not levied on the supplementary fortune tax).

### GE.4 Church tax. Already correct
LLE (rsGE A 2 75) art. 5 al. 1: "contribution religieuse volontaire in the form of a fixed personal fee (droit personnel fixe) and centimes additionnels on the cantonal fortune and income taxes." ESTV: simple × rate% (16 % income / 6 % fortune for roman/protestant, 0 for christ-catholic, per the factors). Matches.

### GE.5 Personal tax 25 (+10). VERIFIED source for 25; the +10 is ESTV behaviour
- Art. 374–375 LCP (rsGE D 3 05, https://silgeneve.ch/legis/data/rsg_d3_05.htm): "taxe personnelle … perçue annuellement, est de 25 francs". One per married or registered couple (art. 374 al. 2). The exemption for low income without fortune (art. 377 lit. c: ≤ 3 400 single / 5 000 couple) is **not applied by ESTV**: 25 at income 0.
- +10: the church's "droit personnel fixe" (LLE art. 5 al. 1). The rate is set by the religious organisations, not by law. ESTV charges **10 once per household if at least one person belongs to a church** (any of roman/protestant/christ, including christ-catholic whose centime rate is 0). m roman+protestant gives 35, not 45. Verified on all 192 GE fixture rows. The amount itself comes only from ESTV and was not found in a legal text.

### GE validation (Aire-la-Ville; same factors at Le Grand-Saconnex, all 768 values match)

| rel | ch | income | fortune | simple income | IncCanton formula | IncCanton ESTV | current ours (x1.475) | simple fortune | FortCanton formula | FortCanton ESTV | current ours (x1.475) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| s | 2 | 0 | 0 | 0.00 | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| s | 0 | 25000 | 30000 | 484.06 | 633 | 633 | 714 | 44.70 | 66 | 66 | 66 |
| s | 2 | 25000 | 30000 | 0.00 | 0 | 0 | 0 | 44.70 | 66 | 66 | 66 |
| s | 0 | 80000 | 200000 | 7337.44 | 9597 | 9597 | 10823 | 332.14 | 501 | 501 | 490 |
| s | 2 | 80000 | 200000 | 4176.31 | 5463 | 5463 | 6160 | 332.14 | 501 | 501 | 490 |
| s | 0 | 120000 | 500000 | 13017.44 | 17027 | 17027 | 19201 | 1053.51 | 1627 | 1627 | 1554 |
| s | 2 | 120000 | 500000 | 9349.48 | 12229 | 12229 | 13790 | 1053.51 | 1627 | 1627 | 1554 |
| s | 0 | 250000 | 1500000 | 33044.15 | 43222 | 43222 | 48740 | 4183.88 | 6769 | 6769 | 6171 |
| s | 2 | 250000 | 1500000 | 27454.88 | 35911 | 35911 | 40496 | 4183.88 | 6769 | 6769 | 6171 |
| s | 0 | 1200000 | 12000000 | 200698.67 | 262514 | 262514 | 296031 | 44337.09 | 77986 | 77986 | 65397 |
| s | 2 | 1200000 | 12000000 | 185806.42 | 243035 | 243035 | 274064 | 44337.09 | 77986 | 77986 | 65397 |
| m | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| m | 2 | 0 | 0 | 0.00 | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| m | 0 | 25000 | 30000 | 0.00 | 0 | 0 | 0 | 44.70 | 66 | 66 | 66 |
| m | 2 | 25000 | 30000 | 0.00 | 0 | 0 | 0 | 44.70 | 66 | 66 | 66 |
| m | 0 | 80000 | 200000 | 4176.31 | 5463 | 5463 | 6160 | 332.14 | 501 | 501 | 490 |
| m | 2 | 80000 | 200000 | 4176.31 | 5463 | 5463 | 6160 | 332.14 | 501 | 501 | 490 |
| m | 0 | 120000 | 500000 | 9349.48 | 12229 | 12229 | 13790 | 1053.51 | 1627 | 1627 | 1554 |
| m | 2 | 120000 | 500000 | 9349.48 | 12229 | 12229 | 13790 | 1053.51 | 1627 | 1627 | 1554 |
| m | 0 | 250000 | 1500000 | 27454.88 | 35911 | 35911 | 40496 | 4183.88 | 6769 | 6769 | 6171 |
| m | 2 | 250000 | 1500000 | 27454.88 | 35911 | 35911 | 40496 | 4183.88 | 6769 | 6769 | 6171 |
| m | 0 | 1200000 | 12000000 | 185806.42 | 243035 | 243035 | 274064 | 44337.09 | 77986 | 77986 | 65397 |
| m | 2 | 1200000 | 12000000 | 185806.42 | 243035 | 243035 | 274064 | 44337.09 | 77986 | 77986 | 65397 |

---

## Status summary
| Rule | Status |
|---|---|
| VS income indexation (canton 173 %, commune per-commune %; exact division) | verified to the franc (1152/1152) |
| VS family rebate 35 %, min 680, max 4 900 (canton + commune after coefficient) | verified |
| VS child reduction 300/child, canton only, after rebate | verified |
| VS minimum cantonal tax 10 | verified |
| VS church = % of communal tax (income and fortune) | verified |
| VS communal indexation table for all communes | source PDF found (vs-coef.md); must be imported (not in ESTV export) |
| GE income canton × 1.308 (= 1.475·0.88 + 0.01) | verified (192/192) |
| GE fortune canton × 1.485 + art. 59 al. 2 supplementary table | verified (192/192) |
| GE personal 25 + 10 if church member | verified on fixtures; 25 = art. 375 LCP; 10 = church "droit personnel fixe" (no legal amount found) |
| GE bouclier fiscal art. 60 LIPP | not exercised by fixtures, unverified |
| VS "revenu modeste" deduction / GE art. 41 al. 4 (55.56 %) | outside fixture scope (taxable-income / special cases) |

---

## Per-year parameters (2022–2027)

### VS
Source for (1)–(3): vs.ch "Adaptation des déductions forfaitaires … et des montants minimum et maximum des art. 32 al. 3 et 178 al. 3" for each tax year. Each PDF has two columns, previous year and current year, so 4 PDFs cover 2021–2027:
2022 https://www.vs.ch/documents/508074/2415174/d%C3%A9ductions+forfaitaires_2022.pdf/319562b3-7d62-a01c-da7f-0d77c9322bc0 ·
2024 https://www.vs.ch/documents/508074/2415174/d%C3%A9ductions+forfaitaires_2024.pdf/da927019-949a-c7e2-0878-c633830d7add ·
2026 https://www.vs.ch/documents/d/scc/deductions-forfaitaires-2026 ·
2027 https://www.vs.ch/documents/d/scc/deductions-forfaitaires-2027
Cantonal indexation is also listed at https://www.vs.ch/web/scc/baremes-canton-communes ("dès 2023: 164 %, dès 2024: 167 %, dès 2025: 173 %, dès 2026: 173 %").

| Year | Cantonal indexation | Family rebate (35 %) min / max | Half rebate (shared custody) min / max | Child reduction on cantonal tax | Minimum tax | Brig-Glis coef / index | Vouvry coef / index |
|---|---|---|---|---|---|---|---|
| 2022 | 160 % | 650 / 4 680 | n/a in PDF | 300 | 10 | 1.00 / 170 % | 1.25 / 150 % |
| 2023 | 164 % | 670 / 4 790 | n/a in PDF | 300 | 10 | 1.00 / 173 % | 1.25 / 155 % |
| 2024 | 167 % | 680 / 4 870 | n/a in PDF | 300 | 10 | 1.00 / 173 % | 1.25 / 155 % |
| 2025 | 173 % | 680 / 4 900 | 340 / 2 450 | 300 | 10 | 1.00 / 176 % | 1.25 / 158 % |
| 2026 | 173 % | 680 / 4 900 | 340 / 2 450 | 300 | 10 | 1.00 / 176 % | 1.25 / 158 % |
| 2027 | 173 % | **690 / 4 970** | (≈ half; not listed) | 300 | 10 | not published | not published |

Notes:
- 35 % is fixed in art. 32 al. 3 lit. a LF in every year. The min/max are indexed every year by art. 236 LF (CPI, rounded down to 10). So "indexed since 2025" in the kb only means the current value was set in 2025, and it changes again in 2027.
- Child reduction (art. 31a LF): "jusqu'à 300 francs … L'article 236 n'est pas applicable", so it is not indexed. All PDFs list "Rabais pour enfants sur le montant d'impôt 300".
- Minimum tax 10 (art. 32 al. 6 LF) is a fixed amount in the law and is not in the indexation list of art. 236. Assumed 10 for every year; I found no amendment, but did not check each historical version separately.
- 2022 cantonal indexation 160 %: the 2022 PDF row "Barème de l'impôt cantonal … indexation de 160 %". The vs.ch page lists 164 % "dès 2023". The communal maximum was 170 % until 2022, 173 % from 2023 and 176 % from 2025.
- Commune coefficient/indexation 2022–2026: https://www.vs.ch/documents/508074/628286/Coefficients_Indexations_Communes_2022-2027.pdf. **2027: the column exists but is empty, so it is not published centrally yet.** Individual communes publish their own 2027 decisions, e.g. Nendaz https://www.nendaz.org/files/Decisions-fiscales-2027.pdf ("Prochaine indexation automatique à l'indice 173.58"). Until vs.ch fills the 2027 column, the best fallback is to carry over the 2026 values.
- Fortune: no indexation or rebate. The tariff is in the ESTV export.

### GE
| Year | LDIRPP income reduction | Centimes cantonaux + aide à domicile | Income tariff (art. 41 LIPP) | Fortune base tariff | Suppl. fortune tax rates (art. 59 al. 2) | GE index (base 102.9) |
|---|---|---|---|---|---|---|
| 2022 | 12 % | 47.5 + 1 | old (8 %–19 %) | old 1.75‰–4.50‰ | old 0.1125‰–1.35‰ | 104.1 (derived) |
| 2023 | 12 % | 47.5 + 1 | old | old | old | 106.2 (derived) |
| 2024 | 12 % | 47.5 + 1 | old | old | old | 108.7 (RCEPF 18.10.2023) |
| 2025 | 12 % | 47.5 + 1 | **new (7.3 %–18 %)** | **new 1.49‰–3.83‰** | **new 0.0956‰–1.1475‰** | 109.7 (derived) |
| 2026 | 12 % | 47.5 + 1 | new | new | new | 110.0 (RCEPF 8.10.2025) |
| 2027 | 12 % (no change found) | 47.5 + 1 | new | new | new | **110.5** (ge.ch, see below) |

- **LDIRPP 12 %** (art. 1: "L'impôt direct sur le revenu des personnes physiques, à l'exception des centimes additionnels communaux, est diminué de 12 %"). This is a standing law and the 2026 ESTV kb still cites it. The 2025 tax cut (LIPP amendment adopted 24.11.2024, in force 1.1.2025, note 34 in the LIPP history: "n.t. 41/1") **lowered the art. 41 income tariff (8–19 % → 7.3–18 %), not the 12 %**. The fortune tariffs (art. 59 al. 1 and 2) were cut from 2025 by the amendment of 4.11.2022 (note 27, "59/1 tableau, 59/2 tableau", in force 1.1.2025). The ESTV export already contains the correct base income and fortune tariff for each year (2022–2024 old, 2025+ new). Only the supplementary fortune tax and the 1.308 multiplier need code. The ESTV fixture rule "×1.308" is verified for 2026 only; for the other years it should hold because the law is unchanged, but this is not fixture-verified.
- **Centimes additionnels:** art. 2 al. 1–2 LCACant (loi du 13.09.2019): 47.5 + 1 for every year 2022–2027 (no amendment found; the ESTV factors show IncomeRateCanton = FortuneRateCanton = 147.5 in every year 2022–2027).
- **Supplementary fortune tax brackets:** they are the same bracket bounds as the base fortune tariff of the same year, plus one extra bound at 2 × the last base bound. The bounds equal round(LIPP bound × index_t / 102.9). Each tranche's maximum tax is rounded to 0.05; the published cumulative totals are the running sums.
  - The table below is computed from the repo's ESTV base fortune bounds for each year. The method reproduces the published RCEPF tables **exactly for 2024** (RCEPF 18.10.2023, https://www.lexfind.ch/tolv/234543/fr) and **for 2026** (RCEPF 8.10.2025 / kb ge-fr.pdf). 2022, 2023 and 2025 are computed, not read from the official text. Their bounds come from ESTV data and their rates from the law.
  - **2027:** the repo's staged ESTV 2027 GE data is a copy of the 2025 tariffs (income first bracket 18 649, fortune 118 399), which is not correct for 2027. ge.ch gives the 2027 ICC index as **110.5** (https://www.ge.ch/imposition-apres-depense/indexations-conventions-imposition-apres-depense: "2027 … 110.5", "2026 … 110.0"). The last column below is the table computed from 110.5. Treat it as an estimate until the 2027 RCEPF is published (not found on lexfind/silgeneve yet). The base income and fortune tariffs for 2027 also need re-indexing with 110.5/110.0.

Cells: start of tranche (fortune >) / cumulative tax at start / rate ‰
| tranche # | 2022 cum / ‰ | 2023 cum / ‰ | 2024 cum / ‰ | 2025 cum / ‰ | 2026 cum / ‰ | 2027 from staged ESTV data (= 2025 copy, wrong) | 2027 est. (index 110.5) |
|---|---|---|---|---|---|---|---|
| 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| 1 | 112,354 / 0 / 0.1125 | 114,621 / 0 / 0.1125 | 117,319 / 0 / 0.1125 | 118,398 / 0 / 0.0956 | 118,722 / 0 / 0.0956 | 118,398 / 0 / 0.0956 | 119,262 / 0 / 0.0956 |
| 2 | 224,707 / 12.65 / 0.1375 | 229,240 / 12.9 / 0.1375 | 234,637 / 13.2 / 0.1375 | 236,795 / 11.3 / 0.1169 | 237,443 / 11.35 / 0.1169 | 236,795 / 11.3 / 0.1169 | 238,522 / 11.4 / 0.1169 |
| 3 | 337,061 / 28.10 / 0.3000 | 343,861 / 28.65 / 0.3000 | 351,956 / 29.35 / 0.3000 | 355,193 / 25.15 / 0.2550 | 356,165 / 25.25 / 0.2550 | 355,193 / 25.15 / 0.2550 | 357,784 / 25.35 / 0.2550 |
| 4 | 449,415 / 61.80 / 0.3250 | 458,481 / 63.05 / 0.3250 | 469,273 / 64.55 / 0.3250 | 473,591 / 55.35 / 0.2763 | 474,886 / 55.50 / 0.2763 | 473,591 / 55.35 / 0.2763 | 477,044 / 55.75 / 0.2763 |
| 5 | 674,123 / 134.85 / 0.5250 | 687,722 / 137.55 / 0.5250 | 703,911 / 140.80 / 0.5250 | 710,387 / 120.80 / 0.4463 | 712,330 / 121.10 / 0.4463 | 710,387 / 120.80 / 0.4463 | 715,568 / 121.65 / 0.4463 |
| 6 | 898,830 / 252.80 / 0.5625 | 916,962 / 257.90 / 0.5625 | 938,548 / 264.00 / 0.5625 | 947,182 / 226.50 / 0.4781 | 949,772 / 227.05 / 0.4781 | 947,182 / 226.50 / 0.4781 | 954,090 / 228.10 / 0.4781 |
| 7 | 1,123,537 / 379.20 / 0.8000 | 1,146,202 / 386.85 / 0.8000 | 1,173,185 / 396.00 / 0.8000 | 1,183,977 / 339.70 / 0.6800 | 1,187,215 / 340.55 / 0.6800 | 1,183,977 / 339.70 / 0.6800 | 1,192,612 / 342.15 / 0.6800 |
| 8 | 1,348,245 / 558.95 / 0.8500 | 1,375,443 / 570.25 / 0.8500 | 1,407,821 / 583.70 / 0.8500 | 1,420,773 / 500.70 / 0.7225 | 1,424,658 / 502.00 / 0.7225 | 1,420,773 / 500.70 / 0.7225 | 1,431,134 / 504.35 / 0.7225 |
| 9 | 1,685,306 / 845.45 / 1.1250 | 1,719,304 / 862.55 / 1.1250 | 1,759,777 / 882.85 / 1.1250 | 1,775,966 / 757.35 / 0.9563 | 1,780,823 / 759.35 / 0.9563 | 1,775,966 / 757.35 / 0.9563 | 1,788,918 / 762.85 / 0.9563 |
| 10 | 3,370,612 / 2741.40 / 1.3500 | 3,438,608 / 2796.75 / 1.3500 | 3,519,554 / 2862.60 / 1.3500 | 3,551,932 / 2455.70 / 1.1475 | 3,561,646 / 2462.35 / 1.1475 | 3,551,932 / 2455.70 / 1.1475 | 3,577,836 / 2473.60 / 1.1475 |
