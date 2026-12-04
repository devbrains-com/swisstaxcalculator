import type { InjectionKey } from 'vue';
import type { Topology } from 'topojson-specification';
import type { TaxMapDetailResult, TaxMapLocations, TaxMapResult } from '~/lib/taxes/taxMap';
import { taxMapGeometryYears } from '~/lib/taxes/taxMapYears';
import { cantonName } from '~/lib/steuerkarte/cantons';
import { MAX_COMPARE, parseCompare } from '~/lib/steuerkarte/detail';
import { chf, parseIncome } from '~/lib/steuerkarte/format';
import { buildModel, prepareLocations, taxParts } from '~/lib/steuerkarte/model';
import type {
  CantonAggregate,
  MapItem,
  MapView,
  PreparedLocations,
  TaxPart
} from '~/lib/steuerkarte/model';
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
const geometryUrl = (year: number) => `/geo/ch-${year}.topo.json`;
const plzUrl = (year: number) => `/geo/plz-${year}.json`;
const INCOME_DEBOUNCE_MS = 250;
const STALE_AFTER_MS = 300;
/** Zooming in beyond this factor switches from cantons to municipalities */
const ZOOM_TO_MUNICIPALITIES = 1.7;
const ZOOM_BACK_TO_CANTONS = 1.15;

export interface MunicipalityDetail {
  kind: 'g';
  item: MapItem;
  cantonName: string;
  isHome: boolean;
  parts: TaxPart[];
  /** Largest part of this and the home municipality (scale of the bars) */
  partsMax: number;
  /** Taxes in percent of the gross income (undefined without income) */
  effectiveRate?: number;
  cantonRank: number;
  cantonCount: number;
  count: number;
}

export interface CantonDetail {
  kind: 'k';
  item: MapItem;
  isHome: boolean;
  aggregate: CantonAggregate;
  cheapest: MapItem;
  dearest: MapItem;
  count: number;
}

export type Detail = MunicipalityDetail | CantonDetail;

export interface Timing {
  /** Input change (request start) -> response parsed */
  roundTripMs: number;
  /** Batch calculation on the server */
  calcMs: number;
  /** Input change -> first frame of the recolored map */
  recolorMs?: number;
  modelMs?: number;
}

