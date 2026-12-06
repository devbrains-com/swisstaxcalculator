# Own home (Wohneigentum)

How an owner-occupied home changes the income and wealth taxes, what the engine and the tax map
model, and what they assume. Code: `lib/taxes/ownHome.ts`, `lib/taxes/deduction/common.ts`
(`maintenanceCosts`, debt interest), `TaxInput.ownHome`; map: `TaxMapHomeInput`
(`lib/taxes/taxMapInput.ts`), `buildHousehold` and the ledger in `lib/taxes/taxMap.ts`. Tests:
[`ownHome.test.ts`](../lib/taxes/test/ownHome.test.ts) (hand calculations),
[`taxMapHome.test.ts`](../lib/taxes/test/taxMapHome.test.ts),
[`estvHomeFixtures.test.ts`](../lib/taxes/test/estvHomeFixtures.test.ts) (ESTV).

## Law (tax years up to 2028)

| Item                                   | Federal tax                                                                                                                                     | Cantons                                                                                                                                                                                                                                                         | Engine                                                                                                                                                                             |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Imputed rental value (Eigenmietwert)   | income, DBG art. 21 al. 1 let. b; at least 70 % of the market rent (ESTV practice)                                                              | income, StHG art. 7 al. 1; at least 60 % of the market rent (BGE); methods and reductions differ (ESTV dossier ch. 5.4)                                                                                                                                         | `ownHome.rentalValue` (canton), `rentalValueBund` (default: the same)                                                                                                              |
| Debt interest (mortgage)               | up to the investment income + 50'000, DBG art. 33 al. 1 let. a; the imputed rental value is investment income                                   | the same, StHG art. 9 al. 2 let. a                                                                                                                                                                                                                              | `deductions.debtInterest`, limit 50'000 + rental value of the jurisdiction (other investment income is not an input)                                                               |
| Maintenance, insurance, administration | actual costs or flat rate, free choice every year (DBG art. 32 al. 4; Liegenschaftskostenverordnung art. 5: 10 % up to 10 years, 20 % if older) | free choice in all cantons; rates per canton (ESTV items `ImmoUnterhalt*_EK`): mostly 10 / 20 %, ZH, AI, SG 20 % for all ages, BL 20 / 25 %, SH and GE 15 / 25 %, NE 10 / 20 % with maxima 7'200 / 12'000, VD 20 / 30 % (owner-occupied, up to / over 20 years) | the higher of `deductions.maintenanceCostsRealEstate` and the flat rate by `ownHome.constructionYear` (default: tax year − 15, the ESTV assumption); the cantonal conditions below |
| Tax value (Steuerwert), mortgage       | no wealth tax                                                                                                                                   | wealth: tax value of the canton, debts deducted (StHG art. 13, 14)                                                                                                                                                                                              | `ownHome.taxValue`, `ownHome.mortgage`; net wealth = fortune (negative: other debts) + tax value − mortgage, not below 0                                                           |
| Rent deductions                        | –                                                                                                                                               | ZG (§ 33 Ziff. 5): tenants only; VD (art. 39 LI): "la valeur locative ou le loyer net", owners too                                                                                                                                                              | ZG: none for owners; VD: with the imputed rental value; `deductions.rentExpenses` with `ownHome` is an error                                                                       |

Conditions of the cantonal flat maintenance rate (ESTV dossier ch. 6.2.4.1, `flatMaintenanceConditions`
in `lib/taxes/deduction/common.ts`):

