# Personal tax (Personal-/Kopfsteuer), 2022-2027: research and data

Generated 2026-12-01. Per-year data files: `research2/personalTaxes/<year>.json`, in the same format as `data/raw/2026/personalTaxes.json`. They cover all locations of the 11 cantons with a personal tax (ZH, LU, UR, NW, SO, SH, TI, VD, VS, GE, NE) for that year's `data/parsed/<year>/locations.json`. Cantons without a personal tax are left out (the 2026 probe also contains BE, AG, FR, GR and JU, all with 0).
Downloaded sources are in `research2/personal/` (so/, vd/, misc/). The scripts that produced the files are in `research2/scripts/` (so_parse.py, vd_parse.py, vd_map.py, gen.py, verify*.py).

Legend: **OFF** = taken from an official document for that exact year. **LAW** = flat amount set in cantonal law, confirmed by the ESTV brochures 2022-2025 (2026 and 2027: no brochure yet, and no amendment found). **ESTV** = only the ESTV calculator shows it (no official document found). **REUSED** = the 2026 probe value copied to another year.

## 1. Canton table (identical 2022-2027 unless noted)

| Canton | Amount (CHF) | Married | Church component | Legal basis | 2022 | 2023 | 2024 | 2025 | 2026 | 2027 |
|---|---|---|---|---|---|---|---|---|---|---|
| ZH | 24 municipal, mandatory | per person (§199 Abs. 2) | none | StG ZH §§187, 199, 200; StV §65 | LAW | LAW | LAW | LAW | LAW (probe 24/48 ✓) | LAW, assumed unchanged |
| BE, SZ, OW, GL, ZG, FR, BS, BL, AR, AI, SG, GR, AG, TG, JU | none | - | - | ESTV brochures 2022-2025 | - | - | - | - | - | - |
| LU | 50 cantonal (70% canton, 30% municipality) | per household (§230 Abs. 3) | none | StG LU §§230-232 | LAW | LAW | LAW | LAW | LAW ✓ | LAW, assumed |
| UR | 70 municipal + **30 church** (members of a recognised Landeskirche) | per household (Art. 59 Abs. 1) | +30 (all 3 confessions, as in the probe) | StG UR Art. 1, 59 | LAW | LAW | LAW | LAW | LAW ✓ | LAW, assumed |
| NW | 50 cantonal (goes to the political municipality) | per household (Art. 58 Ziff. 1) | none | StG NW Art. 57-60 | LAW | LAW | LAW | LAW | LAW ✓ | LAW, assumed |
| SO | **30 cantonal** + optional municipal amount (0-50) + optional Kirchgemeinde amount | per person (§37 Abs. 1 VVStG) | Kirchgemeinden may levy one (§2 Abs. 3 StG); no official list | StG SO §§1, 2, 5, 73; VVStG §37 | OFF (municipal) | OFF | OFF | OFF | OFF | 2026 values reused (2027 edition not published yet) |
| SH | 30 canton + 30 municipality = 60 | per household (Art. 50 Abs. 2) | none | StG SH Art. 2, 50; StV §34 | LAW | LAW | LAW | LAW | LAW ✓ | LAW, assumed |
| TI | **40** municipal, mandatory | **per person** (Art. 290 cpv. 3) | none | LT TI Art. 274 lett. d, 290 (in force since 2016) | LAW | LAW | LAW | LAW | LAW (**probe: 20 in 96 municipalities, see §4**) | LAW |
| VD | 0-10 municipal, optional (arrêté d'imposition) | 50% exemption per spouse → couple 2×5 = amount for a single person (household in effect) | none | LICom Art. 1 al. 1 let. f, Art. 21 | inferred (see §3) | OFF | OFF | OFF | OFF ✓ | OFF (table 2027, partly provisional) |
| VS | **2022-2024: 12 to 24, mandatory** ("La commune perçoit … de 12 francs à 24 francs"). **From 2025: optional, up to 24** ("peut percevoir … jusqu'à 24 francs") | per household (one spouse exempt; 2022-24 wording "les femmes mariées", 2025 wording "un des conjoints") | none | LF VS Art. 175 al. 1 let. a, Art. 177, Art. 232 al. 1 let. a (set by the conseil municipal) | ESTV 24 | ESTV 24 | ESTV 24 | ESTV 24 | ESTV 24 (Evolène: OFF 20) | as 2026 |
| GE | 25 cantonal | per household (Art. 374 al. 2 LCP) | +10 shown by ESTV for church members. **Not in law**: GE church tax is a voluntary contribution | LCP Art. 374, 375, 377; RDLCP Art. 26-27 | LAW + church REUSED | same | same | same | LAW ✓ | LAW, assumed |
| NE | no personal tax | - | +10 shown by ESTV for church members, most likely the EREN "taxe de base de solidarité" in the **voluntary** contribution ecclésiastique | - | 0 + church REUSED | same | same | same | ✓ | same |

Changes between years:
- **VS:** Art. 177 LF changed between the 2024 and 2025 brochures. It went from a mandatory 12-24 to an optional "up to 24", and the exemption was reworded from "les femmes mariées non séparées de corps" to "un des conjoints". The ESTV calculator shows 24 for every municipality in every year checked (Sion 2022; Evolène 2022, 2024 and 2025; all 122 in 2026).
- **SO:** the cantonal 30 is unchanged 2022-2027 (brochures 2022-2025: "30²"; the ESTV calculator gives 30 in no-municipal-tax municipalities in 2022-2026). Municipal changes are in §2.
- **GE:** the amount (25) is unchanged. Only the exemption thresholds and wording changed in 2025 (LASLP replaced LIASI; new 4,500 threshold for Art. 41 al. 4).
- No other canton changed its amount 2022-2025. No 2026 or 2027 ESTV brochure exists yet (`/stp/sm/2026/...` returns 404).

Sources:
- ESTV Steuermäppchen "Personalsteuer – Kopfsteuer": 2022 https://www.estv2.admin.ch/stp/sm/2022/personalsteuer-de-fr.pdf ; 2023 …/stp/sm/2023/… ; 2024 …/stp/sm/2024/… ; 2025 (26.11.2025) https://www.estv2.admin.ch/stp/sm/personalsteuer-de-fr.pdf. Each has a summary table on p. 2-3, then the cantonal provisions. Scrapes: `research/fedpers/pers2022.md` … `pers2025.md`.
- TI law text: https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/legge/num/580 Art. 290 ("L'imposta personale ammonta a 40 franchi l'anno. I coniugi devono ciascuno l'intera imposta personale.").
- VS law: https://lex.vs.ch/app/fr/texts_of_law/642.1 Art. 177.

## 2. Solothurn: municipal personal tax per year (OFF)

Sources (Amt für Gemeinden, "Statistische Mitteilung / Bulletin Steuern und Gebühren"; each edition has columns for the previous and the current year, so every year 2022-2025 is covered by two editions):
- 2022 edition (2021/2022), Tabelle 3 "Steuerbezug Personalsteuern NP", §2.4.3, p. 16-18: https://so.ch/fileadmin/internet/vwd/vwd-agem/pdf/Gemeindefinanzen/Statistik/Bulletin_Steuern_und_Gebuehren_2022_V2_Internet.pdf
- 2023 edition (2022/2023), §2.4.3, p. 17-18: …/Statistik/Onlineversion_Bulletin_Steuern_und_Gebuehren_2023.pdf
- 2024 edition (2023/2024), §2.3.1, p. 18-19: …/Statistik/Steuern_und_Gebuehren_2024_online_inkl._Korrekturen.pdf
- 2025 edition (2024/2025), §2.3.1, p. 20-21: …/Statistik/2025/Bulletin_Steuern_und_Gebuehren_2025_def.pdf
- 2026 edition (2025/2026), §2.3.1, p. 19-20: …/Statistik/2026/Statistische_Mitteilung_Steuern_und_Gebuehren_2026_V3.0.pdf
- Older links found via web.archive.org CDX. PDFs and pdftotext output are in `personal/so/`; parsed values are in `personal/so/so_municipal.json`.

Consistency: the previous-year column of each edition matches the current-year column of the edition before it for all municipalities and all years (0 mismatches). Municipalities levying a tax: 2022 66, 2023 69, 2024 67, 2025 68, 2026 67. These counts match the text of each edition.

Total per adult = 30 (canton) + municipal amount ("-" = none; "*" = merged, see below). Church parish amounts are **not** in the statistics, so the last column is the extra shown by ESTV in 2026.

How church components were handled in the JSON (all **ESTV**/**REUSED**, no official consolidated list):
- The 2026 probe extras were reused for every year, by BfsID. Merged municipalities take their successor's values: Halten and Oekingen → Kriegstetten (merger 1.1.2026); Lüterswil-Gächliwil → Buchegg.
- Corrections from ESTV spot checks:
  - The christkatholisch +10 (Kirchgemeinde Solothurn area) is **only from 2025**. ESTV shows no extra for Halten 2022 and Kriegstetten 2024, and +10 for Kriegstetten 2025. It was removed for 2022-2024.
  - Balsthal röm.-kath. +5 is **only from 2024**. ESTV shows 30 in 2022 and 2023, and 35 in 2024 and 2025. It was removed for 2022-2023.
- Confirmed unchanged by ESTV spot checks: Solothurn röm.-kath. +20 (2022), Herbetswil röm.-kath. +10 (2022), Bellach reformed +10 (2022, 2025).
- Official confirmation for the city of Solothurn: "CHF 20.00 Personalsteuer zusätzlich (römisch-kath. St. Ursen); CHF 10.00 (Christ. Kath.); keine (St. Niklaus)", https://www.stadt-solothurn.ch/_docn/7045150/Steuers%C3%A4tze_Kirchgemeinden.pdf (undated, saved as `personal/misc/kg_solothurn.pdf`). This matches the 2026 probe (roman +20, christ +10). The probe also has reformed +10.

| Gemeinde | BfsID | 2022 | 2023 | 2024 | 2025 | 2026 | church extra in 2026 ESTV probe (rom/ref/ck) |
|---|---|---|---|---|---|---|---|
| Aedermannsdorf | 2421 | - | - | - | - | - | -/-/- |
| Aeschi | 2511 | - | - | - | - | - | -/-/10 |
| Balm bei Günsberg | 2541 | - | 20 | 20 | 20 | 20 | 5/10/10 |
| Balsthal | 2422 | - | - | - | - | - | 5/-/- |
| Beinwil | 2612 | 15 | 20 | 20 | 20 | 20 | 10/10/- |
| Bellach | 2542 | - | - | - | - | - | 10/10/10 |
| Bettlach | 2543 | 10 | 10 | 10 | 10 | 10 | 5/-/- |
| Biberist | 2513 | - | - | - | - | - | -/-/10 |
| Biezwil | 2445 | 20 | 20 | 20 | 20 | 20 | -/-/10 |
| Bolken | 2514 | 10 | 10 | 30 | 30 | 30 | -/-/10 |
| Boningen | 2571 | 10 | 10 | 10 | 10 | 10 | -/-/- |
| Breitenbach | 2613 | 50 | 50 | 50 | 50 | 50 | 10/10/- |
| Buchegg | 2465 | - | - | - | - | - | -/-/10 |
| Bärschwil | 2611 | 20 | 20 | 20 | 20 | 20 | 20/10/- |
| Bättwil | 2471 | 20 | 20 | 20 | 20 | 20 | 10/-/- |
| Büren | 2472 | - | - | - | - | - | -/-/- |
| Büsserach | 2614 | - | - | - | - | - | 10/10/- |
| Deitingen | 2516 | - | - | - | - | - | -/-/10 |
| Derendingen | 2517 | 50 | 50 | 50 | 50 | 50 | -/-/10 |
| Dornach | 2473 | - | - | - | - | - | -/-/- |
| Drei Höfe | 2535 | 20 | 20 | 20 | 20 | 20 | -/-/10 |
| Dulliken | 2573 | - | - | - | - | - | -/-/- |
| Däniken | 2572 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Egerkingen | 2401 | 20 | 20 | 20 | 20 | 40 | -/-/- |
| Eppenberg-Wöschnau | 2574 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Erlinsbach SO | 2503 | - | - | - | - | - | -/-/- |
| Erschwil | 2615 | 20 | 20 | 20 | 20 | 40 | -/10/- |
| Etziken | 2518 | - | - | - | - | - | -/-/10 |
| Fehren | 2616 | 20 | 20 | 20 | 20 | 20 | 10/10/- |
| Feldbrunnen-St. Niklaus | 2544 | 20 | 20 | 20 | 20 | 20 | 12/10/10 |
| Flumenthal | 2545 | 50 | 50 | 50 | 50 | 50 | 20/10/10 |
| Fulenbach | 2575 | - | - | - | - | - | -/-/- |
| Gempen | 2474 | - | - | - | - | - | -/-/- |
| Gerlafingen | 2519 | 50 | 50 | 50 | 50 | 50 | -/-/10 |
| Grenchen | 2546 | 50 | 50 | 50 | 50 | 50 | -/-/- |
| Gretzenbach | 2576 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Grindel | 2617 | 50 | 50 | 50 | 50 | 50 | 10/10/- |
| Gunzgen | 2578 | - | - | - | - | - | -/-/- |
| Günsberg | 2547 | 20 | 20 | 20 | 20 | 20 | 5/10/10 |
| Halten | 2520 | 20 | 20 | 20 | 20 | * |  |
| Hauenstein-Ifenthal | 2491 | - | - | - | - | - | -/-/- |
| Herbetswil | 2424 | 30 | 30 | 30 | 30 | 30 | 10/-/- |
| Himmelried | 2618 | 20 | 20 | 10 | 10 | 10 | 20/10/- |
| Hochwald | 2475 | 20 | 20 | - | - | - | 20/-/- |
| Hofstetten-Flüh | 2476 | - | - | - | - | - | -/-/- |
| Holderbank | 2425 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Horriwil | 2523 | 20 | 20 | 20 | 20 | 20 | -/-/10 |
| Hubersdorf | 2548 | - | - | 30 | 30 | 30 | 20/10/10 |
| Hägendorf | 2579 | - | - | - | - | - | -/-/- |
| Härkingen | 2402 | 10 | 10 | 10 | 10 | 20 | -/-/- |
| Hüniken | 2524 | 10 | 10 | 10 | 10 | 10 | -/-/10 |
| Kammersrohr | 2549 | 20 | 20 | 20 | 20 | 20 | 5/10/10 |
| Kappel | 2580 | - | - | - | - | - | -/-/- |
| Kestenholz | 2403 | - | - | - | - | - | -/-/- |
| Kienberg | 2492 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Kleinlützel | 2619 | 15 | 15 | 15 | 15 | 15 | -/-/- |
| Kriegstetten | 2525 | 20 | 20 | 20 | 20 | 20 | -/-/10 |
| Langendorf | 2550 | 20 | 20 | 20 | 20 | 20 | 6/10/10 |
| Laupersdorf | 2426 | - | - | - | - | - | -/-/- |
| Lohn-Ammannsegg | 2526 | 10 | 10 | 10 | 10 | 10 | -/-/10 |
| Lommiswil | 2551 | - | - | - | - | - | 6/10/10 |
| Lostorf | 2493 | - | - | - | - | - | -/-/- |
| Luterbach | 2527 | 10 | 10 | 10 | 10 | 10 | -/-/10 |
| Lüsslingen-Nennigkofen | 2464 | 20 | 20 | 20 | 20 | 20 | -/8/10 |
| Lüterkofen-Ichertswil | 2455 | 20 | 20 | 20 | 20 | 20 | -/8/10 |
| Lüterswil-Gächliwil | 2456 | 20 | 20 | * | n/a | n/a |  |
| Matzendorf | 2427 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Meltingen | 2620 | 20 | 20 | 20 | 20 | 20 | 20/10/- |
| Messen | 2457 | - | - | - | - | 30 | -/-/10 |
| Metzerlen-Mariastein | 2477 | 10 | 10 | 10 | 10 | 10 | 10/-/- |
| Mümliswil-Ramiswil | 2428 | 30 | 30 | 30 | 30 | 30 | 10/-/- |
| Neuendorf | 2404 | 20 | 20 | - | 20 | 20 | -/-/- |
| Niederbuchsiten | 2405 | - | 20 | 20 | 20 | 20 | -/-/- |
| Niedergösgen | 2495 | - | - | - | - | - | -/-/- |
| Nuglar-St.Pantaleon | 2478 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Nunningen | 2621 | 40 | 40 | 40 | 40 | 40 | 20/10/- |
| Oberbuchsiten | 2406 | 10 | 10 | 20 | 20 | 20 | -/-/- |
| Oberdorf | 2553 | - | - | - | - | - | 6/10/10 |
| Obergerlafingen | 2528 | 20 | 20 | 20 | 20 | 20 | -/-/10 |
| Obergösgen | 2497 | - | - | - | - | - | 10/-/- |
| Oekingen | 2529 | 20 | 20 | 20 | 20 | * |  |
| Oensingen | 2407 | - | - | - | - | - | -/-/- |
| Olten | 2581 | 50 | 50 | 50 | 50 | 50 | -/-/- |
| Recherswil | 2530 | - | - | - | - | - | -/-/10 |
| Rickenbach | 2582 | - | - | - | - | - | -/-/- |
| Riedholz | 2554 | - | - | - | - | - | 5/10/10 |
| Rodersdorf | 2479 | - | - | - | - | - | 10/-/- |
| Rüttenen | 2555 | 20 | 20 | 20 | 20 | 20 | -/10/10 |
| Schnottwil | 2461 | 10 | 10 | 10 | 10 | 10 | -/-/10 |
| Schönenwerd | 2583 | - | 20 | 20 | 20 | 20 | -/-/- |
| Seewen | 2480 | 30 | 30 | - | - | - | -/-/- |
| Selzach | 2556 | 10 | 10 | 10 | 10 | 10 | 6/10/- |
| Solothurn | 2601 | 20 | 20 | 20 | 20 | 20 | 20/10/10 |
| Starrkirch-Wil | 2584 | 20 | 20 | 20 | 20 | 20 | -/-/- |
| Stüsslingen | 2499 | - | - | - | - | - | -/-/- |
| Subingen | 2532 | 20 | 20 | 20 | 20 | 20 | 10/-/10 |
| Trimbach | 2500 | - | - | 50 | 50 | 50 | -/-/- |
| Unterramsern | 2463 | 20 | 20 | 20 | 20 | 20 | -/-/10 |
| Walterswil | 2585 | 10 | 10 | 10 | 10 | 10 | 20/-/- |
| Wangen bei Olten | 2586 | - | n/a | - | - | - | -/-/- |
| Welschenrohr-Gänsbrunnen | 2430 | 30 | 30 | 30 | 30 | 30 | -/-/- |
| Winznau | 2501 | 12 | 20 | 20 | 12 | 12 | -/-/- |
| Wisen | 2502 | 30 | 30 | 30 | 30 | 30 | -/-/- |
| Witterswil | 2481 | 10 | 10 | 10 | 10 | 10 | 10/-/- |
| Wolfwil | 2408 | - | - | - | - | - | -/-/- |
| Zuchwil | 2534 | 20 | 20 | 20 | 20 | 20 | -/-/10 |
| Zullwil | 2622 | 30 | 30 | 30 | 30 | 30 | 20/10/- |

## 3. Vaud: impôt personnel fixe per commune (column "Impôt personnel fixe, Fr.")

Sources (État de Vaud, DGAIC, "Arrêtés d'imposition <year>" tables, column 9; page: https://www.vd.ch/etat-droit-finances/communes/finances-communales/arretes-dimposition-et-tableaux-des-impots-communaux):
- 2023: https://www.vd.ch/fileadmin/user_upload/themes/territoire/communes/finances_communales/fichiers_xls/Arr%C3%AAt%C3%A9s_d_imposition_2023.xlsx
- 2024: same folder, `Arr%C3%AAt%C3%A9s_d_imposition_2024.xlsx`
- 2025: https://www.vd.ch/fileadmin/user_upload/themes/territoire/communes/finances_communales/Arr%C3%AAt%C3%A9s_d_imposition_2025-mis_%C3%A0_jour_apr%C3%A8s_r%C3%A9f%C3%A9rendum.xls
- 2026: `fichiers_xls/Arr%C3%AAt%C3%A9s_d_imposition_2026.xls`
- 2027: `fichiers_xls/Arr%C3%AAt%C3%A9s_d_imposition_2027.xls` (saved 26.11.2026). Names marked `**` are not final yet. The 10 communes that merge on 1.1.2027 are missing from it: Gimel/Saint-Oyens/Saubraz, Lucens/Curtilles, Mathod/Suscévaz, L'Abbaye/Le Chenit/Le Lieu. Our staged 2027 locations still list them, so their 2026 values were used (0, except Mathod and Suscévaz: 10).
- **2022: no table found** on vd.ch or web.archive.org (the 2022 news item links to a dead page). The 2022 values were inferred from the 2023 table: 52 communes whose arrêté was adopted in 2021 or earlier and was still valid in 2023 (so the same arrêté applied in 2022) are "inferred". For the other 248, the 2023 value was reused (marked * below). ESTV 2022 spot checks agree: Moudon 10, Froideville 10, Orzens 10, Lausanne 0.

The 270 or so other communes levy no impôt personnel in any year. Couples: the amount is per household in effect (2 × 50%), so MarriedRoman = Single, as in the probe.

| Commune | BfsID | 2022 | 2023 | 2024 | 2025 | 2026 | 2027 |
|---|---|---|---|---|---|---|---|
| Bretonnières | 5748 | 10* | 10 | 10 | 10 | 10 | 10 |
| Bussy-sur-Moudon | 5663 | 10* | 10 | 10 | 10 | 10 | 10 |
| Chavannes-le-Chêne | 5907 | 10 | 10 | 10 | 10 | 10 | 10 |
| Chevroux | 5813 | 10* | 10 | 10 | 0 | 0 | 0 |
| Cronay | 5910 | 10 | 10 | 10 | 10 | 10 | 10 |
| Cuarny | 5911 | 10 | 10 | 10 | 10 | 10 | 10 |
| Dompierre (VD) | 5671 | 10* | 10 | 10 | 10 | 10 | 10 |
| Démoret | 5912 | 10 | 10 | 10 | 10 | 10 | 10 |
| Ependes (VD) | 5914 | 10* | 10 | 10 | 10 | 10 | 10 |
| Fiez | 5556 | 10* | 10 | 10 | 10 | 10 | 10 |
| Fontaines-sur-Grandson | 5557 | 10* | 10 | 10 | 10 | 10 | 10 |
| Froideville | 5523 | 10* | 10 | 10 | 0 | 0 | 0 |
| Grandcour | 5817 | 10* | 10 | 10 | 10 | 10 | 10 |
| Grandevent | 5560 | 0* | 0 | 0 | 0 | 0 | 10 |
| Hermenches | 5673 | 10* | 10 | 10 | 10 | 10 | 10 |
| L'Abergement | 5741 | 10* | 10 | 10 | 10 | 10 | 10 |
| Les Clées | 5750 | 10* | 10 | 10 | 10 | 10 | 10 |
| Lignerolle | 5755 | 10* | 10 | 10 | 10 | 10 | 10 |
| Mathod | 5919 | 10* | 10 | 10 | 10 | 10 | 10 |
| Mauborget | 5562 | 10* | 10 | 10 | 10 | 10 | 10 |
| Missy | 5821 | 10* | 10 | 10 | 10 | 10 | 10 |
| Molondin | 5921 | 10* | 10 | 10 | 10 | 0 | 0 |
| Mont-la-Ville | 5491 | 10* | 10 | 10 | 0 | 0 | 0 |
| Moudon | 5678 | 10* | 10 | 10 | 10 | 10 | 10 |
| Mutrux | 5563 | 6* | 6 | 6 | 6 | 6 | 6 |
| Orzens | 5925 | 10* | 10 | 10 | 10 | 10 | 10 |
| Provence | 5566 | 10* | 10 | 10 | 10 | 10 | 10 |
| Suscévaz | 5930 | 10* | 10 | 10 | 10 | 10 | 10 |
| Trey | 5827 | 10* | 10 | 10 | 10 | 10 | 10 |
| Ursins | 5932 | 10* | 10 | 10 | 10 | 10 | 10 |
| Valeyres-sous-Rances | 5763 | 10* | 10 | 10 | 10 | 10 | 10 |
| Valeyres-sous-Ursins | 5934 | 10* | 10 | 10 | 10 | 10 | 10 |
| Villars-le-Comte | 5690 | 10* | 10 | 10 | 10 | 10 | 10 |
| Villars-le-Terroir | 5537 | 10* | 10 | 10 | 10 | 10 | 10 |
| Vuiteboeuf | 5766 | 10* | 10 | 10 | 10 | 10 | 10 |

Changes: 2025 Mont-la-Ville, Froideville and Chevroux 10 → 0 (ESTV ✓ Froideville). 2026 Molondin 10 → 0. 2027 Grandevent 0 → 10. Mutrux has 6 in all years.

## 4. Valais

- No cantonal list of municipal amounts exists. The SCC "Coefficients et indexations des Communes 2022-2027" PDF does not contain the impôt personnel. The amount is set yearly by each conseil municipal (Art. 232 al. 1 let. a LF) and published in municipal budget documents.
- The ESTV calculator gives **24 per household** for every municipality: Sion 2022 single 24 and married 24; Evolène 2022, 2024 and 2025: 24; all 122 municipalities in 2026.
- Official deviation found: **Evolène 2026 = Fr. 20.-** ("communications fiscales proposées pour 2026: Coefficient 1.25, Indexation 140 %, Impôt personnel Fr. 20.-"), municipal bulletin December 2025: https://www.commune-evolene.ch/data/documents/actualites/AP/CommuneEvolene_bulletininfo_dcembre2025_PROD.pdf (saved as `personal/misc/evolene2025.pdf`). The undated page https://www.commune-evolene.ch/fr/impots-99.html also says 20. In the JSON, Evolène is 20 for 2026 and 2027 and 24 (ESTV) for 2022-2025, because no dated source covers those years.
- Other spot check: Saxon budget 2025, "Montant de l'impôt personnel (art. 177 LF) Fr. 24.00" (https://www.saxon.ch/wp-content/uploads/2025/01/BUDGET-2025-COMMUNE-PUBLIE.pdf), which matches ESTV.
- Conclusion: VS values other than Evolène are **ESTV only**. Other municipalities may also charge less than 24, but checking all 122 budgets was out of scope.

## 5. Cross-check with `data/raw/2026/personalTaxes.json` (probe)

The 2026 file was compared with the probe for every location, on Single (all 4 confessions) and MarriedRoman:

| Canton | Result |
|---|---|
| ZH, LU, UR, NW, SH, GE, NE | identical |
| VD (300) | **identical** (official 2026 table = probe: 29 × 10, Mutrux 6, the rest 0) |
| SO (104) | 103 identical. **Mismatch: Däniken (BfsID 2572).** Official municipal amount 20 in every edition 2022-2026, so 30 + 20 = 50. The probe has 60 (married 120). ESTV itself gives 50 for 2022 and 2024, so the 2026 ESTV data looks wrong for Däniken (or a Bürgergemeinde tax was added that the statistics do not list; nothing found). Our file uses 50. |
| SO church extras | taken from the probe (no official list), so identical by construction |
| TI (100) | **96 mismatches by design.** The law says 40 per person (so married 80). The probe has 20 (married 40) in 96 municipalities and 40/80 in 4. ESTV also gives 20 for Lugano in 2022 and 40 for a married couple in 2024, so the deviation exists in every year. The repo already overrides TI by law (`getStatutoryPersonalTax`). |
| VS (122) | 121 identical. **Evolène: official 20 vs probe 24.** |

## 6. ESTV verification (38 requests, sequential, 2.5 s pause; `personal/estv_verify*.json`)

| Year | Location | Case | ESTV | Expected | OK |
|---|---|---|---|---|---|
| 2022 | Zürich | single, none | 24 | 24 | ✓ |
| 2024 | Zürich | married, roman | 48 | 48 | ✓ |
| 2022 | Sion | single / married | 24 / 24 | 12-24 (no list) | n/a |
| 2022, 2024, 2025 | Evolène | single | 24 | ? (2026 official 20) | n/a |
| 2022 | Lugano | single | 20 | law 40 | ✗ (ESTV deviation) |
| 2024 | Lugano | married, roman | 40 | law 80 | ✗ (ESTV deviation) |
| 2022 | Moudon / Froideville / Orzens / Lausanne | single | 10 / 10 / 10 / 0 | 10 / 10 / 10 / 0 | ✓ |
| 2024 / 2025 | Froideville | single | 10 / 0 | 10 / 0 | ✓ |
| 2025 | Molondin | single | 10 | 10 | ✓ |
| 2022 / 2024 | Däniken | single | 50 / 50 | 50 / 50 | ✓ (2026 probe 60 ✗) |
| 2023 / 2024 | Winznau | single | 50 / 50 | 30+20 / 30+20 | ✓ |
| 2025 | Messen | single | 30 | 30 (municipal tax from 2026) | ✓ |
| 2025 | Egerkingen | single | 50 | 30+20 | ✓ |
| 2022 | Solothurn | roman | 70 | 30+20+20 | ✓ |
| 2022 | Herbetswil | roman | 70 | 30+30+10 | ✓ |
| 2022 / 2023 / 2024 / 2025 | Balsthal | roman | 30 / 30 / 35 / 35 | church +5 from 2024 | applied |
| 2022 | Halten | christ | 50 | 30+20, no christ extra | applied |
| 2024 / 2025 | Kriegstetten | christ | 50 / 60 | christ +10 from 2025 | applied |
| 2022 / 2025 | Bellach | protestant | 40 / 40 | 30+0+10 | ✓ |
| 2022 | Genève | roman | 35 | 25 + 10 | ✓ |
| 2022 | Neuchâtel | protestant | 10 | 0 + 10 | ✓ |
| 2022 | Altdorf | roman | 100 | 70 + 30 | ✓ |
| 2022 | Schaffhausen / Luzern | married | 60 / 50 | per household | ✓ |

## 7. What is official and what is reused, per JSON file

- **ZH, LU, UR, NW, SH, TI**: law amounts, all years. 2026 and 2027 are assumed unchanged (no brochure yet, and no amendment found). UR church +30 is in the law.
- **SO**:
  - Municipal amounts are official for 2022-2026. 2027 reuses 2026 (the 2027 edition will appear in spring 2027).
  - Church extras are **REUSED from the 2026 probe** for all years, with the two ESTV-based corrections above (christkath +10 only from 2025; Balsthal roman +5 only from 2024).
  - Other church amounts for 2022-2024 may differ as well. Only the cases in §6 were checked.
- **VD**:
  - 2023-2027 official. 2027 is partly provisional (`**`), and the 10 merging communes use their 2026 values.
  - 2022: 52 communes inferred from arrêté validity, 248 reused from 2023 (4 ESTV spot checks agree).
- **VS**: 24 per household from ESTV for all years and municipalities (not official per municipality). Evolène is 20 in 2026 and 2027 (official 2026).
- **GE** church +10 and **NE** church +10: REUSED from the probe for all years (ESTV confirms both for 2022). Neither has a basis in personal-tax law; both are voluntary church contributions.
- Married rule used: per person → MarriedRoman = 2 × Single.roman (ZH, SO, TI). Per household → MarriedRoman = Single.roman (LU, UR, NW, SH, VD, VS, GE, NE).
