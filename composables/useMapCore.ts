import type { Ref, ShallowRef } from 'vue';
import type { Topology } from 'topojson-specification';
import type { TaxMapLocations, TaxMapResult } from '~/lib/taxes/taxMap';
import { taxMapGeometryYears } from '~/lib/taxes/taxMapYears';
import { cantonNumber } from '~/lib/steuerkarte/cantons';
import { detailOf as detailOfModel } from '~/lib/steuerkarte/detailOf';
import type { Detail } from '~/lib/steuerkarte/detailOf';
import { buildModel, prepareLocations } from '~/lib/steuerkarte/model';
import type { MapView, ModelOptions, PreparedLocations } from '~/lib/steuerkarte/model';
import type { PlzIndex } from '~/lib/steuerkarte/search';
import type { Timing } from './useTaxMap';

/**
 * The part of a map page that does not depend on what the map shows: the list of municipalities,
 * the geometry and the postal codes of the tax year, the model of the result (classes, ranks),
 * the selection, the view (municipalities or cantons, also by zooming), the framed canton, the
 * sheets of small screens, and the one request that recalculates all municipalities.
 *
 * A page creates it with its residence and the result as the shared map model reads it, adds its
 * own inputs, address and storage (createPageState) and provides the whole as its store. The
 * capital map and the pages of the compare mode (the marriage map) are built on it; the income
 * map (useTaxMap) is older and still carries its own copy.
 */

export const EXPECTED_YEAR = Math.max(...taxMapGeometryYears);
const geometryUrl = (year: number) => `/geo/ch-${year}.topo.json`;
const plzUrl = (year: number) => `/geo/plz-${year}.json`;
const STALE_AFTER_MS = 300;
/** Zooming in beyond this factor switches from cantons to municipalities */
const ZOOM_TO_MUNICIPALITIES = 1.7;
const ZOOM_BACK_TO_CANTONS = 1.15;

export interface MapCoreOptions {
  /** BFS number of the residence (null: none) */
  home: Ref<number | null>;
  /** The result of all municipalities as the map model reads it (the page commits it) */
  result: ShallowRef<TaxMapResult | undefined>;
  /** How the model is built: the default, or the compare mode (centred on 0) */
  model?: () => ModelOptions;
}

/** A result of all municipalities as every map endpoint returns it */
interface VersionedResult {
  year: number;
  version: string;
  calcMs: number;
}

export interface MapRequestOptions<Body, Data extends VersionedResult> {
  url: string;
  /** The body for the inputs on screen (undefined: nothing to calculate) */
  body: () => Body | undefined;
  /** What the taxes depend on, as a text (not the residence: it does not change them) */
  key: () => string;
  /** Takes the response as the result on screen (with the list of municipalities it belongs to) */
  commit: (data: Data) => void;
  /** A result is on screen (of any input) */
  has: () => boolean;
  /**
   * Keeps the last responses (this many) by their request body: inputs that come back, like a
   * slider moved to and fro, are shown at once and cost the server nothing
   */
  cache?: number;
}

