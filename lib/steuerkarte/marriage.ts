import {
  marriageMapConfessions,
  marriageMapDefaults,
  marriageMapLimits
} from '../taxes/marriageMapInput';
import type { MarriageMapConfession, MarriageMapInput } from '../taxes/marriageMapInput';
import { splitIncome } from './compare';
import type { CompareOrder, MapVersus } from './compare';
import type { MapView } from './model';
import { MARRIAGE_STORAGE_KEY } from './storage';
import type { SharedInputs } from './storage';

/**
 * The marriage map (/heirat): its inputs, how they travel in the address and in the storage of
 * the browser, and its words. The map itself is the compare mode (lib/steuerkarte/compare.ts):
 * scenario a is the married couple, b the same two people unmarried.
 */

export const MARRIAGE_VERSUS: MapVersus = {
  a: 'verheiratet',
  b: 'unverheiratet',
  positive: 'Heiratsstrafe',
  negative: 'Heiratsbonus',
  unit: 'CHF pro Jahr',
  period: 'pro Jahr',
  caption: 'Steuerdifferenz pro Jahr in CHF'
};

/** Household income of both partners together: the limit of the API (any split of it is valid) */
export const MAX_COUPLE_INCOME = marriageMapLimits.income;
export const MAX_COUPLE_WEALTH = marriageMapLimits.wealth;
export const MAX_COUPLE_CHILDREN = marriageMapLimits.children;
/** The slider of the split: partner 2 earns 0 to 50 percent of the income, in steps of 5 */
export const SPLIT_STEP = 5;
export const MAX_SPLIT = 50;

/**
 * The inputs only this page has (residence and children are shared with the other maps:
 * SharedInputs; the civil status is what this page compares)
 */
export interface MarriageInputs {
  /** Gross income of both partners together (null: the field does not hold a valid amount) */
  income: number | null;
  /** Share of the income the partner with the lower salary earns, in percent (0 to 50) */
  split: number;
  /** Net wealth of the couple */
  wealth: number;
  confession: MarriageMapConfession;
}

export const defaultMarriageInputs = (): MarriageInputs => ({
  income: marriageMapDefaults.income1 + marriageMapDefaults.income2,
  split: Math.round(
    (marriageMapDefaults.income2 / (marriageMapDefaults.income1 + marriageMapDefaults.income2)) *
      100
  ),
  wealth: marriageMapDefaults.wealth,
  confession: marriageMapDefaults.confession
});

/** The salaries of the two partners (the first one earns more or the same) */
export const partnerIncomes = (inputs: Pick<MarriageInputs, 'income' | 'split'>) =>
  splitIncome(inputs.income ?? 0, inputs.split);

/** The body of POST /api/marriage-map for the inputs (undefined: no valid income) */
export const marriageRequest = (
  shared: Pick<SharedInputs, 'home' | 'children'>,
  inputs: MarriageInputs
): MarriageMapInput | undefined => {
  if (inputs.income === null) return undefined;
  const [income1, income2] = partnerIncomes(inputs);
  return {
    bfs: shared.home ?? undefined,
    income1,
    income2,
    children: shared.children,
    wealth: inputs.wealth,
    confession: inputs.confession
  };
};

/* ───── the address ───── */

/** Parameters of the address that carry inputs of this page (bfs, kids: the shared ones) */
export const MARRIAGE_STATE_PARAMS: readonly string[] = [
  'bfs',
  'kids',
  'income',
  'split',
  'wealth',
  'conf',
  'view',
  'sort'
];

const confessionCodes: [MarriageMapConfession, string][] = [
  ['protestant', 'ref'],
  ['roman', 'kath'],
  ['christ', 'ck']
];
const confessionCode = (confession: MarriageMapConfession) =>
  confessionCodes.find(([value]) => value === confession)?.[1];
const confessionOfCode = (code: string | null): MarriageMapConfession =>
  confessionCodes.find(([, short]) => short === code)?.[0] ?? 'other';

const integer = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : undefined;
/** A split as the slider holds it: a multiple of its step */
const splitOf = (value: number | undefined) =>
  value === undefined ? undefined : Math.round(value / SPLIT_STEP) * SPLIT_STEP;

