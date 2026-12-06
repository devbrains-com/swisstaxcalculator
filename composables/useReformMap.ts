import type { InjectionKey } from 'vue';
import { homeReformYear } from '~/lib/taxes/homeReform';
import type { ReformMapDetailResult, ReformMapResult } from '~/lib/taxes/reformMap';
import type { TaxMapHomeInput } from '~/lib/taxes/taxMapInput';
import { compareAsTaxMapResult, compareCounts, compareParts } from '~/lib/steuerkarte/compare';
import type { CompareOrder } from '~/lib/steuerkarte/compare';
import {
  readFirstBuyer,
  readReformOrder,
  REFORM_PARAMS,
  reformQuery,
  reformVersus,
  withExampleHome
} from '~/lib/steuerkarte/reform';
import { createResponseCache } from '~/lib/steuerkarte/request';
import type { MapVersusState } from './useMapStore';

/**
 * State of the map of the imputed rental value (/eigenmietwert): what the household of the income
 * map pays with its own home under the rules of 2029 and under today's rules, in every
 * municipality. A page of the compare mode (a = after the reform, b = today) on the store of the
 * income map (TaxMapVariant), like the year comparison: the same inputs, "Mehr Angaben" with the
 * own home, stored state and address, so the household is the same on these pages.
 *
 * The page adds the year the first home could be lived in (`erst` in the address, the name of
 * the first version: the first-time buyer deduction), the order of the ranking, an example home while none is entered and, per
 * municipality, the rows that change (POST /api/reform-map/detail).
 */

/** The details kept (one municipality and household each, a few hundred bytes) */
const DETAIL_CACHE_SIZE = 60;

const createReformMap = () => {
  /* ───── input ───── */
  /** Year the first home could first be lived in (null: no first-time buyer) */
  const firstBuyer = ref<number | null>(null);
  /** The ranking starts with the largest increase ('desc') or with the largest decrease */
  const order = ref<CompareOrder>('desc');

  /* ───── data ───── */
  /** The response as it came: the taxes after the reform (a) and today (b) */
  const compared = shallowRef<ReformMapResult>();
  const words = reactive(reformVersus());

  const store = provideTaxMapVariant({
    kind: 'reform',
    url: '/api/reform-map',
    key: () => String(firstBuyer.value ?? ''),
    body: () => (firstBuyer.value === null ? {} : { firstBuyer: firstBuyer.value }),
    // the map compares an own home: an example while none is entered
    more: (more) => withExampleHome(more).more,
    commit: (data) => {
      const response = data as ReformMapResult;
      compared.value = response;
      return {
        ...compareAsTaxMapResult(response, {
          income: response.income,
          relationship: response.relationship,
          children: response.children,
          adjusted: response.adjusted
        }),
        persons: response.persons
      };
    },
    model: () => ({ centre: 'zero', descending: order.value === 'desc' }),
    cache: 24,
    params: REFORM_PARAMS,
    readQuery: (query) => {
      firstBuyer.value = readFirstBuyer(query.get('erst'));
      order.value = readReformOrder(query.get('sort'));
    },
    query: () => reformQuery(firstBuyer.value, order.value),
    previous: () => {
      const shown = compared.value;
      if (!shown || shown.firstBuyer === firstBuyer.value) return undefined;
      return shown.firstBuyer === null ? 'ohne Ersterwerb' : `Ersterwerb ${shown.firstBuyer}`;
    },
    reset: () => {
      firstBuyer.value = null;
      order.value = 'desc';
    }
  });
  const { locations, view, selected, home } = store;

  /* ───── the home ───── */
  /** The home that is calculated: the entered one, else the example */
  const homeSent = computed(() => withExampleHome(store.moreFitted.value));
  /** No home is entered: the map shows the example home */
  const example = computed(() => homeSent.value.example);
  const homeInput = computed(() => homeSent.value.more.home as TaxMapHomeInput);
  /** An amount of the home from the page: the group «Wohneigentum» of "Mehr Angaben" is there */
  const patchHome = (patch: Partial<TaxMapHomeInput>) => {
    if (!store.extraFields.value.includes('eigentum')) {
      store.extraFields.value = [...store.extraFields.value, 'eigentum'];
    }
    store.patchHome(patch);
  };
  const setFirstBuyer = (year: number | null) => {
    firstBuyer.value = year;
  };
  /** The first tax year of the new rules (the result names it) */
  const reformYear = computed(() => compared.value?.reformYear ?? homeReformYear);

  const versus: MapVersusState = {
    words,
    order,
    toggleOrder: () => {
      order.value = order.value === 'desc' ? 'asc' : 'desc';
    }
  };

  /* ───── one municipality ───── */
  /** The column of a municipality in the result on screen (undefined: unknown, or no result) */
  const columnOf = (bfs: number | null) => {
    const data = compared.value;
    const list = locations.value;
    if (bfs === null || !data || !list || data.version !== list.version) return undefined;
    return list.indexByBfs.get(bfs);
  };
  /** The taxes of a municipality by recipient (a: after the reform, b: today) */
  const partsOf = (bfs: number | null) => {
    const index = columnOf(bfs);
    return index === undefined || !compared.value || !locations.value
      ? undefined
      : compareParts(compared.value, locations.value, index);
  };
  /** The change of the federal tax: the same in every municipality */
  const bundDiff = computed(() =>
    compared.value ? compared.value.a.bund - compared.value.b.bund : 0
  );
  /** Municipalities (or cantons) of the view with higher, about the same and lower taxes */
  const counts = computed(() => compareCounts(store.viewModel.value));
  /** The same for the municipalities, whatever the view */
  const municipalityCounts = computed(() => compareCounts(store.model.value?.g));

  /** The selected municipality, if it is another one than the residence */
  const selectedPlace = computed(() => {
    const detail = store.selectedDetail.value;
    return view.value === 'g' && detail?.kind === 'g' && selected.value !== home.value
      ? detail
      : undefined;
  });
  /** Shows a municipality on the map and in the list (from a card of the page) */
  const showPlace = async (bfs: number) => {
    if (view.value !== 'g') {
      store.setView('g');
      await nextTick();
    }
    store.select(bfs, 'search');
  };

  /* ───── the rows that change: the detail of a municipality ───── */
  const details = createResponseCache<ReformMapDetailResult>(DETAIL_CACHE_SIZE);
  /** Counts the details that arrived or failed: what reads the cache follows it */
  const detailTick = ref(0);
  const detailPending = new Map<string, Promise<void>>();
  const detailFailed = new Set<string>();
  /** The request of the detail of a municipality for the inputs on screen (its cache key) */
  const detailKey = (bfs: number) => {
    const body = store.mapBody();
    return body ? JSON.stringify({ ...body, bfs }) : undefined;
  };
  const loadDetail = (key: string) => {
    if (details.get(key) || detailPending.has(key)) return;
    detailFailed.delete(key);
    const pending = fetch('/api/reform-map/detail', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: key
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        details.set(key, (await response.json()) as ReformMapDetailResult);
      })
      .catch((err) => {
        detailFailed.add(key);
        console.error(err);
      })
      .finally(() => {
        detailPending.delete(key);
        detailTick.value++;
      });
    detailPending.set(key, pending);
    detailTick.value++;
  };
  const detailState = (key: string | undefined) => {
    // read: follows what arrives
    void detailTick.value;
    if (!key) return { detail: undefined, failed: false };
    return { detail: details.get(key), failed: detailFailed.has(key) };
  };

  return {
    ...store,
    // the page's own: the home goes through the page (it adds the group to "Mehr Angaben")
    patchHome,
    versus,
    // input
    firstBuyer,
    setFirstBuyer,
    order,
    example,
    homeInput,
    reformYear,
    // data
    compared,
    partsOf,
    bundDiff,
    counts,
    municipalityCounts,
    selectedPlace,
    showPlace,
    // the rows that change
    detailKey,
    loadDetail,
    detailState
  };
};

