import {
  capitalMapDefaults,
  capitalMapLimits,
  capitalMapMaxYears,
  countCapitalAdjusted
} from '../taxes/capitalMapInput';
import type {
  CapitalMapConfession,
  CapitalMapInput,
  CapitalMapSex
} from '../taxes/capitalMapInput';
import type { CapitalMapResult } from '../taxes/capitalMap';
import type { TaxMapResult } from '../taxes/taxMap';
import { parseCompare } from './detail';
import type { MapView } from './model';
import { CAPITAL_STORAGE_KEY } from './storage';
import type { SharedInputs } from './storage';

/**
 * The capital map (/kapitalbezug): its inputs, how they travel in the address and in the storage
 * of the browser, and the words for how each canton taxes pension capital.
 */

export const MAX_CAPITAL = capitalMapLimits.amount;
export const MAX_CAPITAL_CHILDREN = 9;
export const MAX_YEARS = capitalMapMaxYears;
export const [MIN_AGE, MAX_AGE] = capitalMapLimits.age;

/**
 * The inputs only this page has (residence, civil status and children are shared with the income
 * map: SharedInputs)
 */
export interface CapitalInputs {
  /** Capital withdrawn in total (null: the field does not hold a valid amount) */
  amount: number | null;
  /** Staggering: number of yearly withdrawals */
  years: number;
  age: number;
  sex: CapitalMapSex;
  confession: CapitalMapConfession;
  /** Married: part of the capital the spouse receives (0: one person receives everything) */
  partnerCapital: number;
  /** Age of the spouse (undefined: the same age) */
  partnerAge?: number;
  /** Sex of the spouse (undefined: the other one) */
  partnerSex?: CapitalMapSex;
  partnerConfession: CapitalMapConfession;
}

export const defaultCapitalInputs = (): CapitalInputs => ({
  amount: capitalMapDefaults.amount,
  years: capitalMapDefaults.years,
  age: capitalMapDefaults.age,
  sex: capitalMapDefaults.sex,
  confession: capitalMapDefaults.confession,
  partnerCapital: 0,
  partnerConfession: capitalMapDefaults.confession
});

const otherSex = (sex: CapitalMapSex): CapitalMapSex => (sex === 'm' ? 'f' : 'm');
/** Sex of the spouse: as entered, else the other one */
export const partnerSexOf = (inputs: CapitalInputs) => inputs.partnerSex ?? otherSex(inputs.sex);
/** Capital of the spouse as it applies: only for couples, at most the whole capital */
export const partnerCapitalOf = (inputs: CapitalInputs, relationship: 's' | 'm') =>
  relationship === 'm' ? Math.min(inputs.partnerCapital, inputs.amount ?? 0) : 0;

/** The body of POST /api/capital-map for the inputs (undefined: no valid amount) */
export const capitalRequest = (
  shared: SharedInputs,
  inputs: CapitalInputs
): CapitalMapInput | undefined => {
  if (inputs.amount === null) return undefined;
  const capital = partnerCapitalOf(inputs, shared.relationship);
  return {
    bfs: shared.home ?? undefined,
    amount: inputs.amount,
    relationship: shared.relationship,
    children: shared.children,
    years: inputs.years,
    age: inputs.age,
    sex: inputs.sex,
    confession: inputs.confession,
    partner:
      shared.relationship === 'm'
        ? {
            capital,
            confession: inputs.partnerConfession,
            // age and sex of the spouse only matter while the spouse receives capital
            ...(capital > 0
              ? { age: inputs.partnerAge ?? inputs.age, sex: partnerSexOf(inputs) }
              : {})
          }
        : undefined
  };
};

/** Number of inputs behind "Mehr Angaben" that differ from the simple case */
export const capitalAdjusted = (shared: SharedInputs, inputs: CapitalInputs) => {
  const request = capitalRequest(shared, { ...inputs, amount: inputs.amount ?? 0 });
  return request ? countCapitalAdjusted(request) : 0;
};

/**
 * The result as the shared map model reads it (lib/steuerkarte/model.ts): the columns of the
 * chosen staggering, the capital in the place of the income (so "percent of the amount" is the
 * percent of the capital) and no personal tax.
 */
export const capitalAsTaxMapResult = (result: CapitalMapResult): TaxMapResult => ({
  year: result.year,
  version: result.version,
  home: result.home,
  income: result.amount,
  relationship: result.relationship,
  children: result.children,
  adjusted: result.adjusted,
  persons: [],
  bund: result.bund[result.years - 1] ?? 0,
  canton: result.canton,
  city: result.city,
  church: result.church,
  personal: result.canton.map(() => 0),
  total: result.totals[result.years - 1] ?? [],
  calcMs: result.calcMs
});

