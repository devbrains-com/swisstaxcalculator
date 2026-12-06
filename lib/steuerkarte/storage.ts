import { taxMapLimits } from '../taxes/taxMapInput';
import type { TaxMapHomeInput } from '../taxes/taxMapInput';
import { parseCompare } from './detail';
import type { MapView } from './model';
import { sanitizeHome, sanitizeMore } from './more';
import type { MoreState } from './more';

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
/** Highest amount per remembered field: the limit of the field it goes back into (the API's) */
export const rememberedLimits: Record<RememberedKey, number> = {
  pension0: taxMapLimits.pension,
  pension1: taxMapLimits.pension,
  premiums: taxMapLimits.premiums,
  premiumsKids: taxMapLimits.premiums,
  rent: taxMapLimits.rent
};
/** A remembered amount as it may go back into its field (undefined: not a valid amount of it) */
export const rememberedAmount = (key: RememberedKey, value: unknown) =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= rememberedLimits[key]
    ? value
    : undefined;

/** The amounts that are in the fields right now (unknown: a mode like "none", or no own amount) */
export const activeAmounts = (more: MoreState): Record<RememberedKey, unknown> => ({
  pension0: more.persons?.[0]?.pension,
  pension1: more.persons?.[1]?.pension,
  premiums: more.premiums,
  premiumsKids: more.premiumsKids,
  rent: more.rent
});

/**
 * The remembered amounts of a state that is restored: what is in a field wins over a number typed
 * some time before.
 * - `stored`: the memory this state was stored with. It was kept in step with the fields, so it
 *   tells a cleared field (holds 0, nothing remembered: "Eigener Betrag" starts from the
 *   assumption again) from an entered 0 (remembered as 0). A field that holds 0 is therefore left
 *   as stored; any other amount in a field is the remembered one.
 * - without it (a state from a link, which carries no memory): every amount in a field, also 0.
 */
export const restoredRemembered = (
  active: Record<RememberedKey, unknown>,
  stored?: Remembered
): Remembered => {
  const next: Remembered = { ...stored };
  for (const key of rememberedKeys) {
    const amount = rememberedAmount(key, active[key]);
    if (amount === undefined || (amount === 0 && stored)) continue;
    next[key] = amount;
  }
  return next;
};

/** Entry of the session history (history.state) that names the inputs an address was written for */
export const HISTORY_TAG = 'skAngaben';