export type ReformMapStore = ReturnType<typeof createReformMap>;

const storeKey: InjectionKey<ReformMapStore> = Symbol('reformMap');

/** Creates the state of the page and provides it to the components */
export const provideReformMap = () => {
  const store = createReformMap();
  provide(storeKey, store);
  // the part of it the shared map components use
  provideMapStore(store);
  return store;
};

export const useReformMapStore = () => {
  const store = inject(storeKey);
  if (!store) throw new Error('useReformMapStore() needs provideReformMap() in a parent');
  return store;
};

/**
 * The rows that change in a municipality: its detail for the inputs on screen, fetched once the
 * result of the map is the one of the inputs (the numbers of the card and of the rows then belong
 * together). While another one loads, the last detail of the same municipality stays (dimmed with
 * the card), so nothing collapses and opens again.
 */
export const useReformDetail = (bfs: () => number | null) => {
  const store = useReformMapStore();
  const key = computed(() => {
    const id = bfs();
    return id === null || !store.resultCurrent.value ? undefined : store.detailKey(id);
  });
  const state = computed(() => store.detailState(key.value));
  const last = shallowRef<ReformMapDetailResult>();
  watch(
    key,
    (value) => {
      if (value) store.loadDetail(value);
    },
    { immediate: true }
  );
  watch(
    [() => state.value.detail, bfs],
    ([detail, id]) => {
      if (detail) last.value = detail;
      else if (last.value && last.value.bfs !== id) last.value = undefined;
    },
    { immediate: true }
  );
  /** The detail to show: the one of the inputs, else the last one of this municipality */
  const detail = computed(() => state.value.detail ?? last.value);
  /** The detail on screen is not the one of the inputs (it is on its way, or failed) */
  const old = computed(() => detail.value !== undefined && state.value.detail === undefined);
  const failed = computed(() => state.value.failed);
  const retry = () => {
    if (key.value) store.loadDetail(key.value);
  };
  return { detail, old, failed, retry };
};
