import type { Ref } from 'vue';

/** The list of municipalities a result needs could not be loaded, or is of another version */
export class LocationListUnavailable extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LocationListUnavailable';
  }
}

interface Versioned {
  version: string;
}

export interface LocationListOptions<List extends Versioned> {
  /** The list of municipalities on screen */
  list: Ref<List | undefined>;
  /** Fetches a list: the one of a tax year (the latest without), `reload` past the HTTP cache */
  fetch: (year?: number, reload?: boolean) => Promise<List>;
  /** The alert of the page about the list (lib/steuerkarte/alert.ts) */
  missing: (missing: boolean) => void;
}

/**
 * The list of municipalities of a map page, and when the page says that it could not be loaded.
 *
 * Two loads bring a list. The first one runs in parallel with the first calculation, for
 * whatever the latest list is. The other one belongs to a result: a result is shown with the
 * list of its data version, which is fetched again if the list on screen is another one.
 *
 * The alert is about a list that is needed and not there:
 * - The first load failed and no list is on screen. Once a list was shown with a result, a
 *   late failure of the first load is about nothing.
 * - The list of a result could not be loaded or is of another version. That is not a failure of
 *   the calculation: it is reported here (`failed`), for the request of the inputs on screen
 *   only, and stays when the inputs change. It goes when a result is shown with its list.
 */
export const createLocationList = <List extends Versioned>(options: LocationListOptions<List>) => {
  /** The list of a result could not be loaded (until a result is shown with its list) */
  let neededFailed = false;

  /** The first list. It never replaces a list that is already there (shown with a result) */
  const loadFirst = async () => {
    try {
      const list = await options.fetch();
      if (!options.list.value) options.list.value = list;
      // the list a result needs is still missing: only a result shown with it ends that
      if (!neededFailed) options.missing(false);
    } catch (error) {
      // a list is on screen meanwhile: nothing is missing
      if (options.list.value) return;
      options.missing(true);
      console.error(error);
    }
  };

  /**
   * The list a result is shown with: the one on screen if it is of the version of the result,
   * else fetched. Throws LocationListUnavailable.
   */
  const forResult = async (result: { year: number; version: string }) => {
    const shown = options.list.value;
    if (shown && shown.version === result.version) return shown;
    let list: List;
    try {
      list = await options.fetch(result.year, true);
    } catch (cause) {
      throw new LocationListUnavailable('Gemeindeliste nicht geladen', { cause });
    }
    if (list.version !== result.version)
      throw new LocationListUnavailable('Gemeindeliste veraltet');
    return list;
  };

  /**
   * The request of the inputs on screen failed (never called for a request that is superseded).
   * true: because of the list of its result, which the alert now names.
   */
  const failed = (error: unknown) => {
    if (!(error instanceof LocationListUnavailable)) return false;
    neededFailed = true;
    options.missing(true);
    return true;
  };

  /** A result is shown, with its list (from forResult): list and result change together */
  const show = (list: List) => {
    if (list !== options.list.value) options.list.value = list;
    neededFailed = false;
    options.missing(false);
  };

  /** "Nochmals versuchen": loads the first list if none is there (the page calculates again) */
  const retry = () => {
    neededFailed = false;
    options.missing(false);
    if (!options.list.value) loadFirst();
  };

  return { loadFirst, forResult, failed, show, retry };
};
