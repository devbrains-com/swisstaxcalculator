/**
 * [TI-CIRC-3-2009] [VS-LF-33b] Federal table for the conversion of capital benefits into life
 * annuities ("Tabelle zur Umrechnung von Kapitalleistungen in lebenslängliche Renten"): CHF of
 * annual annuity per CHF 1'000 of capital by the age of the beneficiary (completed years) and sex,
 * edition for payments received after 1 January 2006.
 *
 * Sources:
 * - https://www.bag.admin.ch/dam/de/sd-web/2RP-VXIjbal3/tabelle-zur-umrechnung-von-kapitalleistungen-in-lebesnlaengliche-renten.pdf
 * - TI Circolare 3/2009, annex (reproduces the table, example p. 6-7: CHF 700'000 man aged 51 ->
 *   24'962, CHF 300'000 woman aged 44 -> 9'255):
 *   https://m4.ti.ch/fileadmin/DFE/DC/DOC-CIRC/circ_2009_03.pdf#page=15
 * - VS: the SCC capital calculator reproduces the same values
 *   (https://taxcalculator.apps.vs.ch/home/benefit); a VS circular naming the edition was not
 *   found (docs/research/law-audit-2026.md, "TI and VS conversion table").
 *
 * The table ends at age 104; no extrapolation rule was found, ages above 104 use the value of 104
 * (assumption).
 */

/** Annuity per CHF 1'000 of capital, men, index = age 0..104 */
export const conversionTableMale: readonly number[] = [
  22.7, 22.79, 22.88, 22.98, 23.07, 23.17, 23.27, 23.38, 23.49, 23.6, 23.72, 23.84, 23.97, 24.1,
  24.24, 24.38, 24.52, 24.67, 24.83, 24.98, 25.15, 25.31, 25.48, 25.66, 25.84, 26.02, 26.22, 26.42,
  26.63, 26.84, 27.07, 27.31, 27.56, 27.82, 28.09, 28.38, 28.68, 29.0, 29.33, 29.68, 30.04, 30.43,
  30.83, 31.26, 31.71, 32.18, 32.68, 33.21, 33.77, 34.37, 35.0, 35.66, 36.37, 37.11, 37.9, 38.74,
  39.62, 40.57, 41.57, 42.64, 43.78, 45.0, 46.3, 47.69, 49.18, 50.77, 52.48, 54.32, 56.29, 58.42,
  60.71, 63.17, 65.83, 68.71, 71.82, 75.18, 78.82, 82.76, 87.03, 91.66, 96.68, 102.13, 108.03,
  114.44, 121.4, 128.94, 137.12, 145.99, 155.58, 165.95, 177.13, 189.17, 202.13, 216.06, 230.96,
  246.91, 263.99, 282.33, 302.11, 323.4, 346.18, 370.35, 395.89, 422.8, 451.05
];

/** Annuity per CHF 1'000 of capital, women, index = age 0..104 */
export const conversionTableFemale: readonly number[] = [
  22.49, 22.57, 22.65, 22.74, 22.83, 22.92, 23.02, 23.12, 23.22, 23.32, 23.43, 23.55, 23.66, 23.78,
  23.9, 24.03, 24.16, 24.3, 24.44, 24.59, 24.75, 24.9, 25.07, 25.24, 25.42, 25.6, 25.79, 25.99,
  26.19, 26.41, 26.63, 26.86, 27.1, 27.34, 27.6, 27.87, 28.15, 28.44, 28.74, 29.06, 29.39, 29.73,
  30.09, 30.46, 30.85, 31.26, 31.68, 32.13, 32.6, 33.09, 33.61, 34.16, 34.74, 35.35, 36.0, 36.69,
  37.41, 38.19, 39.02, 39.9, 40.84, 41.85, 42.93, 44.09, 45.33, 46.67, 48.12, 49.68, 51.38, 53.21,
  55.21, 57.38, 59.76, 62.36, 65.21, 68.34, 71.78, 75.58, 79.78, 84.43, 89.58, 95.3, 101.66, 108.72,
  116.57, 125.28, 134.93, 145.62, 157.41, 170.37, 184.58, 200.08, 216.92, 235.14, 254.76, 275.76,
  298.16, 322.03, 347.4, 374.38, 403.45, 434.16, 466.46, 500.29, 535.6
];

export const conversionTableMaxAge = conversionTableMale.length - 1;

/**
 * Annuity per CHF 1'000 of capital for a beneficiary. Unknown sex: the male column (DOCUMENT ONLY
 * assumption, the law requires the sex of the beneficiary; the ESTV calculator also defaults to a
 * man). Ages above 104: the value of 104 (no extrapolation rule found).
 */
export const getConversionRate = (age: number, sex: 'female' | 'male' | undefined) => {
  const index = Math.min(Math.max(Math.floor(age), 0), conversionTableMaxAge);
  return (sex === 'female' ? conversionTableFemale : conversionTableMale)[index];
};
