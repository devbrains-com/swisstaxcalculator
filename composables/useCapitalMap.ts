import type { InjectionKey } from 'vue';
import type { CapitalMapResult } from '~/lib/taxes/capitalMap';
import type { TaxMapResult } from '~/lib/taxes/taxMap';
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
import type { CapitalFields, CapitalInputs } from '~/lib/steuerkarte/capital';
import { MAX_COMPARE, parseCompare } from '~/lib/steuerkarte/detail';
import { pinnedIn } from '~/lib/steuerkarte/model';
import { createResidence } from '~/lib/steuerkarte/residence';
import type { MunicipalityDetail } from '~/lib/steuerkarte/detailOf';
import {
  CAPITAL_STORAGE_KEY,
  storageAvailable,
  SUMMARY_ATTR,
  summaryTokens
} from '~/lib/steuerkarte/storage';
import type { SharedInputs } from '~/lib/steuerkarte/storage';
import { createMapCore } from './useMapCore';
import { createPageState } from './usePageState';
import type { MapKind, PageLinks } from './useTaxMap';

/**
 * State of the capital map (/kapitalbezug): the inputs, the server result of all municipalities
 * for every staggering and everything derived from it. One instance per page. The part the map,
 * the legend, the ranking and the search use is the same as on the income map (MapStore,
 * useMapStore), so those components are shared; the rest is provided as the store of this page
 * (useCapitalMapStore). The map itself (municipalities, geometry, selection, view, the request)
 * is the shared core (useMapCore), the address and the storage of the browser the shared page
 * state (usePageState).
 *
 * Residence, civil status and children are shared with the income map (its stored inputs): a tab
 * writes only what was edited in it and takes over what another tab changed. Everything else is
 * kept under a key of its own, with the same rules: a link wins over the stored inputs, inputs
 * deleted elsewhere are not written back, "Angaben löschen" leaves nothing in the browser.
 */

const AMOUNT_DEBOUNCE_MS = 250;

