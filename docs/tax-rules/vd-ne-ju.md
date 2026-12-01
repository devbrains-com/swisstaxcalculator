# VD / NE / JU – official rules, formulas, validation (tax year 2026)

Scripts: `research/scripts/{common,vd,ne}.py` (read `data/fixtures/2026.json`, `data/parsed/2026/tarifs|factors`).
Downloaded sources: `research/vdneju/*.md`.

Result: **VD 192/192, NE 192/192, JU church 192/192** ESTV cases reproduced (±1.5 CHF) with the formulas below.

---------------------------------------------------------------------------------------------------
## VD (Vaud, canton 23)

### VD-1  Quotient familial + **cap on the child parts** (LI art. 43 al. 3) – VERIFIED (formula), PARTLY UNRESOLVED (2026 amount)

Legal text (LI VD, BLV 642.11, art. 43; https://www.lexfind.ch/tolv/249853/fr ; ESTV Feuille cantonale VD, Feb 2026, https://www.estv2.admin.ch/stp/kb/vd-fr.pdf):
- al. 1: rate-determining income = taxable income / total parts.
- al. 2: parts a) 1 single, b) 1.8 married, c) 1.3 single living alone with a child (NOT for concubins – IG 2025 says explicitly concubins never get 1.3), d) +0.5 per child.
- **al. 3: "La réduction du revenu déterminant pour le taux, octroyée selon l'alinéa 2, lettre d est plafonnée. La réduction ne peut excéder celle obtenue pour un enfant au niveau de 180'000 francs de revenu imposable; ce montant est augmenté de 20'000 francs par enfant supplémentaire."** Amounts indexed via art. 60 (rounded to 100).

Official mechanics: VD ACI "Instructions générales 2025" (https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/21001_2025.pdf, code 820 "Revenu déterminant pour le taux", "blocage des effets du quotient familial"). Married: 1.8 is never capped; only the child 0.5 parts are. Tables for 2025:

| children | threshold L_n (taxable income) | max deduction married (base 1.8) | single parent (1.3) | single w/o own household (1.0) |
|---|---|---|---|---|
| 1 | 212'900 | 25'713 | 45'491 | 70'967 |
| 2 | 236'500 | 46'925 | 79'097 | 118'250 |
| 3 | 260'100 | 65'682 | 107'184 | 156'060 |
| 4 | 283'700 | 82'953 | – | – |
| 5 | 307'300 | 99'257 | – | – |

All table values = `L_n * (1/b - 1/(b + 0.5n))` (e.g. 236'500·(1/1.8−1/2.8)=46'925).

**Formula**
```
b      = 1 (single, concubin), 1.8 (married/RP), 1.3 (single parent, own household)
L_n    = L1 + step*(n-1)                (2025: L1=212'900, step=23'600)
I      = floor100(taxable income)
if n == 0:        q = floor100(I / b)
elif I <= L_n:    q = floor100(I / (b + 0.5n))
else:             q = floor100(I / b - round(L_n*(1/b - 1/(b+0.5n))))
simple = tariff(q)/q * I                (rate method, unchanged)
```
(IG example: 300'000 married 4 kids: 166'666 − 82'953 = 83'713 → 83'700.)

**2026 amounts – UNRESOLVED.** The ESTV 2026 data are reproduced exactly (192/192) only with **L_2 = 223'200** for 2 children (fit: 223'100 → 189/192, 236'500 → 175/192, 236'800 → 175/192). The law (unchanged text) + indexation would give ≈ 236'800 (2026 index: tariff top 291'400→291'700; unofficial fbk-conseils.ch gives L1 2026 = 213'100). Official 2026 Instructions générales are not online yet (21001_2026.pdf → 404). The fixture only has 0/2 children, so L1 and step for 2026 cannot be separated (223'200 = e.g. 199'600+23'600 or 213'100+10'100). Recommendation: parametrize `{year: {L1, step}}`; for 2026 to match ESTV use L_2 = 223'200; add ESTV fixture cases with 1 and 3 children to pin L1/step.
Years: 2025 official 212'900/23'600. 2022–2024/2027 not looked up (indexed from 180'000/20'000 by the same factor as the art. 47 tariff; estimate = round100(180'000·top_bracket_year/246'300) – unverified).

### VD-2  **Maximum 30 %** of income for canton + commune (LICom art. 8 al. 1) – VERIFIED
Source: Loi sur les impôts communaux (BLV 650.11) art. 8 al. 1, quoted in ESTV Feuille cantonale VD 2026 ("Maximum d'imposition"); vd.ch "Impôt sur le revenu": "L'impôt cantonal et l'impôt communal ne peuvent excéder ensemble 30% du revenu imposable."
- "L'impôt cantonal et l'impôt communal ne peuvent excéder ensemble ... le 30% pour l'impôt sur le revenu, le 10‰ pour l'impôt sur la fortune".
- al. 3 (bouclier): canton+commune income+wealth tax ≤ 60 % of net income (+ fortune yield at least 1 % of fortune per LA 2026 art. 7); al. 3ter: wealth tax ≥ 3‰ after that. Not triggered in the fixtures.

**Formula** (after the cantonal reduction VD-3):
```
canton = simple * IncomeRateCanton% * (1 - reduction)
city   = simple * IncomeRateCity%
if canton + city > 0.30 * I:  k = 0.30*I/(canton+city); canton *= k; city *= k     (pro rata)
```
Analogous for wealth: canton+city fortune tax ≤ 10‰ of taxable fortune (not hit in fixtures: 12M → 7.4‰).
This explains single 1.2M Aigle: 248'582 + 111'418 = 360'000 = 30 % (Boulens with city 71.5: 242'332 + 117'668 = 360'000). Also explains why the simple tax differed per municipality.
Validity: long-standing LICom rule; in force 2022–2027 (text checked only in the 2026 Feuille).

