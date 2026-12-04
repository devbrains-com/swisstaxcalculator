import type { TaxMapMoreInput } from '../taxes/taxMapInput';
import { parseCompare } from './detail';
import type { MapView } from './model';
import { sanitizeMore } from './more';

/**
 * The inputs of the page in the storage of the browser (localStorage), so that they survive a
 * reload. Nothing of it is sent anywhere: the server only ever sees what a calculation needs.
 * The key carries the version of the format: another format is another key, old data is ignored.
 */
export const STORAGE_KEY = 'sk-angaben-v1';

/** Amounts the user typed, kept while another mode is chosen ("Annahme", "keine") */
export type RememberedKey = 'pension0' | 'pension1' | 'premiums' | 'premiumsKids' | 'rent';
export const rememberedKeys: readonly RememberedKey[] = [
  'pension0',
  'pension1',
  'premiums',
  'premiumsKids',
  'rent'
];
export type Remembered = Partial<Record<RememberedKey, number>>;

export interface StoredState {
  v: 1;
  home: number | null;
  /** Gross income of the household (null: the field did not hold a valid amount) */
  income: number | null;
  relationship: 's' | 'm';
  children: number;
  /** Everything entered in "Mehr Angaben", also what does not apply to the household right now */
  more: TaxMapMoreInput;
  remembered: Remembered;
  /** Fields added with "Weitere Angabe hinzufügen" */
  extraFields: string[];
  compare: number[];
  /** View of the map, if the user chose it with the switch */
  view: MapView | null;
  /** The state as the query of the address: tells whether a link shows this very state */
  search: string;
}

export interface StorageLimits {
  maxIncome: number;
  maxChildren: number;
  extraFields: readonly string[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const integer = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : undefined;

/**
 * Reads the stored state. Anything that is not the expected format (another version, broken
 * JSON, a manipulated value) is ignored: a field that is invalid falls back to its default, a
 * text that is not an object of this version gives undefined.
 */
export const parseStored = (raw: string | null, limits: StorageLimits): StoredState | undefined => {
  if (!raw) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isObject(data) || data.v !== 1) return undefined;
  const remembered: Remembered = {};
  if (isObject(data.remembered)) {
    for (const key of rememberedKeys) {
      const value = integer(data.remembered[key], 0, 1_000_000);
      if (value !== undefined) remembered[key] = value;
    }
  }
  return {
    v: 1,
    home: integer(data.home, 1, 99999) ?? null,
    income: integer(data.income, 0, limits.maxIncome) ?? null,
    relationship: data.relationship === 'm' ? 'm' : 's',
    children: integer(data.children, 0, limits.maxChildren) ?? 0,
    more: sanitizeMore(data.more),
    remembered,
    extraFields: Array.isArray(data.extraFields)
      ? limits.extraFields.filter((field) => (data.extraFields as unknown[]).includes(field))
      : [],
    compare: Array.isArray(data.compare) ? parseCompare(data.compare.join(',')) : [],
    view: data.view === 'g' || data.view === 'k' ? data.view : null,
    search: typeof data.search === 'string' ? data.search.slice(0, 2000) : ''
  };
};

/** Reads the stored state of the browser (undefined: none, not readable or not available) */
export const readStored = (limits: StorageLimits): StoredState | undefined => {
  try {
    return parseStored(window.localStorage.getItem(STORAGE_KEY), limits);
  } catch {
    // private mode or storage disabled: the page works without it
    return undefined;
  }
};

/** Writes the state; null removes it. Never throws (a full or disabled storage is ignored) */
export const writeStored = (state: StoredState | null) => {
  try {
    if (state === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // the inputs then last until the page is closed
  }
};