const createCapitalMap = () => {
  const router = useRouter();

  /* ───── input ───── */
  const home = ref<number | null>(null);
  const relationship = ref<'s' | 'm'>('s');
  const children = ref(0);
  const inputs = ref<CapitalInputs>(defaultCapitalInputs());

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
  /** The response as it came: the totals of every staggering */
  const capital = shallowRef<CapitalMapResult>();
  /** The same result as the shared map model reads it (the chosen staggering) */
  const result = shallowRef<TaxMapResult>();
  const core = createMapCore({ home, result });
  const { view, locations, selected, hovered, municipalityOf, setView } = core;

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

  const setHome = (bfs: number | null) => {
    home.value = bfs;
    if (selected.value === bfs && view.value === 'g') selected.value = null;
    hovered.value = null;
    // the residence is always a row of the comparison, not a compared place
    if (bfs !== null && compare.value.includes(bfs))
      compare.value = compare.value.filter((id) => id !== bfs);
  };

  /* ───── requests ───── */
  const request = core.createRequest({
    url: '/api/capital-map',
    body: () => capitalRequest(shared.value, inputs.value),
    key: () => taxKey.value,
    has: () => capital.value !== undefined,
    commit: (data: CapitalMapResult) => {
      capital.value = data;
      result.value = capitalAsTaxMapResult(data);
    }
  });
  const { calculate } = request;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;

  /* ───── the address and the storage of the browser ───── */
  /** The inputs of this page as they are stored, field by field */
  const fieldsNow = (): CapitalFields =>
    capitalFields({ inputs: inputs.value, compare: compare.value, view: core.pinnedView() });
  /**
   * The residence in the list of the map (lib/steuerkarte/residence.ts): a number of an earlier
   * year, stored or taken over from another tab, is the municipality that continues it before
   * the server is asked
   */
  const residence = createResidence({
    list: locations,
    home,
    setHome: (bfs) => setHome(bfs),
    refresh: core.refreshLocations,
    replaced: () => page.persistOwn()
  });
  const page = createPageState<CapitalFields>({
    router,
    storageKey: CAPITAL_STORAGE_KEY,
    stateParams: CAPITAL_STATE_PARAMS,
    historyTag: CAPITAL_HISTORY_TAG,
    shared: () => shared.value,
    residence,
    setShared: (stored) => {
      home.value = residence.incoming(stored.home);
      relationship.value = stored.relationship;
      children.value = stored.children;
    },
    applyShared: (change) => {
      if (change.home !== undefined) setHome(residence.incoming(change.home));
      if (change.relationship !== undefined) relationship.value = change.relationship;
      if (change.children !== undefined) children.value = change.children;
    },
    fields: fieldsNow,
    defaultFields: () => capitalFields(),
    setFields: ({ compare: list, view: chosen, ...entered }) => {
      inputs.value = entered;
      compare.value = list.filter((id) => id !== home.value);
      if (chosen) {
        view.value = chosen;
        core.pinView(true);
      }
    },
    applyFields: (change) => {
      const { compare: list, view: chosen, ...entered } = change;
      if (Object.keys(entered).length) inputs.value = { ...inputs.value, ...entered };
      if ('compare' in change) compare.value = (list ?? []).filter((id) => id !== home.value);
      if ('view' in change) {
        if (chosen && chosen !== view.value) setView(chosen, 'init');
        core.pinView(!!chosen);
      }
    },
    query: () => {
      const query = capitalQuery(shared.value, inputs.value);
      const pinned = core.pinnedView();
      if (pinned) query.view = pinned;
      if (compare.value.length) query.vs = compare.value.join(',');
      return query;
    },
    readQuery: (query) => {
      const read = readCapitalQuery(query);
      home.value = read.shared.home;
      relationship.value = read.shared.relationship;
      children.value = read.shared.children;
      inputs.value = read.inputs;
      compare.value = parseCompare(query.get('vs'));
      const urlView = query.get('view');
      if (urlView === 'g' || urlView === 'k') {
        view.value = urlView;
        core.pinView(true);
      }
    },
    readStored: () => {
      const stored = readStoredCapital();
      return stored && { id: stored.id, fields: capitalFields(stored), search: stored.search };
    },
    writeStored: (state) => {
      if (!state) return writeStoredCapital(null);
      const { compare: list, view: chosen, ...entered } = state.fields;
      return writeStoredCapital({
        v: 1,
        id: state.id,
        inputs: entered,
        compare: list,
        view: chosen,
        search: state.search
      });
    },
    reset: () => {
      home.value = null;
      relationship.value = 's';
      children.value = 0;
      inputs.value = defaultCapitalInputs();
      compare.value = [];
      core.resetSelection();
    }
  });

  /* ───── lifecycle ───── */
  /** Where the browser keeps nothing, the shared inputs go to the other page by link */
  const canStore = ref(true);
  const init = () => {
    const stopScreen = core.watchScreen();
    canStore.value = storageAvailable();
    page.restore();
    // small screens start with the 26 cantons, zooming in shows the municipalities
    if (!core.pinnedView() && core.isMobile.value) view.value = 'k';
    core.mounted.value = true;
    const stopPage = page.start();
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

    core.loadStatic();
    calculate();

    // typing an amount waits a moment, everything else recalculates right away
    let lastAmount = inputs.value.amount;
    watch([taxKey, home], () => {
      clearTimeout(debounceTimer);
      const typed = inputs.value.amount !== lastAmount;
      lastAmount = inputs.value.amount;
      if (typed) debounceTimer = setTimeout(calculate, AMOUNT_DEBOUNCE_MS);
      else calculate();
    });
    watch([home, relationship, children, inputs, view, compare], page.writeUrl);
    watch([home, relationship, children, inputs, view, compare], page.schedulePersist);
    // a state that came with a link is kept too
    page.schedulePersist();
    // a residence or a pinned municipality of an earlier year goes on as the municipality that
    // continues it; an unknown one in the address (later year, typo) is dropped
    watch(locations, (list) => {
      if (!list) return;
      residence.settle();
      const pinned = pinnedIn(list, compare.value, home.value);
      if (pinned !== compare.value) compare.value = [...pinned];
    });

    return () => {
      stopPage();
      stopScreen();
      clearTimeout(debounceTimer);
      request.dispose();
    };
  };

  /** "Nochmals versuchen": what is missing is loaded again, then the page calculates */
  const retry = async () => {
    core.retryStatic();
    // a list that could not say what the residence is: asked again first, so the server is not
    // asked for a number it rejects
    // (a residence that changed starts the calculation itself)
    if (!(await residence.retry())) calculate();
  };

  /** The detailed calculator with the same year, municipality and civil status */
  const calculatorLink = computed(() => {
    const query: Record<string, string> = {};
    if (core.year.value !== undefined) query.year = String(core.year.value);
    if (home.value !== null) query.bfs = String(home.value);
    query.status = relationship.value;
    return { path: '/rechner', query };
  });

  /** The map pages (the tabs of the masthead), see useTaxMap */
  const pageLinks = computed((): PageLinks => {
    const query: Record<string, string> = {};
    if (!canStore.value) {
      if (home.value !== null) query.bfs = String(home.value);
      if (relationship.value === 'm') query.status = 'm';
      if (children.value) query.kids = String(children.value);
    }
    const { status: _status, ...couple } = query;
    return {
      income: { path: '/', query },
      capital: { path: '/kapitalbezug', query: {} },
      marriage: { path: '/heirat', query: couple },
      years: { path: '/jahresvergleich', query },
      reform: { path: '/eigenmietwert', query }
    };
  });

  return {
    ...core,
    kind: 'capital' as MapKind,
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
    clearAll: page.clearAll,
    // data
    calculatorLink,
    capital,
    result,
    resultCurrent: request.resultCurrent,
    // comparison and staggering
    compare,
    compareDetails,
    isCompared,
    toggleCompare,
    totalsOf,
    yearlyOf,
    medianHome,
    // actions
    init,
    retry,
    setHome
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