/* ───── the address ───── */

/** Parameters of the address that carry inputs of this page (bfs, status, kids: the shared ones) */
export const CAPITAL_STATE_PARAMS: readonly string[] = [
  'bfs',
  'status',
  'k',
  'n',
  'kids',
  'vs',
  'view',
  'age',
  'sex',
  'conf',
  'pk',
  'pa',
  'ps',
  'pc'
];

const confessionCodes: [CapitalMapConfession, string][] = [
  ['protestant', 'ref'],
  ['roman', 'kath'],
  ['christ', 'ck']
];
const confessionCode = (confession: CapitalMapConfession) =>
  confessionCodes.find(([value]) => value === confession)?.[1];
const confessionOfCode = (code: string | null): CapitalMapConfession =>
  confessionCodes.find(([, short]) => short === code)?.[0] ?? 'other';

const integer = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : undefined;

/**
 * Writes the inputs into a query: only what differs from the defaults, and of the spouse only
 * what applies (a single person has none).
 */
export const capitalQuery = (shared: SharedInputs, inputs: CapitalInputs) => {
  const query: Record<string, string> = {};
  const defaults = defaultCapitalInputs();
  if (shared.home !== null) query.bfs = String(shared.home);
  if (shared.relationship === 'm') query.status = 'm';
  if (inputs.amount !== null && inputs.amount !== defaults.amount) query.k = String(inputs.amount);
  if (inputs.years !== defaults.years) query.n = String(inputs.years);
  if (shared.children) query.kids = String(shared.children);
  if (inputs.age !== defaults.age) query.age = String(inputs.age);
  if (inputs.sex !== defaults.sex) query.sex = inputs.sex;
  const confession = confessionCode(inputs.confession);
  if (confession) query.conf = confession;
  if (shared.relationship === 'm') {
    const partnerConfession = confessionCode(inputs.partnerConfession);
    if (partnerConfession) query.pc = partnerConfession;
    if (inputs.partnerCapital > 0) {
      query.pk = String(inputs.partnerCapital);
      if (inputs.partnerAge !== undefined && inputs.partnerAge !== inputs.age)
        query.pa = String(inputs.partnerAge);
      if (inputs.partnerSex !== undefined && inputs.partnerSex !== otherSex(inputs.sex))
        query.ps = inputs.partnerSex;
    }
  }
  return query;
};

/** Reads the inputs of a query: what it does not name (or names wrongly) is the default */
export const readCapitalQuery = (
  query: URLSearchParams
): { shared: SharedInputs; inputs: CapitalInputs } => {
  const number = (name: string, min: number, max: number) => {
    const raw = query.get(name);
    return raw === null || !/^\d{1,9}$/.test(raw) ? undefined : integer(Number(raw), min, max);
  };
  const sex = (name: string): CapitalMapSex | undefined => {
    const raw = query.get(name);
    return raw === 'm' || raw === 'f' ? raw : undefined;
  };
  const defaults = defaultCapitalInputs();
  const status = query.get('status');
  const amount = number('k', 0, MAX_CAPITAL) ?? defaults.amount;
  return {
    shared: {
      home: number('bfs', 1, 99999) ?? null,
      relationship: status === 'm' || status === 'verheiratet' ? 'm' : 's',
      children: number('kids', 0, MAX_CAPITAL_CHILDREN) ?? 0
    },
    inputs: {
      amount,
      years: number('n', 1, MAX_YEARS) ?? defaults.years,
      age: number('age', MIN_AGE, MAX_AGE) ?? defaults.age,
      sex: sex('sex') ?? defaults.sex,
      confession: confessionOfCode(query.get('conf')),
      partnerCapital: number('pk', 0, MAX_CAPITAL) ?? 0,
      partnerAge: number('pa', MIN_AGE, MAX_AGE),
      partnerSex: sex('ps'),
      partnerConfession: confessionOfCode(query.get('pc'))
    }
  };
};

/* ───── the storage of the browser ───── */

/** Entry of the session history that names the inputs an address of this page was written for */
export const CAPITAL_HISTORY_TAG = 'skKapital';

/**
 * The inputs of this page in the storage of the browser (key CAPITAL_STORAGE_KEY), with the same
 * rules as the income map (lib/steuerkarte/storage.ts): versioned key, an id that tells inputs
 * deleted elsewhere from inputs never stored, invalid data ignored. Residence, civil status and
 * children are not in here: they are the stored inputs of the income map.
 */
export interface StoredCapital {
  v: 1;
  id: string;
  inputs: CapitalInputs;
  compare: number[];
  /** View of the map, if the user chose it with the switch */
  view: MapView | null;
  /** The state as the query of the address: tells whether a link shows this very state */
  search: string;
}

