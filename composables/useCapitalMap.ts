import type { InjectionKey } from 'vue';
import type { LocationQueryRaw } from 'vue-router';
import type { Topology } from 'topojson-specification';
import type { CapitalMapResult } from '~/lib/taxes/capitalMap';
import type { TaxMapLocations, TaxMapResult } from '~/lib/taxes/taxMap';
import { taxMapGeometryYears } from '~/lib/taxes/taxMapYears';
import {
  CAPITAL_HISTORY_TAG,
  CAPITAL_STATE_PARAMS,
  capitalAdjusted,
  capitalAsTaxMapResult,
  capitalQuery,
  capitalRequest,
  capitalFields,
  defaultCapitalInputs,
  MAX_CAPITAL_CHILDREN,
  MAX_YEARS,
  medianIndex,
  readCapitalQuery,
  readStoredCapital,
  writeStoredCapital
} from '~/lib/steuerkarte/capital';
import type { CapitalFields, CapitalInputs, StoredCapital } from '~/lib/steuerkarte/capital';
import { cantonNumber } from '~/lib/steuerkarte/cantons';
import { MAX_COMPARE, parseCompare } from '~/lib/steuerkarte/detail';
import { detailOf as detailOfModel } from '~/lib/steuerkarte/detailOf';
import type { Detail, MunicipalityDetail } from '~/lib/steuerkarte/detailOf';
import { buildModel, prepareLocations } from '~/lib/steuerkarte/model';
import type { MapView, PreparedLocations } from '~/lib/steuerkarte/model';
import type { PlzIndex } from '~/lib/steuerkarte/search';
import {
  CAPITAL_STORAGE_KEY,
  clearAllStored,
  defaultShared,
  editedShared,
  isClearSignal,
  isDeletedOwnAddress,
  mergeFields,
  mergeShared,
  newStorageId,
  readShared,
  readSharedId,
  STORAGE_KEY,
  storageAvailable,
  storageVerdict,
  SUMMARY_ATTR,
  summaryTokens,
  writeShared
} from '~/lib/steuerkarte/storage';
import type { SharedInputs } from '~/lib/steuerkarte/storage';
import type { Timing } from './useTaxMap';

/**
 * State of the capital map (/kapitalbezug): the inputs, the server result of all municipalities
 * for every staggering and everything derived from it. One instance per page. The part the map,
 * the legend, the ranking and the search use is the same as on the income map (MapStore,
 * useMapStore), so those components are shared; the rest is provided as the store of this page
 * (useCapitalMapStore).
 *
 * Residence, civil status and children are shared with the income map (its stored inputs): a tab
 * writes only what was edited in it and takes over what another tab changed. Everything else is
 * kept under a key of its own, with the same rules: a link wins over the stored inputs, inputs
 * deleted elsewhere are not written back, "Angaben löschen" leaves nothing in the browser.
 */

const EXPECTED_YEAR = Math.max(...taxMapGeometryYears);
const geometryUrl = (year: number) => `/geo/ch-${year}.topo.json`;
const plzUrl = (year: number) => `/geo/plz-${year}.json`;
const AMOUNT_DEBOUNCE_MS = 250;
const STORE_DEBOUNCE_MS = 200;
const STALE_AFTER_MS = 300;
/** Zooming in beyond this factor switches from cantons to municipalities */
const ZOOM_TO_MUNICIPALITIES = 1.7;
const ZOOM_BACK_TO_CANTONS = 1.15;

type PageLink = { path: string; query: Record<string, string> };

