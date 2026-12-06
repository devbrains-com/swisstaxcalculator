/**
 * The reform of the taxation of owner-occupied homes ("Systemwechsel bei der
 * Wohneigentumsbesteuerung", Bundesgesetz of 20.12.2024, BBl 2025 23; accepted with the vote of
 * 28.9.2025 on the Bundesbeschluss über die kantonalen Liegenschaftssteuern auf
 * Zweitliegenschaften, BBl 2025 17; in force on 1.1.2029 by the decision of the Federal Council
 * of 1.4.2026), as rules for the home a household lives in. A module without dependencies: the
 * page shows the same amounts the server calculates with.
 *
 * What changes for the home at the place of residence, for the federal tax and for the cantonal
 * and communal taxes alike (the StHG binds the cantons):
 *
 * - [DBG-21-REFORM] [StHG-7-REFORM] the imputed rental value is no income any more (DBG art. 21
 *   al. 1 let. b and al. 2 repealed; StHG art. 7 al. 1 without the own use of real estate).
 * - [DBG-32-REFORM] [StHG-9-3-REFORM] no deduction of the maintenance costs, insurance premiums
 *   and administration of the home, actual or flat (DBG art. 32 keeps movable private wealth and
 *   the costs of the preservation of historical monuments; art. 32a keeps the costs of let
 *   property). Not modelled, because they are not inputs and optional per canton: monument
 *   preservation (federal: DBG art. 32 al. 2; cantons "können ... vorsehen", StHG art. 9 al. 3),
 *   energy saving and environmental protection (cantons only, "längstens aber bis 2050", StHG
 *   art. 78h al. 2), demolition costs for a replacement building (cantons only, StHG art. 9b
 *   al. 5 with art. 9a al. 2).
 * - [DBG-33-1a-REFORM] [StHG-9-2a-REFORM] private debt interest only "im Verhältnis aller in der
 *   Schweiz [StHG: im Kanton] gelegenen unbeweglichen Vermögenswerte, mit Ausnahme der
 *   Liegenschaften ..., die der steuerpflichtigen Person ... für den Eigengebrauch zur Verfügung
 *   stehen, zu den gesamten Vermögenswerten". The map knows no let property: the share is 0, no
 *   debt interest is deducted (EFD: "Besteht das Vermögen einer Person beispielsweise aus einem
 *   Eigenheim, einem Bankkonto und Wertschriften, kann sie nach dem Systemwechsel keine
 *   Schuldzinsen mehr abziehen").
 * - [DBG-33a-REFORM] [StHG-9b-REFORM] first-time buyers: "im ersten Steuerjahr nach dem Erwerb"
 *   the debt interest of the home up to 10'000 francs (married couples) or 5'000 francs (other
 *   taxpayers); "in den nachfolgenden Steuerjahren vermindert sich der maximal abziehbare Betrag
 *   jährlich um 10 Prozent des Höchstbetrags". Homes bought at most ten years before the entry
 *   into force get the remaining years (DBG art. 205g, StHG art. 78h al. 1).
 * - The wealth tax is not part of the reform: tax value and mortgage count as before.
 *
 * When the ten years start is [UNCERTAIN]: the law says "im ersten Steuerjahr nach dem Erwerb".
 * The draft of the Liegenschaftskostenverordnung in consultation (18.11.2026 until 4.3.2027)
 * makes it the year in which the home can be lived in, not the year of the contract: art. 10
 * al. 2 "Die Laufdauer beginnt im ersten Steuerjahr nach dem Kalenderjahr, in dem die
 * Liegenschaft tatsächlich und rechtlich selbst bewohnt werden kann", al. 1 "während höchstens
 * zehn Steuerjahren". That reading is applied here, so the input is the year of occupancy O
 * (for a finished home usually the year of the purchase, for a new building the year it is
 * ready): the maximum is 100 % in O + 1 and 10 % in O + 10, nothing in the year O and from
 * O + 11. It fits the example of the EFD (three years before the entry into force: seven more
 * years; 2025 has 2029 to 2035).
 *
 * Not determined by the model, the user has to know: the deduction exists once in a lifetime per
 * person (draft art. 10 al. 1); a married couple gets the married maximum only if both spouses
 * meet that condition (explanatory report on art. 10) — the map assumes they do; a replacement
 * home continues the running schedule of the first one instead of starting a new one (DBG
 * art. 33a al. 4, draft art. 12); a change of the civil status does not change the duration
 * (draft art. 10 al. 3) but the maximum.
 */
