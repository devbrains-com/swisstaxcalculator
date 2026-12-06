import type { Ref } from 'vue';
import { PreparedLocations, residenceIn } from './model';

export interface ResidenceOptions {
  /** The list of municipalities on screen */
  list: Ref<Pick<PreparedLocations, 'indexByBfs' | 'continuedBy'> | undefined>;
  /** The residence of the page */
  home: Ref<number | null>;
  setHome: (bfs: number | null) => void;
  /** The list cannot judge a number: a current one is fetched (locationList.refresh) */
  refresh: () => void;
  /**
   * The page replaced a residence itself (by the municipality that continues it, or by none):
   * that is stored, also when the residence was just taken over from another tab
   */
  replaced: () => void;
}

/**
 * The residence of a map whose server rejects a number that is no municipality of its year (the
 * income, capital and marriage maps; the year comparison leaves it to the answer of its server,
 * lib/steuerkarte/years.ts). A residence reaches the page from the storage, the address or
 * another tab (the year comparison keeps the stored number of an earlier year). Against the list
 * on screen it is
 * - itself: a municipality of the list,
 * - the municipality that continues a number of an earlier year,
 * - none: a number the list does not know, if the list names the earlier numbers,
 * - left as it is while the list cannot say (no list yet, or a list of an earlier build without
 *   the earlier numbers: a current one is fetched). A residence is never dropped, and nothing is
 *   stored in its place, on the word of such a list.
 */
export const createResidence = (options: ResidenceOptions) => {
  /**
   * A residence from outside, before the page takes it (another tab stored it): what the page
   * shows and asks its server for
   */
  const incoming = (bfs: number | null) => {
    const list = options.list.value;
    // no list yet: settled when it arrives
    if (!list) return bfs;
    const residence = residenceIn(list, bfs);
    if (residence === undefined) {
      options.refresh();
      return bfs;
    }
    if (residence !== bfs) options.replaced();
    return residence;
  };
  /** The residence of the page against its list: when a list arrives or is replaced */
  const settle = () => {
    const residence = incoming(options.home.value);
    if (residence !== options.home.value) options.setHome(residence);
  };
  return { incoming, settle };
};
