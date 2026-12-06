import type { InjectionKey } from 'vue';
import type { MarriageMapResult } from '~/lib/taxes/marriageMap';
import { countMarriageAdjusted } from '~/lib/taxes/marriageMapInput';
import type { TaxMapResult } from '~/lib/taxes/taxMap';
import {
  buildCompareModel,
  compareAsTaxMapResult,
  compareCounts,
  compareParts,
  compareShares,
  federalExceptions,
  inCantonsText
} from '~/lib/steuerkarte/compare';
import type { CompareOrder } from '~/lib/steuerkarte/compare';
import { cantonName } from '~/lib/steuerkarte/cantons';
import { chf } from '~/lib/steuerkarte/format';
import { createResidence } from '~/lib/steuerkarte/residence';
import {
  defaultMarriageInputs,
  MARRIAGE_HISTORY_TAG,
  MARRIAGE_STATE_PARAMS,
  MARRIAGE_VERSUS,
  marriageFields,
  marriageQuery,
  marriageRequest,
  MAX_COUPLE_CHILDREN,
  MAX_SPLIT,
  partnerIncomes,
  previousHouseholdText,
  readMarriageQuery,
  readStoredMarriage,
  SPLIT_STEP,
  writeStoredMarriage
} from '~/lib/steuerkarte/marriage';
import type { MarriageFields, MarriageInputs } from '~/lib/steuerkarte/marriage';
import {
  MARRIAGE_STORAGE_KEY,
  readShared,
  storageAvailable,
  SUMMARY_ATTR,
  summaryTokens
} from '~/lib/steuerkarte/storage';
import type { SharedInputs } from '~/lib/steuerkarte/storage';
import { createMapCore } from './useMapCore';
import type { MapVersusState } from './useMapStore';
import { createPageState } from './usePageState';
import type { MapKind, PageLinks } from './useTaxMap';

/**
 * State of the marriage map (/heirat): what a couple pays married and unmarried in every
 * municipality. The first page of the compare mode: the server returns both scenarios
 * (CompareMapResult), the shared map model gets their difference (compareAsTaxMapResult,
 * buildCompareModel) and the map, the legend and the ranking word themselves from `versus`.
 * A further comparison (two tax years, with and without the imputed rental value) is a store like
 * this one with its own inputs, endpoint and words.
 *
 * Residence and children are shared with the other maps (the stored inputs of the income map),
 * the civil status is what this page compares: it is carried along untouched.
 */

/** Typing an amount waits a moment; the slider of the split follows the hand */
const AMOUNT_DEBOUNCE_MS = 250;
const SPLIT_DEBOUNCE_MS = 70;