### VD-3  Reduction of the cantonal income tax (LRIPP, BLV 642.12) – VERIFIED
Source: LRIPP art. 4 (https://www.lexfind.ch/tolv/258025/fr), ESTV Feuille cantonale 2026:
"L'impôt cantonal de base sur le revenu des personnes physiques est réduit de 4% pour l'année fiscale 2025 ... de 5% pour l'année fiscale 2026 à l'exception de l'impôt cantonal de base afférent aux revenus imposés selon les articles 48a et 49 LI."
- Applies to cantonal income tax only (not commune, not wealth, **not capital benefits art. 49 / liquidation gains art. 48a**).

| year | factor on cantonal income tax | source |
|---|---|---|
| 2022 | 1.00 | no LRIPP (in force 1.1.2024); 5-point motion was dropped (Le Temps 26.9.2023) |
| 2023 | 1.00 | idem |
| 2024 | 0.965 | LRIPP original 10.10.2023: −3.5 % from 2024 (Agefi/20min/Le Temps; law text version 2024 not scraped) |
| 2025 | 0.96 | LRIPP art. 4 al. 1 |
| 2026 | 0.95 | LRIPP art. 4 al. 2; ESTV fixture: canton/(simple·1.55) = 0.950 in all cases |
| 2027 | **0.88 on cantonal income AND wealth tax** (incl. art. 49 capital benefits) | Initiative "Baisse d'impôts pour tous" accepted 27.9.2026 (vd.ch results news 26643); law text (brochure vd.ch): "L'impôt cantonal sur le revenu et l'impôt cantonal sur la fortune ... tels que résultant des barèmes fixés aux art. 47, 49 et 59 LI et du coefficient annuel, sont chacun réduits de 12 %", in force 1 Jan of the year after the vote. The LRIPP 7 % planned for 2027 is cancelled (Conseil d'Etat 24.6.2026: LRIPP ends 31.12.2026 if initiative accepted). |

=> current repo value 2027: 0.95 is wrong; should be 0.88 (income + fortune + pension capital). Still pending: final ESTV 2027 data / Grand Conseil implementation details (Conseil d'Etat speaks of "mise en œuvre échelonnée" – refers to financing measures; the law itself says 12 % from 2027). Mark 2027 as "legally 12 %, not yet confirmed by ESTV".

### VD validation (python, `scripts/vd.py`, L_2=223'200, factor 0.95, 30 % cap)
192/192 cases match canton+city income tax (±1.5). Without 30 % cap: 168/192; factor 1.0: 32/192; no child cap: 166/192 (incl. 30 % cap).

| Location | rel | kids | income | canton ESTV | canton formula | city ESTV | city formula | old model canton |
|---|---|---|---|---|---|---|---|---|
| Aigle | s | 2 | 120,000 | 12189 | 12189 | 5463 | 5463 | 12189 |
| Aigle | s | 0 | 250,000 | 42443 | 42443 | 19024 | 19024 | 42443 |
| Aigle | s | 2 | 250,000 | 33922 | 33922 | 15204 | 15204 | 32919 |
| Aigle | s | 0 | 1,200,000 | 248582 | 248581 | 111418 | 111419 | 258918 |
| Aigle | s | 2 | 1,200,000 | 248582 | 248581 | 111418 | 111419 | 239458 |
| Aigle | m | 2 | 120,000 | 11382 | 11382 | 5102 | 5102 | 11382 |
| Aigle | m | 0 | 250,000 | 35819 | 35819 | 16055 | 16055 | 35819 |
| Aigle | m | 2 | 250,000 | 31244 | 31244 | 14004 | 14004 | 30544 |
| Aigle | m | 0 | 1,200,000 | 246941 | 246941 | 110683 | 110683 | 246941 |
| Aigle | m | 2 | 1,200,000 | 245023 | 245023 | 109824 | 109824 | 231970 |
| Aigle | c | 2 | 120,000 | 12761 | 12761 | 5720 | 5720 | 12761 |
| Aigle | c | 0 | 250,000 | 42443 | 42443 | 19024 | 19024 | 42443 |
| Aigle | c | 2 | 250,000 | 35784 | 35784 | 16039 | 16039 | 34638 |
| Aigle | c | 0 | 1,200,000 | 248582 | 248581 | 111418 | 111419 | 258918 |
| Aigle | c | 2 | 1,200,000 | 248581 | 248581 | 111419 | 111419 | 243951 |
| Aigle | rp | 0 | 250,000 | 35819 | 35819 | 16055 | 16055 | 35819 |
| Aigle | rp | 0 | 1,200,000 | 246941 | 246941 | 110683 | 110683 | 246941 |
| Boulens | s | 2 | 120,000 | 12189 | 12189 | 5919 | 5919 | 12189 |
| Boulens | s | 0 | 250,000 | 42443 | 42443 | 20609 | 20609 | 42443 |
| Boulens | s | 2 | 250,000 | 33922 | 33922 | 16471 | 16471 | 32919 |
| Boulens | s | 0 | 1,200,000 | 242332 | 242331 | 117668 | 117669 | 258918 |
| Boulens | s | 2 | 1,200,000 | 242332 | 242331 | 117668 | 117669 | 239458 |
| Boulens | m | 2 | 120,000 | 11382 | 11382 | 5527 | 5527 | 11382 |
| Boulens | m | 0 | 250,000 | 35819 | 35819 | 17393 | 17393 | 35819 |
| Boulens | m | 2 | 250,000 | 31244 | 31244 | 15171 | 15171 | 30544 |
| Boulens | m | 0 | 1,200,000 | 242331 | 242331 | 117669 | 117669 | 246941 |
| Boulens | m | 2 | 1,200,000 | 242331 | 242331 | 117669 | 117669 | 231970 |
| Boulens | c | 2 | 120,000 | 12761 | 12761 | 6196 | 6196 | 12761 |
| Boulens | c | 0 | 250,000 | 42443 | 42443 | 20609 | 20609 | 42443 |
| Boulens | c | 2 | 250,000 | 35784 | 35784 | 17376 | 17376 | 34638 |
| Boulens | c | 0 | 1,200,000 | 242332 | 242331 | 117668 | 117669 | 258918 |
| Boulens | c | 2 | 1,200,000 | 242332 | 242331 | 117668 | 117669 | 243951 |
| Boulens | rp | 0 | 250,000 | 35819 | 35819 | 17393 | 17393 | 35819 |
| Boulens | rp | 0 | 1,200,000 | 242331 | 242331 | 117669 | 117669 | 246941 |


---------------------------------------------------------------------------------------------------
## NE (Neuchâtel, canton 13)

### NE-1  Splitting 52 % – VERIFIED
LCdir NE (RSN 631.0, https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf) art. 40b ter / 40b quater al. 3: "Pour les époux vivant en ménage commun, ainsi que pour les contribuables veufs, séparés, divorcés et célibataires qui vivent en ménage commun avec des enfants, dont ils assument pour l'essentiel l'entretien, le revenu est frappé du taux correspondant au 52 % de son montant." ESTV Feuille NE: "52 % dès la période fiscale 2023".
- Formula: rate = tariff(q)/q with q = floor100(I·0.52) (identical results with I/1.9230769 → divisor 1/0.52 confirmed); applies to married/RP **and to any single/concubin with children** (ESTV c/s with 2 kids = married result).
- Years: 2020–2022: **55 %** (art. 40b, divisor 1.81818) → repo `data/parsed/2022/tarifs/13.json` has splitting 1.923 = probably wrong for 2022 (check ESTV 2022 export). 2023–2027: 52 %.
- Tariff note: art. 40b quater (top 13.86 % over 412'000) is for **periods 2024–2026**; art. 40b ter ("Périodes fiscales 2023 et dès 2027", top 14 %, 55'608 at 412'000) applies again **from 2027** (L du 2.12.2025). Repo 2027 staged tariff still has 13.86 % → likely wrong.

### NE-2  Child rebate CHF 200 on the cantonal tax – VERIFIED
LCdir art. 40c al. 1: "Pour chaque enfant mineur ou majeur poursuivant un apprentissage ou des études dont le contribuable assume pour l'essentiel l'entretien, il est déduit de l'impôt cantonal sur le revenu le montant de 200 francs. Ce montant est déduit de l'impôt direct cantonal dû déterminé conformément aux articles 3 et 40 (impôt de base multiplié par le coefficient d'impôt cantonal)." al. 2: split pro rata if several taxpayers support the child. Introduced by L du 30.5.2012, in force 1.1.2013 ("Périodes fiscales 2014 et suivantes" margin) – CHF 200 unchanged 2022–2027. Not applicable to expenditure-based taxation.
- Formula: `canton = max(0, simple·IncomeRateCanton% − 200·n)`; commune and church computed from the unreduced simple tax.

### NE-3  Church: 11 % of simple tax + CHF 10 base fee – VERIFIED (empirically), source non-legal
Concordats (CEE, RSN 181.10 art. 7/8): voluntary "contribution ecclésiastique", rate and terms set jointly by the churches, collected by the canton. Catholic church NE (https://cath-ne.ch/contribution-ecclesiastique/): "La contribution ecclésiastique représente le 11 % de l'impôt cantonal direct (ICD), auquel s'ajoute une taxe de base de CHF 10.-."
- Formula (fits ESTV): church income = simple tax (impôt de base, before the 200 rebate) × 11 % × member share (married: 1/2 per spouse who is a member); same for fortune. `taxesPersonnel = 10` per household if at least one member of roman/protestant/christ-catholic (also when the church rate is 0 – e.g. christ at Boudry – and also at income 0; married couple with two members: still 10, not 20).

### NE validation (`scripts/ne.py`): 192/192 (canton, city, church income, personal)
| Location | scenario | canton ESTV/formula | city ESTV/formula | church ESTV/formula | personal ESTV/formula |
|---|---|---|---|---|---|
| Boudry | s 0k 80,000 roman/other | 9985 / 9985 | 5476 / 5476 | 886 / 886 | 10 / 10 |
| Boudry | s 2k 80,000 other/other | 7008 / 7008 | 4063 / 4063 | 0 / 0 | 0 / 0 |
| Boudry | s 2k 80,000 roman/other | 7008 / 7008 | 4063 / 4063 | 657 / 657 | 10 / 10 |
| Boudry | s 0k 250,000 other/other | 41101 / 41101 | 22539 / 22539 | 0 / 0 | 0 / 0 |
| Boudry | s 0k 250,000 roman/other | 41101 / 41101 | 22539 / 22539 | 3646 / 3646 | 10 / 10 |
| Boudry | s 2k 250,000 other/other | 36160 / 36160 | 20049 / 20049 | 0 / 0 | 0 / 0 |
| Boudry | s 2k 250,000 roman/other | 36160 / 36160 | 20049 / 20049 | 3243 / 3243 | 10 / 10 |
| Boudry | m 0k 80,000 christ/other | 7408 / 7408 | 4063 / 4063 | 0 / 0 | 10 / 10 |
| Boudry | m 0k 80,000 other/other | 7408 / 7408 | 4063 / 4063 | 0 / 0 | 0 / 0 |
| Boudry | m 0k 80,000 roman/protestant | 7408 / 7408 | 4063 / 4063 | 657 / 657 | 10 / 10 |
| Boudry | m 2k 80,000 christ/other | 7008 / 7008 | 4063 / 4063 | 0 / 0 | 10 / 10 |
| Boudry | m 2k 80,000 other/other | 7008 / 7008 | 4063 / 4063 | 0 / 0 | 0 / 0 |
| Boudry | m 2k 80,000 roman/protestant | 7008 / 7008 | 4063 / 4063 | 657 / 657 | 10 / 10 |
| Boudry | m 0k 250,000 christ/other | 36560 / 36560 | 20049 / 20049 | 0 / 0 | 10 / 10 |
| Boudry | m 0k 250,000 other/other | 36560 / 36560 | 20049 / 20049 | 0 / 0 | 0 / 0 |
| Boudry | m 0k 250,000 roman/protestant | 36560 / 36560 | 20049 / 20049 | 3243 / 3243 | 10 / 10 |
| Boudry | m 2k 250,000 christ/other | 36160 / 36160 | 20049 / 20049 | 0 / 0 | 10 / 10 |
| Boudry | m 2k 250,000 other/other | 36160 / 36160 | 20049 / 20049 | 0 / 0 | 0 / 0 |
| Boudry | m 2k 250,000 roman/protestant | 36160 / 36160 | 20049 / 20049 | 3243 / 3243 | 10 / 10 |
| Boudry | c 0k 80,000 other/other | 9985 / 9985 | 5476 / 5476 | 0 / 0 | 0 / 0 |
| Boudry | c 0k 80,000 roman/other | 9985 / 9985 | 5476 / 5476 | 886 / 886 | 10 / 10 |
| Boudry | c 2k 80,000 other/other | 7008 / 7008 | 4063 / 4063 | 0 / 0 | 0 / 0 |
| Boudry | c 2k 80,000 roman/other | 7008 / 7008 | 4063 / 4063 | 657 / 657 | 10 / 10 |
| Boudry | c 0k 250,000 other/other | 41101 / 41101 | 22539 / 22539 | 0 / 0 | 0 / 0 |
| Boudry | c 0k 250,000 roman/other | 41101 / 41101 | 22539 / 22539 | 3646 / 3646 | 10 / 10 |
| Boudry | c 2k 250,000 other/other | 36160 / 36160 | 20049 / 20049 | 0 / 0 | 0 / 0 |
| Boudry | c 2k 250,000 roman/other | 36160 / 36160 | 20049 / 20049 | 3243 / 3243 | 10 / 10 |
| Boudry | rp 0k 80,000 other/other | 7408 / 7408 | 4063 / 4063 | 0 / 0 | 0 / 0 |
| Boudry | rp 0k 80,000 roman/other | 7408 / 7408 | 4063 / 4063 | 329 / 329 | 10 / 10 |
| Boudry | rp 0k 250,000 other/other | 36560 / 36560 | 20049 / 20049 | 0 / 0 | 0 / 0 |
| Boudry | rp 0k 250,000 roman/other | 36560 / 36560 | 20049 / 20049 | 1622 / 1622 | 10 / 10 |

---------------------------------------------------------------------------------------------------
## JU (Jura, canton 11)

### JU-1  Church tax = cantonal tax × church rate – VERIFIED
Loi concernant les rapports entre les Eglises et l'Etat (LREE, RSJU 471.1) art. 17 al. 1, quoted in ESTV Feuille cantonale JU (Feb 2026, https://www.estv2.admin.ch/stp/kb/ju-fr.pdf): "Les impôts ecclésiastiques sont perçus en pour cent des impôts de l'Etat fixés par taxation exécutoire : a) du revenu et de la fortune des personnes physiques ..." Rate fixed yearly by parishes (art. 18 LREE, art. 6 OIE RSJU 474.11). Long-standing (pre-2022), valid 2022–2027.
- Formula: `church_income = cantonTax_income × rate% × member share`, `church_fortune = cantonTax_fortune × rate%` (factors e.g. Boécourt roman 8, protestant 8.1; Montfaucon roman 11.3).
- Validation: 192/192 (income and fortune church tax) with canton-tax base; only 122/192 with a simple-tax base.

---------------------------------------------------------------------------------------------------
## Status summary
| rule | status |
|---|---|
| VD quotient cap formula (LI 43 al. 3, IG 2025 tables) | verified |
| VD 2026 cap amount (ESTV uses L_2=223'200; law+index suggests ≈236'800) | **unresolved** – need 1/3-child ESTV cases + IG 2026 |
| VD 30 % income cap canton+commune (LICom 8), pro rata | verified (10‰ fortune cap & 60 % bouclier: source only, not exercised) |
| VD LRIPP: 2024 3.5 %, 2025 4 %, 2026 5 %; 2022/23 none | 2025/2026 verified by law text; 2024 by press only |
| VD 2027: 12 % on cantonal income+fortune (initiative), LRIPP 7 % cancelled | law text verified (brochure); ESTV 2027 not yet |
| VD LRIPP excludes art. 48a/49 (capital benefits) in 2024–2026 | verified (law text) |
| NE 52 % (2023+), 55 % (≤2022) | verified |
| NE 2027 tariff reverts to art. 40b ter (top 14 %) | verified (law text) – repo 2027 data differ |
| NE CHF 200/child on cantonal tax (since 2013) | verified |
| NE church 11 % of simple tax + CHF 10 per household | empirically 192/192; source = church website (no legal text found) |
| JU church = cantonal tax × rate | verified |
