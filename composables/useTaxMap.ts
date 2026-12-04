import type { InjectionKey } from 'vue';
import type { Topology } from 'topojson-specification';
import type {
  TaxMapDetailResult,
  TaxMapEditGroup,
  TaxMapLedgerResult,
  TaxMapLocations,
  TaxMapResult
} from '~/lib/taxes/taxMap';
import { countAdjusted } from '~/lib/taxes/taxMapInput';
import type { TaxMapChildInput, TaxMapMoreInput, TaxMapPersonInput } from '~/lib/taxes/taxMapInput';
import { taxMapGeometryYears } from '~/lib/taxes/taxMapYears';
import { cantonName, cantonNumber } from '~/lib/steuerkarte/cantons';
import { decodeMore, encodeMore, fitMore } from '~/lib/steuerkarte/more';
import { MAX_COMPARE, parseCompare } from '~/lib/steuerkarte/detail';
import { chf, parseIncome } from '~/lib/steuerkarte/format';
import { BASEL_BFS, buildModel, prepareLocations, taxParts } from '~/lib/steuerkarte/model';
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
const LEDGER_DEBOUNCE_MS = 120;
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

/** A municipality of a canton with its municipal part (municipal and church tax) */
export interface CantonPlace {
  id: number;
  name: string;
  /** Municipal and church tax */
  part: number;
  total: number;
}

export interface CantonDetail {
  kind: 'k';
  item: MapItem;
  isHome: boolean;
  aggregate: CantonAggregate;
  cheapest: MapItem;
  dearest: MapItem;
  count: number;
  /** What the taxes consist of: the federal tax is the same everywhere */
  bund: number;
  /** Cantonal tax: the same in the whole canton (a range where it is not, e.g. Basel-Stadt) */
  cantonTax: [number, number];
  /** Personal tax of the median municipality */
  personal: number;
  /** Municipal part of every municipality, ascending: the range strip */
  parts: number[];
  /** The municipalities with the lowest, the median and the highest taxes of the canton */
  low: CantonPlace;
  mid: CantonPlace;
  high: CantonPlace;
  /** The home municipality, if it is in this canton: its municipal part and rank in the canton */
  home?: { part: number; rank: number };
}

