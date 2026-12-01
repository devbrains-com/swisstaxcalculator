# FR / SO / GR / TI – legal rules vs implementation (tax years 2022–2027)

Sources downloaded to `research2/frsogrti/` (ESTV Kantonsblätter `kb_*.md`, TI LT `ti_lt.md`, law texts
`so_law.txt`, `gr_law.txt`, `fr_law.txt` from `research2/rounding/law/`, FR official barèmes and the FR
official calculator in `frsogrti/dl/`). Official cantonal calculators were probed (not ESTV):
`frsogrti/ti_calc.py` (www4.ti.ch calcolatore IORS), `frsogrti/gr_probe.py` (gr.ch Steuerrechner).
The FR official calculator (`fr.ch/document/583511`, XLSM) was read formula by formula.

Fixture note: the 2026 fixture only contains incomes that are multiples of 100 and fortunes that are
multiples of 1'000, so rounding rules cannot be checked against it.

## Summary of gaps

| # | Canton | Gap | Size | Does ESTV apply it? |
|---|---|---|---|---|
| 1 | TI | 2026 and 2027 income tariffs (single and married) in the ESTV export are shifted by +100 CHF. The law and the official TI calculator use the 2025 brackets | 2–14 CHF simple tax (×(1+communal multiplier)): 120k single +13.08, 1.2M +14.00 | no (ESTV export error) |
| 2 | FR | Income rate: the official barème uses fixed steps per 100 CHF class (rounded up to 1e-4), not a linear interpolation to the next row. Married people and single parents: rate of floor100(income/2) on the single barème, with a minimum rate of 1 % | up to about 0.013 pp of the rate (≈2–3 CHF simple tax, e.g. married 25k: canton 693.77 vs 690.91) | no (ESTV interpolates linearly) |
| 3 | FR 2022, 2024 | Married people and single parents with income between 5'200 and 10'399 (2022: 5'100–10'199): the minimum rate of 1 % applies. Our code computes 0 because 2022/2024 have only one table with splitting 2 and the 'tax' method is used. 2022 single, income 5'100–5'199: 0 instead of 51 | 52–104 CHF simple tax | unknown (2022/2024 not in the fixtures) |
| 4 | SO 2026 | § 44 Abs. 1: "Für Einkommen ab 319'900 beträgt die Steuer 10,50% des gesamten Einkommens". The ESTV row has taxes 33'590.5 (the cumulative value), but 10.5 % × 319'900 = 33'589.5, so the tax is +1 CHF simple (married +1.9) | about 1 CHF simple tax (≈3 CHF total) | no (fixture: 131'041 vs law 131'040) |
| 5 | GR | Fortune must not be rounded to 1'000: no legal rounding rule, and the official GR calculator does not round (500'500 → simple 770.875) | ≤ 999 × 2.15 ‰ ≈ 2.15 CHF simple tax | ESTV rounds (according to our code comment) |
| 6 | TI | Art. 49a LT wealth tax brake (cap at 60 % of taxable income, on request) | only for large fortunes with low income | no |
| 7 | SO | § 249 Abs. 3 StG: church tax shares of families with mixed confessions (2/3, 1/3, 1/2) depend on the children's confession | share 1/2 vs 2/3 or 1/3 | no (ESTV always uses 1/2 per member spouse) |
| 8 | GR | Art. 64 lit. h: 1.7 ‰ of the whole fortune above 677'980. The bracket table gives 0.0017·F − 0.11 | 0.11 CHF | ESTV uses the bracket table (≈0.1 CHF difference vs the GR calculator) |

Nothing new was found for NE or JU.

---

## TI (Ticino, canton 21)

