/** Cantons in the order of their official number (1 = ZH ... 26 = JU), as used by the geometry */
export const cantons = [
  ['ZH', 'Zürich'],
  ['BE', 'Bern'],
  ['LU', 'Luzern'],
  ['UR', 'Uri'],
  ['SZ', 'Schwyz'],
  ['OW', 'Obwalden'],
  ['NW', 'Nidwalden'],
  ['GL', 'Glarus'],
  ['ZG', 'Zug'],
  ['FR', 'Freiburg'],
  ['SO', 'Solothurn'],
  ['BS', 'Basel-Stadt'],
  ['BL', 'Basel-Landschaft'],
  ['SH', 'Schaffhausen'],
  ['AR', 'Appenzell Ausserrhoden'],
  ['AI', 'Appenzell Innerrhoden'],
  ['SG', 'St. Gallen'],
  ['GR', 'Graubünden'],
  ['AG', 'Aargau'],
  ['TG', 'Thurgau'],
  ['TI', 'Tessin'],
  ['VD', 'Waadt'],
  ['VS', 'Wallis'],
  ['NE', 'Neuenburg'],
  ['GE', 'Genf'],
  ['JU', 'Jura']
] as const;

export type CantonCode = (typeof cantons)[number][0];

export const cantonCodes: readonly string[] = cantons.map((canton) => canton[0]);

const names = new Map<string, string>(cantons.map(([code, name]) => [code, name]));
const numbers = new Map<string, number>(cantons.map(([code], index) => [code, index + 1]));

export const cantonName = (code: string) => names.get(code) ?? code;
/** Official canton number (1..26), 0 if unknown */
export const cantonNumber = (code: string) => numbers.get(code) ?? 0;
export const cantonCodeOfNumber = (number: number) => cantons[number - 1]?.[0];