const createMarriageMap = () => {
  const router = useRouter();

  /* ───── input ───── */
  const home = ref<number | null>(null);
  const children = ref(0);
  /** The civil status of the other maps: not an input here, kept as the storage holds it */
  const relationship = ref<'s' | 'm'>('s');
  const inputs = ref<MarriageInputs>(defaultMarriageInputs());
  /** The ranking starts with the largest penalty ('desc') or with the largest bonus */
  const order = ref<CompareOrder>('desc');

  const shared = computed<SharedInputs>(() => ({
    home: home.value,
    relationship: relationship.value,
    children: children.value
  }));
  const setChildren = (count: number) => {
    children.value = Math.max(0, Math.min(MAX_COUPLE_CHILDREN, Math.round(count)));
  };
  /** The field of the income holds no valid amount: there is nothing to calculate */
  const amountMissing = computed(() => inputs.value.income === null);
  const patch = (change: Partial<MarriageInputs>) => {
    inputs.value = { ...inputs.value, ...change };
  };
  const setSplit = (split: number) =>
    patch({
      split: Math.max(0, Math.min(MAX_SPLIT, Math.round(split / SPLIT_STEP) * SPLIT_STEP))
    });
  /** Salaries of the two partners (the first one earns more or the same) */
  const incomes = computed(() => partnerIncomes(inputs.value));
  /** Number of inputs behind "Mehr Angaben" that differ from the simple case */
  const adjusted = computed(() => countMarriageAdjusted(inputs.value));
  const resetMore = () => {
    const { wealth, confession } = defaultMarriageInputs();
    patch({ wealth, confession });
  };
  /** What the taxes depend on (not the residence: it does not change them) */
  const taxKey = computed(() => {
    const request = marriageRequest({ home: null, children: children.value }, inputs.value);
    return request ? JSON.stringify(request) : '';
  });

  /* ───── data ───── */
  /** The response as it came: the taxes of the married couple (a) and of the unmarried one (b) */
  const compared = shallowRef<MarriageMapResult>();
  /** Their difference a − b as the shared map model reads it */
  const result = shallowRef<TaxMapResult>();
  const core = createMapCore({
    home,
    result,
    model: () => ({ centre: 'zero', descending: order.value === 'desc' })
  });
  const { view, locations, selected, hovered, setView } = core;

  const versus: MapVersusState = {
    words: MARRIAGE_VERSUS,
    order,
    federalExcept: computed(() => federalExcept.value),
    toggleOrder: () => {
      order.value = order.value === 'desc' ? 'asc' : 'desc';
    }
  };

  /** The column of a municipality in the result on screen (undefined: unknown, or no result) */
  const columnOf = (bfs: number | null) => {
    const data = compared.value;
    const list = locations.value;
    if (bfs === null || !data || !list || data.version !== list.version) return undefined;
    return list.indexByBfs.get(bfs);
  };
  /** The taxes of a municipality married and unmarried, by recipient */
  const partsOf = (bfs: number | null) => {
    const index = columnOf(bfs);
    return index === undefined || !compared.value || !locations.value
      ? undefined
      : compareParts(compared.value, locations.value, index);
  };
  /** How much of the difference in a municipality is federal tax (the same everywhere) */
  const sharesOf = (bfs: number | null) => {
    const index = columnOf(bfs);
    return index === undefined || !compared.value
      ? undefined
      : compareShares(compared.value, index);
  };
  /** The difference of the federal tax: the same in every municipality but those of federalExcept */
  const bundDiff = computed(() =>
    compared.value ? compared.value.a.bund - compared.value.b.bund : 0
  );
  /**
   * Where the federal tax is not the one of the other municipalities, in words ("im Kanton
   * Tessin": the canton gives the child deductions of the federal tax to one parent where the
   * other has hardly an income); undefined: the same everywhere
   */
  const federalCantons = computed(() => {
    const data = compared.value;
    const list = locations.value;
    return !data || !list || data.version !== list.version ? [] : federalExceptions(data, list);
  });
  const federalExcept = computed(() =>
    federalCantons.value.length ? inCantonsText(federalCantons.value.map(cantonName)) : undefined
  );
  /** The household of the result on screen where it is not the one entered ("60/40") */
  const previousText = computed(() =>
    compared.value ? previousHouseholdText(compared.value, inputs.value, children.value, chf) : ''
  );
  /** Municipalities (or cantons) with a penalty, about no difference and a bonus */
  const counts = computed(() => compareCounts(core.viewModel.value));
  /** The same for the municipalities, whatever the view */
  const municipalityCounts = computed(() => compareCounts(core.model.value?.g));

  const setHome = (bfs: number | null) => {
    home.value = bfs;
    if (selected.value === bfs && view.value === 'g') selected.value = null;
    hovered.value = null;
  };

  /* ───── requests ───── */
  const request = core.createRequest({
    url: '/api/marriage-map',
    body: () => marriageRequest(shared.value, inputs.value),
    key: () => taxKey.value,
    has: () => compared.value !== undefined,
    // the slider of the split has eleven positions: each is calculated once
    cache: 24,
    commit: (data: MarriageMapResult) => {
      compared.value = data;
      result.value = compareAsTaxMapResult(data, {
        income: data.incomes[0] + data.incomes[1],
        relationship: 'm',
        children: data.children,
        adjusted: data.adjusted
      });
    }
  });
  const { calculate } = request;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;

  /* ───── the address and the storage of the browser ───── */
  const fieldsNow = (): MarriageFields =>
    marriageFields({ ...inputs.value, view: core.pinnedView(), order: order.value });
  const setFields = ({ view: chosen, order: stored, ...entered }: MarriageFields) => {
    inputs.value = entered;
    order.value = stored;
    if (chosen) {
      view.value = chosen;
      core.pinView(true);
    }
  };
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
  const page = createPageState<MarriageFields>({
    router,
    storageKey: MARRIAGE_STORAGE_KEY,
    stateParams: MARRIAGE_STATE_PARAMS,
    historyTag: MARRIAGE_HISTORY_TAG,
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
    defaultFields: () => marriageFields(),
    setFields,
    applyFields: (change) => {
      const { view: chosen, order: stored, ...entered } = change;
      if (Object.keys(entered).length) inputs.value = { ...inputs.value, ...entered };
      if (stored) order.value = stored;
      if ('view' in change) {
        if (chosen && chosen !== view.value) setView(chosen, 'init');
        core.pinView(!!chosen);
      }
    },
    query: () => {
      const query = marriageQuery(shared.value, inputs.value);
      const pinned = core.pinnedView();
      if (pinned) query.view = pinned;
      if (order.value === 'asc') query.sort = 'bonus';
      return query;
    },
    readQuery: (query) => {
      const read = readMarriageQuery(query);
      home.value = read.home;
      children.value = read.children;
      // a link of this page says nothing about the civil status: the stored one stays
      relationship.value = readShared()?.relationship ?? 's';
      inputs.value = read.inputs;
      order.value = query.get('sort') === 'bonus' ? 'asc' : 'desc';
      const urlView = query.get('view');
      if (urlView === 'g' || urlView === 'k') {
        view.value = urlView;
        core.pinView(true);
      }
    },
    readStored: () => {
      const stored = readStoredMarriage();
      return stored && { id: stored.id, fields: stored.fields, search: stored.search };
    },
    writeStored: (state) => writeStoredMarriage(state && { v: 1, ...state }),
    reset: () => {
      home.value = null;
      relationship.value = 's';
      children.value = 0;
      inputs.value = defaultMarriageInputs();
      order.value = 'desc';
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

    // typing an amount waits a moment, the slider a little, everything else recalculates
    let last = inputs.value;
    watch([taxKey, home], () => {
      clearTimeout(debounceTimer);
      const now = inputs.value;
      const typed = now.income !== last.income || now.wealth !== last.wealth;
      const dragged = now.split !== last.split;
      last = now;
      if (typed) debounceTimer = setTimeout(calculate, AMOUNT_DEBOUNCE_MS);
      else if (dragged) debounceTimer = setTimeout(calculate, SPLIT_DEBOUNCE_MS);
      else calculate();
    });
    watch([home, children, inputs, view, order], page.writeUrl);
    watch([home, children, inputs, view, order], page.schedulePersist);
    // a state that came with a link is kept too
    page.schedulePersist();
    // a residence of an earlier year goes on as the municipality that continues it; an unknown
    // one in the address (later year, typo) is not a residence
    watch(locations, (list) => {
      if (list) residence.settle();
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

  /** The detailed calculator with the same year and municipality, as a married couple */
  const calculatorLink = computed(() => {
    const query: Record<string, string> = {};
    if (core.year.value !== undefined) query.year = String(core.year.value);
    if (home.value !== null) query.bfs = String(home.value);
    query.status = 'm';
    return { path: '/rechner', query };
  });

  /** The map pages (the tabs of the masthead), see useTaxMap */
  const pageLinks = computed((): PageLinks => {
    const query: Record<string, string> = {};
    if (!canStore.value) {
      if (home.value !== null) query.bfs = String(home.value);
      if (children.value) query.kids = String(children.value);
    }
    return {
      income: { path: '/', query },
      capital: { path: '/kapitalbezug', query },
      marriage: { path: '/heirat', query: {} },
      years: { path: '/jahresvergleich', query },
      reform: { path: '/eigenmietwert', query }
    };
  });

  /* this page has no compared municipalities: the shared map components find none */
  const compare = ref<number[]>([]);
  const isCompared = (_bfs: number) => false;
  const toggleCompare = (_bfs: number) => undefined;

  return {
    ...core,
    kind: 'marriage' as MapKind,
    versus,
    pageLinks,
    // input
    home,
    children,
    setChildren,
    inputs,
    incomes,
    amountMissing,
    patch,
    setSplit,
    adjusted,
    resetMore,
    clearAll: page.clearAll,
    // data
    calculatorLink,
    compared,
    result,
    resultCurrent: request.resultCurrent,
    previousText,
    partsOf,
    sharesOf,
    bundDiff,
    federalCantons,
    federalExcept,
    counts,
    municipalityCounts,
    // comparison of municipalities (none here)
    compare,
    isCompared,
    toggleCompare,
    // actions
    init,
    retry,
    setHome
  };
};

export type MarriageMapStore = ReturnType<typeof createMarriageMap>;

const storeKey: InjectionKey<MarriageMapStore> = Symbol('marriageMap');

/** Creates the state of the page and provides it to the components */
export const provideMarriageMap = () => {
  const store = createMarriageMap();
  provide(storeKey, store);
  // the part of it the shared map components use
  provideMapStore(store);
  return store;
};

export const useMarriageMapStore = () => {
  const store = inject(storeKey);
  if (!store) throw new Error('useMarriageMapStore() needs provideMarriageMap() in a parent');
  return store;
};