### TI-1  Income tariff Art. 35 LT – GAP for 2026/2027 (ESTV export shifted by 100 CHF)
- Law (LT, RL 640.100, Art. 35 cpv. 1/2, version in force 1.1.2026, DE 7.10.2026, BU 2026 330;
  https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580):
  "fino a fr. 12'500 0.160 % → 20.00; da fr. 12'600 a fr. 17'400 5.232 % → 276.40; … da fr. 227'900 a
  fr. 380'600 14.040 % → 46'888.10; da fr. 380'700 in avanti 14.000". The tax column is the tax at the
  **upper bound** of each category (276.40 = 20 + (17'400 − 12'500) × 5.232 %; the effective rate
  1.588 % = 276.40 / 17'400). Cpv. 3: "Le frazioni di reddito inferiori a 100 franchi non sono
  computate" (so incomes are rounded down to 100, which is implemented).
- The 2026 law brackets are identical to 2025. Only the top category rate changes, according to
  Art. 309g/309h (2025 14.5 %, 2026 14 %, 2027 13.5 %, 2028 13 %, 2029 12.5 %; from 2028 for married
  people and from 2030 for everyone it is an "aliquota effettiva massima").
- ESTV export 2026 (and the staged 2027): `(12500, 0, 0.16), (12600, 20, 5.232), (17500, 276.4, …), …,
  (380700, 46888.1, 14)`. Every threshold is 100 too high, so ESTV(x) = law(x − 100). Exports 2022–2025
  are correct (2025: `(12400,0),(12500,20),(17400,276.4)`).
- Verification with the official TI calculator (calcolatore IORS, Manno, 2026):

  | case | official simple tax | law formula | ESTV/our code |
  |---|---|---|---|
  | single 25'000 | 643.45 | 643.42 | 639.49 |
  | single 120'000 | 11'334.50 | 11'334.48 | 11'321.40 (fixture 11'321) |
  | single 1'200'000 | 161'604.00 | 161'604.10 | 161'590.10 |
  | married 25'000 | 211.00 | 210.97 | 206.61 |
  | married 120'000 | 9'062.90 | 9'062.82 | 9'050.17 |
  | married 1'200'000 | 162'506.40 | 162'506.50 | 162'492.50 |
  | single 12'500 | 20.00 | 20.00 | 0 |

  The 2025 and 2026 results are identical (11'334.50), and 2022 matches ESTV (11'705.15).
- **Fix:** for TI 2026 and 2027, subtract 100 from the `amount` of every income-tariff row with
  `taxes > 0`, and from the zero row before it (12'500 → 12'400, 20'400 → 20'300). Equivalently, use the
  2025 thresholds with the top rate of the year.
- Minor point: the official calculator rounds the rate to 4 decimals (aliquota 9.4454 %) and the tax to
  0.05 CHF (< 0.05 CHF).

### TI-2  Married tariff / single parents – implemented
- Art. 35 cpv. 2: married people, and widowed, separated, divorced or unmarried persons ("nubili e
  celibi") living with minor children or children in education up to age 28, get the separate tariff.
  This includes cohabiting parents. It is a separate tariff, not a divisor, and comes from the export.
- Because of the transitional top rate (14 %) and the 14.65 % married bracket, married couples pay more
  than single persons above about 1M CHF. This is in the law and the official calculator confirms it.

### TI-3  Fortune Art. 49 – implemented
- "fino a fr. 200'000 1.000 ‰ → 200 …"; cpv. 2: "La sostanza inferiore a 200'000 franchi è esente";
  cpv. 3: "Le frazioni di sostanza inferiori a 1'000 franchi non sono computate". The ESTV export is
  correct (500'000 → 910, matching the official calculator; 200'000 → 200).

### TI-4  Art. 49a "Freno all'imposta sulla sostanza" – GAP (modelable approximately; ESTV: not applied)
- "Le imposte cantonali e comunali sul reddito e sulla sostanza sono ridotte, su richiesta del
  contribuente, al 60 per cento del reddito imponibile complessivo. Ai fini di questo calcolo, il
  provento netto della sostanza è fissato ad almeno l'1 per cento della sostanza netta." cpv. 2bis
  (since 2024): "Il reddito imponibile complessivo non può essere inferiore all'1 per cento della
  sostanza netta." cpv. 3: "Lo sgravio è imputato sull'imposta sulla sostanza e ripartito
  proporzionalmente tra Cantone e Comuni".
- Formula (with taxable income Y and taxable fortune F as a proxy for net wealth):
  `base = (year >= 2024) ? max(Y, 0.01·F) : Y`, `cap = 0.6·base`,
  `total = cantonIncome + cityIncome + cantonFortune + cityFortune`. If `total > cap`, reduce the
  fortune taxes (canton and city proportionally) by `min(total − cap, cantonFortune + cityFortune)`.
  Church and personal tax are not included. Exact modelling would need the wealth yield and the net
  (not taxable) fortune, so this is an approximation. The fixtures do not trigger it.

### TI-5  Personal tax Art. 290 LT – implemented
- "L'imposta personale ammonta a 40 franchi l'anno. I coniugi devono ciascuno l'intera imposta
  personale." (applies from age 18; communal tax, Art. 274 lit. d). The official TI calculator notes:
  "L'imposta comunale viene incassata direttamente dal Comune il quale preleva anche l'imposta personale
  (art. 290 LT)".

### TI-6  Cantonal coefficient – in the factors
- Art. 1b: 100 %; Art. 300a: 97 % for 2020–2023. The factors contain 97 (2022/23) and 100 (2024+).

### TI-7  Church – not modelable
- No church tax collected by the state for natural persons (ESTV church rates are 0). The evangelical
  parishes may levy an "imposta di culto" (DIC 643.100). Its rate is set by each parish and is not part
  of the export.

---

## FR (Fribourg, canton 7)

### FR-1  Income rate Art. 37 al. 1 LICD – GAP (official barème ≠ linear interpolation)
- Law (LICD 631.1, Art. 37 al. 1): "L'impôt sur le revenu est fixé par classes, selon un barème détaillé
  établi par le Service cantonal des contributions et comprenant les taux suivants: de 1,0000 à 4,1598 /
  de 5200 à 17'499; de 4,1745 à 6,2031 / de 17'500 à 31'399; … 13,5000 de 207'100 et au-delà". Al. 4:
  "Les fractions de revenu sont arrondies aux 100 francs inférieurs."
- Official barème "valable dès l'année 2023 – Etat au 01.01.2026" (https://www.fr.ch/document/491766)
  and the official calculator (https://www.fr.ch/document/583511, sheet "Calculateur", cells C31:F42,
  formula H13) compute:
  `rate(x) = r_b + ((floor100(x) − b) / 100) · step_b`
  with band starts b / r_b = the export rows, and
  `step_b = ceil_1e-4((r_next − r_b) / ((b_next − b)/100))`.
  - 2023–2027 steps: 0.0259, 0.0147, 0.0108, 0.0069, 0.0064, 0.0036, 0.0032, 0.0030, 0.0023, 0.0015.
  - 2022 (barème dès 2011, https://www.fr.ch/document/434626, bands 5'100/17'300/…/203'900): 0.0261,
    0.0149, 0.0110, 0.0069, 0.0065, 0.0036, 0.0033, 0.0030, 0.0023, 0.0016.
  - The ceil rule reproduces all 4'091 (2023) and 4'028 (2022) table rows and the law's end-of-band
    rates (e.g. 1 + 122 × 0.0259 = 4.1598).
  - Above the last row the rate is 13.5 % of the whole income (implemented).
- The linear interpolation used by our code and by ESTV gives 4.14869 % at 17'400 instead of 4.1598 %.
  The maximum deviation is 0.0111 pp (single) and 0.0129 pp (married).
- Married people and single parents, Art. 37 al. 3: "est frappé au taux correspondant à 50 % de ce
  revenu. Le taux minimal de l'impôt reste applicable." The official calculator (J13) uses
  `rate_m(x) = (5200 ≤ floor100(x) < 10400) ? 1 : rate(floor100(floor100(x)·0.5))` (2022: 5'100 /
  10'200). The tax is the full income times this rate. All 4'091 married rows equal
  single_rate(floor100(x/2)).
- Fixture check (Châtillon, canton 96 %):

  | case | ESTV | linear (ours) | official |
  |---|---|---|---|
  | single 25'000 | 1'266 | 1'265.97 | 1'266.48 |
  | married 25'000 | 691 | 690.91 | 693.77 |
  | married 60'000 (simple tax difference) | | | −2.10 |

  ESTV follows the linear interpolation, so ESTV deviates from the official barème.
- **Fix:** add a per-year step table for FR (or compute the steps with the ceil rule from the export
  rows). Compute the married / single-parent rate from the single table at floor100(x/2), with a
  minimum of 1 % from the first threshold on. Optionally round the official tax to 0.05.

### FR-2  Minimum rate for married people / single parents in 2022 and 2024 – GAP (code bug)
- The 2022 and 2024 exports contain only one income table (`group ALLE`, `splitting: 2`), so the default
  'tax' splitting is used: tax(floor100(x/2)) × 2. This is 0 for x/2 below the first threshold, but the
  law gives 1 % ("Le taux minimal de l'impôt reste applicable").
  - 2024: married 5'200–10'399 → 1 % (52–104 CHF simple tax).
  - 2022: 5'100–10'199.
- 2022 export rows start `(0,1),(5100,1)`. `calculateTaxesByTypeFreiburg` returns 0 at exactly 5'100
  (last row amount 0), so a single person with income 5'100–5'199 pays 0 instead of 51 (barème 2011:
  "5'100 1.0000 Fr. 51.00").
- FR-1 (rate formula plus married rule) fixes both cases.

### FR-3  Minimum tax CHF 50 (2014–2022/23) – not modelable / abolished
- Barème 2011–2022 header: "Dès 2014, si, par l'effet des déductions sociales, le revenu imposable est
  inférieur au seuil d'imposition de 5'100.-, un impôt minimal de 50.- s'applique." The official
  calculator's change log says: "Suppression de l'impôt minimal de 50.- selon décision du TC du
  23.01.2024". The rule depends on the income before social deductions, so it cannot be modelled from
  taxable income. It is not in LICD 2025.

### FR-4  Fortune Art. 62 – implemented
- Brackets 0.5/1.1/1.8/2.5/3.1/3.5/3.7 ‰, and 2.9 ‰ above 1'200'000. Al. 2: "Les fractions de fortune
  sont arrondies au millier inférieur." This matches the export and the official calculator (I16).
  Al. 3 (−40 % for unlisted shares) cannot be modelled.

### FR-5  Coefficients – in the factors
- LCA 2026 art. 1: 96 % income, 100 % fortune (all years in the export: 96/100).
  LICo art. 3–4: communal coefficient in % of the "impôt cantonal de base" (simple tax), the same for
  income and fortune.

### FR-6  Church tax – implemented
- LEE art. 16: "Le coefficient des impôts ecclésiastiques est fixé en pour-cent de l'impôt cantonal de
  base correspondant" (max 20 %). The base is the simple tax (before the 96 % coefficient). The official
  calculator uses `FLOOR(base·coef/100, 0.05)` for income and fortune separately. The fixture matches
  with half per spouse in mixed marriages (Châtillon married roman/protestant 928).

### FR-7  Personal tax – none (LICo art. 3 lists only income and fortune).

---

## SO (Solothurn, canton 18)

### SO-1  Divisor 1.9 (§ 44 Abs. 2 StG) – implemented (exact)
- "Für die Bestimmung des Steuersatzes wird das gesamte Einkommen durch den Divisor 1,9 geteilt
  a) für in ungetrennter Ehe lebende Steuerpflichtige, b) für verwitwete, getrennt lebende, geschiedene
  und ledige Steuerpflichtige, die mit Kindern … zusammen leben …, c) für verwitwete Steuerpflichtige im
  Jahr des Todes des Ehegatten und in den beiden darauf folgenden Jahren." (BGS 614.11)
- This is a rate method: rate(x/1.9) × x. Without rounding it is identical to tax(x/1.9) × 1.9, which
  is our 'exact' method. The law contains no rounding of the divided income or of the rate.

### SO-2  Top rate § 44 Abs. 1 – GAP 2026 (export inconsistency)
- "Für Einkommen ab 310'000 (indexed 2026: 319'900) Franken beträgt die Steuer 10,50% des gesamten
  Einkommens." The ESTV 2026 export row is `(319900, taxes 33590.5, 10.5 %)`. The cumulative tax of the
  indexed brackets is 33'590.5, but 10.5 % × 319'900 = 33'589.5. For x ≥ 319'900 our code (and ESTV)
  computes 0.105·x + 1.
  - Fixture Egerkingen single 1.2M: ESTV canton 131'041. Law: 126'000 × 1.04 = 131'040.
  - Married: ESTV 131'042, law 131'040.
  - 2022–2025 rows are consistent (32'550).
- **Fix:** for SO, when the rate-determining income is ≥ the last threshold, simple tax =
  10.5 % × that income (generic option: "last row is a flat rate on the whole amount").
- Note: the staged 2027 SO tariff equals the unindexed 2022–2025 tariff (310'000/32'550), while 2026 is
  indexed. Re-check it when ESTV publishes 2027 (§ 45 requires yearly indexation; there is no
  adjustment after negative inflation).

### SO-3  Rounding – no legal rule (implementation "no rounding" is consistent)
- StG/VVStG contain only the indexation rounding (§ 45 Abs. 1: "Die Beiträge sind auf 100 Franken auf-
  oder abzurunden" – tariff steps, not taxable income). There is no rounding provision for taxable
  income (§ 44) or fortune (§ 72). The SO tax administration refers to the ESTV calculator as its own
  calculator (so.ch → "Steuerrechner der ESTV"), and ESTV does not round. Keep it as is, but change the
  documentation from "no legal source found" to "law contains no rounding rule; the canton uses the
  ESTV calculator".

### SO-4  Personal tax § 73 – implemented
- "Jede volljährige Person … entrichtet eine Personalsteuer von 30 Franken." § 2 Abs. 1/3 / § 3:
  Einwohner-, Bürger- and Kirchgemeinden may levy a personal tax. § 250 Abs. 3: only the domicile
  commune. The amounts per municipality and parish are probed from ESTV (Hüniken married christ/other =
  90 = 2 × 40 + 10 parish).

### SO-5  Church tax with mixed confessions § 249 Abs. 3 – GAP (needs the children's confession; ESTV: 1/2)
- "Besteht eine Familie aus Angehörigen verschiedener Konfessionen, so wird die Steuerpflicht von
  Ehegatten und Kindern unter 16 Jahren wie folgt geteilt:
  a) zwei Drittel der ganzen Steuer zahlen ein Ehegatte und Kinder, wenn der andere Ehegatte einer
     andern oder keiner Konfession angehört;
  b) die Hälfte … ein Ehegatte, wenn der andere Ehegatte einer anderen oder keiner Konfession angehört
     und keine Kinder vorhanden sind; ebenso Verwitwete, Getrennte, Geschiedene und Ledige, deren
     Kinder einer andern oder keiner Konfession angehören, und umgekehrt;
  c) einen Drittel …, wenn der andere Ehegatte und die Kinder einer andern oder keiner Konfession
     angehören;
  d) ein Drittel … für Kinder unter 16 Jahren …, wenn nur sie der Konfession angehören."
- ESTV uses 1/2 per member spouse, also with children (Egerkingen married christ/other with 2 children:
  760 = 1/2 of 1'520).
- Formula with children (n > 0), assuming the children follow spouse A:
  `share_A = 2/3, share_B = 1/3`.
  Single parent whose children have a different confession (or none): `1/2`.
  Not modelable without a children-confession input. Options: keep the ESTV 1/2 rule and document
  it, or add an input.

### SO-6  Fortune § 72 – implemented (1.3 ‰ of the whole fortune from 3M; the export is consistent:
cumulative 3'900 = 1.3 ‰ × 3M).

---

## GR (Graubünden, canton 10)

### GR-1  Divisor 1.9 (Art. 39 Abs. 2/3 StG) – implemented (exact), confirmed by the official GR calculator
- "Zur Ermittlung des Steuersatzes von gemeinsam steuerpflichtigen Ehegatten wird das steuerbare
  Einkommen durch den Divisor von 1.9 geteilt." Abs. 3: also for persons living with children or
  persons in need ("Der Konkubinatspartner gilt nicht als unterstützungsbedürftige Person").
  (BR 720.000)
- gr.ch Steuerrechner 2026, Chur, married:
  - 120'000 → 7'119.50 (ours 7'119)
  - 120'050 → rate 6.450406 %, which equals tax(120'050/1.9) × 1.9 / 120'050 exactly (no rounding of
    income or divided income)
  - 1'200'000 → 119'874.95 (fixture 119'875)