const createTaxMap = () => {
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

  /* ───── data ───── */
  const locations = shallowRef<PreparedLocations>();
  const result = shallowRef<TaxMapResult>();
  const geometry = shallowRef<{ year: number; topology: Topology }>();
  const plz = shallowRef<PlzIndex>();
  const error = ref<string>();
  /** A recalculation takes longer than 300 ms: dim the old state */
  const stale = ref(false);
  const isMobile = ref(false);
  const reducedMotion = ref(false);
  const mounted = ref(false);
  const timing = shallowRef<Timing>();
  const timings: Timing[] = [];

  const model = computed(() => {
    if (!result.value || !locations.value) return undefined;
    if (result.value.version !== locations.value.version) return undefined;
    const start = performance.now();
    const built = buildModel(result.value, locations.value, home.value);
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
  const flyRequest = shallowRef<{ view: MapView; id: number; n: number }>();
  const revealRequest = shallowRef<{ id: number; smooth: boolean; n: number }>();
  const cantonFilter = ref<string | null>(null);
  const highlightClass = ref(0);
  const inputsOpen = ref(false);
  const focusSearchRequest = ref(0);
  /** Mobile bottom sheet: peek, half, full or the detail of the selection */
  const sheet = reactive({
    state: 'half' as 'peek' | 'half' | 'full' | 'detail',
    height: 0,
    dragging: false
  });
  /** Municipality at LV95 coordinates, provided by the map once the geometry is loaded */
  const municipalityAt = shallowRef<(east: number, north: number) => number | null>();
  let requestCounter = 0;

  const detailOf = (id: number | null, of: MapView = view.value): Detail | undefined => {
    const m = model.value;
    const r = result.value;
    const l = locations.value;
    if (id === null || !m || !r || !l) return undefined;
    const item = m[of].byId.get(id);
    if (!item) return undefined;
    if (of === 'k') {
      const aggregate = m.cantons.find((canton) => canton.number === id);
      if (!aggregate) return undefined;
      const cheapest = m.g.byId.get(l.bfs[aggregate.minIndex]);
      const dearest = m.g.byId.get(l.bfs[aggregate.maxIndex]);
      if (!cheapest || !dearest) return undefined;
      return {
        kind: 'k',
        item,
        isHome: m.k.home === item,
        aggregate,
        cheapest,
        dearest,
        count: m.k.items.length
      };
    }
    const parts = taxParts(r, l, item.index, m.homeIndex);
    const inCanton = l.byCanton[l.cantonNo[item.index]];
    let cantonRank = 1;
    for (const index of inCanton) if (r.total[index] < item.value) cantonRank++;
    return {
      kind: 'g',
      item,
      cantonName: cantonName(item.canton),
      isHome: m.g.home === item,
      parts,
      partsMax: Math.max(1, ...parts.map((p) => Math.max(Math.abs(p.value), p.home ?? 0))),
      effectiveRate: r.income > 0 ? (item.value / r.income) * 100 : undefined,
      cantonRank,
      cantonCount: inCanton.length,
      count: m.g.items.length
    };
  };
  const selectedDetail = computed(() => detailOf(selected.value));
  const hoveredDetail = computed(() => detailOf(hovered.value));

  /* ───── details panel and comparison ───── */
  /** Municipalities pinned for the comparison with the home municipality (max. 3) */
  const compare = ref<number[]>([]);
  /** Expanded panel over the ranking: details of the selection or the comparison */
  const panel = ref<'none' | 'details' | 'compare'>('none');
  /** Tax rate curves, fetched on demand for the municipalities of the open panel */
  const curve = shallowRef<TaxMapDetailResult>();
  const curveError = ref(false);
  let curveController: AbortController | undefined;
  let curveSequence = 0;

  const isCompared = (bfs: number) => compare.value.includes(bfs);
  const toggleCompare = (bfs: number) => {
    if (isCompared(bfs)) compare.value = compare.value.filter((id) => id !== bfs);
    else if (compare.value.length < MAX_COMPARE) compare.value = [...compare.value, bfs];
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

  /** Municipalities whose curve the open panel shows (the home municipality as the reference) */
  const curveIds = computed(() => {
    const ids: number[] = [];
    if (panel.value === 'details' && view.value === 'g' && selected.value !== null)
      ids.push(selected.value);
    if (panel.value !== 'none' && home.value !== null && !ids.includes(home.value))
      ids.push(home.value);
    if (panel.value === 'compare')
      for (const id of compare.value) if (!ids.includes(id)) ids.push(id);
    return ids.slice(0, 4);
  });
  const curveKey = computed(() =>
    curveIds.value.length && result.value
      ? `${curveIds.value.join(',')}|${result.value.year}|${result.value.income}|${result.value.relationship}|${result.value.children}`
      : ''
  );
  const loadCurve = async () => {
    const ids = curveIds.value;
    const r = result.value;
    curveController?.abort();
    if (!ids.length || !r) return;
    curveController = new AbortController();
    const current = ++curveSequence;
    curveError.value = false;
    try {
      const response = await fetch('/api/tax-map/detail', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          year: r.year,
          bfs: ids,
          income: r.income,
          relationship: r.relationship,
          children: r.children
        }),
        signal: curveController.signal
      });
      if (!response.ok) throw new Error(`${response.status}`);
      const data = (await response.json()) as TaxMapDetailResult;
      if (current === curveSequence) curve.value = data;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (current === curveSequence) curveError.value = true;
    }
  };
  /** Series of a municipality, if the loaded curves belong to the current input */
  const curveOf = (bfs: number | null) => {
    const c = curve.value;
    const r = result.value;
    if (!c || !r || bfs === null) return undefined;
    if (
      c.year !== r.year ||
      c.income !== r.income ||
      c.relationship !== r.relationship ||
      c.children !== r.children
    )
      return undefined;
    return c.series.find((series) => series.bfs === bfs);
  };
  const openPanel = (next: 'details' | 'compare') => {
    panel.value = next;
  };
  const closePanel = () => {
    panel.value = 'none';
  };

  /** Selects a municipality or canton; `from` tells who has to follow (map or list) */
  const select = (id: number | null, from?: 'map' | 'list' | 'search') => {
    selectedFrom.value = id === null ? undefined : from;
    selected.value = id;
    hovered.value = null;
    if (id === null) {
      if (panel.value === 'details') panel.value = 'none';
      return;
    }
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
    if (panel.value === 'details') panel.value = 'none';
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

  /** Shows the municipalities of a canton (from the canton detail) */
  const showMunicipalitiesOf = (code: string) => {
    cantonFilter.value = code;
    setView('g');
  };

  const setHome = (bfs: number | null) => {
    home.value = bfs;
    if (selected.value === bfs && view.value === 'g') selected.value = null;
    hovered.value = null;
    // the home municipality is always part of the comparison, not a pinned one
    if (bfs !== null && compare.value.includes(bfs))
      compare.value = compare.value.filter((id) => id !== bfs);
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
  /**
   * First list of municipalities, fetched in parallel with the first calculation. It never
   * replaces a list that is already there: a late response must not take the list away from
   * under a result that was committed with its own list (calculate).
   */
  const loadFirstLocations = async () => {
    const list = await fetchLocations();
    if (!locations.value) locations.value = list;
  };

  const taxKey = () => `${income.value}|${relationship.value}|${children.value}`;
  const resultKey = () => {
    const r = result.value;
    return r ? `${r.income}|${r.relationship}|${r.children}` : '';
  };

  const calculate = async () => {
    if (income.value === undefined) return;
    controller?.abort();
    controller = new AbortController();
    const current = ++sequence;
    const start = performance.now();
    lastRequestStart = start;
    clearTimeout(staleTimer);
    // the home municipality does not change the taxes: nothing to dim for it
    if (result.value && taxKey() !== resultKey()) {
      staleTimer = setTimeout(() => {
        if (current === sequence) stale.value = true;
      }, STALE_AFTER_MS);
    }
    try {
      const response = await fetch('/api/tax-map', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          bfs: home.value ?? undefined,
          income: income.value,
          relationship: relationship.value,
          children: children.value
        }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const data = (await response.json()) as TaxMapResult;
      if (current !== sequence) return; // out of order
      let list = locations.value;
      if (!list || list.version !== data.version) {
        // the list of municipalities is missing or of another data version: fetch the one of
        // the result
        list = await fetchLocations(data.year, true);
        if (current !== sequence) return;
        if (list.version !== data.version) throw new Error('Gemeindeliste veraltet');
      }
      const entry: Timing = { roundTripMs: performance.now() - start, calcMs: data.calcMs };
      pendingRecolor = { start, timing: entry };
      // list and result are committed together: the model never sees one without the other
      if (list !== locations.value) locations.value = list;
      result.value = data;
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

  /* ───── URL ───── */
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
    const urlView = query.get('view');
    if (urlView === 'g' || urlView === 'k') {
      view.value = urlView;
      viewPinned = true;
    }
  };

  const writeUrl = () => {
    const query = new URLSearchParams(window.location.search);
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
    // readable list in the address: vs=261,1711
    const search = query.toString().replace(/%2C/g, ',');
    const url = window.location.pathname + (search ? `?${search}` : '') + window.location.hash;
    if (url !== window.location.pathname + window.location.search + window.location.hash) {
      // keep the state of vue-router, only the address changes
      window.history.replaceState(window.history.state, '', url);
    }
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

    readUrl();
    // small screens start with the 26 cantons, zooming in shows the municipalities
    if (!viewPinned && isMobile.value) view.value = 'k';
    mounted.value = true;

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

    watch(income, () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(calculate, INCOME_DEBOUNCE_MS);
    });
    watch([home, relationship, children], () => {
      clearTimeout(debounceTimer);
      calculate();
    });
    watch([home, income, relationship, children, view, compare], writeUrl);
    // an unknown municipality in the address (other year, typo) is not a home
    watch(locations, (list) => {
      if (!list) return;
      if (home.value !== null && !list.indexByBfs.has(home.value)) home.value = null;
      const known = compare.value.filter((bfs) => list.indexByBfs.has(bfs));
      if (known.length !== compare.value.length) compare.value = known;
    });
    watch(curveKey, (key) => key && loadCurve(), { immediate: true });
    watch(compare, (list) => {
      if (!list.length && panel.value === 'compare') panel.value = 'none';
    });

    return () => {
      mobileQuery.removeEventListener('change', onMobile);
      motionQuery.removeEventListener('change', onMotion);
      clearTimeout(debounceTimer);
      clearTimeout(staleTimer);
      controller?.abort();
      curveController?.abort();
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

  return {
    // input
    home,
    incomeText,
    income,
    relationship,
    children,
    view,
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
    flyRequest,
    revealRequest,
    cantonFilter,
    highlightClass,
    inputsOpen,
    focusSearchRequest,
    sheet,
    municipalityAt,
    // details and comparison
    compare,
    compareDetails,
    homeDetail,
    panel,
    curve,
    curveError,
    curveOf,
    isCompared,
    toggleCompare,
    openPanel,
    closePanel,
    retryCurve: loadCurve,
    // actions
    init,
    retry,
    select,
    setView,
    setHome,
    onUserZoom,
    showMunicipalitiesOf,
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
  return store;
};

/** The state of the page where there is one (masthead and footer are also on the text pages) */
export const useOptionalTaxMapStore = () => inject(storeKey, undefined);

export const useTaxMapStore = () => {
  const store = inject(storeKey);
  if (!store) throw new Error('useTaxMapStore() needs provideTaxMap() in a parent component');
  return store;
};
