import type { Ref, ShallowRef } from 'vue';
import type { Topology } from 'topojson-specification';
import type { TaxMapLocations, TaxMapResult } from '~/lib/taxes/taxMap';
import { taxMapGeometryYears } from '~/lib/taxes/taxMapYears';
import { cantonNumber } from '~/lib/steuerkarte/cantons';
import { detailOf as detailOfModel } from '~/lib/steuerkarte/detailOf';
import type { Detail } from '~/lib/steuerkarte/detailOf';
import { buildModel, prepareLocations } from '~/lib/steuerkarte/model';
import type { MapView, ModelOptions, PreparedLocations } from '~/lib/steuerkarte/model';
import { createPageAlert } from '~/lib/steuerkarte/alert';
import { createLocationList, locationsUrl } from '~/lib/steuerkarte/locationList';
import { createInputRequest, createResponseCache, fetchWhenBusy } from '~/lib/steuerkarte/request';
import type { RequestFailure } from '~/lib/steuerkarte/request';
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
  /** The calculation of the inputs on screen failed (it goes with these inputs) */
  const failure = ref<RequestFailure>();
  /**
   * The alert of the page: the failed calculation of the inputs on screen and what could not be
   * loaded, each until its own cause is gone
   */
  const alert = createPageAlert(() => failure.value);
  const error = alert.text;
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
  /** No result to show and the calculation of the inputs failed (see useTaxMap) */
  const unavailable = computed(() => !ready.value && failure.value !== undefined);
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

  /* ───── the request of all municipalities ───── */
  /**
   * What is on screen is a previous result, not the one of the inputs: their calculation takes
   * longer than 300 ms or failed, or they are not valid (dimmed and named until a result of the
   * inputs is there). The request of the page sets it (createRequest).
   */
  const stale = ref(false);
  /** A calculation is under way */
  const loading = ref(false);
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
   * The request that calculates all municipalities for the inputs on screen
   * (lib/steuerkarte/request.ts): a result is only shown for the inputs it was requested for,
   * obsolete work is dropped whenever they change. The list of municipalities is fetched again
   * if it is not the one of the response (the two are committed together: the model never sees
   * one without the other).
   */
  const createRequest = <Body, Data extends VersionedResult>(
    options: MapRequestOptions<Body, Data>
  ) => {
    /** The last responses by request body */
    const cache = options.cache ? createResponseCache<Data>(options.cache) : undefined;
    const request = createInputRequest<Body>({
      key: options.key,
      body: options.body,
      has: options.has,
      load: async (body, signal) => {
        const start = performance.now();
        lastRequestStart = start;
        const sent = JSON.stringify(body);
        let data = cache?.get(sent);
        if (!data) {
          const response = await fetchWhenBusy(
            () =>
              fetch(options.url, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: sent,
                signal
              }),
            signal
          );
          if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
          data = (await response.json()) as Data;
          cache?.set(sent, data);
        }
        const response = data;
        // the list of municipalities of the data version of the result
        const shown = await locationList.forResult(response).catch((err) => {
          // a response that can not be shown is not kept: the next try asks the server again.
          // Only this one: a superseded request must not drop the response of a later one
          cache?.drop(sent, response);
          throw err;
        });
        return () => {
          const entry: Timing = { roundTripMs: performance.now() - start, calcMs: response.calcMs };
          pendingRecolor = { start, timing: entry };
          // list and result are committed together: the model never sees one without the other
          locationList.show(shown);
          options.commit(response);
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
    const stopState = watchSyncEffect(() => {
      stale.value = request.stale.value;
      loading.value = request.loading.value;
      failure.value = request.failure.value;
    });
    const dispose = () => {
      stopState();
      request.dispose();
    };
    return {
      calculate: request.calculate,
      resultKey: request.resultKey,
      resultCurrent: request.resultCurrent,
      dispose
    };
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
    locationList.loadFirst();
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
    alert.retry();
    locationList.retry();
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
    refreshLocations: locationList.refresh,
    topology,
    plz,
    model,
    viewModel,
    ready,
    unavailable,
    stale,
    loading,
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