### GR-2  Income rounding – no rounding (implemented; now with evidence)
- StG Art. 4 only rounds indexed deductions ("Die Abzüge sind auf 100 Franken … aufzurunden"). There is
  no rounding rule for taxable income in StG. The official GR calculator computes single 100'050 →
  simple 7'987.435 (= exact; with rounding it would be 7'982.085).

### GR-3  Fortune rounding – GAP (our code rounds to 1'000; the official GR calculator does not)
- No rounding rule in StG (Art. 63/64). gr.ch Steuerrechner 2026 single, fortune 500'500: rate
  1.5402 ‰, canton 709.20 → simple 770.875 = bracket tax of exactly 500'500. With rounding to 500'000
  the simple tax would be 769.80.
- **Fix:** add GR to `fortuneNotRounded`. According to the existing code comment, ESTV rounds GR fortune,
  so this would be an ESTV deviation. Evidence: official cantonal calculator plus the absence of a
  legal rule.

### GR-4  Top rates "für das gesamte steuerbare Einkommen/Vermögen" – income OK, fortune 0.11 CHF
- Art. 39 Abs. 1 lit. t: "11,0 % für das gesamte steuerbare Einkommen, wenn dieses Fr. 716 000.–
  (780 440.–) übersteigt" – the export row 780'441 / 85'848.51 handles it.