- age of the building: at the start of the tax period (federal Liegenschaftskostenverordnung
  art. 5; AG: 1 January; the other cantons are not verified and assumed the same), at its end in
  AR (Merkblatt "Steuerliche Behandlung des Liegenschaftsunterhaltes", ab 2024: the cutoff of the
  wealth tax), TG (§ 9 Abs. 2 StV, RB 640.11; Steuerpraxis StP 34 Nr. 1) and SH (§ 22 Abs. 1 StV,
  SHR 641.111). Completed in March 2016, imputed rental value 20'000, tax year 2026: up to 10
  years for the federal tax (10 %, 2'000), older in TG (20 %, 4'000) and SH (25 %, 5'000). With
  the year only: up to N years if tax year − year ≤ N (AR, TG, SH: < N).
- no flat rate (actual costs only) for a property with a gross yield above SH 90'000 (§ 22 Abs. 2
  StV, not indexed), AR 100'000 (Merkblatt) and GR, indexed (Art. 35 Abs. 3 StG; Wegleitung
  Primärsteuerpflichtige: 2022 145'000, 2023 and 2024 149'000, 2025 153'000; 2026 not published,
  153'000 assumed, the Praxisfestlegung "Liegenschaftenunterhalt" of 5.3.2026 also says 153'000).
  The imputed rental value is the yield of the own home. The federal tax has no such limit. TG had
  50'000 (§ 10 Abs. 1 Ziff. 3 StV), repealed on 28.6.2022 with effect from 1.7.2022 (ABl.
  26/2022): no TG ceiling from the tax year 2022 (not in force at the end of that period); the
  ESTV dossier 2026 still lists it.
- not modelled: exclusions for building-right properties, unbuilt land, business properties.

