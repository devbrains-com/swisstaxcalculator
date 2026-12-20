# Romandie: FR (7), VD (23), VS (24), GE (8), NE (13), JU (11): pension capital and deductions, tax year 2026

Scripts (they read the repository files and change nothing in the repository):
- `research/romandie_scripts/cap.py` checks pension capital against `data/fixtures/capital/2026.json`. Run `python3 -I cap.py`.
- `research/romandie_scripts/ded.py` checks deductions against `data/fixtures/detailed/2026.json`. Run `python3 -I ded.py -v`.

Downloaded sources are in `research/romandie/` (FR Kantonsblatt, FR LICD, VS LF, VS RALF, ESTV conversion table, JU ADLI 2026), plus the earlier downloads in `research/vdneju/` (VD LI, NE LCdir, KB VD/NE/JU) and `research/vsge/` (GE LIPP, KB GE/VS, VS Déductions forfaitaires 2026).

The "KB" sources are the ESTV Feuilles cantonales, état février 2026: `https://www.estv2.admin.ch/stp/kb/<xx>-fr.pdf`.

## Summary of the verification

| canton | pension capital (canton/city/church values) | deduction entries | taxable income | taxable fortune |
|---|---|---|---|---|
| FR | **66/66** | 58/58 | 14/14 | 14/14 |
| VD | **66/66** | 54/60 (6 rent-deduction entries off by 1–4 CHF) | 9/14 (off by ≤4 CHF) | 14/14 |
| VS | **66/66** (uses ESTV quirk 2'440 instead of 2'450; with 2'450: 64/66) | 68/68 | 14/14 | 14/14 |
| GE | **66/66** | 64/64 | 14/14 | 14/14 |
| NE | **66/66** | 46/46 | 14/14 | 14/14 |
| JU | **66/66** | 76/76 | 14/14 | 14/14 |

I re-read the detailed fixture at the end: 364 cases, generatedAt 2026-12-02, 14 cases per canton. It has no new child ages yet, so the age limits flagged below are still untested.

Rounding: the cantonal flat rates for professional expenses (3 % or 20 %) are **truncated** to the franc (89'662 × 3 % = 2'689.86 → ESTV 2'689). This applies in all six cantons.

### Differences from the current implementation (`lib/taxes/pensionCapital/provider.ts`, "as of 2022")
- **FR**: from 2023 the deduction is 10'000, not 5'000 (art. 39 al. 2bis, ROF 2022_108 in force 1.1.2023). The canton coefficient (96 %) does **not** apply (art. 2 al. 2 LICD), so the cantonal tax is the scale amount × 100 %. The capital is rounded down to 100. The capital is exempt if it is ≤ 10'000.
- **VD**: the factor is **1/5** of the art. 47 rates (art. 49 al. 2), not 0.33. The quotient is **1.8 for spouses** (art. 49 al. 4) and 1 for everybody else in the fixtures. The 5 % LRIPP reduction does **not** apply to art. 49.
- **VS**: the annuity conversion is **50.77 ‰** (ESTV conversion table, man aged 65), not 6.8 %. The rate is computed with the indexed scale (173 % canton, commune-specific index), clamped to min 2 % / max 4 %. Then a family reduction of 2 % (max 2'450; ESTV uses 2'440) applies, on canton and commune separately.
- **GE**: 1/5 with **50 % rate splitting** for married people and single parents (art. 41 al. 2–4 apply through art. 45 al. 3). There is no rounding of the capital. Cantonal tax = simple × (1.475 × 0.88 + 0.01).
- **NE**: 1/4 of the scale with **52 % rate splitting** (art. 40bquater al. 3) for married people and single parents. The minimum is 2.5 %; when the minimum applies, ESTV takes it on the **unrounded** capital.
- **JU**: the own scale is correct. The capital is rounded down to 100. **Church = % of the cantonal tax** (not of the simple tax). ESTV puts concubins with children in the "others" scale.

---

### FR (Fribourg)

#### A. Pension capital
**Rule**
```
cap = capital − (10'000 if married/rp or single person (s or c) with children)        # art. 39 al. 2bis
cap = floor100(cap)                                                    # ESTV behaviour (no legal source found)
if capital ≤ 10'000: tax = 0   # art. 39 al. 4 says "< 10'000"; ESTV also exempts exactly 10'000
base = 1 % of the first 50'000, 2 % of the next 50'000, 3 % of the next 50'000, 4 % of the next 50'000, 5 % above
canton = base × 100 %          # art. 2 al. 2 LICD: fixed rates, no annual coefficient (IncomeRateCanton 96 is NOT used)
city   = base × IncomeRateCity %          # art. 3 al. 3 LICo: % of the "impôt cantonal de base"
church = base × IncomeRate<conf> %        # art. 16 LEE: % of the "impôt cantonal de base"; married: share per spouse
```
- **Legal basis**: LICD (RSF 631.1) art. 39, version in force since 1.1.2023 (ROF 2022_108). URL: https://bdlf.fr.ch/app/fr/texts_of_law/631.1 ; also KB FR https://www.estv2.admin.ch/stp/kb/fr-fr.pdf
  - Art. 39 al. 2: "L'impôt se monte à: a) 1 % pour les premiers 50'000 francs; b) 2 % pour les prochains 50'000 francs; c) 3 % pour les prochains 50'000 francs; d) 4 % pour les prochains 50'000 francs; e) 5 % pour tous les autres montants."
  - Al. 2bis: "Une déduction de 10'000 francs est accordée sur les prestations en capital versées à des personnes mariées vivant en ménage commun ou à des contribuables veufs, séparés, divorcés ou célibataires qui font ménage commun avec des enfants ou des personnes nécessiteuses et dont ils assurent pour l'essentiel l'entretien."
  - Al. 4: "… Les prestations en capital dont le total annuel net est inférieur à 10'000 francs sont exonérées d'impôt."
  - Art. 2 al. 2 LICD (KB): "Pour l'impôt sur les prestations en capital imposées séparément et l'impôt sur les gains immobiliers, les taux prévus par la présente loi sont fixes."
  - LCA2026 art. 1 al. 1: "… fixé à 96 % des taux prévus à l'article 37 al. 1 LICD." This covers art. 37 only, not art. 39.
  - LICo art. 3 al. 3: "Le coefficient des impôts communaux ordinaires est fixé en pour-cent de l'impôt cantonal de base correspondant." LEE art. 16 al. 1: same wording for church tax.
- **Changes 2022 → 2026**: art. 39 al. 2, 2bis and 4 were modified on 1.1.2023 (ROF 2022_108). The 2022 text was not downloaded. The repo's 2022 values (5'000 / 5'000) are consistent with the "before" state, but this is unverified.
- **Children**: none besides the single-parent deduction (m + 2 children = m).
- **Verification: 66/66** (canton/city/church). This includes c + 1 child (the 10'000 deduction applies to concubins with children too) and the floor100 effect (123'456 → 113'400 → 1'902).

#### B. Deductions
| deduction | rule | legal basis / quote / URL | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| professional expenses | 3 % of net salary, min 2'000, max 4'000, truncated | Art. 6 OFP (KB FR): "…3 % de son salaire net selon le certificat de salaire, mais au minimum 2000 francs et au maximum 4000 francs par an." | HauptErw_EK | yes (TXT_30/31) |
| travel expenses | actual cost, max 12'000 | Art. 27 al. 1 let. a LICD: "…jusqu'à concurrence de 12'000 francs" | Fahrkosten_EK | not in fixtures |
| meals | 3'200 / 1'600 | data only (KB FR: midday return trip "15 francs au maximum par jour ou 3200 francs par an") | VerpflOhneVerb_EK / VerpflMitVerb_EK | not in fixtures |
| side job | 20 %, min 800, max 2'400 | Art. 9 al. 1 OFP | NebenErw_EK | not in fixtures |
| health/accident premiums (K/U) | min(premiums, Σ flat amounts): adult 4'810, young adult in education 18–25 4'210, child up to 18 1'140. Life insurance (750/1'500) and savings interest (150/300) are separate, with no compensation between them | Art. 34 al. 1 let. g LICD; Art. 1 al. 1 OPAMA: "a) adultes : Fr. 4 810.- b) jeunes adultes en formation à charge (de 18 ans révolus à 25 ans) : Fr. 4 210.- c) enfants à charge (jusqu'à 18 ans révolus) : Fr. 1 140.-". ESTV applies the **sum** of the flat amounts as a global cap: 4×1'200 for minors passes even though 1'140 < 1'200, and 2 adult children 2×4'560 → 8'920 = 18'040 − 9'120 | KKLedig_EK 4'810, KKVerheiratet_EK 9'620, KKProMinderjKind_EK 1'140, KKProVolljKind_EK 4'210 (PrivVers*_EK, Sparzinsen*_EK not used by ESTV) | yes (TXT_466) |
| two earners | 500 | Art. 34 al. 2 LICD: "…un montant de 500 francs est déduit du produit du travail qu'obtient l'un des conjoints pour une activité indépendante de la profession … de l'autre" | ZweitVerdiener_EK | yes (TXT_34) |
| childcare | max 12'000 per child < 14 | Art. 34 al. 3 LICD | FremdBetr_EK | not in fixtures |
| child | 8'600 per child (9'600 from the 3rd); −100 per started 1'000 of net income above the limit 62'700 (+10'100 per additional child); min 7'100 (8'100 from the 3rd) | Art. 36 al. 1 let. a LICD (quoted in full in the KB / bdlf) | SozKinderAnzahl1Oder2_EK (min 7'100, max 8'600), SozKinderAnzahlUeber2_EK (8'100/9'600) | yes (TXT_53) |
| low income | no dependants: 4'100 if income ≤ 20'300, −200 per started 1'000 above. With dependants (married or children): 5'100 / 24'300, −200 per 1'000 | Art. 36 al. 2 let. a/b LICD: "…dont le revenu, après déduction des montants selon l'alinéa 1 ci-dessus, n'excède pas 20'300 francs. La déduction est réduite de 200 francs pour chaque tranche de 1000 francs de revenu en plus". **ESTV deviates**: ESTV takes the net income *before* the al. 1 child deductions (c[5]: 46'483 → 500 matches ESTV; after child deductions it would be 2'300) | not in ESTV data | yes with the ESTV base |
| married / single-parent "5'000" (TXT_102 / TXT_104) | these are **fortune** deductions (TF = 300'000 − 5'000), not income deductions: families 105'000 if net fortune ≤ 125'000, −20'000 per started 35'000; singles 55'000 / 75'000, −10'000 per 25'000 | Art. 61 al. 1, 2 LICD (KB FR): "…il est déduit 105 000 francs lorsque la fortune nette n'excède pas 125 000 francs. Cette déduction est réduite de 20 000 francs pour chaque tranche de 35 000 francs…" | not in ESTV data (VERMOEGENSSTEUER items empty) | yes (taxable fortune 14/14) |
| pillar 3a | federal limits | – | S3aMax_* | – |

Open points (FR):
- **Rounding of the capital down to 100: NOT FOUND** in law. It is ESTV behaviour.
- ESTV exempts a capital of exactly 10'000 (law: "< 10'000").
- The low-income base deviates from the law (see the table).
- 2027 (ASF 2026_078, in force 1.1.2027) raises the child, low-income and fortune deductions (child 9'100/10'100, min 7'500/8'500, limit 66'000 + 10'600; low income 4'300/21'400 and 5'400/25'600; fortune 110'600/131'600, 57'800/79'000). Source: https://www.fr.ch/de/document/593036 , https://bdlf.fr.ch/app/de/change_documents/6082

---

### VD (Vaud)

#### A. Pension capital
**Rule**
```
q      = 1.8 if married/rp else 1          # art. 49 al. 4 (s+children with 1.3 not covered by fixtures)
I      = floor100(capital); det = floor100(I / q)
simple = tariff_art47(det) / det × I / 5   # art. 49 al. 2: one fifth of the art. 47 rates
canton = simple × IncomeRateCanton %       # NO LRIPP 5 % reduction (LRIPP art. 4 excludes art. 48a/49), 30 % cap irrelevant
city   = simple × IncomeRateCity %
church = none (VD factors 0)
```
- **Legal basis**: LI (BLV 642.11) art. 49, https://www.lexfind.ch/tolv/249853/fr ; KB VD https://www.estv2.admin.ch/stp/kb/vd-fr.pdf
  - Al. 2: "L'impôt est calculé sur la base de taux représentant le cinquième des taux d'imposition inscrits à l'article 47."
  - Al. 3: "Les déductions prévues aux articles 37, alinéa 1, lettre k, 39, 40 et 42 ne sont pas autorisées."
  - Al. 4 (KB): "Les prestations touchées par les époux vivant en ménage commun s'additionnent pour la détermination du taux d'imposition. Le quotient familial des époux sans enfant (art. 43) leur est applicable."
  - LRIPP art. 4 (https://www.lexfind.ch/tolv/258025/fr, quoted in KB): "…réduit … de 5% pour l'année fiscale 2026 à l'exception de l'impôt cantonal de base afférent aux revenus imposés selon les articles 48a et 49 LI."
- **Children**: no effect (m + 2 children = m; c + 1 child uses q = 1).
- **Changes**: 2027 brings a 12 % reduction of the cantonal income and wealth tax that **includes art. 49** ("…tels que résultant des barèmes fixés aux art. 47, 49 et 59 LI … sont chacun réduits de 12 %"; see `vdneju.md` VD-3). The 2022–2025 history of art. 49 was not checked (NOT FOUND).
- **Verification: 66/66.**

#### B. Deductions
| deduction | rule | legal basis / quote / URL | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| professional expenses | 3 %, min 2'000, max 4'000 | KB VD "Extrait du Tableau des principales déductions 2026: 3 % du revenu net: Fr. 2'000.– au minimum, Fr. 4'000.– au maximum" | HauptErw_EK | yes |
| side job | 20 %, 800–2'400 | same table | NebenErw_EK | – |
| insurance premiums + savings interest | premiums (net of subsidies) up to 5'000 single / 9'900 married + 1'300 per child with a 0.5 part; savings interest up to 1'600 / 3'300 + 300 per child; overall max 6'600 / 13'200 | Art. 37 al. 1 let. g LI (KB, amounts 2026): "…4'800 (5'000) francs … 9'600 (9'900) francs … La déduction est augmentée de 1'300 francs pour chaque enfant…" | KKPrivVersLedig_EK 5'000, KKPrivVersVerheiratet_EK 9'900, KKPrivVersProKind_EK 1'300, Sparzinsen*_EK 1'600/3'300/300 | yes (TXT_459; m[19,22] capped 12'500) |
| two earners | 1'700 | Art. 37 al. 2 LI: "…un montant de 1'500 (1'700) francs est déduit…" | ZweitVerdiener_EK | yes |
| childcare | max 15'200 per child < 14 | Art. 37 al. 1 let. k LI, art. 3 al. 3 RIFam | FremdBetr_EK | – |
| renter deduction | rent above 20 % of net income, max 6'800. Rent counted at most 11'100 single, 13'700 married or single parent, +3'700 per child | Art. 39 LI (KB, amounts indexed 2025, still valid in 2026 according to the ESTV data): "La valeur locative ou le loyer net … qui excède 20% de son revenu net, peut être déduit jusqu'à concurrence de 5'700 (6'800) francs au maximum. … ne peut pas excéder 9'360 (11'100) … 11'520 (13'700) … augmentés de 3'120 (3'700) francs pour chaque enfant…" | MaxAbzMiete_EK 6'800, AbzMietePauschalLedig_EK 11'100, AbzMietePauschalVerheiratet_EK 13'700, AbzMietePauschalKind_EK 3'700 | **partly**. ESTV's assumed rent is not a legal amount. Best fit: rent = 25 % of net salary (capped), residual ≤ 3.85 CHF in 6 of 9 entries (cap cases m[8,12] = 21'100 and m 4 children = 6'800 are exact) |
| low income | D = 17'000 (+5'700 married, +3'200 single parent, +3'500 per child), income limit D + 99; −100 per started 200 above | Art. 42 LI (KB 2026): "Une déduction supplémentaire de 16'000 (17'000) francs est accordée au contribuable dont le revenu net, diminué des éventuelles déductions prévues aux articles 37, alinéa 1, lettre k, 39 et 40, n'excède pas 16'099 (17'099) francs. …augmentées de 5'300 (5'700) … 3'000 (3'200) … 3'300 (3'500)… réduite de 100 francs pour chaque tranche de revenu de 200 francs…" **ESTV deviations**: (1) the base does **not** subtract the art. 39 rent deduction; (2) concubins with children also get the +3'200 (c[5]/c[12]: 12'300; with the law it would be 7'500) | SozBeschEKledig_EK 17'000, SozBeschEKverheiratet_EK 22'700, SozBeschEKAlleinerzMitK_EK 23'700, SozBeschEKKind_EK 3'500 | yes with the ESTV behaviour |
| family deduction | married 1'300, single parent 2'800, per child 1'000, for net income ≤ 126'400; −100 per started 2'100 up to 164'200, then −100 per started 1'000. Concubins get only the 1'000 per child | Art. 42a LI (KB 2026), quoted with amounts 1'300 / 2'700 (2'800) / 1'000 / 116'000 (126'400) / 2'000 (2'100) / 150'000 (164'200) | SozVerheiratet_EK 1'300, SozKindAlleinerzieher_EK 2'800, SozminderjKinder_EK 1'000, SozFamAbzugSchwellwertAus1_EK 126'400, …Aus2_EK 164'200 | yes (TXT_462) |
| child deduction | none (quotient familial, art. 43) | – | – | yes (canton 0) |
| fortune | no social deduction (TF = fortune) | – | – | yes |

Open points (VD): the rent assumption is ESTV-internal, ±4 CHF. The age limits for "enfant … en apprentissage ou aux études" are untested.

---

### VS (Valais)

#### A. Pension capital
**Rule** (canton with index 173 %; commune with its own index and coefficient, Brig-Glis 176 % / 1.00)
```
A    = floor100(capital × 50.77/1000)          # annuity = ESTV conversion table, man aged 65 (fit: 5.06 %–5.08 %)
x    = A / (1.1^floor((p−100)/10) × (1 + ((p−100) mod 10)/100))   # de-indexation, same as the ordinary tax (vsge.md VS.1)
rate = percent of the base FREIBURG table at x (canton table / GEMEINDE table)
rate = min(max(rate, 2 %), 4 %)
tax  = capital × rate (× commune coefficient for the commune)
if married/rp or with children: tax −= min(2 % × tax, 2'450)    # ESTV uses 2'440 (see below); canton and commune separately
church = % of the communal tax (Brig-Glis: 0)
```
- **Legal basis**: LF (RS 642.1) art. 33b, https://lex.vs.ch/app/fr/texts_of_law/642.1 ; KB VS https://www.estv2.admin.ch/stp/kb/vs-fr.pdf
  - Art. 33b al. 1: "…L'impôt est calculé au taux qui serait applicable s'il était servi des prestations périodiques, mais, au moins, au taux minimum prévu et, au plus, au taux maximum de 4 pour cent. … Les déductions sociales prévues aux articles 31, 31a et 32 ne sont pas autorisées."
  - Al. 4: "Pour les contribuables mariés vivant en ménage commun et pour les contribuables veufs, séparés, divorcés ou célibataires qui font ménage commun avec des enfants … l'impôt dû est réduit de 2 pour cent, mais au maximum de 2'340 francs."
  - Indexation (art. 236 LF): "…Il en va de même des montants minimum et maximum des articles 32 alinéa 3, 33b alinéa 4 et 178 alinéa 3."
  - VS "Déductions forfaitaires 2026" (https://www.vs.ch/documents/d/scc/deductions-forfaitaires-2026): "Art. 33b al. 4 déd. p/couple prestations en cap. | 2'450 | 2'451.45 | 2'450 | 2'450"
  - Minimum rate: the lowest scale rate is 2 % (LF art. 32 al. 1: "entre 2 pour cent et 14 pour cent").
  - Conversion table: "Tabelle zur Umrechnung von Kapitalleistungen in lebenslängliche Renten / Tableau pour convertir en rentes viagères les prestations en capital, Werte ab dem Jahr 2005" (ESTV), age 65: "| 65 | 50.77 | 46.67 |" (man | woman), https://www.bag.admin.ch/dam/de/sd-web/2RP-VXIjbal3/tabelle-zur-umrechnung-von-kapitalleistungen-in-lebesnlaengliche-renten.pdf . The VS calculator https://taxcalculator.apps.vs.ch/home/benefit asks for age and sex, so VS uses an age/sex table.
- **Verification: 66/66** with 2'440. With the official 2'450: 64/66 (m 5'000'000: 197'550 vs ESTV 197'560, canton and city). With the repo's 6.8 % conversion: 50/66.
- **Changes**: the maximum is 2'340 in the law; indexed to 2'450 from 2025 (2027: 2'485 according to the Déductions forfaitaires 2027). The annuity method has been unchanged since at least 2022 (not verified per year).
- Open points: **NOT FOUND**: an official VS document naming the conversion table and the default age/sex. 50.77 ‰ is inferred from ESTV results plus the ESTV table. The 2'440 instead of 2'450 is an ESTV discrepancy.

#### B. Deductions
| deduction | rule | legal basis / quote / URL | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| professional expenses | 3 %, min 2'000, max 4'000 | KB VS (Guide 2025): "3 % du salaire net, min. Fr. 2'000.- max. Fr. 4'000.-" | HauptErw_EK | yes |
| side job | 20 %, 800–2'400 | Déductions forfaitaires 2026 | NebenErw_EK | – |
| insurance + savings | max 3'800 single / 7'600 married + 1'130 per child (no extra when without pillar 2/3a) | Art. 29 al. 1 let. g LF (2026): "…7'600 francs pour les personnes mariées vivant en ménage commun, de 3'800 francs pour les autres contribuables et de 1'130 francs par enfant…" | KKSparLedig*_EK 3'800, KKSparzVerh*/KKSparVerh*_EK 7'600, KKSparProKind_EK 1'130 | yes (TXT_49) |
| two earners | lower earned income, max 7'000 | Art. 29 al. 2 LF: "…un montant maximum de 7'000 francs au plus est déduit du produit du travail le plus bas…" | ZweitVerdiener_EK | yes |
| own childcare | 3'130 per child < 14 (law 3'000, indexed) | Art. 29 al. 1 let. l LF; Déductions forfaitaires 2026: "déduction pour la garde de ses propres enfants | … | 3'130" | EigenBetr_EK 3'130 | yes (TXT_58) |
| third-party childcare | max 10'000 per child < 14, not cumulative with own care | Art. 29 al. 1 let. l LF | FremdBetr_EK | – |
| child | up to 6 years 7'860; 6–16 years 8'940; from 16 years 11'930; +1'240 per child from the 3rd | Art. 31 al. 1 let. b LF (base amounts 7'510 / 8'560 / 11'410 / 1'200); 2026 amounts from Déductions forfaitaires 2026: "jusqu'à 6 ans 7'860 · 6 ans jusqu'à 16 ans 8'940 · dès 16 ans 11'930 · déduction suppl. dès 3 enfants 1'240". ESTV ages: ≤6 → 7'860, 7–16 → 8'940, 17 → 11'930, adults → 11'930 | SozKinderAlterUnter7_EK, SozKinderAlterZwischen7und16_EK, SozKinderAltervon17Jahren_EK, SozvolljKinder_EK, SozZusKinderabzugAbAnzahl3_EK | yes (TXT_454/455/456/457/453) |
| low income (singles without children, not concubins) | 21'250 if net income ≤ 21'250, −2'125 per started 1'580, 0 above 35'470 | Art. 32 al. 3 let. b/c LF (KB): "…une déduction sur le revenu net imposable de 20'000 (21'250) francs … se réduit de 2'000 (2'125) francs par tranches de 1'500 (1'580) francs … La déduction tombe dès que le revenu net imposable dépasse 33'500 (35'470) francs; c) … pas accordées aux personnes vivant en union libre"; table in Déductions forfaitaires 2026 | not in ESTV data | yes (TXT_461) |
| family rebate on the tax | 35 %, min 680, max 4'900 (tax, not income) | Art. 32 al. 3 let. a LF (see `vsge.md` VS.2) | – | – |
| fortune | 45'000 single without children; 90'000 couples / with children | Art. 59 LF; Déductions forfaitaires 2026: "Célibataires, veufs ou divorcés sans enfants 45'000 · Couples, veufs/veuves/divorcés avec enfants 90'000" | SozLedigOhneKinder_VM 45'000, SozVerheiratet_VM 90'000, SozAlleinerzieher_VM 90'000 | yes (TXT_102/103/104) |

Open points (VS): the age limits at exactly 6 and 16 ("jusqu'à 6 ans", "dès 16 ans") follow ESTV naming (≤6, 7–16, 17+) and are untested at 16.

---

### GE (Genève)

#### A. Pension capital
**Rule**
```
if married/rp or with children: si = 2 × tariff_art41(capital / 2)     # art. 41 al. 2–4 rate splitting, reserved by art. 45 al. 3
else:                            si = tariff_art41(capital)
si     = si / 5                                                   # art. 45 al. 2
canton = si × 1.475 × 0.88 + si × 0.01                            # same as ordinary income (vsge.md GE.1)
city   = si × IncomeRateCity %;  church = si × IncomeRate<conf> %
no rounding of the capital (ESTV); floor100 gives 58/66
```
- **Legal basis**: LIPP (rsGE D 3 08) art. 45, https://silgeneve.ch/legis/data/rsg_d3_08.htm ; KB GE https://www.estv2.admin.ch/stp/kb/ge-fr.pdf
  - Al. 2: "L'impôt est calculé sur la base du taux représentant le cinquième du barème inscrit à l'article 41."
  - Al. 3: "Pour déterminer ce taux, les diverses prestations … sont additionnées. Il en va de même des prestations touchées par les époux vivant en ménage commun. L'application de l'article 41, alinéas 2 à 4, demeure réservée."
  - Al. 4: "Les déductions sociales prévues aux articles 39 et 40 ne sont pas autorisées."
- **Verification: 66/66.**

#### B. Deductions (amounts: RCEPF, indexed for 2026, quoted in KB GE)
| deduction | rule | legal basis / quote | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| professional expenses | 3 % of salary after AHV/BVG contributions, min 641, max 1'817 | Art. 29 al. 2 LIPP; Art. 6 al. 2 RCEPF: "…s'élève à 641 francs* au minimum et à 1 817 francs au maximum. *Montants applicables pour la période fiscale 2026." | HauptErw_EK | yes |
| travel | max 536 | Art. 6 al. 1 RCEPF: "…s'élève à 536 francs*" | Fahrkosten_EK | – |
| health/accident premiums | actual premiums up to 2 × the cantonal average premium per age class | Art. 32 let. a LIPP: "…à concurrence d'un montant équivalant … au double de la prime moyenne cantonale … par classe d'âge des assurés" | KKDurchschnittsprämieErw_EK 17'520, …JungErw_EK 13'063, …Mindjhrg_EK 4'147 | yes (TXT_500 = 4'560 per adult, also adult children, + 1'200 per minor; caps not reached) |
| life insurance + savings | 2'352 single / 3'528 married + 962 per dependant (×2 / ×1.5 without pillar 2/3a) | Art. 31 let. d LIPP; Art. 8 RCEPF (quoted in KB) | PrivVersSparLedigMitBVGS3a_EK 2'352, PrivVersSparzVerhMitBVGS3a_EK 3'528, PrivVersSparProKind_EK 962, Fakt*_EK | not used by ESTV (no entry) |
| two earners | 1'054 | Art. 36 LIPP; Art. 10 RCEPF: "…s'élève à 1 054 francs*" | ZweitVerdiener_EK | yes |
| childcare | max 26'392 per child < 14 | Art. 35 LIPP (25'000) / RCEPF (26'392) | FremdBetr_EK | – |
| family dependants (child) | 13'698 per full dependant (10'536 with childcare deduction); 6'849 per half | Art. 39 LIPP; Art. 13 al. 1 RCEPF: "a) 13 698 francs* pour chaque charge de famille; …réduit à 10 536 francs*" | SozKind_EK 13'698 | yes (TXT_53) |
| AVS/AI pensioner deduction | table in art. 40 LIPP | Art. 40 LIPP | – | – |
| fortune | single 87'872; married / single parent 175'743; per dependant 43'936 | Art. 58 LIPP; Art. 16 al. 1 RCEPF (quoted in KB) | SozLedigOhneKinder_VM, SozVerheiratet_VM, SozAlleinerzieher_VM, SozKind_VM | yes (TXT_101/102/103/104). ESTV gives concubins with children the 175'743 |

---

### NE (Neuchâtel)

#### A. Pension capital
**Rule**
```
I = floor100(capital)
rate = tariff(I×0.52)/(I×0.52 rounded down to 100) if married/rp or with children (art. 40bquater al. 3) else tariff(I)/I
if rate/4 ≥ 2.5 %: simple = I × rate/4
else:              simple = capital × 2.5 %         # ESTV takes the minimum on the UNROUNDED capital (c 123'456 → 3'086.40)
canton = simple × IncomeRateCanton % (no 200 child rebate: art. 42 let. c, b)
city   = simple × IncomeRateCity %;  church = simple × IncomeRate<conf> % (no 10 CHF fee)
```
- **Legal basis**: LCdir (RSN 631.0) art. 42, état 1.1.2026, https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf ; KB NE https://www.estv2.admin.ch/stp/kb/ne-fr.pdf
  - Art. 42: "…soumises à un impôt annuel entier calculé sur la base d'un taux représentant le quart du barème déterminant pour l'impôt sur le revenu, cela sous les trois réserves suivantes: a) le taux de l'impôt de base ne peut être inférieur à 2,5%; b) les déductions générales et les déductions sociales ne sont pas accordées; c) aucune réduction supplémentaire du taux n'est accordée."
  - Art. 40bquater al. 3 (periods 2024–2026): "Pour les époux vivant en ménage commun, ainsi que pour les contribuables veufs, séparés, divorcés et célibataires qui vivent en ménage commun avec des enfants … le revenu est frappé du taux correspondant à 52% de son montant." The barème is in art. 40bquater (2024–2026); art. 40bter applies from 2027.
- **Verification: 66/66.** Without the unrounded-minimum detail: 64/66.

#### B. Deductions
| deduction | rule | legal basis / quote | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| professional expenses | 3 %, min 2'000, max 4'000 (Instructions: 10 % if net salary < 20'000) | Art. 29 al. 3 RELCdir (KB): "3% du salaire net, au minimum, par an Fr. 2.000.–, au maximum, par an Fr. 4.000.–" | HauptErw_EK | yes |
| insurance + savings | 2'500 single / 4'900 married, +25 % without pillar 2/3a contributions, +800 per dependant | Art. 36 al. 1 let. g LCdir: "…jusqu'à concurrence d'un montant global de 4.900 francs pour les contribuables mariés … 2.500 francs pour les autres contribuables; ces montants sont augmentés de 25% pour les contribuables qui ne versent pas de cotisations selon les lettres e et f. Ils sont augmentés de 800 francs pour chaque personne…" | KKSparLedigMitBVGS3a_EK 2'500, KKSparLedigOhneBVGS3a_EK 3'125, KKSparzVerhMitBVGS3a_EK 4'900, KKSparVerhOhneBVGS3a_EK 6'125, KKSparProKind_EK 800 | yes (TXT_49; s 20'000 without BVG: 3'125) |
| two earners | 25 % of the lower earned income, max 1'200 | Art. 36 al. 2 LCdir | ZweitVerdiener_EK (25 %, 1'200) | yes |
| childcare | up to the parents' share under LAE | Art. 36 al. 3 LCdir | FremdBetr_EK 20'400 | – |
| low income | al. 1 (married, and single parents per law): 3'800, −200 per started 1'000 above 48'000; al. 2 (others): 2'100, −100 per started 1'000 above 26'000 | Art. 38 LCdir (état 1.1.2026, quoted above). **ESTV deviations**: (1) single parents (s + children) are treated under **al. 2** (s[3]: 300 matches ESTV; al. 1 cannot produce 300); (2) the base is the income **before** the art. 36 let. g insurance deduction (s[3]: 43'423 → 300; after insurance it would be 600) | not in ESTV data | yes with the ESTV behaviour |
| child | 0–4 years 6'200; 4–14 years 6'700; over 14 years 8'200 | Art. 39d al. 1 LCdir (KB): "a) un montant de 6.200 francs* pour chaque enfant âgé de 0 à 4 ans; b) … 6.700 francs* … de 4 ans à 14 ans; c) … 8.200 francs* … de plus de 14 ans. *Dès la période fiscale 2023." | SozKinderAlterUnter4_EK 6'200, SozKinderAlterZwischen4und13_EK 6'700, SozKinderAlterUeber14_EK 8'200 | yes (TXT_53) |
| dependant | 3'100 | Art. 39d al. 2 LCdir | SozvolljKinderAusserHaus_EK 3'100 | – |
| child rebate on the tax | 200 per child (cantonal tax) | Art. 40c LCdir | – | – |
| fortune | no social deduction | – | – | yes |

Open points (NE): the law/ESTV deviations on art. 38 (see the table). Age exactly 4 or 14 is untested (the ESTV ids suggest <4, 4–13, >14; 14 itself is ambiguous).

---

### JU (Jura)

#### A. Pension capital
**Rule**
```
scale (art. 35 al. 1 people = married/rp and single parents; ESTV: concubin + children = "others"):
  married/single parent: 0.9 % of the first 56'700, 1.1 % of the next 56'700, 1.3 % above
  others:                1.1 % / 1.3 % / 1.7 %
simple = scale(floor100(capital))
canton = simple × IncomeRateCanton %;  city = simple × IncomeRateCity %
church = canton × IncomeRate<conf> %          # church tax is a % of the cantonal tax
```
- **Legal basis**: LI (RSJU 641.11) art. 37; ADLI 2026 (RSJU 641.111.24) art. 2, https://rsju.jura.ch/fr/viewdocument.html?idn=20113&id=39355&v=1&Download=1&Fn=641.111.24_01.01.2026.pdf ; KB JU https://www.estv2.admin.ch/stp/kb/ju-fr.pdf
  - ADLI 2026 art. 2: "…contribuables au sens de l'article 35, alinéa 1 : 0,9 % pour les 56 700 premiers francs*; 1,1 % pour les 56 700 francs* suivants; 1,3 % au-delà; – contribuables au sens de l'article 35, alinéa 2 : 1,1 % pour les 56 700 premiers francs*; 1,3 % pour les 56 700 francs* suivants; 1,7 % au-delà."
  - KB: "Les déductions prévues à l'article 34 ne sont pas octroyées." "(53 600 → 56 700)* Montant sujet à indexation, reste inchangé pour l'année fiscale 2026."
- **Changes**: the tranches were 53'600 in 2020–2022, 55'000 in 2023, 55'900 in 2024 and 56'700 for 2025–2026 (ADLI of each year; history 2010–2026: [legal register](../legal-references.md#pension-capital-versions-20102026)).
- **Church base**: `vdneju.md` JU-1 (church tax = cantonal tax × rate), confirmed here: s 250'000 roman → 840 = 10'497 × 8 %.
- **Rounding** down to 100: ESTV behaviour (no legal source found).
- **Verification: 66/66.**

#### B. Deductions (2026 amounts = ADLI 2026, unchanged from 2025)
| deduction | rule | legal basis / quote | ESTV item id | reproduces ESTV |
|---|---|---|---|---|
| professional expenses | 20 % of net salary, max 4'100 (truncated) | Art. 24 LI / ADLI 2026: "a) 20 % par les contribuables qui exercent une activité principale, mais au maximum 4 100 francs*" | HauptErw_EK (20 %, 4'100) | yes (TXT_506/508) |
| side job | 20 %, 800–2'400 | Art. 14 al. 1 OFDP | NebenErw_EK | – |
| insurance + savings | married 6'800, others 3'400; + 3'400 per young person in education from the year after the 18th birthday; +1'020 per child; +790 if the taxpayer or a spouse pays no pillar 2/3a contributions (ESTV: 790 per spouse without contributions, so 8'380 when both have none) | Art. 31 let. d LI / ADLI 2026: "…jusqu'à concurrence de 6 800 francs* pour les contribuables mariés … et de la moitié de ce montant pour les autres contribuables; ces montants sont augmentés pour les jeunes en formation, dès l'année qui suit leur 18ème anniversaire, du même montant que celui déterminant pour les autres contribuables; de 1 020 francs* par enfant à charge et de 790 francs* lorsque le contribuable ou l'un des conjoints … ne verse pas de cotisations selon les lettres a et b." | KKSparLedigMitBVGS3a_EK 3'400, KKSparLedigOhneBVGS3a_EK 4'190, KKSparzVerhBeideMitBVGS3a_EK 6'800, KKSparzVerhEineOhneBVGS3a_EK 7'590, KKSparzVerhBeideOhneBVGS3a_EK 8'380, KKSparProminderjKind_EK 1'020, KKSparProvolljKind_EK 3'400 | yes (TXT_49) |
| two earners | 2'700 | Art. 32 al. 2 LI / ADLI 2026 | ZweitVerdiener_EK | yes |
| childcare | max 10'600 per child < 14 | Art. 32 al. 1 let. g LI / ADLI | FremdBetr_EK | – |
| married | 3'700 | Art. 34 al. 1 let. i: "3 700 francs* pour les époux qui vivent en ménage commun" | SozVerheiratet_EK | yes (TXT_57 cantonal) |
| single parent with earned income | 2'700 (s + children; ESTV: not for concubins) | Art. 34 al. 1 let. h: "2 700 francs* aux personnes veuves, divorcées, séparées ou célibataires qui exercent une activité lucrative et tiennent ménage indépendant avec leurs enfants à charge…" | SozAlleinerzieher_EK | yes (TXT_61) |
| single (TXT_60 1'800) | ESTV grants 1'800 to every single person without children | Art. 34 al. 1 let. b only covers "les personnes divorcées ou séparées qui tiennent ménage indépendant, sans enfant à charge, tout en disposant du droit d'accueillir chez elles leurs enfants mineurs". Let. a is repealed ("…"). **ESTV goes beyond the law** for unmarried people without children | SozLedig_EK 1'800 | yes (ESTV behaviour) |
| child | 5'700 per child; 6'400 per child from three children (all children) | Art. 34 al. 1 let. d: "5 700 francs* pour chaque enfant jusqu'à 18 ans révolus ou qui fait un apprentissage ou des études …; ce montant est porté à 6 400 francs* par enfant à partir de trois enfants à charge" | SozKinderAnzahl1Oder2_EK 5'700, SozKinderAnzahlUeber2_EK 6'400 | yes (4 children: 4 × 6'400 = 25'600) |
| education away from home | up to 10'600 / 3'000 / 2'700 | Art. 34 al. 1 let. e | SozKinderAuswAusbildung_EK | – |
| dependant | 2'400 | Art. 34 al. 1 let. f | SozvolljKinderAusserHaus_EK 2'400 | – |
| fortune | married 57'000; others and per child 28'500 | Art. 47 LI / ADLI 2026 art. 3: "a) 57 000 francs* pour les couples mariés …; b) la moitié de ce montant pour les autres contribuables et pour chaque enfant à charge…" | SozVerheiratet_VM, SozLedigMitOhneKinder_VM, SozKind_VM | yes (TXT_101/102/103) |

Open points (JU): the 1'800 single deduction has no legal basis beyond divorced/separated people with visiting rights.

---

## Things the current deduction code (`lib/taxes/deduction/index.ts`) needs, per canton (ids from the ESTV data files)
- **FR**: health premiums are capped by the sum of the OPAMA amounts (KK*_EK). Child deduction is income-dependent (SozKinderAnzahl1Oder2_EK / Ueber2_EK as min/max, limit 62'700 + 10'100: not in data). Low-income deduction (art. 36 al. 2, not in data). Fortune deduction (art. 61, not in data).
- **VD**: KKPrivVers*_EK caps; rent deduction (AbzMiete*_EK, MaxAbzMiete_EK, needs a rent input or the ESTV 25 % default); low income (SozBeschEK*_EK); family deduction (SozVerheiratet_EK, SozKindAlleinerzieher_EK, SozminderjKinder_EK, SozFamAbzugSchwellwertAus1/2_EK).
- **VS**: age-banded child deductions (SozKinderAlter*_EK, SozvolljKinder_EK, SozZusKinderabzugAbAnzahl3_EK); EigenBetr_EK; low income (table, not in data); fortune *_VM.
- **GE**: SozKind_EK; KK premiums uncapped in practice; fortune *_VM incl. SozKind_VM.
- **NE**: age-banded SozKinderAlter*_EK; KKSpar caps with/without BVG; low income (art. 38, not in data).
- **JU**: SozLedig_EK / SozAlleinerzieher_EK / SozVerheiratet_EK; SozKinderAnzahl*_EK (6'400 for all children when there are ≥ 3); KKSpar caps incl. 790 per spouse without pillar 2/3a and 3'400 per adult child; fortune *_VM.