- Art. 64 Abs. 1 lit. h: "1,7 ‰ für das gesamte steuerbare Vermögen, wenn dieses Fr. 622 000.–
  (677 980.–) übersteigt". The export's last bracket (0.17 % marginal) gives 1'152.46 + 0.0017·(F −
  677'980) = 0.0017·F − 0.11. The GR calculator gives exactly 1.7 ‰·F (680'000 → canton 1'063.50; ours
  1'063.40). Fix (optional): for GR fortune > 677'980 (2025+ value) use 0.0017·F.

### GR-5  Church tax – implemented
- GKStG Art. 3 / 24: "Einkommens- und Vermögenssteuer in Prozenten der einfachen Kantonssteuer". The
  Kultussteuer (Art. 3 Abs. 2 lit. d StG) applies only to legal persons. Mixed marriages: the fixture
  matches half per spouse.

### GR-6  Personal tax – none (GKStG Art. 2 lists no personal tax; Fraktionssteuern of some
fractions are not modelled; the GR calculator also ignores them).

---

## NE / JU re-check
Nothing new: no additional rules were found beyond `research/vdneju.md` (NE 52 %, 200 CHF per child,
church 11 % + 10; JU church in % of the cantonal tax).

## Status overview

| Rule | Status |
|---|---|
| TI Art. 35 tariffs 2026/2027 shifted (+100) | **gap** (ESTV export error) |
| TI Art. 35 cpv. 3 rounding 100, Art. 49 cpv. 3 rounding 1'000 | implemented |
| TI Art. 309g/h top rate 14 % (2026) / 13.5 % (2027) | in the export |
| TI Art. 49a wealth tax brake | gap (approximation possible, on request; ESTV does not apply it) |
| TI Art. 290 personal tax 40 per person | implemented |
| FR Art. 37 al. 1 barème steps (ceil 1e-4 per 100 CHF class) | **gap** (ESTV interpolates) |
| FR Art. 37 al. 3 married/single parents = rate at floor100(x/2), minimum 1 % | **gap** (2022/2024 bug; 2023/25–27 interpolation) |
| FR Art. 37 al. 4 income /100, Art. 62 al. 2 fortune /1'000 | implemented |
| FR minimum tax 50 (2014–2022) | not modelable (depends on deductions), abolished after TC 23.01.2024 |
| FR church = coefficient × impôt cantonal de base | implemented |
| SO § 44 Abs. 2 divisor 1.9 (rate) ≡ exact | implemented |
| SO § 44 Abs. 1 flat 10.5 % ≥ 319'900 (2026) | **gap** (≈1 CHF simple) |
| SO no rounding | consistent (no legal rule; canton uses the ESTV calculator) |
| SO § 73 personal tax 30 + municipal/parish | implemented (probed) |
| SO § 249 Abs. 3 church shares with children | gap / not modelable without the children's confession |
| GR Art. 39 divisor 1.9 exact, no income rounding | implemented, confirmed by the GR calculator |
| GR fortune not rounded | **gap** (code rounds to 1'000) |
| GR Art. 64 lit. h 1.7 ‰ on the whole fortune | gap 0.11 CHF (optional) |