export interface StoredState {
  v: 1;
  /**
   * Names this set of inputs from its first write until it is deleted. A page that knows another
   * id than the stored one (or finds nothing where its inputs were) learns that they were deleted
   * elsewhere, and does not write them back (storageVerdict).
   */
  id: string;
  home: number | null;
  /** Gross income of the household (null: the field did not hold a valid amount) */
  income: number | null;
  relationship: 's' | 'm';
  children: number;
  /** Everything entered in "Mehr Angaben", also what does not apply to the household right now */
  more: MoreState;
  remembered: Remembered;
  /**
   * The own home while the switch «Eigenes Haus» is off: its values are kept like the amounts of
   * `remembered`, back on they are there again
   */
  homeKept?: Partial<TaxMapHomeInput>;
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
      const value = rememberedAmount(key, data.remembered[key]);
      if (value !== undefined) remembered[key] = value;
    }
  }
  const homeKept = sanitizeHome(data.homeKept);
  return {
    v: 1,
    id: typeof data.id === 'string' && /^[\w-]{1,40}$/.test(data.id) ? data.id : '0',
    home: integer(data.home, 1, 99999) ?? null,
    income: integer(data.income, 0, limits.maxIncome) ?? null,
    relationship: data.relationship === 'm' ? 'm' : 's',
    children: integer(data.children, 0, limits.maxChildren) ?? 0,
    more: sanitizeMore(data.more, homeKept !== undefined),
    remembered,
    ...(homeKept ? { homeKept } : {}),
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

/** Writes the state; null removes it. Never throws: false if the storage did not take it */
export const writeStored = (state: StoredState | null) => {
  try {
    if (state === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // full or disabled: the inputs then last until the page is closed
    return false;
  }
};

/**
 * The capital map (/kapitalbezug) keeps its own inputs under its own key (the amount, the
 * staggering, age, confession, ...: lib/steuerkarte/capitalStorage.ts). The residence and the
 * civil status are the same on both pages: they live in the stored state of the income map, which
 * the capital map reads and patches (readShared, writeShared).
 */
export const CAPITAL_STORAGE_KEY = 'sk-kapital-v1';

/** The marriage map (/heirat) does the same with its inputs (lib/steuerkarte/marriage.ts) */
export const MARRIAGE_STORAGE_KEY = 'sk-heirat-v1';

/**
 * Tells the other tabs that the inputs were deleted. A tab can not see that from the two keys
 * alone: one that has nothing stored yet (a first input, its save still pending) finds the storage
 * as empty as before. The key is written and removed in one go: the other tabs get the storage
 * event, nothing is left in the browser.
 */
export const CLEAR_SIGNAL_KEY = 'sk-geloescht';

/**
 * "Angaben löschen", on every map and on the privacy page: nothing of the inputs is left in the
 * browser, and no other tab writes them back (isClearSignal). Never throws: false if the storage
 * is not available.
 */
export const clearAllStored = () => {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(CAPITAL_STORAGE_KEY);
    window.localStorage.removeItem(MARRIAGE_STORAGE_KEY);
    try {
      window.localStorage.setItem(CLEAR_SIGNAL_KEY, newStorageId());
    } finally {
      window.localStorage.removeItem(CLEAR_SIGNAL_KEY);
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * A storage event that says the inputs were deleted in another tab (or the whole storage was
 * emptied): a page drops its inputs and every save that is still pending, whether it has stored
 * anything yet or not.
 */
export const isClearSignal = (event: { key: string | null; newValue: string | null }) =>
  event.key === null || (event.key === CLEAR_SIGNAL_KEY && event.newValue !== null);

/** The inputs both map pages share */
export interface SharedInputs {
  home: number | null;
  relationship: 's' | 'm';
  children: number;
}
export const sharedKeys = ['home', 'relationship', 'children'] as const;
export const defaultShared = (): SharedInputs => ({ home: null, relationship: 's', children: 0 });
/** Most children both pages take */
const MAX_SHARED_CHILDREN = 9;

/** The stored state of the income map as it is (not validated: only a few fields are used) */
const rawStored = (): Record<string, unknown> | undefined => {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    return isObject(data) && data.v === 1 ? data : undefined;
  } catch {
    return undefined;
  }
};

const sharedOf = (data: Record<string, unknown>): SharedInputs => ({
  home: integer(data.home, 1, 99999) ?? null,
  relationship: data.relationship === 'm' ? 'm' : 's',
  children: integer(data.children, 0, MAX_SHARED_CHILDREN) ?? 0
});

/**
 * The id of the stored inputs of the income map (undefined: nothing stored). The capital map notes
 * it with the shared inputs it reads: inputs that are gone, or others, were deleted elsewhere.
 */
export const readSharedId = () => {
  const data = rawStored();
  if (!data) return undefined;
  return typeof data.id === 'string' && /^[\w-]{1,40}$/.test(data.id) ? data.id : '0';
};

/** Residence, civil status and children as the income map stored them (undefined: nothing) */
export const readShared = (): SharedInputs | undefined => {
  const data = rawStored();
  return data ? sharedOf(data) : undefined;
};

/**
 * Writes shared inputs into the stored state of the income map: only the fields given, everything
 * else in it stays as it is (also fields this version does not know, and the shared inputs
 * another tab wrote meanwhile). Without a stored state one is started, unless there is nothing to
 * carry over. Never throws: false if the storage did not take it.
 */
export const writeShared = (change: Partial<SharedInputs>) => {
  try {
    const keys = sharedKeys.filter((key) => change[key] !== undefined);
    if (!keys.length) return true;
    let data = rawStored();
    const before = data ? sharedOf(data) : defaultShared();
    if (keys.every((key) => before[key] === change[key])) return true;
    data ??= { v: 1, id: newStorageId() };
    for (const key of keys) data[key] = change[key];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
};

/**
 * The shared inputs a tab edited since it last looked at the storage (`synced`: what the storage
 * held then). Only these are written: a tab that was left open does not write back a residence
 * that another tab changed meanwhile.
 */
export const editedShared = (current: SharedInputs, synced: SharedInputs) => {
  const edited: Partial<SharedInputs> = {};
  for (const key of sharedKeys) {
    if (current[key] !== synced[key]) Object.assign(edited, { [key]: current[key] });
  }
  return edited;
};

/**
 * A tab looks at the storage again (`stored`; `synced`: what it held the last time): what another
 * tab changed is taken over (`adopt`), unless this tab edited the same field and has not stored it
 * yet. What the storage holds now is the new `synced`.
 */
export const mergeShared = (
  current: SharedInputs,
  synced: SharedInputs,
  stored: SharedInputs
): { adopt: Partial<SharedInputs>; synced: SharedInputs } => {
  const adopt: Partial<SharedInputs> = {};
  for (const key of sharedKeys) {
    const untouched = current[key] === synced[key];
    if (untouched && stored[key] !== current[key]) Object.assign(adopt, { [key]: stored[key] });
  }
  return { adopt, synced: { ...stored } };
};

/** Two stored values are the same (lists and null included) */
const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * The same for any set of stored fields (the inputs of the capital map): a tab looks at the
 * storage again. What another tab stored is taken over (`adopt`: field by field, undefined for a
 * field that is no longer set), unless this tab edited the field since it last looked (`current`
 * differs from `synced`): its edits stay and are what it writes. What the storage holds now is
 * the new `synced`. A tab that was left open therefore never writes back what it once read.
 */
export const mergeFields = <T extends object>(
  current: T,
  synced: T,
  stored: T
): { adopt: Partial<T>; synced: T } => {
  const adopt: Partial<T> = {};
  const keys = new Set([...Object.keys(current), ...Object.keys(synced), ...Object.keys(stored)]);
  for (const name of keys) {
    const key = name as keyof T;
    const untouched = sameValue(current[key], synced[key]);
    if (untouched && !sameValue(stored[key], current[key])) adopt[key] = stored[key];
  }
  return { adopt, synced: { ...stored } };
};

/** Whether this browser keeps anything at all (private mode, storage disabled: false) */
export const storageAvailable = () => {
  try {
    const probe = `${STORAGE_KEY}-probe`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
};

/** A new id for a set of inputs (random, says nothing about them) */
export const newStorageId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * What a page does with its inputs when it looks at the storage, before it writes and whenever
 * the storage changes. `own`: the id of the inputs this page read or wrote (undefined: none
 * yet), `stored`: the id in the storage (undefined: nothing stored).
 * - write: the storage holds this page's inputs, or nothing a page ever knew of
 * - reset: this page's inputs were stored and are gone: deleted in another tab or on the privacy
 *   page. They are not written back, the page starts over
 * - adopt: other inputs replaced them (deleted, then entered anew elsewhere): the page takes those
 */
export const storageVerdict = (
  own: string | undefined,
  stored: string | undefined
): 'write' | 'reset' | 'adopt' => {
  if (own === undefined || own === stored) return 'write';
  return stored === undefined ? 'reset' : 'adopt';
};

/**
 * Whether an address with inputs is a link someone opened, or one this page wrote itself for
 * inputs that were deleted since. `tag`: the id the page noted in the session history when it
 * wrote the address (undefined: the page did not write it: a shared link, a bookmark).
 * A deleted own address restores nothing: going back in the history does not bring inputs back.
 */
export const isDeletedOwnAddress = (tag: unknown, stored: string | undefined, available: boolean) =>
  available && typeof tag === 'string' && tag !== stored;

/** Parameters of the address that carry inputs (the state of the calculation) */
export const STATE_PARAMS: readonly string[] = [
  'bfs',
  'income',
  'status',
  'kids',
  'vs',
  'm',
  'view'
];

/**
 * Parameters that carry inputs in the address of any map page (the income map, the capital map,
 * the marriage map): an address with one of them is a link, which wins over the stored inputs.
 * The script that runs before the first paint needs them in one list; a test keeps it complete.
 */
export const ANY_STATE_PARAMS: readonly string[] = [
  ...STATE_PARAMS,
  // capital map
  'k',
  'n',
  'age',
  'sex',
  'conf',
  'pk',
  'pa',
  'ps',
  'pc',
  // marriage map
  'split',
  'wealth',
  'sort'
];

/** Attribute of <html> that names what the summary shows (the skeleton reserves that height) */
export const SUMMARY_ATTR = 'data-sk-sum';
/** Its tokens: `home` (a home municipality), `cmp` (compared municipalities) */
export const summaryTokens = (home: boolean, compared: boolean) =>
  (home ? 'home' : '') + (compared ? ' cmp' : '');

/**
 * Runs in <head>, before the first paint (must not depend on anything else): tells the page what
 * the summary will show once the inputs are restored, as tokens of `data-sk-sum` on <html>
 * (summaryTokens). The skeleton of small screens reserves that height, so nothing below it moves
 * while the page loads. Follows the rules of the restore: a link wins over the stored inputs, an
 * own address of deleted inputs restores nothing. Only for a page the server rendered: a map that
 * is mounted later (back from another page) sets the attribute itself, from the restored inputs.
 */
export const summaryBootScript = `(function(){try{var q=new URLSearchParams(location.search),s=null,ok=true;try{s=JSON.parse(localStorage.getItem('${STORAGE_KEY}'))}catch(e){ok=false}if(!s||s.v!==1)s=null;var l=${JSON.stringify(ANY_STATE_PARAMS)}.some(function(n){return q.has(n)});var t=(history.state||{}).${HISTORY_TAG};if(l&&ok&&typeof t==='string'&&t!==(s&&s.id))l=false;var h=l?/^[1-9]\\d*$/.test(q.get('bfs')||''):!!(s&&typeof s.home==='number');var c=l?/\\d/.test(q.get('vs')||''):!!(s&&s.compare&&s.compare.length);document.documentElement.setAttribute('${SUMMARY_ATTR}',(h?'home':'')+(c?' cmp':''))}catch(e){}})()`;
