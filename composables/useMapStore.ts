import type { InjectionKey, Ref } from 'vue';
import type { CompareOrder, MapVersus } from '~/lib/steuerkarte/compare';
import type { TaxMapStore } from './useTaxMap';

/**
 * What the components of a map page share: the map, the legend, the ranking, the search of the
 * residence, the masthead and the footer. Every map page provides it: the income map with its
 * whole store (useTaxMap), the capital map and the marriage map with their own (useCapitalMap,
 * useMarriageMap). A component that uses
 * this store works on both pages; what only one page has (the calculation, "Mehr Angaben", the
 * staggering) stays in the store of that page.
 */
type SharedKey =
  | 'kind'
  | 'pageLinks'
  // input
  | 'home'
  | 'view'
  // data
  | 'year'
  | 'calculatorLink'
  | 'locations'
  | 'result'
  | 'topology'
  | 'plz'
  | 'model'
  | 'viewModel'
  | 'ready'
  | 'mounted'
  | 'error'
  | 'isMobile'
  | 'reducedMotion'
  | 'homeName'
  | 'homeCanton'
  // selection
  | 'selected'
  | 'selectedFrom'
  | 'hovered'
  | 'selectedDetail'
  | 'hoveredDetail'
  | 'flyRequest'
  | 'revealRequest'
  | 'cantonFilter'
  | 'highlightClass'
  | 'focusSearchRequest'
  | 'drawer'
  | 'focusCard'
  | 'resetMapRequest'
  | 'municipalityAt'
  // comparison
  | 'compare'
  | 'isCompared'
  | 'toggleCompare'
  // actions
  | 'select'
  | 'setView'
  | 'setHome'
  | 'onUserZoom'
  | 'showMunicipalitiesOf'
  | 'focusCanton'
  | 'closeDetail'
  | 'loadPlz'
  | 'noteRecolored'
  | 'openInputs';

export type MapStore = Pick<TaxMapStore, SharedKey> & {
  /**
   * Compare mode (lib/steuerkarte/compare.ts): the map shows the difference of two scenarios
   * (a − b) on a scale centred on 0 instead of taxes against the residence. The page names the
   * scenarios; map, legend and ranking word themselves from it.
   */
  versus?: MapVersusState;
};

/** The compare mode of a page: its words, and the order of the ranking */
export interface MapVersusState {
  words: MapVersus;
  /** The ranking starts with the largest a − b ('desc') or with the smallest */
  order: Ref<CompareOrder>;
  toggleOrder: () => void;
}

const storeKey: InjectionKey<MapStore> = Symbol('mapStore');

export const provideMapStore = (store: MapStore) => provide(storeKey, store);

/** The store of the map page where there is one (masthead and footer are also on the text pages) */
export const useOptionalMapStore = () => inject(storeKey, undefined);

export const useMapStore = () => {
  const store = inject(storeKey);
  if (!store)
    throw new Error('useMapStore() needs a map page (provideTaxMap, provideCapitalMap, …)');
  return store;
};