/** Field of "Mehr Angaben" behind "Weitere Angabe hinzufügen" */
export type ExtraField = 'essen' | 'beruf' | 'miete' | 'kkkinder' | 'uebrige';
/** Group of "Mehr Angaben" (a row that opens its fields) */
export type ProfileGroup = TaxMapEditGroup | 'kkkinder';
const EXTRA_FIELDS: readonly string[] = ['essen', 'beruf', 'miete', 'kkkinder', 'uebrige'];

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

  /* ───── "Mehr Angaben" ───── */
  /** Everything the user entered (also what does not apply to the household right now) */
  const more = ref<TaxMapMoreInput>({});
  /** What applies to the household: sent to the server and written to the address */
  const moreFitted = computed(() =>
    fitMore(more.value, { relationship: relationship.value, children: children.value })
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
  const patchMore = (patch: Partial<Omit<TaxMapMoreInput, 'persons' | 'kids'>>) => {
    more.value = { ...more.value, ...patch };
  };
  /** Open group of the "Mehr Angaben" panel, and the fields added with "Weitere Angabe" */
  const profileGroup = ref<ProfileGroup | null>(null);
  const extraFields = ref<ExtraField[]>([]);
  /** Small screens: the "Mehr Angaben" sheet is open */
  const profileOpen = ref(false);
  const focusProfileRequest = ref(0);
  const resetMore = () => {
    more.value = {};
    extraFields.value = [];
  };
  /** Opens the field behind a value of the calculation ("geschätzt" -> enter it yourself) */
  const editGroup = (group: ProfileGroup) => {
    // a single person has no "Person 2", the first person is "Du"
    const target: ProfileGroup = group === 'p2' && relationship.value !== 'm' ? 'p1' : group;
    if (EXTRA_FIELDS.includes(target) && !extraFields.value.includes(target as ExtraField))
      extraFields.value = [...extraFields.value, target as ExtraField];
    profileGroup.value = target;
    if (isMobileNow()) profileOpen.value = true;
    focusProfileRequest.value++;
  };

  /* ───── data ───── */
  const locations = shallowRef<PreparedLocations>();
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
      // the city of Basel has no municipal tax: its "city" half belongs to the canton
      const cantonOf = (index: number) =>
        r.canton[index] + (l.bfs[index] === BASEL_BFS ? r.city[index] : 0);
      const partOf = (index: number) =>
        (l.bfs[index] === BASEL_BFS ? 0 : r.city[index]) + r.church[index];
      const place = (index: number): CantonPlace => ({
        id: l.bfs[index],
        name: l.display[index],
        part: partOf(index),
        total: r.total[index]
      });
      const sorted = [...l.byCanton[id]].sort(
        (a, b) => r.total[a] - r.total[b] || l.nameRank[a] - l.nameRank[b]
      );
      const midIndex = sorted[Math.ceil(sorted.length / 2) - 1];
      const cantonTaxes = sorted.map(cantonOf);
      const inCanton = m.homeIndex >= 0 && l.cantonNo[m.homeIndex] === id;
      return {
        kind: 'k',
        item,
        isHome: m.k.home === item,
        aggregate,
        cheapest,
        dearest,
        count: m.k.items.length,
        bund: r.bund,
        cantonTax: [Math.min(...cantonTaxes), Math.max(...cantonTaxes)],
        personal: r.personal[midIndex],
        parts: sorted.map(partOf).sort((a, b) => a - b),
        low: place(sorted[0]),
        mid: place(midIndex),
        high: place(sorted[sorted.length - 1]),
        home: inCanton
          ? {
              part: partOf(m.homeIndex),
              rank: 1 + sorted.filter((index) => r.total[index] < r.total[m.homeIndex]).length
            }
          : undefined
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
    ledgerIds.value.length && income.value !== undefined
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

  /** Input (taxKey) of the result on screen */
  const resultKey = ref('');
  /**
   * The result on screen belongs to the current input. Values the page takes from the result (the
   * pillar 3a maximum, the estimated pension fund) are only valid while this is true.
   */
  const resultCurrent = computed(() => result.value !== undefined && resultKey.value === taxKey());

  const calculate = async () => {
    if (income.value === undefined) return;
    controller?.abort();
    controller = new AbortController();
    const current = ++sequence;
    const start = performance.now();
    lastRequestStart = start;
    const key = taxKey();
    clearTimeout(staleTimer);
    // the home municipality does not change the taxes: nothing to dim for it
    if (result.value && key !== resultKey.value) {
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
          children: children.value,
          more: moreKey.value ? moreFitted.value : undefined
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
    more.value = decodeMore(query.get('m'));
    // fields behind "Weitere Angabe hinzufügen" that came with the link are shown
    const linked = more.value;
    const shown: ExtraField[] = [];
    if (linked.persons?.some((person) => person.meals)) shown.push('essen');
    if (linked.persons?.some((person) => person.expenses)) shown.push('beruf');
    if (linked.rent !== undefined) shown.push('miete');
    if (linked.premiumsKids !== undefined) shown.push('kkkinder');
    if (linked.other) shown.push('uebrige');
    extraFields.value = shown;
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
    set('m', moreKey.value || undefined);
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
    watch(moreKey, () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(calculate, INCOME_DEBOUNCE_MS);
    });
    watch([home, income, relationship, children, view, compare, moreKey], writeUrl);
    // an unknown municipality in the address (other year, typo) is not a home
    watch(locations, (list) => {
      if (!list) return;
      if (home.value !== null && !list.indexByBfs.has(home.value)) home.value = null;
      const known = compare.value.filter((bfs) => list.indexByBfs.has(bfs));
      if (known.length !== compare.value.length) compare.value = known;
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

    return () => {
      mobileQuery.removeEventListener('change', onMobile);
      motionQuery.removeEventListener('change', onMotion);
      clearTimeout(debounceTimer);
      clearTimeout(staleTimer);
      clearTimeout(ledgerTimer);
      controller?.abort();
      curveController?.abort();
      ledgerController?.abort();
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

  return {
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
    resetMore,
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
    stale,
    resultCurrent,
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
  return store;
};

/** The state of the page where there is one (masthead and footer are also on the text pages) */
export const useOptionalTaxMapStore = () => inject(storeKey, undefined);

export const useTaxMapStore = () => {
  const store = inject(storeKey);
  if (!store) throw new Error('useTaxMapStore() needs provideTaxMap() in a parent component');
  return store;
};
