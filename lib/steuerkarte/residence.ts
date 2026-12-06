import type { Ref } from 'vue';
import { PreparedLocations, residenceIn } from './model';

export interface ResidenceOptions {
  /** The list of municipalities on screen */
  list: Ref<Pick<PreparedLocations, 'indexByBfs' | 'continuedBy'> | undefined>;
  /** The residence of the page */
  home: Ref<number | null>;
  setHome: (bfs: number | null) => void;
  /**
   * The list cannot judge a number: a current one is fetched (locationList.refresh). `again`:
   * also if that was tried before ("Nochmals versuchen")
   */
  refresh: (again?: boolean) => Promise<void> | void;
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
 *
 * Replacing a number is not an edit of the user. Until it is stored the page counts as holding
 * the number it replaced (`shared`): what another tab stores meanwhile is the newer choice and is
 * taken over, and the replacement is only written over the very number it replaces (`migrated`).
 */
export const createResidence = (options: ResidenceOptions) => {
  /** The number the page replaced and what it became, until that is stored */
  let migration: { from: number; to: number | null } | undefined;
  /** The replacement on screen that is not stored yet (the user has not chosen anything else) */
  const pending = () => (migration && options.home.value === migration.to ? migration : undefined);

  const resolve = (bfs: number | null) => {
    const list = options.list.value;
    // no list yet: settled when it arrives
    if (!list || bfs === null) return bfs;
    const residence = residenceIn(list, bfs);
    if (residence === undefined) {
      options.refresh();
      return bfs;
    }
    if (residence !== bfs) {
      migration = { from: bfs, to: residence };
      options.replaced();
    }
    return residence;
  };
  /**
   * A residence from outside, before the page takes it (another tab stored it, the storage was
   * read again): what the page shows and asks its server for. It is the newer choice: a
   * replacement that was still to be stored is dropped.
   */
  const incoming = (bfs: number | null) => {
    migration = undefined;
    return resolve(bfs);
  };
  /** The residence of the page against its list: when a list arrives or is replaced */
  const settle = () => {
    const residence = resolve(options.home.value);
    if (residence !== options.home.value) options.setHome(residence);
  };
  /**
   * The residence as the input this tab shares with the others, for comparing with the storage
   * (`synced`: the residence the storage held when this tab last looked). While the storage
   * holds the number the page replaced, the page has not edited it.
   */
  const shared = (synced: number | null) => {
    const replaced = pending();
    return replaced && synced === replaced.from ? replaced.from : options.home.value;
  };
  /**
   * The replacement to store, once the tab has looked at the storage again (`synced`): only if
   * the storage still holds the number it replaces. Undefined: nothing of the kind to store.
   */
  const migrated = (synced: number | null) => {
    const replaced = pending();
    return replaced && synced === replaced.from ? { home: replaced.to } : undefined;
  };
  /** The residence of the page is stored: nothing is pending any more */
  const stored = () => {
    migration = undefined;
  };
  /**
   * "Nochmals versuchen": a list that could not say what the residence is, is fetched again
   * (also after a failed attempt) and the residence is settled, before the page calculates.
   * True: the residence changed, which starts the calculation of the page by itself.
   */
  const retry = async () => {
    const before = options.home.value;
    const list = options.list.value;
    if (list && residenceIn(list, before) === undefined) await options.refresh(true);
    settle();
    return options.home.value !== before;
  };
  return { incoming, settle, shared, migrated, stored, retry };
};