const createCapitalMap = () => {
  const router = useRouter();

  /* ───── input ───── */
  const home = ref<number | null>(null);
  const relationship = ref<'s' | 'm'>('s');
  const children = ref(0);
  const inputs = ref<CapitalInputs>(defaultCapitalInputs());
  const view = ref<MapView>('g');
  /** The view was chosen with the switch (not by zooming) */
  let viewPinned = false;
  let viewByZoom = false;

  const shared = computed<SharedInputs>(() => ({
    home: home.value,
    relationship: relationship.value,
    children: children.value
  }));
  const setChildren = (count: number) => {
    children.value = Math.max(0, Math.min(MAX_CAPITAL_CHILDREN, Math.round(count)));
  };
  /** The field of the capital holds no valid amount: there is nothing to calculate */
  const amountMissing = computed(() => inputs.value.amount === null);
  const patch = (change: Partial<CapitalInputs>) => {
    inputs.value = { ...inputs.value, ...change };
  };
  const setYears = (years: number) =>
    patch({ years: Math.max(1, Math.min(MAX_YEARS, Math.round(years))) });
  /** Number of inputs behind "Mehr Angaben" that differ from the simple case */
  const adjusted = computed(() => capitalAdjusted(shared.value, inputs.value));
  /** "Mehr Angaben" back to the simple case (amount and staggering stay, children too) */
  const resetMore = () => {
    const { age, sex, confession, partnerCapital, partnerConfession } = defaultCapitalInputs();
    inputs.value = {
      amount: inputs.value.amount,
      years: inputs.value.years,
      age,
      sex,
      confession,
      partnerCapital,
      partnerConfession
    };
  };
  /** What the taxes depend on (not the residence: it does not change them) */
  const taxKey = computed(() => {
    const request = capitalRequest({ ...shared.value, home: null }, inputs.value);
    return request ? JSON.stringify(request) : '';
  });

  /* ───── data ───── */
  const locations = shallowRef<PreparedLocations>();
  /** The response as it came: the totals of every staggering */
  const capital = shallowRef<CapitalMapResult>();
  /** The same result as the shared map model reads it (the chosen staggering) */
  const result = shallowRef<TaxMapResult>();
  const geometry = shallowRef<{ year: number; topology: Topology }>();
  const plz = shallowRef<PlzIndex>();
  const error = ref<string>();
  /** A recalculation takes longer than 300 ms: dim the old state */
  const stale = ref(false);
  const isMobile = ref(false);
  const isMobileNow = () => isMobile.value;
  const reducedMotion = ref(false);
  const mounted = ref(false);
  const timing = shallowRef<Timing>();
  const timings: Timing[] = [];

  let lastModelMs = 0;
  const model = computed(() => {
    if (!result.value || !locations.value) return undefined;
    if (result.value.version !== locations.value.version) return undefined;
    const start = performance.now();
    const built = buildModel(result.value, locations.value, home.value);
    lastModelMs = performance.now() - start;
    return built;
  });
  const viewModel = computed(() => model.value?.[view.value]);
  /** Tax year of everything on the page: the year of the result, decided by the server */
  const year = computed(() => result.value?.year ?? locations.value?.year);
  /** Geometry of the tax year (never the borders of another year under the taxes) */
  const topology = computed(() =>
    geometry.value && geometry.value.year === year.value ? geometry.value.topology : undefined
  );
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
  const selectedFrom = ref<'map' | 'list' | 'search'>();
  const hovered = ref<number | null>(null);
  const flyRequest = shallowRef<{ view: MapView; id: number; n: number; fill?: boolean }>();
  const revealRequest = shallowRef<{ id: number; smooth: boolean; n: number }>();
  const cantonFilter = ref<string | null>(null);
  const highlightClass = ref(0);
  const inputsOpen = ref(false);
  const focusSearchRequest = ref(0);
  /** Small screens: the ranking drawer is open */
  const drawer = ref(false);
  const detailFromDrawer = ref(false);
  /** The card of the framed canton is shown ("Gemeinden anzeigen" keeps the canton card) */
  const focusCard = ref(false);
  const resetMapRequest = ref(0);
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
  const municipalityOf = (bfs: number | null) => {
    const detail = detailOf(bfs, 'g');
    return detail?.kind === 'g' ? detail : undefined;
  };
  const homeDetail = computed(() => municipalityOf(home.value));
  /** The selected municipality, if it is another one than the residence */
  const selectedPlace = computed(() =>
    view.value === 'g' && selected.value !== home.value ? municipalityOf(selected.value) : undefined
  );

  /* ───── comparison: the rows of "Staffeln oder umziehen?" ───── */
  const compare = ref<number[]>([]);
  const isCompared = (bfs: number) => compare.value.includes(bfs);
  const toggleCompare = (bfs: number) => {
    if (isCompared(bfs)) compare.value = compare.value.filter((id) => id !== bfs);
    else if (compare.value.length < MAX_COMPARE) compare.value = [...compare.value, bfs];
  };
  const compareDetails = computed(() =>
    compare.value.map(municipalityOf).filter((d): d is MunicipalityDetail => d !== undefined)
  );
  /** Taxes in total of a municipality for one to five yearly withdrawals */
  const totalsOf = (bfs: number): number[] | undefined => {
    const index = locations.value?.indexByBfs.get(bfs);
    const data = capital.value;
    if (index === undefined || !data || data.version !== locations.value?.version) return undefined;
    return data.totals.map((column) => column[index]);
  };
  /**
   * Taxes of a municipality in each year of the staggering on screen (one year: its total). The
   * years are not taxed alike where the parts differ by a franc or the age matters (TI, VS).
   */
  const yearlyOf = (bfs: number): number[] | undefined => {
    const index = locations.value?.indexByBfs.get(bfs);
    const data = capital.value;
    if (index === undefined || !data || data.version !== locations.value?.version) return undefined;
    return data.years === 1 ? [data.totals[0][index]] : data.yearly.map((column) => column[index]);
  };
  /**
   * The municipality that stands in for a residence nobody chose: the one in the middle when
   * everything is withdrawn in one year. Not the middle of the staggering on screen: the starting
   * point of "Staffeln oder umziehen?" must not move when the staggering changes.
   */
  const medianHome = computed(() => {
    const data = capital.value;
    const list = locations.value;
    if (!data || !list || data.version !== list.version) return undefined;
    const index = medianIndex(data.totals[0]);
    return index < 0 ? undefined : list.bfs[index];
  });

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

  /** Frames a canton in the municipality view; null removes the frame */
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
    // the residence is always a row of the comparison, not a compared place
    if (bfs !== null && compare.value.includes(bfs))
      compare.value = compare.value.filter((id) => id !== bfs);
  };

  /** Shows a municipality on the map and in the list (from "Staffeln oder umziehen?") */
  const showPlace = async (bfs: number) => {
    if (view.value !== 'g') {
      setView('g');
      await nextTick();
    }
    select(bfs, 'search');
  };

  /* ───── requests ───── */
  let controller: AbortController | undefined;
  let sequence = 0;
  let staleTimer: ReturnType<typeof setTimeout> | undefined;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let lastRequestStart = 0;
  let pendingRecolor: { start: number; timing: Timing } | undefined;

  const fetchLocations = async (ofYear?: number, reload = false) => {
    const response = await fetch(`/api/tax-map/locations${ofYear ? `?year=${ofYear}` : ''}`, {
      cache: reload ? 'reload' : 'default'
    });
    if (!response.ok) throw new Error(`Gemeinden: ${response.status}`);
    return prepareLocations((await response.json()) as TaxMapLocations);
  };
  /** First list of municipalities; never replaces a list that is already there */
  const loadFirstLocations = async () => {
    const list = await fetchLocations();
    if (!locations.value) locations.value = list;
  };

  /** Input (taxKey) of the result on screen */
  const resultKey = ref('');
  /** The result on screen belongs to the current input */
  const resultCurrent = computed(
    () => capital.value !== undefined && resultKey.value === taxKey.value
  );

  const calculate = async () => {
    const body = capitalRequest(shared.value, inputs.value);
    if (!body) return;
    controller?.abort();
    controller = new AbortController();
    const current = ++sequence;
    const start = performance.now();
    lastRequestStart = start;
    const key = taxKey.value;
    clearTimeout(staleTimer);
    // the residence does not change the taxes: nothing to dim for it
    if (capital.value && key !== resultKey.value) {
      staleTimer = setTimeout(() => {
        if (current === sequence) stale.value = true;
      }, STALE_AFTER_MS);
    }
    try {
      const response = await fetch('/api/capital-map', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const data = (await response.json()) as CapitalMapResult;
      if (current !== sequence) return; // out of order
      let list = locations.value;
      if (!list || list.version !== data.version) {
        // the list of municipalities is missing or of another data version
        list = await fetchLocations(data.year, true);
        if (current !== sequence) return;
        if (list.version !== data.version) throw new Error('Gemeindeliste veraltet');
      }
      const entry: Timing = { roundTripMs: performance.now() - start, calcMs: data.calcMs };
      pendingRecolor = { start, timing: entry };
      // list and result are committed together: the model never sees one without the other
      if (list !== locations.value) locations.value = list;
      capital.value = data;
      result.value = capitalAsTaxMapResult(data);
      resultKey.value = key;
      error.value = undefined;
      timing.value = entry;
      timings.push(entry);
      if (timings.length > 50) timings.shift();
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (current === sequence) {
        error.value = 'Die Berechnung ist gerade nicht erreichbar.';
        console.error(err);
      }
    } finally {
      if (current === sequence) {
        clearTimeout(staleTimer);
        stale.value = false;
      }
    }
  };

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
      if (geometryYear === ofYear) geometry.value = { year: ofYear, topology: data };
    } catch (err) {
      if (geometryYear === ofYear) geometryYear = undefined;
      throw err;
    }
  };
  const geometryFailed = (err: unknown) => {
    error.value = 'Die Karte konnte nicht geladen werden.';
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

  /* ───── the address ───── */
  /** The state as a query (the parameters of this page, nothing else) */
  const stateQuery = () => {
    const query = capitalQuery(shared.value, inputs.value);
    if (viewPinned) query.view = view.value;
    if (compare.value.length) query.vs = compare.value.join(',');
    return query;
  };
  const stateSearch = () => new URLSearchParams(stateQuery()).toString();
  const readUrl = () => {
    const query = new URLSearchParams(window.location.search);
    const read = readCapitalQuery(query);
    home.value = read.shared.home;
    relationship.value = read.shared.relationship;
    children.value = read.shared.children;
    inputs.value = read.inputs;
    compare.value = parseCompare(query.get('vs'));
    const urlView = query.get('view');
    if (urlView === 'g' || urlView === 'k') {
      view.value = urlView;
      viewPinned = true;
    }
  };

  /**
   * Id of the inputs of this page in the storage, and whether the storage holds them under this
   * id (read or written here): only then their absence means "deleted elsewhere".
   */
  let storageId: string | undefined;
  let storageKnown = false;
  const ensureStorageId = () => (storageId ??= newStorageId());
  const historyTag = () =>
    (window.history.state as Record<string, unknown> | null)?.[CAPITAL_HISTORY_TAG] as unknown;
  /**
   * Writes the state into the address of the current history entry and notes there that this
   * page wrote it, and for which inputs: after they are deleted, going back to the entry restores
   * nothing. Through the router (see useTaxMap, writeUrl).
   */
  let urlPending: string | undefined;
  let urlRun = 0;
  /** A navigation to another page is under way: the address of this one is left alone */
  let leaving = false;
  let disposed = false;
  const writeUrl = () => {
    if (disposed || leaving) return;
    const route = router.currentRoute.value;
    const state = stateQuery();
    // everything that is not part of the state stays (a campaign parameter)
    const query: LocationQueryRaw = {};
    for (const [name, value] of Object.entries(route.query)) {
      if (!CAPITAL_STATE_PARAMS.includes(name)) query[name] = value;
    }
    Object.assign(query, state);
    const tag = Object.keys(state).length ? ensureStorageId() : undefined;
    const to = { path: route.path, query, hash: route.hash };
    const target = `${router.resolve(to).fullPath}\n${tag ?? ''}`;
    const noted = historyTag();
    const current = `${route.fullPath}\n${typeof noted === 'string' ? noted : ''}`;
    // already there, or on its way
    if (target === (urlPending ?? current)) return;
    const run = ++urlRun;
    urlPending = target;
    router
      .replace({ ...to, force: true, state: { [CAPITAL_HISTORY_TAG]: tag } })
      .catch(() => undefined)
      .finally(() => {
        if (run === urlRun) urlPending = undefined;
      });
  };

  /* ───── browser storage: the inputs survive a reload ───── */
  const snapshot = (): Omit<StoredCapital, 'id'> => ({
    v: 1,
    inputs: inputs.value,
    compare: compare.value,
    view: viewPinned ? view.value : null,
    search: stateSearch()
  });
  /** The state of a first visit: it is never stored, "Angaben löschen" leaves nothing behind */
  const pristine = JSON.stringify({ ...snapshot(), search: '' });
  const isPristine = () =>
    home.value === null &&
    relationship.value === 's' &&
    children.value === 0 &&
    JSON.stringify({ ...snapshot(), search: '' }) === pristine;
  let persistTimer: ReturnType<typeof setTimeout> | undefined;
  let persistReady = false;
  /** Everything back to the first visit (the storage and the address are not touched) */
  const resetState = () => {
    home.value = null;
    relationship.value = 's';
    children.value = 0;
    inputs.value = defaultCapitalInputs();
    compare.value = [];
    selected.value = null;
    cantonFilter.value = null;
    focusCard.value = false;
    viewPinned = false;
    const first: MapView = isMobileNow() ? 'k' : 'g';
    if (view.value !== first) setView(first, 'init');
    storageId = undefined;
    storageKnown = false;
  };
  /**
   * Residence, civil status and children as the storage held them when this tab last looked. What
   * differs from it was edited here; what the storage holds differently was changed elsewhere.
   */
  let syncedShared = defaultShared();
  /** The id of the stored inputs of the income map they were read from (undefined: none) */
  let sharedId: string | undefined;
  /** The same for the inputs of this page: its stored state, field by field */
  let syncedFields = capitalFields();
  const fieldsNow = (): CapitalFields =>
    capitalFields({
      inputs: inputs.value,
      compare: compare.value,
      view: viewPinned ? view.value : null
    });
  /** Taking over what another tab changed is not an edit: nothing is written for it */
  let adopting = false;
  const adopt = (apply: () => void) => {
    adopting = true;
    apply();
    // the watchers of the inputs run before the next tick: they see `adopting`
    nextTick(() => (adopting = false));
    writeUrl();
  };
  const applyShared = (change: Partial<SharedInputs>) => {
    if (change.home !== undefined) setHome(change.home);
    if (change.relationship !== undefined) relationship.value = change.relationship;
    if (change.children !== undefined) children.value = change.children;
  };
  const applyFields = (change: Partial<CapitalFields>) => {
    const { compare: list, view: chosen, ...entered } = change;
    if (Object.keys(entered).length) inputs.value = { ...inputs.value, ...entered };
    if ('compare' in change) compare.value = (list ?? []).filter((id) => id !== home.value);
    if ('view' in change) {
      if (chosen && chosen !== view.value) setView(chosen, 'init');
      viewPinned = !!chosen;
    }
  };
  /**
   * Looks at the shared inputs in the storage: what another tab changed is taken over, what was
   * edited here and is not stored yet stays. True: something was taken over.
   */
  const syncShared = () => {
    const merged = mergeShared(shared.value, syncedShared, readShared() ?? defaultShared());
    syncedShared = merged.synced;
    sharedId = readSharedId();
    if (!Object.keys(merged.adopt).length) return false;
    adopt(() => applyShared(merged.adopt));
    return true;
  };
  /**
   * The same for the inputs of this page (the amount, the staggering, the persons, the comparison,
   * the view): a tab that was left open takes over what another one stored since, and keeps what
   * was edited in it. What it writes afterwards is the stored state with its own edits, never the
   * amount it once read. True: something was taken over.
   */
  const syncFields = () => {
    const stored = readStoredCapital();
    const merged = mergeFields(fieldsNow(), syncedFields, capitalFields(stored));
    syncedFields = merged.synced;
    // inputs another tab started: they are this tab's stored inputs from now on
    const joined = !storageKnown && stored !== undefined;
    if (joined) {
      storageId = stored.id;
      storageKnown = true;
    }
    const taken = Object.keys(merged.adopt).length > 0;
    if (taken) adopt(() => applyFields(merged.adopt));
    else if (joined) writeUrl();
    return taken;
  };
  /** Takes the stored inputs as the state of the page */
  const applyStored = (
    stored: StoredCapital | undefined,
    sharedInputs: SharedInputs | undefined
  ) => {
    if (sharedInputs) {
      home.value = sharedInputs.home;
      relationship.value = sharedInputs.relationship;
      children.value = sharedInputs.children;
    }
    syncedShared = sharedInputs ?? defaultShared();
    sharedId = readSharedId();
    syncedFields = capitalFields(stored);
    if (!stored) return;
    inputs.value = stored.inputs;
    compare.value = stored.compare.filter((id) => id !== home.value);
    if (stored.view) {
      view.value = stored.view;
      viewPinned = true;
    }
    storageId = stored.id;
    storageKnown = true;
  };
  /**
   * Looks at the storage before anything is written, and whenever another tab changes it: inputs
   * that were deleted elsewhere (the privacy page, "Angaben löschen" in another tab or on the
   * income map) are not written back, this page starts over too; inputs entered anew elsewhere
   * replace the ones here. A tab that has stored nothing of its own yet tells it from the inputs
   * of the income map it read: they are gone, or others. True: the state of the page was replaced.
   */
  const syncStorage = () => {
    const stored = readStoredCapital();
    const verdict = storageVerdict(storageKnown ? storageId : undefined, stored?.id);
    const sharedVerdict = storageKnown ? 'write' : storageVerdict(sharedId, readSharedId());
    if (verdict === 'write' && sharedVerdict === 'write') return false;
    clearTimeout(persistTimer);
    resetState();
    applyStored(stored, readShared());
    writeUrl();
    return true;
  };
  /**
   * The inputs were deleted in another tab (isClearSignal): this one starts over and writes
   * nothing that was still pending, also if it had not stored anything yet
   */
  const forget = () => {
    clearTimeout(persistTimer);
    resetState();
    applyStored(undefined, undefined);
    writeUrl();
  };
  /** Another tab changed the storage: deleted or replaced inputs, or single ones to take over */
  const syncTab = () => {
    if (syncStorage()) return;
    syncShared();
    syncFields();
  };
  const persist = () => {
    if (!persistReady || syncStorage()) return;
    // first what another tab changed meanwhile, then only what was edited here: a tab that was
    // left open never writes back the residence it once read
    syncShared();
    const edited = editedShared(shared.value, syncedShared);
    if (Object.keys(edited).length && writeShared(edited)) {
      syncedShared = { ...syncedShared, ...edited };
      sharedId = readSharedId();
    }
    // ... nor the amount: the stored inputs of this page with what was edited here
    syncFields();
    if (isPristine()) {
      // nothing entered (any more): nothing is kept, and nothing is known to be stored
      if (storageKnown) writeStoredCapital(null);
      storageKnown = false;
      syncedFields = capitalFields();
      return;
    }
    storageKnown = writeStoredCapital({ ...snapshot(), id: ensureStorageId() });
    if (storageKnown) syncedFields = fieldsNow();
  };
  const schedulePersist = () => {
    if (adopting) return;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(persist, STORE_DEBOUNCE_MS);
  };
  /**
   * Restores the inputs. A link wins: an address with parameters of this page is a whole state
   * of its own (what it does not name is the default, not the stored value); the stored state
   * then only adds, if the link is the stored state itself (a reload), what a link does not
   * carry: the inputs that do not apply right now (the spouse of a single person). An address
   * this page wrote itself for inputs that were deleted since is not a link: it restores nothing.
   */
  const restore = () => {
    const stored = readStoredCapital();
    const query = new URLSearchParams(window.location.search);
    const linked = CAPITAL_STATE_PARAMS.some((name) => query.has(name));
    const deleted = linked && isDeletedOwnAddress(historyTag(), stored?.id, storageAvailable());
    if (linked && !deleted) {
      readUrl();
      // what the link says differently from the storage counts as entered here: it is kept
      syncedShared = readShared() ?? defaultShared();
      sharedId = readSharedId();
      syncedFields = capitalFields(stored);
      if (stored) {
        storageId = stored.id;
        storageKnown = true;
        if (stored.search === stateSearch()) inputs.value = stored.inputs;
      }
      // notes the address as the one of these inputs
      writeUrl();
      return;
    }
    const sharedInputs = readShared();
    applyStored(stored, sharedInputs);
    // the address shows the restored state right away: it can be shared as it is
    if (stored || sharedInputs || deleted) writeUrl();
  };
  /** "Angaben löschen": everything back to the first visit, nothing left in the browser */
  const clearAll = () => {
    clearAllStored();
    forget();
  };

  /* ───── lifecycle ───── */
  /** Where the browser keeps nothing, the shared inputs go to the other page by link */
  const canStore = ref(true);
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
    // what the summary will show, for its skeleton (it reserves that height)
    watch(
      home,
      () =>
        document.documentElement.setAttribute(
          SUMMARY_ATTR,
          summaryTokens(home.value !== null, false)
        ),
      { immediate: true }
    );
    const stopBefore = router.beforeEach((to, from) => {
      leaving = to.path !== from.path;
    });
    const stopAfter = router.afterEach((_to, _from, failure) => {
      if (!leaving || !failure) return;
      leaving = false;
      writeUrl();
    });

    loadFirstLocations().catch((err) => {
      error.value = 'Die Gemeindeliste konnte nicht geladen werden.';
      console.error(err);
    });
    loadGeometry(EXPECTED_YEAR).catch(geometryFailed);
    calculate();

    // geometry and postal codes follow the tax year of the server
    watch(year, (ofYear) => {
      if (ofYear === undefined) return;
      loadGeometry(ofYear).catch(geometryFailed);
      if (plzYear !== undefined && plzYear !== ofYear) loadPlz();
    });

    // typing an amount waits a moment, everything else recalculates right away
    let lastAmount = inputs.value.amount;
    watch([taxKey, home], () => {
      clearTimeout(debounceTimer);
      const typed = inputs.value.amount !== lastAmount;
      lastAmount = inputs.value.amount;
      if (typed) debounceTimer = setTimeout(calculate, AMOUNT_DEBOUNCE_MS);
      else calculate();
    });
    watch([home, relationship, children, inputs, view, compare], writeUrl);
    watch([home, relationship, children, inputs, view, compare], schedulePersist);
    // a state that came with a link is kept too
    schedulePersist();
    // an unknown municipality in the address (other year, typo) is not a residence
    watch(locations, (list) => {
      if (!list) return;
      if (home.value !== null && !list.indexByBfs.has(home.value)) home.value = null;
      const known = compare.value.filter((bfs) => list.indexByBfs.has(bfs));
      if (known.length !== compare.value.length) compare.value = known;
    });
    // leaving the small layout closes its sheets
    watch(isMobile, (mobile) => {
      if (mobile) return;
      drawer.value = false;
      inputsOpen.value = false;
    });

    // leaving the page must not lose the last input
    const flush = () => {
      clearTimeout(persistTimer);
      persist();
    };
    window.addEventListener('pagehide', flush);
    // another tab deleted or replaced the inputs: nothing of the old ones is written back
    // ... or changed the residence, the civil status or the children: they are taken over
    const onStorage = (event: StorageEvent) => {
      if (isClearSignal(event)) forget();
      else if (event.key === CAPITAL_STORAGE_KEY || event.key === STORAGE_KEY) syncTab();
    };
    window.addEventListener('storage', onStorage);
    // back from the page cache of the browser: the storage may have changed meanwhile
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) syncTab();
    };
    window.addEventListener('pageshow', onPageShow);

    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
      flush();
      // the page is left: its address belongs to the next one
      disposed = true;
      stopBefore();
      stopAfter();
      mobileQuery.removeEventListener('change', onMobile);
      motionQuery.removeEventListener('change', onMotion);
      clearTimeout(debounceTimer);
      clearTimeout(staleTimer);
      controller?.abort();
    };
  };

  const retry = () => {
    error.value = undefined;
    if (!locations.value)
      loadFirstLocations().catch(
        () => (error.value = 'Die Gemeindeliste konnte nicht geladen werden.')
      );
    if (!topology.value) loadGeometry(year.value ?? EXPECTED_YEAR).catch(geometryFailed);
    calculate();
  };

  /** The detailed calculator with the same year, municipality and civil status */
  const calculatorLink = computed(() => {
    const query: Record<string, string> = {};
    if (year.value !== undefined) query.year = String(year.value);
    if (home.value !== null) query.bfs = String(home.value);
    query.status = relationship.value;
    return { path: '/rechner', query };
  });

  /** The two map pages (the tabs of the masthead), see useTaxMap */
  const pageLinks = computed((): Record<'income' | 'capital', PageLink> => {
    const query: Record<string, string> = {};
    if (!canStore.value) {
      if (home.value !== null) query.bfs = String(home.value);
      if (relationship.value === 'm') query.status = 'm';
      if (children.value) query.kids = String(children.value);
    }
    return { income: { path: '/', query }, capital: { path: '/kapitalbezug', query: {} } };
  });

  const openInputs = (focusSearch = false) => {
    inputsOpen.value = true;
    if (focusSearch) focusSearchRequest.value++;
  };

  return {
    kind: 'capital' as 'income' | 'capital',
    pageLinks,
    // input
    home,
    relationship,
    children,
    setChildren,
    inputs,
    amountMissing,
    patch,
    setYears,
    adjusted,
    resetMore,
    clearAll,
    view,
    // data
    year,
    calculatorLink,
    locations,
    capital,
    result,
    resultCurrent,
    topology,
    plz,
    model,
    viewModel,
    ready,
    stale,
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
    selectedPlace,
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
    // comparison and staggering
    compare,
    compareDetails,
    homeDetail,
    municipalityOf,
    isCompared,
    toggleCompare,
    totalsOf,
    yearlyOf,
    medianHome,
    // actions
    init,
    retry,
    select,
    showPlace,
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

export type CapitalMapStore = ReturnType<typeof createCapitalMap>;

const storeKey: InjectionKey<CapitalMapStore> = Symbol('capitalMap');

/** Creates the state of the page and provides it to the components */
export const provideCapitalMap = () => {
  const store = createCapitalMap();
  provide(storeKey, store);
  // the part of it the shared map components use
  provideMapStore(store);
  return store;
};

export const useCapitalMapStore = () => {
  const store = inject(storeKey);
  if (!store) throw new Error('useCapitalMapStore() needs provideCapitalMap() in a parent');
  return store;
};
