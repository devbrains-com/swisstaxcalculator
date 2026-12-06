import type { InjectionKey } from 'vue';
import type { YearMapDetailResult, YearMapResult } from '~/lib/taxes/yearMap';
import { compareAsTaxMapResult, compareCounts, compareParts } from '~/lib/steuerkarte/compare';
import type { CompareOrder } from '~/lib/steuerkarte/compare';
import { createResponseCache } from '~/lib/steuerkarte/request';
import {
  expectedYears,
  readYearFrom,
  readYearOrder,
  YEAR_PARAMS,
  yearChoices,
  yearQuery,
  yearVersus
} from '~/lib/steuerkarte/years';
import type { MapVersusState } from './useMapStore';

/**
 * State of the year comparison (/jahresvergleich): what the household of the income map pays in
 * the tax year B and paid in the tax year A, in every municipality. A page of the compare mode
 * like the marriage map (a = year B, b = year A: the map shows what changed), on the store of the
 * income map (TaxMapVariant): the same inputs, "Mehr Angaben", stored state and address, so the
 * household is the same on both pages.
 *
 * The page adds year A (`von` in the address; none: the year before B), the order of the ranking
 * and, per municipality, why its taxes changed (POST /api/year-map/detail).
 */

/** The details kept (one municipality and household each, a few hundred bytes) */
const DETAIL_CACHE_SIZE = 60;

