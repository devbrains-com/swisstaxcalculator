import type { InjectionKey, Ref } from 'vue';
import type { LocationQueryRaw } from 'vue-router';
import type { Topology } from 'topojson-specification';
import type {
  TaxMapDetailResult,
  TaxMapEditGroup,
  TaxMapLedgerResult,
  TaxMapLocations,
  TaxMapResult
} from '~/lib/taxes/taxMap';
import { countAdjusted } from '~/lib/taxes/taxMapInput';
import type {
  TaxMapChildInput,
  TaxMapHomeInput,
  TaxMapMoreInput,
  TaxMapPersonInput
} from '~/lib/taxes/taxMapInput';
import { taxMapGeometryYears } from '~/lib/taxes/taxMapYears';
import { cantonNumber } from '~/lib/steuerkarte/cantons';
import {
  decodeMore,
  encodeMore,
  fitBuilt,
  fitMore,
  patchHome as patchHomeOf,
  removeHome as removeHomeOf,
  switchHome
} from '~/lib/steuerkarte/more';
import type { MoreState } from '~/lib/steuerkarte/more';
import { MAX_COMPARE, parseCompare } from '~/lib/steuerkarte/detail';
import { detailOf as detailOfModel } from '~/lib/steuerkarte/detailOf';
import type {
  CantonDetail,
  CantonPlace,
  Detail,
  MunicipalityDetail
} from '~/lib/steuerkarte/detailOf';
import { chf, childrenText, parseIncome, relationshipText } from '~/lib/steuerkarte/format';
import {
  activeAmounts,
  clearAllStored,
  defaultShared,
  HISTORY_TAG,
  isClearSignal,
  isDeletedOwnAddress,
  mergeShared,
  newStorageId,
  readShared,
  readStored,
  rememberedAmount,
  restoredRemembered,
  STATE_PARAMS,
  STORAGE_KEY,
  storageAvailable,
  storageVerdict,
  SUMMARY_ATTR,
  summaryTokens,
  writeStored
} from '~/lib/steuerkarte/storage';
import type {
  Remembered,
  RememberedKey,
  SharedInputs,
  StoredState
} from '~/lib/steuerkarte/storage';
import { buildModel, pinnedIn, prepareLocations } from '~/lib/steuerkarte/model';
import { createResidence } from '~/lib/steuerkarte/residence';
import type { MapView, ModelOptions, PreparedLocations } from '~/lib/steuerkarte/model';
import { createPageAlert } from '~/lib/steuerkarte/alert';
import { createLocationList, locationsUrl } from '~/lib/steuerkarte/locationList';
import { createInputRequest, createResponseCache, fetchWhenBusy } from '~/lib/steuerkarte/request';
import { aliasAfterStored, residenceAfter, storedHomeOf } from '~/lib/steuerkarte/years';
import type { HomeAlias } from '~/lib/steuerkarte/years';
import type { PlzIndex } from '~/lib/steuerkarte/search';

/**
 * State of the Steuerkarte: the user input, the server result of all municipalities and
 * everything derived from it. One instance per page, shared with the components by
 * provide/inject (useTaxMapStore).
 */

export const DEFAULT_INCOME = 100000;
export const MAX_INCOME = 100_000_000;
export const MAX_CHILDREN = 9;
/**
 * The tax year comes from the server (year of the result). The geometry of the latest year with
 * map data is fetched right away, in parallel with the first calculation: it is only shown if it
 * is the year of the result, otherwise the geometry of that year is loaded.
 */
const EXPECTED_YEAR = Math.max(...taxMapGeometryYears);
/** The earliest year the server can decide for (it offers the years with map data only) */
const EARLIEST_YEAR = Math.min(...taxMapGeometryYears);
const geometryUrl = (year: number) => `/geo/ch-${year}.topo.json`;
const plzUrl = (year: number) => `/geo/plz-${year}.json`;
const INCOME_DEBOUNCE_MS = 250;
const STORE_DEBOUNCE_MS = 200;
/** Parameters of the address that carry the calculation: a link with one of them is a whole state */
const LEDGER_DEBOUNCE_MS = 120;
/** Zooming in beyond this factor switches from cantons to municipalities */
const ZOOM_TO_MUNICIPALITIES = 1.7;
const ZOOM_BACK_TO_CANTONS = 1.15;

/** Field of "Mehr Angaben" behind "Weitere Angabe hinzufügen" */
export type ExtraField = 'eigentum' | 'essen' | 'beruf' | 'miete' | 'kkkinder' | 'uebrige';
/** Group of "Mehr Angaben" (a row that opens its fields) */
export type ProfileGroup = TaxMapEditGroup | 'kkkinder';
const EXTRA_FIELDS: readonly string[] = [
  'eigentum',
  'essen',
  'beruf',
  'miete',
  'kkkinder',
  'uebrige'
];

export type { CantonDetail, CantonPlace, Detail, MunicipalityDetail };

/** The map pages of the product (the tabs of the masthead) */
export type MapKind = 'income' | 'capital' | 'marriage' | 'years' | 'reform';
export type PageLink = { path: string; query?: Record<string, string> };
/** Where the tabs lead from a page: the shared inputs go along where the browser stores nothing */
export type PageLinks = Record<MapKind, PageLink>;

export interface Timing {
  /** Input change (request start) -> response parsed */
  roundTripMs: number;
  /** Batch calculation on the server */
  calcMs: number;
  /** Input change -> first frame of the recolored map */
  recolorMs?: number;
  modelMs?: number;
}

/**
 * Another map of the same household (the year comparison, useYearMap): the inputs, "Mehr
 * Angaben", the stored state and the address of the income map, with another request and what
 * that page adds to it. The calculation table and the tax rate curves are those of the income
 * map only.
 */
export interface TaxMapVariant {
  kind: MapKind;
  /** The request of all municipalities: the body of POST /api/tax-map and `body()` */
  url: string;
  /** What the request depends on beside the household, as a text and as fields of the body */
  key: () => string;
  body: () => Record<string, unknown>;
  /**
   * "Mehr Angaben" as this map sends them (the map of the imputed rental value adds its example
   * home while none is entered); absent: the inputs that apply to the household, if any
   */
  more?: (more: TaxMapMoreInput) => TaxMapMoreInput;
  /** Takes the response and returns it as the result the map model reads */
  commit: (data: unknown) => TaxMapResult;
  /** How the model reads the result (a comparison is centred on 0) */
  model: () => ModelOptions;
  /** Responses kept in the page (going back to inputs calculated before costs no request) */
  cache: number;
  /**
   * The parameters of the address that belong to the page, not to the household: a link with
   * only these is not a state of the household (the stored inputs still apply)
   */
  params: readonly string[];
  readQuery: (query: URLSearchParams) => void;
  /** The values of `params` for the address (undefined: not in the address) */
  query: () => Record<string, string | undefined>;
  /** What the result on screen was calculated for where it differs from the page ("2020") */
  previous: () => string | undefined;
  /** "Angaben löschen": the page's own state back to its defaults */
  reset: () => void;
}