/**
 * The stored state field by field (the inputs, the comparison, the view): what a tab compares
 * with the storage, so that it writes only what was edited in it (mergeFields)
 */
export type CapitalFields = CapitalInputs & Pick<StoredCapital, 'compare' | 'view'>;
export const capitalFields = (
  state?: Pick<StoredCapital, 'inputs' | 'compare' | 'view'>
): CapitalFields =>
  state
    ? { ...state.inputs, compare: state.compare, view: state.view }
    : { ...defaultCapitalInputs(), compare: [], view: null };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const confessions: readonly string[] = ['other', 'protestant', 'roman', 'christ'];
const confessionOf = (value: unknown): CapitalMapConfession =>
  typeof value === 'string' && confessions.includes(value)
    ? (value as CapitalMapConfession)
    : 'other';
const sexOf = (value: unknown): CapitalMapSex | undefined =>
  value === 'm' || value === 'f' ? value : undefined;

/** The inputs of anything that was stored: an invalid field falls back to its default */
export const sanitizeCapitalInputs = (raw: unknown): CapitalInputs => {
  const defaults = defaultCapitalInputs();
  if (!isObject(raw)) return defaults;
  return {
    // null: the field held no valid amount when it was stored
    amount: raw.amount === null ? null : (integer(raw.amount, 0, MAX_CAPITAL) ?? defaults.amount),
    years: integer(raw.years, 1, MAX_YEARS) ?? defaults.years,
    age: integer(raw.age, MIN_AGE, MAX_AGE) ?? defaults.age,
    sex: sexOf(raw.sex) ?? defaults.sex,
    confession: confessionOf(raw.confession),
    partnerCapital: integer(raw.partnerCapital, 0, MAX_CAPITAL) ?? 0,
    partnerAge: integer(raw.partnerAge, MIN_AGE, MAX_AGE),
    partnerSex: sexOf(raw.partnerSex),
    partnerConfession: confessionOf(raw.partnerConfession)
  };
};

/** Reads a stored state: anything that is not this format gives undefined */
export const parseStoredCapital = (raw: string | null): StoredCapital | undefined => {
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
    inputs: sanitizeCapitalInputs(data.inputs),
    compare: Array.isArray(data.compare) ? parseCompare(data.compare.join(',')) : [],
    view: data.view === 'g' || data.view === 'k' ? data.view : null,
    search: typeof data.search === 'string' ? data.search.slice(0, 2000) : ''
  };
};

export const readStoredCapital = (): StoredCapital | undefined => {
  try {
    return parseStoredCapital(window.localStorage.getItem(CAPITAL_STORAGE_KEY));
  } catch {
    // private mode or storage disabled: the page works without it
    return undefined;
  }
};