const createYearMap = () => {
  /** The years until the first response names them */
  const expected = expectedYears();

  /* ───── input ───── */
  /** Year A as chosen; null: the default, the year before B (also once B is a later year) */
  const from = ref<number | null>(null);
  /** The ranking starts with the largest increase ('desc') or with the largest decrease */
  const order = ref<CompareOrder>('desc');

  /* ───── data ───── */
  /** The response as it came: the taxes of year B (a) and of year A (b) */
  const compared = shallowRef<YearMapResult>();
  /** The words of the comparison on screen: they follow the years of the result */
  const words = reactive(
    yearVersus(expected.to, expected.fromYears[expected.fromYears.length - 1])
  );

  const store = provideTaxMapVariant({
    kind: 'years',
    url: '/api/year-map',
    key: () => String(from.value ?? ''),
    body: () => (from.value === null ? {} : { from: from.value }),
    commit: (data) => {
      const response = data as YearMapResult;
      compared.value = response;
      Object.assign(words, yearVersus(response.year, response.from));
      return {
        ...compareAsTaxMapResult(response, {
          income: response.income,
          relationship: response.relationship,
          children: response.children,
          adjusted: response.adjusted
        }),
        // the assumptions "Mehr Angaben" names (pension fund, pillar 3a) are those of year B
        persons: response.persons
      };
    },
    model: () => ({ centre: 'zero', descending: order.value === 'desc' }),
    // every year A of a household is asked for once
    cache: 24,
    params: YEAR_PARAMS,
    readQuery: (query) => {
      const year = readYearFrom(query.get('von'), expected);
      // the year before is the default: it is not a choice to keep
      from.value = year === Math.max(...expected.fromYears) ? null : year;
      order.value = readYearOrder(query.get('sort'));
    },
    query: () => yearQuery(from.value, order.value),
    previous: () => {
      const shown = compared.value;
      return shown && shown.from !== pickedFrom.value ? `gegenüber ${shown.from}` : undefined;
    },
    reset: () => {
      from.value = null;
      order.value = 'desc';
    }
  });
  const { locations, view, selected, home } = store;

  /* ───── the years ───── */
  /** The years A the page offers, ascending */
  const fromYears = computed(() => compared.value?.fromYears ?? expected.fromYears);
  /** Year B: the latest tax year with complete data and a map */
  const toYear = computed(() => compared.value?.year ?? expected.to);
  /** Year A as entered (what the picker marks; the result on screen may still be of another) */
  const pickedFrom = computed(() => from.value ?? Math.max(...fromYears.value));
  /** Year A of the result on screen */
  const shownFrom = computed(() => compared.value?.from ?? pickedFrom.value);
  const choices = computed(() => yearChoices(fromYears.value));
  const setFrom = (year: number) => {
    if (!fromYears.value.includes(year)) return;
    from.value = year === Math.max(...fromYears.value) ? null : year;
  };
  // a year of the address the server does not offer after all: the default
  watch(fromYears, (years) => {
    if (from.value !== null && !years.includes(from.value)) from.value = null;
  });

  const versus: MapVersusState = {
    words,
    order,
    toggleOrder: () => {
      order.value = order.value === 'desc' ? 'asc' : 'desc';
    },
    // a record of the source that is most likely wrong: named where its value stands out
    doubt: (bfs) =>
      flagsOf(bfs)?.suspect && compared.value
        ? `ESTV-Daten ${compared.value.from} vermutlich fehlerhaft`
        : undefined
  };

  /* ───── one municipality ───── */
  /** The column of a municipality in the result on screen (undefined: unknown, or no result) */
  const columnOf = (bfs: number | null) => {
    const data = compared.value;
    const list = locations.value;
    if (bfs === null || !data || !list || data.version !== list.version) return undefined;
    return list.indexByBfs.get(bfs);
  };
  /** The taxes of a municipality in both years by recipient (a: year B, b: year A) */
  const partsOf = (bfs: number | null) => {
    const index = columnOf(bfs);
    return index === undefined || !compared.value || !locations.value
      ? undefined
      : compareParts(compared.value, locations.value, index);
  };
  /** What the map knows about the past of a municipality: merged (how many), territory, records */
  const flagsOf = (bfs: number | null) => {
    const index = columnOf(bfs);
    const data = compared.value;
    if (index === undefined || !data) return undefined;
    return {
      merged: data.merged[index] ?? 0,
      partial: data.partial.includes(index),
      stale: data.stale.includes(index),
      suspect: data.suspect.includes(index)
    };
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

  /* ───── why: the detail of a municipality ───── */
  const details = createResponseCache<YearMapDetailResult>(DETAIL_CACHE_SIZE);
  /** Counts the details that arrived or failed: what reads the cache follows it */
  const detailTick = ref(0);
  const detailPending = new Map<string, Promise<void>>();
  const detailFailed = new Set<string>();
  /**
   * The request of the detail of a municipality for the inputs on screen, as the key it is kept
   * under (undefined: no valid income)
   */
  const detailKey = (bfs: number) => {
    const body = store.mapBody();
    return body ? JSON.stringify({ ...body, bfs }) : undefined;
  };
  const loadDetail = (key: string) => {
    if (details.get(key) || detailPending.has(key)) return;
    detailFailed.delete(key);
    const pending = fetch('/api/year-map/detail', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: key
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        details.set(key, (await response.json()) as YearMapDetailResult);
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
    versus,
    // the years
    from,
    order,
    fromYears,
    toYear,
    pickedFrom,
    shownFrom,
    choices,
    setFrom,
    // data
    compared,
    partsOf,
    flagsOf,
    bundDiff,
    counts,
    municipalityCounts,
    selectedPlace,
    showPlace,
    // why
    detailKey,
    loadDetail,
    detailState
  };
};

export type YearMapStore = ReturnType<typeof createYearMap>;

const storeKey: InjectionKey<YearMapStore> = Symbol('yearMap');

/** Creates the state of the page and provides it to the components */
export const provideYearMap = () => {
  const store = createYearMap();
  provide(storeKey, store);
  // the part of it the shared map components use
  provideMapStore(store);
  return store;
};

export const useYearMapStore = () => {
  const store = inject(storeKey);
  if (!store) throw new Error('useYearMapStore() needs provideYearMap() in a parent');
  return store;
};

/**
 * Why the taxes of a municipality changed: its detail for the inputs and the years on screen,
 * fetched once the result of the map is the one of the inputs (the numbers of the card and of the
 * reasons then belong together). While another one loads, the last detail of the same
 * municipality stays (dimmed with the card), so nothing collapses and opens again.
 */
export const useYearDetail = (bfs: () => number | null) => {
  const store = useYearMapStore();
  const key = computed(() => {
    const id = bfs();
    return id === null || !store.resultCurrent.value ? undefined : store.detailKey(id);
  });
  const state = computed(() => store.detailState(key.value));
  const last = shallowRef<YearMapDetailResult>();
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