import type { TaxMapHomeInput } from './taxMapInput';

/** First tax year of the new rules (Federal Council, 1.4.2026: in force on 1.1.2029) */
export const homeReformYear = 2029;

/** [DBG-33a-REFORM] al. 1: the maximum of the first tax year of the deduction */
export const firstBuyerMaximum = { m: 10_000, s: 5_000 } as const;

/** [DBG-33a-REFORM] al. 3: 10 % of the maximum less every year, so ten tax years in all */
export const firstBuyerYears = 10;

/**
 * The most a first-time buyer deducts of the debt interest of the home in a tax year: the
 * maximum of the civil status in the first tax year after the year of occupancy, a tenth of
 * it less in every following year (ten years in all). 0 in the year of occupancy, after the
 * ten years, and before the reform is in force.
 */
export const firstBuyerLimit = (
  relationship: 's' | 'm',
  occupancyYear: number,
  taxYear: number = homeReformYear
) => {
  const year = taxYear - occupancyYear;
  if (taxYear < homeReformYear || year < 1 || year > firstBuyerYears) return 0;
  return (firstBuyerMaximum[relationship] * (firstBuyerYears + 1 - year)) / firstBuyerYears;
};

/**
 * The years of occupancy that still have a deduction in a tax year of the new rules, first and
 * last: 2019 to 2028 for 2029 (DBG art. 205g: acquired at most ten years before)
 */
export const firstBuyerOccupancyYears = (
  taxYear: number = homeReformYear
): readonly [first: number, last: number] => [taxYear - firstBuyerYears, taxYear - 1];

/** The maximum of every tax year of the new rules in which a first home still has one */
export const firstBuyerSchedule = (
  relationship: 's' | 'm',
  occupancyYear: number,
  from: number = homeReformYear
) => {
  const schedule: { year: number; limit: number }[] = [];
  for (
    let year = Math.max(from, occupancyYear + 1);
    year <= occupancyYear + firstBuyerYears;
    year++
  ) {
    schedule.push({ year, limit: firstBuyerLimit(relationship, occupancyYear, year) });
  }
  return schedule;
};

/**
 * The debt interest a first-time buyer deducts under the new rules: the interest of the home up
 * to the maximum of the tax year. Without a year of occupancy (no first-time buyer): none.
 * [DBG-33a-REFORM] al. 2 ("nur so weit ..., als die Schuldzinsen nicht bereits nach Artikel 33
 * Absatz 1 Buchstabe a ... berücksichtigt worden sind") takes nothing away here: without let
 * property nothing is deducted by art. 33.
 */
export const firstBuyerInterest = (
  interest: number,
  relationship: 's' | 'm',
  occupancyYear: number | null | undefined,
  taxYear: number = homeReformYear
) =>
  occupancyYear === null || occupancyYear === undefined
    ? 0
    : Math.min(Math.max(0, interest), firstBuyerLimit(relationship, occupancyYear, taxYear));

/**
 * The home of the household as the new rules tax it: no imputed rental value (federal and
 * cantonal), no maintenance (the flat rate is a percentage of the imputed rental value: none
 * either), of the debt interest only the first-time buyer amount; tax value and mortgage as
 * entered (the wealth tax is unchanged). The year of construction decided the flat rate only.
 */
export const reformHome = (
  home: TaxMapHomeInput,
  relationship: 's' | 'm',
  occupancyYear?: number | null,
  taxYear: number = homeReformYear
): TaxMapHomeInput => {
  const interest = firstBuyerInterest(home.interest ?? 0, relationship, occupancyYear, taxYear);
  return {
    rentalValue: 0,
    ...(interest > 0 ? { interest } : {}),
    ...(home.value !== undefined ? { value: home.value } : {}),
    ...(home.mortgage !== undefined ? { mortgage: home.mortgage } : {})
  };
};

/**
 * The home of the page while none is entered (an example, named as one): a house assessed at an
 * imputed rental value of 24'000 with a mortgage of 600'000 at 1.5 %, tax value 800'000. The
 * flat maintenance rate applies (no actual costs), the building is 15 years old (the assumption
 * of the engine).
 */
export const exampleHome: Readonly<TaxMapHomeInput> = Object.freeze({
  rentalValue: 24_000,
  interest: 9_000,
  value: 800_000,
  mortgage: 600_000
});