const createTaxMap = (variant?: TaxMapVariant) => {
  const router = useRouter();

  /* ───── input ───── */
  const home = ref<number | null>(null);
  const incomeText = ref(chf(DEFAULT_INCOME));
  const relationship = ref<'s' | 'm'>('s');
  const children = ref(0);
  const view = ref<MapView>('g');
  /** The view was chosen with the switch (not by zooming) */
  let viewPinned = false;
  let viewByZoom = false;

  const income = computed(() => {
    const value = parseIncome(incomeText.value);
    return value !== undefined && value <= MAX_INCOME ? value : undefined;
  });

  /* ───── "Mehr Angaben" ───── */
  /** Everything the user entered (also what does not apply to the household right now) */
  const more = ref<MoreState>({});
  /** What applies to the household: sent to the server and written to the address */
  const moreFitted = computed(() =>
    fitMore(more.value, {
      relationship: relationship.value,
      children: children.value,
      // until the server names the tax year: the earliest it can be (a later year of
      // construction waits for it, the server refuses a building newer than the tax year)
      year: year.value ?? EARLIEST_YEAR
    })
  );
  const moreKey = computed(() => encodeMore(moreFitted.value));
  /** Number of advanced inputs that differ from the simple case */
  const adjusted = computed(() => countAdjusted(moreFitted.value));
  const patchPerson = (index: number, patch: Partial<TaxMapPersonInput>) => {
    const persons = [...(more.value.persons ?? [])];
    while (persons.length <= index) persons.push({});
    persons[index] = { ...persons[index], ...patch };
    more.value = { ...more.value, persons };
  };
  const patchKid = (index: number, patch: Partial<TaxMapChildInput>) => {
    const kids = [...(more.value.kids ?? [])];
    while (kids.length <= index) kids.push({});
    kids[index] = { ...kids[index], ...patch };
    more.value = { ...more.value, kids };
  };
  const patchMore = (patch: Partial<Omit<MoreState, 'persons' | 'kids' | 'home'>>) => {
    more.value = { ...more.value, ...patch };
  };

  /**
   * Own home. The switch «Eigenes Haus» is on once `more.home` is there; the home is part of the
   * calculation once its imputed rental value is entered (homeActive). Off, its values are kept
   * (homeKept) like the amounts of `remembered`: back on they are there again.
   */
  const homeKept = ref<Partial<TaxMapHomeInput>>();
  const owner = computed(() => more.value.home !== undefined);
  const homeActive = computed(() => moreFitted.value.home !== undefined);
  const setOwner = (on: boolean) => {
    const next = switchHome({ more: more.value, homeKept: homeKept.value }, on);
    more.value = next.more;
    homeKept.value = next.homeKept;
  };
  /** An amount of the home; undefined empties its field (an entered 0 stays a value) */
  const patchHome = (patch: Partial<TaxMapHomeInput>) => {
    more.value = patchHomeOf(more.value, patch);
  };
  /** The home and everything kept of it is gone (also other debts: they need a home) */
  const removeHome = () => {
    more.value = removeHomeOf(more.value);
    homeKept.value = undefined;
  };
  /**
   * Salaries: the household income is the sum of the persons. Person 2 earns what is entered for
   * it (at most the household income), person 1 the rest.
   */
  const secondIncome = computed(() =>
    relationship.value === 'm'
      ? Math.min(more.value.persons?.[1]?.income ?? 0, income.value ?? 0)
      : 0
  );
  const personIncome = (index: number) =>
    index === 0 ? (income.value ?? 0) - secondIncome.value : secondIncome.value;
  /**
   * A salary entered per person: the other one stays, the household income follows. The salary
   * is at most what the household limit leaves next to the other one (never at its cost).
   */
  const otherIncome = (index: number) =>
    relationship.value === 'm' ? personIncome(index === 0 ? 1 : 0) : 0;
  /** Highest salary of a person: what the household limit leaves next to the other salary */
  const personIncomeMax = (index: number) => MAX_INCOME - otherIncome(index);
  const setPersonIncome = (index: number, value: number | undefined) => {
    const other = otherIncome(index);
    const amount = Math.min(value ?? 0, MAX_INCOME - other);
    if (relationship.value === 'm') patchPerson(1, { income: index === 1 ? amount : other });
    incomeText.value = chf(amount + other);
  };

  /**
   * Amounts the user typed, kept while another mode is chosen: back on "Eigener Betrag" the
   * amount is there again.
   */
  const remembered = ref<Remembered>({});
  /** Follows the field: a cleared field forgets its amount, an older number never comes back */
  const remember = (key: RememberedKey, value: number | undefined) => {
    const next = { ...remembered.value };
    const amount = rememberedAmount(key, value);
    if (amount === undefined) delete next[key];
    else next[key] = amount;
    remembered.value = next;
  };
  /**
   * The remembered amounts of a restored state (a link, the storage): what is in a field wins over
   * what was typed some time before. `stored`: the memory the state was stored with; it tells a
   * cleared field from an entered 0 (restoredRemembered).
   */
  const seedRemembered = (stored?: Remembered) => {
    remembered.value = restoredRemembered(activeAmounts(more.value), stored);
  };
  const pensionKey = (index: number): RememberedKey => (index === 0 ? 'pension0' : 'pension1');
  /** Pension fund of a person: the assumption, an own amount (the one typed before) or none */
  const setPensionMode = (index: number, mode: 'estimate' | 'own' | 'none', fallback = 0) => {
    if (mode === 'estimate') patchPerson(index, { pension: undefined });
    else if (mode === 'none') patchPerson(index, { pension: 'none' });
    else patchPerson(index, { pension: remembered.value[pensionKey(index)] ?? fallback });
  };
  const setPension = (index: number, value: number | undefined) => {
    patchPerson(index, { pension: value ?? 0 });
    remember(pensionKey(index), value);
  };
  /** An amount of the household that is assumed until entered (premiums, rent) */
  const setOwn = (
    key: 'premiums' | 'premiumsKids' | 'rent',
    own: boolean,
    fallback: number | undefined = undefined
  ) => patchMore({ [key]: own ? (remembered.value[key] ?? fallback ?? 0) : undefined });
  const setOwnAmount = (key: 'premiums' | 'premiumsKids' | 'rent', value: number | undefined) => {
    patchMore({ [key]: value ?? 0 });
    remember(key, value);
  };

  /** Open group of the "Mehr Angaben" panel, and the fields added with "Weitere Angabe" */
  const profileGroup = ref<ProfileGroup | null>(null);
  const extraFields = ref<ExtraField[]>([]);
  /** Small screens: the "Mehr Angaben" sheet is open */
  const profileOpen = ref(false);
  /** Request to focus a field of the open group (id: that field, else the first one) */
  const focusProfileRequest = shallowRef<{ n: number; id?: string }>({ n: 0 });
  const resetMore = () => {
    more.value = {};
    extraFields.value = [];
    remembered.value = {};
    homeKept.value = undefined;
  };
  /**
   * Opens the field behind a value of the calculation and moves the focus there: the badge of a
   * value ("Annahme", "eingegeben") is the shortcut to change it.
   */
  const editGroup = (group: ProfileGroup, fieldId?: string) => {
    // a single person has no "Person 2", the first person is "Du"
    const target: ProfileGroup = group === 'p2' && relationship.value !== 'm' ? 'p1' : group;
    if (EXTRA_FIELDS.includes(target) && !extraFields.value.includes(target as ExtraField))
      extraFields.value = [...extraFields.value, target as ExtraField];
    // the own home is asked for: its switch is on, the focus goes to the amount it needs
    if (target === 'eigentum') setOwner(true);
    const field = fieldId ?? (target === 'eigentum' ? 'sk-m-emw' : undefined);
    profileGroup.value = target;
    if (isMobileNow()) profileOpen.value = true;
    focusProfileRequest.value = { n: focusProfileRequest.value.n + 1, id: field };
  };

  /* ───── data ───── */
  const locations = shallowRef<PreparedLocations>();
  const result = shallowRef<TaxMapResult>();
  const geometry = shallowRef<{ year: number; topology: Topology }>();
  const plz = shallowRef<PlzIndex>();
  const isMobile = ref(false);
  const isMobileNow = () => isMobile.value;
  const reducedMotion = ref(false);
  const mounted = ref(false);
  const timing = shallowRef<Timing>();
  const timings: Timing[] = [];

  const model = computed(() => {
    if (!result.value || !locations.value) return undefined;
    if (result.value.version !== locations.value.version) return undefined;
    const start = performance.now();
    const built = buildModel(result.value, locations.value, home.value, variant?.model());
    lastModelMs = performance.now() - start;
    return built;
  });
  let lastModelMs = 0;
  const viewModel = computed(() => model.value?.[view.value]);
  /**
   * Tax year of everything on the page (taxes, municipalities, geometry, postal codes, labels):
   * the year of the result, decided by the server. Undefined until the first response.
   */
  const year = computed(() => result.value?.year ?? locations.value?.year);
  /** Geometry of the tax year (never the borders of another year under the taxes) */
  const topology = computed(() =>
    geometry.value && geometry.value.year === year.value ? geometry.value.topology : undefined
  );
  /** First result is there: the skeleton can go */
  const ready = computed(() => model.value !== undefined);
  const homeName = computed(() => {
    const index = model.value?.homeIndex ?? -1;
    return index < 0 ? undefined : locations.value?.display[index];
  });
  const homeCanton = computed(() => {
    const index = model.value?.homeIndex ?? -1;
    return index < 0 ? undefined : locations.value?.canton[index];
  });

  /* ───── selection ───── */
  const selected = ref<number | null>(null);
  /** Where the selection was made (the list scrolls the detail into view, see MapView) */
  const selectedFrom = ref<'map' | 'list' | 'search'>();
  const hovered = ref<number | null>(null);
  /** Request to show something on the map / in the list (n makes every request unique) */
  const flyRequest = shallowRef<{ view: MapView; id: number; n: number; fill?: boolean }>();
  const revealRequest = shallowRef<{ id: number; smooth: boolean; n: number }>();
  const cantonFilter = ref<string | null>(null);
  const highlightClass = ref(0);
  const inputsOpen = ref(false);
  const focusSearchRequest = ref(0);
  /** Small screens: the ranking drawer is open (closed: a dock at the bottom of the page) */
  const drawer = ref(false);
  /** The detail was opened from the drawer: "Rangliste" goes back to the list */
  const detailFromDrawer = ref(false);
  /** The card of the framed canton is shown ("Gemeinden anzeigen" keeps the canton card) */
  const focusCard = ref(false);
  const resetMapRequest = ref(0);
  /** Municipality at LV95 coordinates, provided by the map once the geometry is loaded */
  const municipalityAt = shallowRef<(east: number, north: number) => number | null>();
  let requestCounter = 0;

  const detailOf = (id: number | null, of: MapView = view.value): Detail | undefined =>
    detailOfModel(model.value, result.value, locations.value, id, of);
  const selectedDetail = computed(() => {
    const detail = detailOf(selected.value);
    if (detail || view.value !== 'g' || !focusCard.value || !cantonFilter.value) return detail;
    // the municipalities of a framed canton: its card stays until a municipality is selected
    return detailOf(cantonNumber(cantonFilter.value), 'k');
  });
  const hoveredDetail = computed(() => detailOf(hovered.value));

  /* ───── comparison and calculation table ───── */
  /** Municipalities compared with the home municipality (max. 3): the columns of the table */
  const compare = ref<number[]>([]);
  const isCompared = (bfs: number) => compare.value.includes(bfs);
  const toggleCompare = (bfs: number) => {
    if (isCompared(bfs)) compare.value = compare.value.filter((id) => id !== bfs);
    else if (compare.value.length < MAX_COMPARE) {
      compare.value = [...compare.value, bfs];
      if (peek.value === bfs) peek.value = null;
    }
  };
  /**
   * A municipality the user only looks at ("Details"): a column of the table that is not part of
   * the saved comparison and not in the link. With three saved municipalities it takes the place
   * of the last one on screen only; replacing that one is a choice of its own (keepPeek).
   */
  const peek = ref<number | null>(null);
  /** The saved municipality that is not shown while the user looks at another one */
  const hiddenByPeek = computed(() =>
    peek.value !== null && compare.value.length >= MAX_COMPARE
      ? compare.value[MAX_COMPARE - 1]
      : null
  );
  /** Saves the municipality the user looks at (it replaces the hidden one if all are taken) */
  const keepPeek = () => {
    const bfs = peek.value;
    if (bfs === null) return;
    compare.value = [...compare.value.slice(0, MAX_COMPARE - 1), bfs];
    peek.value = null;
    ledgerColumn.value = bfs;
  };
  const closePeek = () => {
    peek.value = null;
  };
  const compareDetails = computed(() =>
    compare.value
      .map((bfs) => detailOf(bfs, 'g'))
      .filter((d): d is MunicipalityDetail => d?.kind === 'g')
  );
  const homeDetail = computed(() => {
    const d = detailOf(home.value, 'g');
    return d?.kind === 'g' ? d : undefined;
  });

  /** Columns of the calculation: the home municipality (the reference) and the compared ones */
  const ledgerIds = computed(() => {
    const ids: number[] = home.value === null ? [] : [home.value];
    const hidden = hiddenByPeek.value;
    for (const id of compare.value) if (!ids.includes(id) && id !== hidden) ids.push(id);
    if (peek.value !== null && !ids.includes(peek.value)) ids.push(peek.value);
    return ids.slice(0, 1 + MAX_COMPARE);
  });
  const taxKey = () => `${income.value}|${relationship.value}|${children.value}|${moreKey.value}`;
  const ledgerKey = computed(() =>
    // the calculation table is the one of the income map
    !variant && ledgerIds.value.length && income.value !== undefined
      ? `${ledgerIds.value.join(',')}|${taxKey()}`
      : ''
  );
  const ledger = shallowRef<TaxMapLedgerResult>();
  /** Key (municipalities and input) of the loaded table */
  const ledgerLoaded = ref('');
  const ledgerError = ref(false);
  /** The table on screen belongs to an older input (the new one is on its way) */
  const ledgerStale = computed(() => ledgerLoaded.value !== ledgerKey.value);
  /** Small screens show two columns: the home municipality and this one (or the confederation) */
  const ledgerColumn = ref<number | 'bund' | null>(null);
  let ledgerController: AbortController | undefined;
  let ledgerSequence = 0;
  let ledgerTimer: ReturnType<typeof setTimeout> | undefined;

  const requestBody = (bfs: number[]) => ({
    year: year.value,
    bfs,
    income: income.value,
    relationship: relationship.value,
    children: children.value,
    more: moreKey.value ? moreFitted.value : undefined
  });
  const loadLedger = async () => {
    const key = ledgerKey.value;
    ledgerController?.abort();
    if (!key) {
      ledger.value = undefined;
      ledgerLoaded.value = '';
      return;
    }
    ledgerController = new AbortController();
    const current = ++ledgerSequence;
    try {
      const response = await fetch('/api/tax-map/ledger', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(requestBody(ledgerIds.value)),
        signal: ledgerController.signal
      });
      if (!response.ok) throw new Error(`${response.status}`);
      const data = (await response.json()) as TaxMapLedgerResult;
      if (current !== ledgerSequence) return;
      ledger.value = data;
      ledgerLoaded.value = key;
      ledgerError.value = false;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (current === ledgerSequence) ledgerError.value = true;
    }
  };

  /** Tax rate curves of the columns of the table, fetched when the chart is opened */
  const curveOpen = ref(false);
  const curve = shallowRef<TaxMapDetailResult>();
  const curveLoaded = ref('');
  const curveError = ref(false);
  let curveController: AbortController | undefined;
  let curveSequence = 0;
  const curveKey = computed(() => (curveOpen.value ? ledgerKey.value : ''));
  const loadCurve = async () => {
    const key = curveKey.value;
    curveController?.abort();
    if (!key) return;
    curveController = new AbortController();
    const current = ++curveSequence;
    curveError.value = false;
    try {
      const response = await fetch('/api/tax-map/detail', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(requestBody(ledgerIds.value)),
        signal: curveController.signal
      });
      if (!response.ok) throw new Error(`${response.status}`);
      const data = (await response.json()) as TaxMapDetailResult;
      if (current !== curveSequence) return;
      curve.value = data;
      curveLoaded.value = key;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (current === curveSequence) curveError.value = true;
    }
  };
  /** Series of a municipality, if the loaded curves belong to the current input */
  const curveOf = (bfs: number | null) =>
    curve.value && curveLoaded.value === curveKey.value && bfs !== null
      ? curve.value.series.find((series) => series.bfs === bfs)
      : undefined;

  /**
   * "Details": the calculation of a municipality, row by row. A municipality that is neither the
   * home nor compared is shown as a column the user only looks at (peek): the saved comparison
   * and the link stay as they are. The focus moves to the heading of the calculation.
   */
  const showCalculation = (bfs?: number | null) => {
    if (typeof bfs === 'number' && bfs !== home.value) {
      peek.value = isCompared(bfs) ? null : bfs;
      ledgerColumn.value = bfs;
    }
    if (isMobileNow()) {
      drawer.value = false;
      select(null);
    }
    nextTick(() => {
      const section = document.getElementById('berechnung');
      section?.scrollIntoView({
        behavior: reducedMotion.value ? 'auto' : 'smooth',
        block: 'start'
      });
      // after the sheets of small screens gave the focus back to their opener
      const focus = () => document.getElementById('sk-calc-title')?.focus({ preventScroll: true });
      focus();
      setTimeout(focus, 80);
    });
  };

  /** Selects a municipality or canton; `from` tells who has to follow (map or list) */
  const select = (id: number | null, from?: 'map' | 'list' | 'search') => {
    selectedFrom.value = id === null ? undefined : from;
    selected.value = id;
    hovered.value = null;
    if (id === null) return;
    // small screens: the detail replaces the drawer, "Rangliste" goes back to the list
    detailFromDrawer.value = drawer.value;
    drawer.value = false;
    if (from !== 'list') revealRequest.value = { id, smooth: true, n: ++requestCounter };
    if (from !== 'map') flyRequest.value = { view: view.value, id, n: ++requestCounter };
  };

  const setView = (next: MapView, by: 'user' | 'zoom' | 'init' = 'user') => {
    if (by === 'user') {
      viewPinned = true;
      viewByZoom = false;
    }
    if (next === view.value) return;
    const l = locations.value;
    // keep the selection meaningful: municipality -> its canton, canton -> nothing
    if (next === 'k' && selected.value !== null && l) {
      const index = l.indexByBfs.get(selected.value);
      selected.value = index === undefined ? null : l.cantonNo[index];
    } else {
      selected.value = null;
    }
    hovered.value = null;
    highlightClass.value = 0;
    focusCard.value = false;
    view.value = next;
    if (by === 'zoom') viewByZoom = next === 'g';
  };

  /** Semantic zoom: zooming into the canton view shows the municipalities, and back */
  let lastZoom = 1;
  const onUserZoom = (zoom: number) => {
    if (view.value === 'k' && lastZoom < ZOOM_TO_MUNICIPALITIES && zoom >= ZOOM_TO_MUNICIPALITIES) {
      setView('g', 'zoom');
    } else if (view.value === 'g' && viewByZoom && zoom <= ZOOM_BACK_TO_CANTONS) {
      setView('k', 'zoom');
    }
    lastZoom = zoom;
  };

  /**
   * Frames a canton in the municipality view: the map fades the rest of the country, the ranking
   * lists its municipalities. null removes the frame.
   */
  const focusCanton = (code: string | null, fly = true) => {
    cantonFilter.value = code;
    if (code === null) {
      focusCard.value = false;
      if (fly) resetMapRequest.value++;
    } else if (fly) {
      flyRequest.value = { view: 'k', id: cantonNumber(code), n: ++requestCounter, fill: true };
    }
  };
  /** Shows the municipalities of a canton (from the canton detail): the canton stays framed */
  const showMunicipalitiesOf = (code: string) => {
    setView('g');
    // small screens: the card would cover the map it just framed. The chip on the map keeps the
    // name of the canton, the card closes
    focusCard.value = !isMobileNow();
    focusCanton(code);
  };
  /** Closes the detail: the selection, or the card of the framed canton (the frame stays) */
  const closeDetail = () => {
    if (selected.value !== null) select(null);
    else focusCard.value = false;
  };

  const setHome = (bfs: number | null) => {
    home.value = bfs;
    if (selected.value === bfs && view.value === 'g') selected.value = null;
    hovered.value = null;
    // the home municipality is always part of the comparison, not a pinned one
    if (bfs !== null && compare.value.includes(bfs))
      compare.value = compare.value.filter((id) => id !== bfs);
    if (peek.value === bfs) peek.value = null;
  };

  /**
   * The residence is a number of an earlier year and the page shows the municipality that
   * continues it (HomeAlias, lib/steuerkarte/years.ts): storage, the other tabs and the links to
   * the other maps keep the stored number
   */
  const homeAlias = shallowRef<HomeAlias>();
  const storedHome = () => storedHomeOf(home.value, homeAlias.value);
  // the stored number comes back (the storage is read again, another tab): the same alias
  watch(home, (value) => {
    const alias = homeAlias.value;
    if (alias && value === alias.stored) setHome(alias.shown);
  });

  /* ───── requests ───── */
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let lastRequestStart = 0;
  let pendingRecolor: { start: number; timing: Timing } | undefined;

  /** The build of the page: the first list of municipalities is never one of an earlier build */
  const buildId = useRuntimeConfig().app.buildId;
  const fetchLocations = async (ofYear?: number, reload = false) => {
    const response = await fetch(locationsUrl(ofYear, buildId), {
      cache: reload ? 'reload' : 'default'
    });
    if (!response.ok) throw new Error(`Gemeinden: ${response.status}`);
    return prepareLocations((await response.json()) as TaxMapLocations);
  };
  /**
   * The list of municipalities: the first one, the one of a result, and when the page says that
   * it is missing (lib/steuerkarte/locationList.ts)
   */
  const locationList = createLocationList({
    list: locations,
    fetch: fetchLocations,
    missing: (missing) => (missing ? alert.failed('locations') : alert.loaded('locations'))
  });

  /**
   * The residence in the list of the map (lib/steuerkarte/residence.ts): a number of an earlier
   * year, stored or taken over from another tab, is the municipality that continues it before
   * the server is asked. Not the year comparison: the answer of its server decides.
   */
  const residence = createResidence({
    list: locations,
    home,
    setHome: (bfs) => setHome(bfs),
    refresh: (again) => locationList.refresh(again),
    replaced: () => persistOwn()
  });
  /** A residence from the storage or another tab, as this map takes it */
  const incomingHome = (bfs: number | null) => (variant ? bfs : residence.incoming(bfs));

  /**
   * The request of all municipalities for the inputs on screen (lib/steuerkarte/request.ts): a
   * result is only shown for the inputs it was requested for, obsolete work is dropped whenever
   * they change.
   */
  /** The request of all municipalities for the inputs (undefined: no valid income) */
  const mapBody = () =>
    income.value === undefined
      ? undefined
      : {
          bfs: home.value ?? undefined,
          income: income.value,
          relationship: relationship.value,
          children: children.value,
          more: variant?.more
            ? variant.more(moreFitted.value)
            : moreKey.value
              ? moreFitted.value
              : undefined,
          ...variant?.body()
        };
  /** The last responses of a variant by request body (the income map asks the server) */
  const responses = variant
    ? createResponseCache<Pick<TaxMapResult, 'year' | 'version' | 'calcMs'>>(variant.cache)
    : undefined;
  const request = createInputRequest({
    // the home municipality does not change the taxes: it is not part of the key
    key: () => (variant ? `${taxKey()}|${variant.key()}` : taxKey()),
    body: () => mapBody(),
    has: () => result.value !== undefined,
    load: async (body, signal) => {
      const start = performance.now();
      lastRequestStart = start;
      const sent = JSON.stringify(body);
      let data = responses?.get(sent);
      if (!data) {
        const response = await fetchWhenBusy(
          () =>
            fetch(variant?.url ?? '/api/tax-map', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: sent,
              signal
            }),
          signal
        );
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        data = (await response.json()) as Pick<TaxMapResult, 'year' | 'version' | 'calcMs'>;
        responses?.set(sent, data);
      }
      const received = data;
      // the list of municipalities of the data version of the result
      const shown = await locationList.forResult(received).catch((err) => {
        // a response that can not be shown is not kept: the next try asks the server again
        responses?.drop(sent, received);
        throw err;
      });
      return () => {
        const entry: Timing = { roundTripMs: performance.now() - start, calcMs: received.calcMs };
        pendingRecolor = { start, timing: entry };
        // list and result are committed together: the model never sees one without the other
        locationList.show(shown);
        result.value = variant ? variant.commit(received) : (received as TaxMapResult);
        // the year comparison: the answer says what became of the residence that was sent. A
        // number of an earlier year goes on as the municipality that continues it, a number
        // year B does not know is no residence (residenceAfter, lib/steuerkarte/years.ts)
        const settled = variant
          ? residenceAfter((body as { bfs?: number }).bfs, result.value.home, home.value)
          : undefined;
        if (settled) {
          if (settled.alias) homeAlias.value = settled.alias;
          setHome(settled.home);
        }
        timing.value = entry;
        timings.push(entry);
        if (timings.length > 50) timings.shift();
      };
    },
    failed: (err) => {
      locationList.failed(err);
      console.error(err);
    }
  });
  const { calculate } = request;
  /**
   * The alert of the page. A failed calculation is named while the inputs are the ones it was
   * made for: with other inputs (also the ones of the result on screen) it is not about them.
   * What could not be loaded is named beside it, until it is loaded
   */
  const alert = createPageAlert(() => request.failure.value);
  const error = alert.text;
  /**
   * What is on screen is a previous result, not the one of the inputs: their calculation takes
   * longer than 300 ms or failed, or they are not valid (dimmed and named until a result of the
   * inputs is there)
   */
  const stale: Ref<boolean> = request.stale;
  /** A calculation is under way */
  const loading: Ref<boolean> = request.loading;
  /**
   * There is no result to show and the calculation of the inputs failed: nothing is on its way
   * (the alert says so and offers to try again). The page stops waiting: no scale without a map,
   * no rows that look like loading
   */
  const unavailable = computed(() => !ready.value && request.failure.value !== undefined);
  /**
   * The result on screen belongs to the current input. Values the page takes from the result (the
   * pillar 3a maximum, the estimated pension fund) are only valid while this is true.
   */
  const resultCurrent = request.resultCurrent;

  /**
   * What the result on screen was calculated for, in the inputs that differ from the ones entered
   * now ("CHF 100’000 · verheiratet"): it names a previous result (usePreviousResult)
   */
  const previousText = computed(() => {
    const shown = result.value;
    if (!shown) return '';
    const parts: string[] = [];
    // the amount stays in one piece where the label wraps (the detail card)
    if (shown.income !== income.value) parts.push(`CHF\u00a0${chf(shown.income)}`);
    if (shown.relationship !== relationship.value) parts.push(relationshipText(shown.relationship));
    if (shown.children !== children.value) parts.push(childrenText(shown.children));
    const own = variant?.previous();
    if (own) parts.push(own);
    return parts.join(' · ');
  });

  /** Called by the map after the first frame with the new colors was drawn */
  const noteRecolored = () => {
    if (!pendingRecolor) return;
    pendingRecolor.timing.recolorMs = performance.now() - pendingRecolor.start;
    pendingRecolor.timing.modelMs = lastModelMs;
    pendingRecolor = undefined;
  };

  /** Year of the geometry that is loaded or being loaded */
  let geometryYear: number | undefined;
  const loadGeometry = async (ofYear: number) => {
    if (geometryYear === ofYear) return;
    geometryYear = ofYear;
    try {
      const response = await fetch(geometryUrl(ofYear));
      if (!response.ok) throw new Error(`Geometrie ${ofYear}: ${response.status}`);
      const data = (await response.json()) as Topology;
      if (geometryYear !== ofYear) return;
      geometry.value = { year: ofYear, topology: data };
      alert.loaded('geometry');
    } catch (err) {
      if (geometryYear === ofYear) geometryYear = undefined;
      throw err;
    }
  };
  const geometryFailed = (err: unknown) => {
    alert.failed('geometry');
    console.error(err);
  };

  let plzPromise: Promise<void> | undefined;
  let plzYear: number | undefined;
  /** Postal code index of the tax year, loaded when the search is used for the first time */
  const loadPlz = () => {
    const ofYear = year.value ?? EXPECTED_YEAR;
    if (plzYear !== ofYear) {
      plzYear = ofYear;
      plzPromise = undefined;
      plz.value = undefined;
    }
    return (plzPromise ??= fetch(plzUrl(ofYear))
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then((data: PlzIndex) => {
        if (plzYear === ofYear) plz.value = data;
      })
      .catch(() => {
        if (plzYear === ofYear) plzPromise = undefined;
      }));
  };

  /* ───── URL ───── */
  /** Fields behind "Weitere Angabe hinzufügen" that have a value: they are shown */
  const extrasOf = (entered: MoreState) => {
    const shown: ExtraField[] = [];
    if (entered.home) shown.push('eigentum');
    if (entered.persons?.some((person) => person.meals)) shown.push('essen');
    if (entered.persons?.some((person) => person.expenses)) shown.push('beruf');
    if (entered.rent !== undefined) shown.push('miete');
    if (entered.premiumsKids !== undefined) shown.push('kkkinder');
    if (entered.other) shown.push('uebrige');
    return shown;
  };
  const readUrl = () => {
    const query = new URLSearchParams(window.location.search);
    const number = (name: string) => {
      const raw = query.get(name);
      const value = raw === null || raw === '' ? NaN : Number(raw);
      return Number.isFinite(value) ? value : undefined;
    };
    const bfs = number('bfs');
    if (bfs !== undefined && Number.isInteger(bfs) && bfs > 0) home.value = bfs;
    const urlIncome = number('income');
    if (urlIncome !== undefined && urlIncome >= 0 && urlIncome <= MAX_INCOME) {
      incomeText.value = chf(Math.round(urlIncome));
    }
    const status = query.get('status');
    if (status === 'm' || status === 'verheiratet') relationship.value = 'm';
    const kids = number('kids');
    if (kids !== undefined && Number.isInteger(kids) && kids >= 0 && kids <= MAX_CHILDREN) {
      children.value = kids;
    }
    compare.value = parseCompare(query.get('vs'));
    more.value = decodeMore(query.get('m'), year.value);
    extraFields.value = extrasOf(more.value);
    const urlView = query.get('view');
    if (urlView === 'g' || urlView === 'k') {
      view.value = urlView;
      viewPinned = true;
    }
  };

  /** Writes the state into a query (the parameters of the calculation, nothing else is touched) */
  const stateQuery = (query: URLSearchParams) => {
    const set = (name: string, value: string | undefined) =>
      value === undefined ? query.delete(name) : query.set(name, value);
    set('bfs', home.value === null ? undefined : String(home.value));
    set(
      'income',
      income.value === undefined || income.value === DEFAULT_INCOME
        ? undefined
        : String(income.value)
    );
    set('status', relationship.value === 'm' ? 'm' : undefined);
    set('kids', children.value ? String(children.value) : undefined);
    set('view', viewPinned ? view.value : undefined);
    set('vs', compare.value.length ? compare.value.join(',') : undefined);
    set('m', moreKey.value || undefined);
    return query;
  };
  /**
   * Id of the inputs of this page in the storage (StoredState.id), and whether the storage holds
   * them under this id (read or written here): only then their absence means "deleted elsewhere".
   */
  let storageId: string | undefined;
  let storageKnown = false;
  const ensureStorageId = () => (storageId ??= newStorageId());
  const historyTag = () =>
    (window.history.state as Record<string, unknown> | null)?.[HISTORY_TAG] as unknown;
  /**
   * Writes the state into the address of the current history entry, and notes there (history
   * state) that this page wrote it, and for which inputs: after they are deleted, going back to
   * the entry restores nothing (a link someone opens has no such note).
   *
   * Through the router, never with history.replaceState: the router keeps the address and the
   * state of the current entry itself and writes them again with the next navigation. An address
   * it does not know of would be undone there (deleted inputs back in the address, without the
   * note). `force`: the note also changes where the address stays the same.
   */
  let urlPending: string | undefined;
  let urlRun = 0;
  /** A navigation to another page is under way: the address of this one is left alone */
  let leaving = false;
  let disposed = false;
  const writeUrl = () => {
    if (disposed || leaving) return;
    const route = router.currentRoute.value;
    const state = stateQuery(new URLSearchParams());
    // everything that is not part of the state stays (a campaign parameter)
    const query: LocationQueryRaw = {};
    for (const [name, value] of Object.entries(route.query)) {
      if (!STATE_PARAMS.includes(name) && !variant?.params.includes(name)) query[name] = value;
    }
    let inputs = false;
    state.forEach((value, name) => {
      query[name] = value;
      inputs = true;
    });
    // what the page adds to the address is not an input of the household
    for (const [name, value] of Object.entries(variant?.query() ?? {})) {
      if (value !== undefined) query[name] = value;
    }
    const tag = inputs ? ensureStorageId() : undefined;
    const to = { path: route.path, query, hash: route.hash };
    const target = `${router.resolve(to).fullPath}\n${tag ?? ''}`;
    const noted = historyTag();
    const current = `${route.fullPath}\n${typeof noted === 'string' ? noted : ''}`;
    // already there, or on its way
    if (target === (urlPending ?? current)) return;
    const run = ++urlRun;
    urlPending = target;
    router
      .replace({ ...to, force: true, state: { [HISTORY_TAG]: tag } })
      .catch(() => undefined)
      .finally(() => {
        if (run === urlRun) urlPending = undefined;
      });
  };

  /* ───── browser storage: the inputs survive a reload ───── */
  const storageLimits = {
    maxIncome: MAX_INCOME,
    maxChildren: MAX_CHILDREN,
    extraFields: EXTRA_FIELDS
  };
  const snapshot = (): Omit<StoredState, 'id'> => ({
    v: 1,
    home: storedHome(),
    income: income.value ?? null,
    relationship: relationship.value,
    children: children.value,
    more: more.value,
    remembered: remembered.value,
    homeKept: homeKept.value,
    extraFields: extraFields.value,
    compare: compare.value,
    view: viewPinned ? view.value : null,
    search: stateQuery(new URLSearchParams()).toString()
  });
  /** The state of a first visit: it is never stored, "Angaben löschen" leaves nothing behind */
  const pristine = JSON.stringify({ ...snapshot(), search: '' });
  let persistTimer: ReturnType<typeof setTimeout> | undefined;
  let persistReady = false;
  /** Everything back to the first visit (the storage and the address are not touched) */
  const resetState = () => {
    home.value = null;
    incomeText.value = chf(DEFAULT_INCOME);
    relationship.value = 's';
    children.value = 0;
    resetMore();
    compare.value = [];
    peek.value = null;
    selected.value = null;
    profileGroup.value = null;
    cantonFilter.value = null;
    focusCard.value = false;
    viewPinned = false;
    const first: MapView = isMobileNow() ? 'k' : 'g';
    if (view.value !== first) setView(first, 'init');
    storageId = undefined;
    storageKnown = false;
    syncedShared = defaultShared();
  };
  /**
   * Residence, civil status and children are shared with the capital map (/kapitalbezug), which
   * writes them into the stored inputs of this page. `syncedShared`: what the storage held when
   * this tab last looked; what the storage holds differently was changed in another tab and is
   * taken over, unless the same input was edited here and is not stored yet.
   */
  let syncedShared = defaultShared();
  /** Taking over what another tab changed is not an edit: nothing is written for it */
  let adopting = false;
  const sharedNow = (): SharedInputs => ({
    // the year comparison: the stored number behind its alias. The other maps: a number the
    // page replaced by the municipality continuing it is not an edit until it is stored
    home: variant ? storedHome() : residence.shared(syncedShared.home),
    relationship: relationship.value,
    children: children.value
  });
  /** True: something was taken over from another tab */
  const syncShared = () => {
    const stored = readStored(storageLimits);
    const merged = mergeShared(sharedNow(), syncedShared, readShared() ?? defaultShared());
    syncedShared = merged.synced;
    const { adopt } = merged;
    if (!Object.keys(adopt).length) return false;
    adopting = true;
    if (adopt.home !== undefined) {
      // the year comparison: another map stored what continues the earlier number (aliasAfterStored)
      homeAlias.value = aliasAfterStored(homeAlias.value, adopt.home);
      setHome(incomingHome(adopt.home));
    }
    if (adopt.relationship !== undefined) relationship.value = adopt.relationship;
    if (adopt.children !== undefined) children.value = adopt.children;
    // inputs the other page started: they are this page's stored inputs from now on
    if (!storageKnown && stored) {
      storageId = stored.id;
      storageKnown = true;
    }
    // the watchers of the inputs run before the next tick: they see `adopting`
    nextTick(() => (adopting = false));
    writeUrl();
    return true;
  };
  /** Takes the stored inputs as the state of the page */
  const applyStored = (stored: StoredState) => {
    home.value = incomingHome(stored.home);
    if (stored.income !== null) incomeText.value = chf(stored.income);
    relationship.value = stored.relationship;
    children.value = stored.children;
    more.value = stored.more;
    homeKept.value = stored.homeKept;
    seedRemembered(stored.remembered);
    extraFields.value = [...new Set([...stored.extraFields, ...extrasOf(stored.more)])].filter(
      (field): field is ExtraField => EXTRA_FIELDS.includes(field)
    );
    compare.value = stored.compare;
    if (stored.view) {
      view.value = stored.view;
      viewPinned = true;
    }
    storageId = stored.id;
    storageKnown = true;
    // what the storage holds (not the residence on the page: it may have replaced the number)
    syncedShared = {
      home: stored.home,
      relationship: stored.relationship,
      children: stored.children
    };
  };
  /**
   * Looks at the storage before anything is written, and whenever another tab changes it: inputs
   * that were deleted elsewhere (the privacy page, "Angaben löschen" in another tab) are not
   * written back, this page starts over too; inputs entered anew elsewhere replace the ones here.
   * True: the state of the page was replaced, there is nothing of its own left to write.
   */
  const syncStorage = () => {
    const stored = readStored(storageLimits);
    const verdict = storageVerdict(storageKnown ? storageId : undefined, stored?.id);
    if (verdict === 'write') return false;
    clearTimeout(persistTimer);
    resetState();
    if (verdict === 'adopt' && stored) applyStored(stored);
    writeUrl();
    return true;
  };
  const persist = () => {
    if (!persistReady || syncStorage()) return;
    // first what the capital map changed in another tab: it is not written back as it was here
    syncShared();
    const state = snapshot();
    if (JSON.stringify(state) === pristine) {
      // nothing entered (any more): nothing is kept, and nothing is known to be stored
      if (storageKnown) writeStored(null);
      storageKnown = false;
      syncedShared = defaultShared();
      return;
    }
    storageKnown = writeStored({ ...state, id: ensureStorageId() });
    if (storageKnown) {
      // the residence on the page is stored (also one the page replaced itself)
      residence.stored();
      syncedShared = sharedNow();
    }
  };
  /**
   * Stores a change the page made itself, also while it takes over from another tab: the
   * residence taken over was a number of an earlier year and the page replaced it by the
   * municipality that continues it
   */
  const persistOwn = () => {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(persist, STORE_DEBOUNCE_MS);
  };
  const schedulePersist = () => {
    if (!adopting) persistOwn();
  };
  /**
   * Restores the inputs. A link wins: an address with parameters of the calculation is a whole
   * state of its own (what it does not name is the default, not the stored value). The stored
   * state then only adds, if the link is the stored state itself (a reload), what a link cannot
   * carry: the amounts remembered per mode and the inputs that do not apply right now.
   * An address this page wrote itself for inputs that were deleted since is not a link: it
   * restores nothing (going back in the history does not bring deleted inputs back).
   */
  const restore = () => {
    const stored = readStored(storageLimits);
    const query = new URLSearchParams(window.location.search);
    // the page's own parameters: read from any address, they are not a state of the household
    variant?.readQuery(query);
    const linked = STATE_PARAMS.some((name) => query.has(name));
    const deleted = linked && isDeletedOwnAddress(historyTag(), stored?.id, storageAvailable());
    if (linked && !deleted) {
      readUrl();
      // what the link says differently from the storage counts as entered here
      syncedShared = readShared() ?? defaultShared();
      if (stored) {
        storageId = stored.id;
        storageKnown = true;
      }
      if (stored && stored.search === stateQuery(new URLSearchParams()).toString()) {
        more.value = stored.more;
        homeKept.value = stored.homeKept;
        extraFields.value = [...new Set([...stored.extraFields, ...extraFields.value])].filter(
          (field): field is ExtraField => EXTRA_FIELDS.includes(field)
        );
        seedRemembered(stored.remembered);
      } else {
        // another state than the stored one: its own amounts are the ones to remember (a link
        // carries no memory: an amount of 0 in it is an entered 0)
        seedRemembered();
      }
      // notes the address as the one of these inputs
      writeUrl();
      return;
    }
    if (stored) applyStored(stored);
    // the address shows the restored state right away: it can be shared as it is
    if (stored || deleted) writeUrl();
  };
  /**
   * The inputs were deleted, here or in another tab (isClearSignal): the page starts over and
   * writes nothing that was still pending, also if it had not stored anything yet
   */
  const forget = () => {
    clearTimeout(persistTimer);
    resetState();
    variant?.reset();
    writeUrl();
  };
  /** "Angaben löschen": everything back to the first visit, nothing left in the browser */
  const clearAll = () => {
    // also what the capital map keeps: nothing is left in the browser
    clearAllStored();
    forget();
  };

  /* ───── lifecycle ───── */
  const init = () => {
    const mobileQuery = window.matchMedia('(max-width: 760px)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    isMobile.value = mobileQuery.matches;
    reducedMotion.value = motionQuery.matches;
    const onMobile = () => (isMobile.value = mobileQuery.matches);
    const onMotion = () => (reducedMotion.value = motionQuery.matches);
    mobileQuery.addEventListener('change', onMobile);
    motionQuery.addEventListener('change', onMotion);

    canStore.value = storageAvailable();
    restore();
    // small screens start with the 26 cantons, zooming in shows the municipalities
    if (!viewPinned && isMobile.value) view.value = 'k';
    mounted.value = true;
    persistReady = true;
    // What the summary will show, for its skeleton (it reserves that height): from the restored
    // inputs, on every mount. The script in <head> only knows the page the server rendered; a map
    // mounted later (back from another page) would keep the variant of that first load.
    watch(
      [home, compare],
      () =>
        document.documentElement.setAttribute(
          SUMMARY_ATTR,
          // the compared municipalities are a part of the summary of the income map only
          summaryTokens(home.value !== null, !variant && compare.value.length > 0)
        ),
      { immediate: true }
    );
    // the address of this page is left alone while a navigation to another one is under way
    // (writing it would cancel that navigation); if it fails, the address is brought up to date
    const stopBefore = router.beforeEach((to, from) => {
      leaving = to.path !== from.path;
    });
    const stopAfter = router.afterEach((_to, _from, failure) => {
      if (!leaving || !failure) return;
      leaving = false;
      writeUrl();
    });

    locationList.loadFirst();
    loadGeometry(EXPECTED_YEAR).catch(geometryFailed);
    calculate();

    // geometry and postal codes follow the tax year of the server
    watch(year, (ofYear) => {
      if (ofYear === undefined) return;
      loadGeometry(ofYear).catch(geometryFailed);
      if (plzYear !== undefined && plzYear !== ofYear) loadPlz();
      // a restored year of construction after the tax year is not an input of this year
      const fitted = fitBuilt(more.value.home, ofYear);
      if (fitted !== more.value.home) more.value = { ...more.value, home: fitted };
      homeKept.value = fitBuilt(homeKept.value, ofYear);
    });

    watch(income, () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(calculate, INCOME_DEBOUNCE_MS);
    });
    watch([home, relationship, children], ([residence], [before]) => {
      // the year comparison settled the residence with the answer on screen (a number of an
      // earlier year became the municipality that continues it): that answer is for it already
      if (
        variant &&
        residence !== before &&
        request.resultCurrent.value &&
        result.value?.home === residence
      )
        return;
      clearTimeout(debounceTimer);
      calculate();
    });
    watch(moreKey, () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(calculate, INCOME_DEBOUNCE_MS);
    });
    watch([home, income, relationship, children, view, compare, moreKey], writeUrl);
    if (variant) {
      // what the page adds to the request (a year): calculated at once, and part of the address
      watch(variant.key, () => {
        clearTimeout(debounceTimer);
        calculate();
      });
      watch(() => JSON.stringify(variant.query()), writeUrl);
    }
    watch(
      [
        home,
        income,
        relationship,
        children,
        view,
        compare,
        more,
        remembered,
        homeKept,
        extraFields
      ],
      schedulePersist
    );
    // a state that came with a link is kept too
    schedulePersist();
    // the residence and the pinned municipalities in the list of the map: a number of an
    // earlier year goes on as the municipality that continues it, an unknown one (typo, later
    // year) is dropped. The year comparison leaves its residence to the answer of the server
    // (commit): its first list can be of another year than its map, and the answer for a stored
    // number must not be dropped because a list arrived first
    watch(locations, (list) => {
      if (!list) return;
      if (!variant) residence.settle();
      const pinned = pinnedIn(list, compare.value, home.value);
      if (pinned !== compare.value) compare.value = [...pinned];
    });
    watch(
      ledgerKey,
      () => {
        clearTimeout(ledgerTimer);
        ledgerTimer = setTimeout(loadLedger, ledger.value ? LEDGER_DEBOUNCE_MS : 0);
      },
      { immediate: true }
    );
    watch(curveKey, (key) => key && loadCurve(), { immediate: true });
    // the second column of small screens is always one of the columns on screen
    watch(
      ledgerIds,
      (ids) => {
        const list = ids.filter((id) => id !== home.value);
        const column = ledgerColumn.value;
        if (column === 'bund' || (column !== null && list.includes(column))) return;
        ledgerColumn.value = list[0] ?? null;
      },
      { immediate: true }
    );
    // leaving the small layout closes its sheets
    watch(isMobile, (mobile) => {
      if (mobile) return;
      drawer.value = false;
      profileOpen.value = false;
    });

    // leaving the page must not lose the last input
    const flush = () => {
      clearTimeout(persistTimer);
      persist();
    };
    window.addEventListener('pagehide', flush);
    // another tab deleted or replaced the inputs: nothing of the old ones is written back
    // ... or changed residence, civil status or children on the capital map: they are taken over
    const onStorage = (event: StorageEvent) => {
      if (isClearSignal(event)) forget();
      else if (event.key === STORAGE_KEY && !syncStorage()) syncShared();
    };
    window.addEventListener('storage', onStorage);
    // back from the page cache of the browser: the storage may have changed meanwhile
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && !syncStorage()) syncShared();
    };
    window.addEventListener('pageshow', onPageShow);

    return () => {
      // the page is left: its address belongs to the next one
      disposed = true;
      stopBefore();
      stopAfter();
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
      flush();
      mobileQuery.removeEventListener('change', onMobile);
      motionQuery.removeEventListener('change', onMotion);
      clearTimeout(debounceTimer);
      clearTimeout(ledgerTimer);
      request.dispose();
      curveController?.abort();
      ledgerController?.abort();
    };
  };

  /** "Nochmals versuchen": what is missing is loaded again, then the page calculates */
  const retry = async () => {
    alert.retry();
    locationList.retry();
    if (!topology.value) loadGeometry(year.value ?? EXPECTED_YEAR).catch(geometryFailed);
    // a list that could not say what the residence is: asked again first, so the server is not
    // asked for a number it rejects
    // (a residence that changed starts the calculation itself)
    if (variant || !(await residence.retry())) calculate();
    if (ledgerError.value) loadLedger();
  };

  /** The detailed calculator with the same year, municipality and household */
  const calculatorLink = computed(() => {
    const query: Record<string, string> = {};
    if (year.value !== undefined) query.year = String(year.value);
    if (home.value !== null) query.bfs = String(home.value);
    if (income.value !== undefined) query.income = String(income.value);
    query.status = relationship.value;
    query.kids = String(children.value);
    return { path: '/rechner', query };
  });

  const openInputs = (focusSearch = false) => {
    inputsOpen.value = true;
    if (focusSearch) focusSearchRequest.value++;
  };

  /**
   * The map pages (the tabs of the masthead). Residence, civil status and children go along in the
   * stored inputs; only where the browser keeps nothing they go in the address (a link with
   * inputs is a whole state of its own there: it would replace what the other page has stored).
   */
  const canStore = ref(true);
  const pageLinks = computed((): PageLinks => {
    const query: Record<string, string> = {};
    if (!canStore.value) {
      const stored = storedHome();
      if (stored !== null) query.bfs = String(stored);
      if (relationship.value === 'm') query.status = 'm';
      if (children.value) query.kids = String(children.value);
    }
    // the marriage map compares both civil statuses: it takes the residence and the children
    const { status: _status, ...couple } = query;
    // the income map and the year comparison are maps of the same household: where the browser
    // keeps nothing, all of its inputs go along
    const household = canStore.value
      ? undefined
      : Object.fromEntries(stateQuery(new URLSearchParams()).entries());
    if (household?.bfs !== undefined && query.bfs !== undefined) household.bfs = query.bfs;
    return {
      income: { path: '/', ...(variant && household ? { query: household } : {}) },
      capital: { path: '/kapitalbezug', query },
      marriage: { path: '/heirat', query: couple },
      years: {
        path: '/jahresvergleich',
        ...(variant?.kind !== 'years' && household ? { query: household } : {})
      },
      reform: {
        path: '/eigenmietwert',
        ...(variant?.kind !== 'reform' && household ? { query: household } : {})
      }
    };
  });

  return {
    /** Which map page this is: the shared components word a few things differently */
    kind: (variant?.kind ?? 'income') as MapKind,
    pageLinks,
    // input
    home,
    incomeText,
    income,
    relationship,
    children,
    view,
    // more inputs
    more,
    moreFitted,
    adjusted,
    patchPerson,
    patchKid,
    patchMore,
    owner,
    homeActive,
    homeKept,
    setOwner,
    patchHome,
    removeHome,
    resetMore,
    clearAll,
    personIncome,
    personIncomeMax,
    setPersonIncome,
    remembered,
    setPensionMode,
    setPension,
    setOwn,
    setOwnAmount,
    profileGroup,
    extraFields,
    profileOpen,
    focusProfileRequest,
    editGroup,
    // data
    year,
    calculatorLink,
    locations,
    result,
    topology,
    plz,
    model,
    viewModel,
    ready,
    unavailable,
    stale,
    loading,
    previousText,
    resultCurrent,
    mapBody,
    error,
    isMobile,
    reducedMotion,
    mounted,
    homeName,
    homeCanton,
    timing,
    timings,
    // selection
    selected,
    selectedFrom,
    hovered,
    selectedDetail,
    hoveredDetail,
    flyRequest,
    revealRequest,
    cantonFilter,
    highlightClass,
    inputsOpen,
    focusSearchRequest,
    drawer,
    detailFromDrawer,
    focusCard,
    resetMapRequest,
    municipalityAt,
    // comparison and calculation
    compare,
    compareDetails,
    homeDetail,
    isCompared,
    toggleCompare,
    peek,
    hiddenByPeek,
    keepPeek,
    closePeek,
    ledger,
    ledgerIds,
    ledgerStale,
    ledgerError,
    ledgerColumn,
    retryLedger: loadLedger,
    showCalculation,
    curveOpen,
    curve,
    curveError,
    curveOf,
    retryCurve: loadCurve,
    // actions
    init,
    retry,
    select,
    setView,
    setHome,
    onUserZoom,
    showMunicipalitiesOf,
    focusCanton,
    closeDetail,
    loadPlz,
    noteRecolored,
    openInputs,
    lastRequestStart: () => lastRequestStart
  };
};

export type TaxMapStore = ReturnType<typeof createTaxMap>;

const storeKey: InjectionKey<TaxMapStore> = Symbol('taxMap');

/** Creates the state of the page and provides it to the components */
export const provideTaxMap = () => {
  const store = createTaxMap();
  provide(storeKey, store);
  // the part of it the components share with the capital map
  provideMapStore(store);
  return store;
};

/**
 * The state of another map of the same household (see TaxMapVariant), provided to the input
 * components of the income map (useTaxMapStore). The page provides the map store itself, with
 * what it adds (provideMapStore).
 */
export const provideTaxMapVariant = (variant: TaxMapVariant) => {
  const store = createTaxMap(variant);
  provide(storeKey, store);
  return store;
};

/** The state of the page where there is one (masthead and footer are also on the text pages) */
export const useOptionalTaxMapStore = () => inject(storeKey, undefined);

export const useTaxMapStore = () => {
  const store = inject(storeKey);
  if (!store) throw new Error('useTaxMapStore() needs provideTaxMap() in a parent component');
  return store;
};