/** Writes the inputs into a query: only what differs from the defaults */
export const marriageQuery = (
  shared: Pick<SharedInputs, 'home' | 'children'>,
  inputs: MarriageInputs
) => {
  const query: Record<string, string> = {};
  const defaults = defaultMarriageInputs();
  if (shared.home !== null) query.bfs = String(shared.home);
  if (inputs.income !== null && inputs.income !== defaults.income)
    query.income = String(inputs.income);
  if (inputs.split !== defaults.split) query.split = String(inputs.split);
  if (shared.children) query.kids = String(shared.children);
  if (inputs.wealth > 0) query.wealth = String(inputs.wealth);
  const confession = confessionCode(inputs.confession);
  if (confession) query.conf = confession;
  return query;
};

/** Reads the inputs of a query: what it does not name (or names wrongly) is the default */
export const readMarriageQuery = (
  query: URLSearchParams
): { home: number | null; children: number; inputs: MarriageInputs } => {
  const number = (name: string, min: number, max: number) => {
    const raw = query.get(name);
    return raw === null || !/^\d{1,10}$/.test(raw) ? undefined : integer(Number(raw), min, max);
  };
  const defaults = defaultMarriageInputs();
  return {
    home: number('bfs', 1, 99999) ?? null,
    children: number('kids', 0, MAX_COUPLE_CHILDREN) ?? 0,
    inputs: {
      income: number('income', 0, MAX_COUPLE_INCOME) ?? defaults.income,
      split: splitOf(number('split', 0, MAX_SPLIT)) ?? defaults.split,
      wealth: number('wealth', 0, MAX_COUPLE_WEALTH) ?? defaults.wealth,
      confession: confessionOfCode(query.get('conf'))
    }
  };
};

/* ───── the storage of the browser ───── */

/** Entry of the session history that names the inputs an address of this page was written for */
export const MARRIAGE_HISTORY_TAG = 'skHeirat';

/** The stored state field by field: the inputs, the view and the order of the ranking */
export type MarriageFields = MarriageInputs & { view: MapView | null; order: CompareOrder };
export const marriageFields = (state?: MarriageFields): MarriageFields =>
  state ? { ...state } : { ...defaultMarriageInputs(), view: null, order: 'desc' };

/**
 * The inputs of this page in the storage of the browser, with the same rules as the other maps
 * (lib/steuerkarte/storage.ts): versioned key, an id that tells inputs deleted elsewhere from
 * inputs never stored, invalid data ignored. Residence and children are not in here: they are
 * the stored inputs of the income map.
 */
export interface StoredMarriage {
  v: 1;
  id: string;
  fields: MarriageFields;
  /** The state as the query of the address: tells whether a link shows this very state */
  search: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The fields of anything that was stored: an invalid field falls back to its default */
export const sanitizeMarriageFields = (raw: unknown): MarriageFields => {
  const defaults = marriageFields();
  if (!isObject(raw)) return defaults;
  return {
    // null: the field held no valid amount when it was stored
    income:
      raw.income === null ? null : (integer(raw.income, 0, MAX_COUPLE_INCOME) ?? defaults.income),
    split: splitOf(integer(raw.split, 0, MAX_SPLIT)) ?? defaults.split,
    wealth: integer(raw.wealth, 0, MAX_COUPLE_WEALTH) ?? defaults.wealth,
    confession:
      typeof raw.confession === 'string' &&
      marriageMapConfessions.includes(raw.confession as MarriageMapConfession)
        ? (raw.confession as MarriageMapConfession)
        : defaults.confession,
    view: raw.view === 'g' || raw.view === 'k' ? raw.view : null,
    order: raw.order === 'asc' ? 'asc' : 'desc'
  };
};

/** Reads a stored state: anything that is not this format gives undefined */
export const parseStoredMarriage = (raw: string | null): StoredMarriage | undefined => {
  if (!raw) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isObject(data) || data.v !== 1) return undefined;
  return {
    v: 1,
    id: typeof data.id === 'string' && /^[\w-]{1,40}$/.test(data.id) ? data.id : '0',
    fields: sanitizeMarriageFields(data.fields),
    search: typeof data.search === 'string' ? data.search.slice(0, 2000) : ''
  };
};