export const createMapCore = ({ home, result, model: modelOptions }: MapCoreOptions) => {
  /* ───── view ───── */
  const view = ref<MapView>('g');
  /** The view was chosen with the switch (not by zooming) */
  let viewPinned = false;
  let viewByZoom = false;
  /** The view the user chose with the switch (null: none, the default of the screen applies) */
  const pinnedView = (): MapView | null => (viewPinned ? view.value : null);
  /** Marks the view as chosen (or not) without changing it */
  const pinView = (pinned: boolean) => {
    viewPinned = pinned;
  };

  /* ───── data ───── */
  const locations = shallowRef<PreparedLocations>();
  const geometry = shallowRef<{ year: number; topology: Topology }>();
  const plz = shallowRef<PlzIndex>();
  const error = ref<string>();
  const isMobile = ref(false);
  const isMobileNow = () => isMobile.value;
  const reducedMotion = ref(false);
  const mounted = ref(false);

  let lastModelMs = 0;
  const model = computed(() => {
    if (!result.value || !locations.value) return undefined;
    if (result.value.version !== locations.value.version) return undefined;
    const start = performance.now();
    const built = buildModel(result.value, locations.value, home.value, modelOptions?.());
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
  /** Shows a municipality on the map and in the list (from a table or a card of the page) */
  const showPlace = async (bfs: number) => {
    if (view.value !== 'g') {
      setView('g');
      await nextTick();
    }
    select(bfs, 'search');
  };
  const openInputs = (focusSearch = false) => {
    inputsOpen.value = true;
    if (focusSearch) focusSearchRequest.value++;
  };
  /** The selection and the frame back to nothing, the view to the default of the screen */
  const resetSelection = () => {
    selected.value = null;
    cantonFilter.value = null;
    focusCard.value = false;
    viewPinned = false;
    const first: MapView = isMobileNow() ? 'k' : 'g';
    if (view.value !== first) setView(first, 'init');
  };

  /* ───── static data: municipalities, geometry, postal codes ───── */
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
  const locationsFailed = (err: unknown) => {
    error.value = 'Die Gemeindeliste konnte nicht geladen werden.';
    console.error(err);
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

  /* ───── the request of all municipalities ───── */
  /**
   * What is on screen is a previous result, not the one of the inputs: a recalculation that takes
   * longer than 300 ms, or one that failed (the old state is dimmed until a result of the inputs
   * is there)
   */
  const stale = ref(false);
  const timing = shallowRef<Timing>();
  const timings: Timing[] = [];
  let pendingRecolor: { start: number; timing: Timing } | undefined;
  let lastRequestStart = 0;
  /** Called by the map after the first frame with the new colors was drawn */
  const noteRecolored = () => {
    if (!pendingRecolor) return;
    pendingRecolor.timing.recolorMs = performance.now() - pendingRecolor.start;
    pendingRecolor.timing.modelMs = lastModelMs;
    pendingRecolor = undefined;
  };

  /**
   * The request that calculates all municipalities for the inputs on screen: stale requests are
   * aborted, responses out of order ignored, the list of municipalities is fetched again if it
   * is not the one of the response (the two are committed together: the model never sees one
   * without the other).
   */
  const createRequest = <Body, Data extends VersionedResult>(
    options: MapRequestOptions<Body, Data>
  ) => {
    let controller: AbortController | undefined;
    let sequence = 0;
    let staleTimer: ReturnType<typeof setTimeout> | undefined;
    /** The last responses by request body, the oldest first */
    const cache = new Map<string, Data>();
    /** Input (key) of the result on screen */
    const resultKey = ref('');
    /** The result on screen belongs to the current input */
    const resultCurrent = computed(() => options.has() && resultKey.value === options.key());

    const calculate = async () => {
      const body = options.body();
      if (!body) return;
      controller?.abort();
      controller = new AbortController();
      const current = ++sequence;
      const start = performance.now();
      lastRequestStart = start;
      const key = options.key();
      const sent = JSON.stringify(body);
      const cached = options.cache ? cache.get(sent) : undefined;
      clearTimeout(staleTimer);
      // back at the inputs of the result on screen (after a failure): it is theirs again
      if (key === resultKey.value) stale.value = false;
      // the residence does not change the taxes: nothing to dim for it
      if (!cached && options.has() && key !== resultKey.value) {
        staleTimer = setTimeout(() => {
          if (current === sequence) stale.value = true;
        }, STALE_AFTER_MS);
      }
      try {
        let data = cached;
        if (!data) {
          const response = await fetch(options.url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: sent,
            signal: controller.signal
          });
          if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
          data = (await response.json()) as Data;
          if (options.cache) {
            cache.set(sent, data);
            if (cache.size > options.cache) cache.delete(cache.keys().next().value as string);
          }
        }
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
        options.commit(data);
        resultKey.value = key;
        error.value = undefined;
        timing.value = entry;
        timings.push(entry);
        if (timings.length > 50) timings.shift();
        clearTimeout(staleTimer);
        stale.value = false;
      } catch (err) {
        if ((err as Error).name === 'AbortError' || current !== sequence) return;
        clearTimeout(staleTimer);
        // the result that stays on screen belongs to other inputs: it is marked as the previous
        // one until a calculation of the inputs succeeds
        const previous = options.has() && key !== resultKey.value;
        stale.value = previous;
        error.value = previous
          ? 'Die Berechnung ist gerade nicht erreichbar. Karte und Zahlen zeigen die letzte Berechnung.'
          : 'Die Berechnung ist gerade nicht erreichbar.';
        console.error(err);
      }
    };
    const dispose = () => {
      clearTimeout(staleTimer);
      controller?.abort();
    };
    return { calculate, resultKey, resultCurrent, dispose };
  };

  /* ───── lifecycle ───── */
  /**
   * Follows the screen (small layout, reduced motion) from now on. Called first in the init of
   * the page, before its inputs are restored; returns what stops it.
   */
  const watchScreen = () => {
    const mobileQuery = window.matchMedia('(max-width: 760px)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    isMobile.value = mobileQuery.matches;
    reducedMotion.value = motionQuery.matches;
    const onMobile = () => (isMobile.value = mobileQuery.matches);
    const onMotion = () => (reducedMotion.value = motionQuery.matches);
    mobileQuery.addEventListener('change', onMobile);
    motionQuery.addEventListener('change', onMotion);
    return () => {
      mobileQuery.removeEventListener('change', onMobile);
      motionQuery.removeEventListener('change', onMotion);
    };
  };
  /**
   * Loads the list of municipalities and the geometry, and keeps geometry and postal codes on
   * the tax year of the server. Called once the inputs are restored.
   */
  const loadStatic = () => {
    loadFirstLocations().catch(locationsFailed);
    loadGeometry(EXPECTED_YEAR).catch(geometryFailed);
    watch(year, (ofYear) => {
      if (ofYear === undefined) return;
      loadGeometry(ofYear).catch(geometryFailed);
      if (plzYear !== undefined && plzYear !== ofYear) loadPlz();
    });
    // leaving the small layout closes its sheets
    watch(isMobile, (mobile) => {
      if (mobile) return;
      drawer.value = false;
      inputsOpen.value = false;
    });
  };
  /** After an error: loads again what is missing (the page then calculates again) */
  const retryStatic = () => {
    error.value = undefined;
    if (!locations.value) loadFirstLocations().catch(locationsFailed);
    if (!topology.value) loadGeometry(year.value ?? EXPECTED_YEAR).catch(geometryFailed);
  };

  return {
    // view
    view,
    pinnedView,
    pinView,
    setView,
    onUserZoom,
    // data
    year,
    locations,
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
    homeDetail,
    municipalityOf,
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
    // actions
    select,
    showPlace,
    showMunicipalitiesOf,
    focusCanton,
    closeDetail,
    openInputs,
    resetSelection,
    loadPlz,
    noteRecolored,
    lastRequestStart: () => lastRequestStart,
    // for the store of the page
    createRequest,
    watchScreen,
    loadStatic,
    retryStatic
  };
};

export type MapCore = ReturnType<typeof createMapCore>;