/** Writes the state; null removes it. Never throws: false if the storage did not take it */
export const writeStoredCapital = (state: StoredCapital | null) => {
  try {
    if (state === null) window.localStorage.removeItem(CAPITAL_STORAGE_KEY);
    else window.localStorage.setItem(CAPITAL_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
};

/* ───── words ───── */

export const yearsText = (years: number) => (years === 1 ? '1 Jahr' : `${years} Jahre`);
/**
 * The capital of one of the yearly withdrawals in words: "CHF 250’000", or "ca. CHF 166’667"
 * where the capital does not divide (the parts then differ by a franc)
 */
export const payoutText = (
  payouts: readonly number[],
  format: (value: number) => string,
  currency = ''
) => {
  if (!payouts.length) return '';
  const even = payouts.every((part) => part === payouts[0]);
  return `${even ? '' : 'ca. '}${currency}${format(payouts[0])}`;
};
/**
 * The taxes of the years of a staggering: one amount if every year is taxed alike (`each`), else
 * their average, to be labelled as one (the years differ where the parts differ by a franc or the
 * age matters: Tessin, Wallis)
 */
export const yearlyTaxes = (taxes: readonly number[]) => {
  if (!taxes.length) return undefined;
  const even = taxes.every((tax) => tax === taxes[0]);
  const average = taxes.reduce((sum, tax) => sum + tax, 0) / taxes.length;
  return { even, average, taxes };
};
/**
 * Index of the municipality in the middle of a column of taxes (the lower median; equal taxes in
 * the order of the columns): the stand-in for a residence nobody chose yet
 */
export const medianIndex = (column: readonly number[]) => {
  if (!column.length) return -1;
  const order = column.map((_, index) => index).sort((a, b) => column[a] - column[b] || a - b);
  return order[Math.ceil(order.length / 2) - 1];
};
export const inYearsText = (years: number) =>
  years === 1 ? 'in einem Jahr' : `in ${years} Jahren`;

export const confessionOptions: { value: CapitalMapConfession; label: string; text: string }[] = [
  { value: 'other', label: 'keine', text: 'konfessionslos' },
  { value: 'protestant', label: 'ref.', text: 'reformiert' },
  { value: 'roman', label: 'kath.', text: 'katholisch' },
  { value: 'christ', label: 'christkath.', text: 'christkatholisch' }
];
export const confessionText = (confession: CapitalMapConfession) =>
  confessionOptions.find((option) => option.value === confession)?.text ?? '';

/** The four ways a canton taxes pension capital, in two words for the detail card */
export type CapitalMethod = 'Rentensatz' | 'Anteil am Tarif' | 'Eigener Tarif' | 'Fester Satz';

/**
 * How each canton calculates the simple tax on pension capital, in one sentence (the rules of
 * 2026 with their legal basis: lib/taxes/pensionCapital/provider.ts). Canton and municipality
 * multiply it with their Steuerfuss.
 */
export const capitalMethods: Record<string, [method: CapitalMethod, rule: string]> = {
  ZH: ['Rentensatz', 'Steuersatz einer Rente von 1/20 des Kapitals, mindestens 2 %.'],
  BE: ['Eigener Tarif', 'Eigener, steigender Tarif für Vorsorgekapital.'],
  LU: ['Eigener Tarif', '0,5 % auf den ersten 40’000 Franken, darüber 1,4 %.'],
  UR: ['Fester Satz', '1,9 % auf dem ganzen Kapital.'],
  SZ: ['Rentensatz', 'Steuersatz einer Rente von 1/25 des Kapitals, höchstens 1,5 %.'],
  OW: ['Anteil am Tarif', 'Zwei Fünftel des normalen Einkommenstarifs.'],
  NW: ['Anteil am Tarif', 'Ein Viertel des Einkommenstarifs, mindestens 0,5 %.'],
  GL: ['Fester Satz', '4 % auf dem ganzen Kapital.'],
  ZG: [
    'Anteil am Tarif',
    '30 % des Einkommenstarifs bis 230’600 Franken, darüber 40 %; mindestens 1 %.'
  ],
  FR: ['Eigener Tarif', '1 % bis 5 %, in Stufen von 50’000 Franken.'],
  SO: ['Anteil am Tarif', 'Ein Viertel des Einkommenstarifs.'],
  BS: ['Eigener Tarif', '3 % bis 8 %. Ehepartner werden getrennt besteuert.'],
  BL: [
    'Eigener Tarif',
    '2 % bis 400’000 Franken, darüber 6 %, höchstens 4,5 %. Ehepartner werden getrennt besteuert.'
  ],
  SH: ['Anteil am Tarif', 'Ein Fünftel des Einkommenstarifs.'],
  AR: ['Eigener Tarif', '1 % bis 417’200 Franken, darüber 1,33 % (Verheiratete: 0,75 % und 1 %).'],
  AI: ['Anteil am Tarif', 'Ein Viertel des Einkommenssatzes, mindestens 0,5 %.'],
  SG: ['Fester Satz', '2,2 % auf dem ganzen Kapital (Verheiratete: 2 %).'],
  GR: ['Rentensatz', 'Steuersatz einer Rente von 1/15 des Kapitals, zwischen 1,5 % und 2 %.'],
  AG: ['Anteil am Tarif', '30 % des Einkommenstarifs, mindestens 1 %.'],
  TG: ['Fester Satz', '2,4 % auf dem ganzen Kapital (Verheiratete: 2 %).'],
  TI: [
    'Rentensatz',
    'Steuersatz der Rente, die deinem Alter und Geschlecht entspricht, zwischen 2 % und 3 %.'
  ],
  VD: ['Anteil am Tarif', 'Ein Fünftel des Einkommenstarifs.'],
  VS: [
    'Rentensatz',
    'Steuersatz der Rente, die deinem Alter und Geschlecht entspricht, zwischen 2 % und 4 %.'
  ],
  NE: ['Anteil am Tarif', 'Ein Viertel des Einkommenstarifs, mindestens 2,5 %.'],
  GE: ['Anteil am Tarif', 'Ein Fünftel des Einkommenstarifs.'],
  JU: ['Eigener Tarif', 'Eigener, steigender Tarif für Vorsorgekapital.']
};

/**
 * Schwyz: the law in force caps the simple tax at 1.5 % for capital due from 2026 (§ 38 StG SZ),
 * but an appeal against the revision is pending at the Federal Supreme Court. Until it is
 * decided, the canton assesses provisionally with the former cap of 2.5 % and corrects
 * afterwards. The page shows the law in force and says so on every municipality of the canton.
 */
export const PROVISIONAL_CANTON = 'SZ';