export const readStoredMarriage = (): StoredMarriage | undefined => {
  try {
    return parseStoredMarriage(window.localStorage.getItem(MARRIAGE_STORAGE_KEY));
  } catch {
    // private mode or storage disabled: the page works without it
    return undefined;
  }
};

/** Writes the state; null removes it. Never throws: false if the storage did not take it */
export const writeStoredMarriage = (state: StoredMarriage | null) => {
  try {
    if (state === null) window.localStorage.removeItem(MARRIAGE_STORAGE_KEY);
    else window.localStorage.setItem(MARRIAGE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
};

/* ───── words ───── */

/** "60 % / 40 %": the shares of the two partners (the label of the slider) */
export const splitText = (split: number) => `${100 - split} % / ${split} %`;
/** "60/40": the same in a summary of the inputs */
export const splitShort = (split: number) => `${100 - split}/${split}`;

/**
 * The household in a line: "CHF 150’000 · 60/40 · keine Kinder" (no valid income: a dash). The
 * map is calculated for it from the first visit on, so it is shown where the inputs are closed.
 */
export const householdText = (
  inputs: Pick<MarriageInputs, 'income' | 'split'>,
  children: number,
  format: (value: number) => string
) =>
  `CHF ${inputs.income === null ? '–' : format(inputs.income)} · ${splitShort(inputs.split)} · ${
    children === 0 ? 'keine Kinder' : children === 1 ? '1 Kind' : `${children} Kinder`
  }`;

/**
 * What a result on screen was calculated for, in the inputs that differ from the ones entered
 * now ("60/40", "CHF 150’000 · 2 Kinder"): it names a previous result while the one of the
 * inputs is missing. Empty if nothing differs.
 */
export const previousHouseholdText = (
  shown: {
    incomes: readonly [number, number];
    children: number;
    wealth: number;
    confession: MarriageMapConfession;
  },
  inputs: MarriageInputs,
  children: number,
  format: (value: number) => string
) => {
  const income = shown.incomes[0] + shown.incomes[1];
  const share = income > 0 ? (100 * Math.min(...shown.incomes)) / income : 0;
  const split = Math.round(share / SPLIT_STEP) * SPLIT_STEP;
  const parts: string[] = [];
  if (income !== inputs.income) parts.push(`CHF ${format(income)}`);
  if (split !== inputs.split) parts.push(splitShort(split));
  if (shown.children !== children) {
    parts.push(
      shown.children === 0
        ? 'keine Kinder'
        : shown.children === 1
          ? '1 Kind'
          : `${shown.children} Kinder`
    );
  }
  if (shown.wealth !== inputs.wealth) {
    parts.push(shown.wealth ? `Vermögen CHF ${format(shown.wealth)}` : 'kein Vermögen');
  }
  if (shown.confession !== inputs.confession) {
    parts.push(marriageConfessionText(shown.confession));
  }
  return parts.join(' · ');
};

/** The inputs are the ones of a first visit: the household on screen is an example */
export const isExampleHousehold = (inputs: MarriageInputs, children: number) => {
  const defaults = defaultMarriageInputs();
  return (
    children === 0 &&
    inputs.income === defaults.income &&
    inputs.split === defaults.split &&
    inputs.wealth === defaults.wealth &&
    inputs.confession === defaults.confession
  );
};

export const marriageConfessions: { value: MarriageMapConfession; label: string; text: string }[] =
  [
    { value: 'other', label: 'keine', text: 'konfessionslos' },
    { value: 'protestant', label: 'ref.', text: 'reformiert' },
    { value: 'roman', label: 'kath.', text: 'katholisch' },
    { value: 'christ', label: 'christkath.', text: 'christkatholisch' }
  ];
export const marriageConfessionText = (confession: MarriageMapConfession) =>
  marriageConfessions.find((option) => option.value === confession)?.text ?? '';