Wealth tax limit BE art. 66 (Vermögenssteuerbremse): the fortune taxes of canton, municipality and
church at most 25 % of the net wealth yield, at least 2.4 ‰ of the taxable fortune. Applied only
when the full yield is known: the own home is the only wealth (other net wealth exactly 0, no
other assets or debts; a negative other net wealth can hide assets with a yield behind larger
debts, e.g. securities with 20'000 yield: 25 % of the full yield is above the normal tax); yield =
imputed rental value − deducted maintenance − deducted debt interest. Example: home 1'200'000, no
mortgage, imputed rental value 30'000, interest 40'000: fortune taxes 2'880 instead of about
5'100.

Page («Mehr Angaben» and «Berechnung», `components/karte/Profile.vue`, `Ledger.vue`,
`lib/steuerkarte/more.ts`):

- the group «Wohneigentum» is added with «Weitere Angabe» (or the chip «Wohneigentum» below the
  calculation). Its switch «Eigenes Haus / eigene Wohnung» is on once `more.home` exists in the
  state of the page (`MoreState`, also empty). The home is sent and written to the address only
  with its imputed rental value (`fitMore`): an empty field sends nothing and the tenant is
  calculated, an entered 0 is a value (`hm0`, `hf0`). The other amounts (interest, tax value,
  mortgage; behind «Unterhalt, Baujahr, Bund»: actual maintenance costs, year of construction,
  federal imputed rental value) are nothing while empty. An entered 0 of them changes no tax and
  is not counted as an adjusted input, but it is sent and written to the address (`hz0`, `hu0`,
  `hs0`, `hy0`), so a link shows the fields as they were filled in.
- the year of construction is not after the tax year: the API answers 400 (`validateTaxMapMore`
  with the year of the calculation), the field marks it invalid, a link or stored inputs with a
  later year lose it (`builtYear` in `decodeMore`, `sanitizeHome`, `fitMore`).
- the switch off keeps the amounts (`homeKept`, `switchHome`) like the amounts remembered per
  mode: back on they are there again, also after a reload. With other debts entered an emptied
  home is kept too (`homeKept: {}`): it is what lets the stored debts survive. The rent stays in the state and is
  sent whenever no home is (the server rejects both); its group is shown, not editable, while a
  home counts. «Angabe entfernen» removes the home, what is kept of it and the other debts.
- the wealth field is «Übriges Reinvermögen» with a home and takes a sign (`Amount.vue` with
  `signed`, `parseAmount`): a typed minus stays, a button in the field turns the sign (the
  numeric keyboard of a phone has no minus key). It writes `d` tokens. Without a home a minus is
  ignored; other debts entered before are kept for when the home is back and not sent.
- the calculation shows the rows of the endpoint: Eigenmietwert, Schuldzinsen (the limit in the
  explanation, «max.» in a cell it cuts), Liegenschaftsunterhalt (the flat rate of every column
  as a caption, e.g. «20 %» and «25 %», `TaxMapLedgerRow.tags` from `flatMaintenanceRate`; a cell
  with the actual costs has the «eingegeben» marker; both rows keep the line of the captions free
  in every cell, so nothing moves when an amount crosses a limit), and under «Vermögen» the other net wealth,
  the tax value, the mortgage (up to the assets) and the taxable wealth. The badge of a row puts
  the focus on its field.

The imputed rental value and the deductions enter the Reineinkommen the income dependent social
deductions of the cantons are calculated from (e.g. BE, VD low income deductions).

Abolition: the reform accepted in the vote of 28 September 2025 (57.7 % yes) abolishes the
imputed rental value of homes at the place of residence together with the deduction of their
maintenance costs; private debt interest stays deductible only in a limited way (and for first
buyers for a few years). The Federal Council
set it in force on 1 January 2029 (decision of 1 April 2026), so the tax years 2026, 2027 and
2028 are still taxed in the old system, which is what the engine applies (tax years up to 2027
are available). Sources: [ESTV, Systemwechsel bei der Wohneigentumsbesteuerung](https://www.estv.admin.ch/de/systemwechsel-bei-der-wohneigentumsbesteuerung),
[admin.ch, 1.4.2026](https://www.admin.ch/de/newnsb/yGTqBPowRqyVh0zPokW-q),
[ESTV Dossier "Besteuerung der Eigenmietwerte", 2026](https://www.estv2.admin.ch/stp/ds/f-besteuerung-eigenmietwerte-de.pdf).

Not modelled: cantonal reductions of the imputed rental value are taken as part of the assessed
value the user enters (the ESTV items `AbzEigenmietwert_EK`, e.g. 30–40 % for the home at the
place of residence in NW, AI, SG, GR, TG, are not applied again, as in the ESTV calculator);
hardship and underuse reductions (individual decisions); real estate taxes (Liegenschaftssteuer,
deductible in some cantons); minimum taxes on real estate (NW, OW); the wealth tax limits by the
wealth yield where other wealth has a yield (BE art. 66 with other wealth, BS § 52: the yield of
the other wealth is not an input); the intercantonal allocation of a home in another canton.

## Tax map: one set of values for every municipality

The user enters the values of their own tax assessment: imputed rental value (optional: federal
value), mortgage interest, actual maintenance costs (optional, the flat rate applies where it is
higher), year of construction (optional), tax value and mortgage. The other net wealth may be
negative with a home (other debts above the other assets; URL token `d`). The map assumes **the same
amounts in every municipality**, i.e. "my household with this home, if it were taxed there".

That is not exact: the canton of the home assesses the imputed rental value and the tax value by
its own method. The levels differ (imputed rental values 60–70 % of the market rent, reductions of
20–40 % for the home at the place of residence in ten cantons, ZH 30–40 % below the market value;
tax values from about 50 % to 100 % of the market value, often based on old valuations).

Size of the error, measured with the engine (married, 150'000, two children, imputed rental value
24'000, interest 10'000, tax value 800'000, mortgage 600'000, other wealth 100'000; 2110
municipalities, 2026):

| Change                                      | Taxes per year, all municipalities |
| ------------------------------------------- | ---------------------------------- |
| imputed rental value −20 % (19'200)         | −441 to −1'262, median −1'002      |
| tax value −30 % (560'000)                   | 0 to −1'241, median −387           |
| for comparison: the taxes of this household | 4'606 to 25'993, median 17'824     |

So a different assessment level changes a municipality's result by roughly CHF 500–1'300, while
the municipalities differ by up to CHF 21'000: the ranking holds in broad terms, single values are
approximate. The page should say so next to the inputs.

A cantonal factor is feasible only in part:

- tax value: the Swiss Tax Conference publishes repartition factors per canton (SSK Kreisschreiben
  Nr. 22) that convert cantonal tax values of real estate to a common level for the intercantonal
  allocation. They could convert the user's value from the home canton to each canton
  (value × factor(home) / factor(target)). Feasible as a next step; the factors change yearly.
- imputed rental value: there is no comparable official factor. The ESTV dossier only gives
  qualitative levels and methods per canton (ranges, statistical models, reductions, hardship
  rules), not a factor that converts one canton's value to another. Not feasible honestly.

## ESTV comparison

ESTV calculator, `API_calculateTaxBudget` + `API_calculateDetailedTaxes` with the budget entries
MIETERTRAG, SCHULDZINSEN, IMMOUNTERHALT and MIETAUSGABEN (VD: the imputed rental value, see
below), the net wealth as Fortune (ESTV has no tax value or mortgage input). Fixtures:
`yarn fixtures 2026 --home` → [`data/fixtures/home/2026.json`](../data/fixtures/home/2026.json):
Zürich, Bern, Luzern, Zug, Lausanne and Genève, five households each (single 120'000 with the
flat rate; family 140'000 + 50'000 with actual costs above the flat rate; 250'000 with interest
above the limit and costs below the flat rate; single 45'000 with a mortgage above the assets;
married 200'000 with the home as the only wealth, no other assets or debts and a negative wealth
yield).

Result: 24 of 30 cases equal ESTV in every component (taxable income canton and federal, taxable
fortune, all taxes). The six differences:

| Case                       | Difference                                 | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bern, 250'000              | fortune taxes 2'232 + 1'155 vs 1'394 + 722 | ESTV's detailed calculator applies the BE art. 66 limit (25 % of the wealth yield, at least 2.4 ‰ of the taxable fortune) with the yield of its budget: the imputed rental value less the maintenance and the debt interest, the other wealth without yield. Not applied here: the other wealth (500'000) has a yield that is not an input. ESTV does this also without an own home, with a yield of 0 (BE and BS, checked 2026-12-04): the "Not modeled" note of [estv-differences.md](estv-differences.md) is corrected |
| Bern, 200'000              | church fortune tax 0 vs 1                  | BE art. 66 applied (home only): canton and municipality equal ESTV (1'869 + 967, the minimum of 2.4 ‰ of 1'182'000); ESTV shows 1 franc of church fortune tax without a confession (a rounding residue)                                                                                                                                                                                                                                                                                                                   |
| Lausanne, 250'000          | taxable income 155'419 vs 160'619          | free choice between flat rate and actual costs: we deduct the flat 20 % (7'200), ESTV the entered 2'000 for the canton (the flat rate for the federal tax)                                                                                                                                                                                                                                                                                                                                                                |
| Lausanne, 140'000 + 50'000 | taxable income 150'879 vs 150'979          | VD art. 42a reduction per completed tranche, as in the gross income set                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Lausanne, 200'000          | taxable income 150'819 vs 150'919          | VD art. 42a reduction per completed tranche, as in the gross income set                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Lausanne, 45'000           | taxable income 32'104 vs 33'504            | VD art. 42 low income deduction after the art. 39 rent deduction, as in the gross income set                                                                                                                                                                                                                                                                                                                                                                                                                              |

ESTV behaviour found on the way (checked 2026-12-04): one imputed rental value for the canton and
the federal tax; no cantonal reduction of it; the flat maintenance rate for a building "older than
10 years" (VD "up to 20 years"); the higher of the entered costs and the flat rate (except VD
canton); the VD art. 39 deduction only from the rent field, not from the imputed rental value.

## The reform of 2029

The map `/eigenmietwert` ([steuerkarte.md](steuerkarte.md#eigenmietwert-eigenmietwert)) compares
today's rules with the ones of the tax year 2029. Rules in `lib/taxes/homeReform.ts`, reference
ids in [legal-references.md](legal-references.md).

| Topic                                              | Today                     | From 2029                                                                                                                                | Source                                                         |
| -------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Imputed rental value                               | income                    | not taxed                                                                                                                                | DBG art. 21 al. 1 let. b and al. 2 repealed; StHG art. 7 al. 1 |
| Maintenance, insurance, administration of the home | actual costs or flat rate | no deduction                                                                                                                             | DBG art. 32 (new); StHG art. 9 al. 3 (new)                     |
| Monument preservation                              | deductible                | federal: deductible (DBG art. 32 al. 2); cantons may (StHG art. 9 al. 3). Not an input: not modelled                                     |                                                                |
| Energy saving, environmental protection            | deductible                | federal: none; cantons may until 2050 at the latest (StHG art. 78h al. 2). Not modelled                                                  |                                                                |
| Demolition for a replacement building              | deductible                | cantons may (StHG art. 9b al. 5 / 9a al. 2). Not modelled                                                                                |                                                                |
| Private debt interest                              | wealth yield + 50'000     | share of the let or leased real estate in Switzerland (StHG: in the canton) in the total assets; 0 with an own home only                 | DBG art. 33 al. 1 let. a; StHG art. 9 al. 2 let. a             |
| First-time buyers                                  | –                         | interest of the home up to 10'000 (married) / 5'000 (others) in the first tax year after the purchase, 10 % of the maximum less per year | DBG art. 33a, 205g; StHG art. 9b, 78h al. 1                    |
| Wealth tax                                         | tax value less debts      | unchanged                                                                                                                                | –                                                              |
| Second homes                                       | –                         | cantons may levy a property tax on mainly owner-used second homes                                                                        | BV art. 127 al. 2bis (BBl 2025 17). Out of scope               |

Decisions and what is uncertain:

- **Same tax year on both sides.** The tariffs of 2029 are unknown; the comparison isolates the
  rules of the home.
- **Start of the ten years [UNCERTAIN].** The law says "im ersten Steuerjahr nach dem
  Erwerb". The draft of the Liegenschaftskostenverordnung (consultation 18.11.2026 to 4.3.2027)
  ties it to the occupancy, art. 10 al. 2: "Die Laufdauer beginnt im ersten Steuerjahr nach dem
  Kalenderjahr, in dem die Liegenschaft tatsächlich und rechtlich selbst bewohnt werden kann".
  The input is therefore the year of occupancy O (not the year of the contract): 100 % in O + 1,
  10 % in O + 10, nothing in O and from O + 11. For 2029 the years 2019 to 2028 have a
  deduction (DBG art. 205g). To review when the ordinance is final.
- **Eligibility is assumed, not determined.** "Jede steuerpflichtige Person kann einmal im Leben
  während höchstens zehn Steuerjahren" (draft art. 10 al. 1). Married couples get the married
  maximum only if both spouses meet the condition (explanatory report on art. 10); the map
  assumes that and says so next to the control. Not covered: a replacement home that continues
  the running schedule (DBG art. 33a al. 4, draft art. 12), a couple with one first-time buyer,
  a change of the civil status during the duration (draft art. 10 al. 3).
- **Mechanical cantonal consequences.** The cantonal engine runs unchanged on the new income:
  income-dependent deductions (VD art. 39 and 42, social deductions) and caps move with it.
  Whether the cantons keep these rules as they are is open.
- **Wealth tax and the Bern brake.** Tax value and debts count as today. BE art. 66 limits the
  wealth taxes to 25 % of the net wealth yield, at least 2.4 ‰ of the taxable wealth. Without
  the imputed rental value the yield of the home falls to 0, so the minimum applies and the
  wealth tax can fall (home only, 800'000 debt-free: 2'550 → 1'876). The Regierungsrat proposes
  for art. 66 al. 3 that the first-time buyer deduction is not a cost of the yield
  (Steuergesetzrevision 2029, Vortrag chapter 3.5); the reform side follows that proposal
  (`markFirstBuyerInterest`, internal, [BE-StG-66-REFORM]). It is a proposal, not law, and no input field: the reform map marks the home of its
  reform scenario by identity (`lib/taxes/ownHome.ts`), `/api/taxes` rejects a field of that name
  with 400 like any unknown field; with a home as
  the only wealth it does not change a result, because the yield is 0 with or without it. The
  engine applies the limit only where the yield is known (the home is the only wealth). With
  other wealth or debts it is not calculated on either side; the page says «nicht berechnet,
  Ertrag unbekannt» there.
- **Federal monument preservation.** DBG art. 32 al. 2 keeps the deduction of the costs of
  monument preservation. Not an input: outside the model, like the optional cantonal deductions.
- **Quota of let property.** Not an input of the map: the quota is 0. The draft ordinance values
  the assets gross, real estate at the tax values with the repartition factors of the SSK
  (Kreisschreiben 22).
- **One home for all municipalities.** The entered amounts apply everywhere, although the
  cantons assess the imputed rental value differently.
