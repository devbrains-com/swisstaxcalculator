import type { LocationQueryRaw, Router } from 'vue-router';
import {
  clearAllStored,
  defaultShared,
  editedShared,
  isClearSignal,
  isDeletedOwnAddress,
  mergeFields,
  mergeShared,
  newStorageId,
  readShared,
  readSharedId,
  STORAGE_KEY,
  storageAvailable,
  storageVerdict,
  writeShared
} from '~/lib/steuerkarte/storage';
import type { SharedInputs } from '~/lib/steuerkarte/storage';

/**
 * The inputs of a map page in the address and in the storage of the browser, for the pages that
 * share residence, civil status and children with the income map (its stored inputs) and keep
 * everything else under a key of their own: the capital map and the marriage map.
 *
 * The rules are the ones of the income map (docs/steuerkarte.md): a link wins over the stored
 * inputs, a tab writes only what was edited in it and takes over what another tab changed, inputs
 * deleted elsewhere are not written back, the pristine state is never stored, "Angaben löschen"
 * leaves nothing in the browser.
 */

const STORE_DEBOUNCE_MS = 200;

/** The inputs of a page as they are stored: its fields, an id, and the address they make */
export interface StoredPage<F> {
  /** Names this set of inputs from its first write until it is deleted (storageVerdict) */
  id: string;
  fields: F;
  /** The state as the query of the address: tells whether a link shows this very state */
  search: string;
}

export interface PageStateOptions<F extends object> {
  router: Router;
  /** Key of the inputs of this page in the storage (its storage events are followed) */
  storageKey: string;
  /** Parameters of the address that carry inputs of this page (the shared ones included) */
  stateParams: readonly string[];
  /** Entry of the session history that names the inputs an address was written for */
  historyTag: string;
  /** Residence, civil status and children as they are on the page */
  shared: () => SharedInputs;
  /**
   * The residence rule of the page (lib/steuerkarte/residence.ts). A number of an earlier year
   * that the page replaced by the municipality continuing it is not an edit: until it is stored
   * the page counts as holding the number, so a residence another tab stores meanwhile wins,
   * and the replacement is written only over the number it replaces.
   */
  residence?: {
    shared: (synced: number | null) => number | null;
    migrated: (synced: number | null) => { home: number | null } | undefined;
    stored: () => void;
  };
  /** Sets the shared inputs as a whole (restored from the storage) */
  setShared: (inputs: SharedInputs) => void;
  /** Takes over single shared inputs another tab changed */
  applyShared: (change: Partial<SharedInputs>) => void;
  /** The inputs of this page as they are stored, field by field (comparison and view included) */
  fields: () => F;
  /** The fields of a first visit */
  defaultFields: () => F;
  /** Sets the fields as a whole (restored from the storage) */
  setFields: (fields: F) => void;
  /** Takes over single fields another tab stored (undefined: the field is no longer set) */
  applyFields: (change: Partial<F>) => void;
  /** The state as the query of the address (the parameters of this page, nothing else) */
  query: () => Record<string, string>;
  /** Takes the state of an address: what it does not name is the default */
  readQuery: (query: URLSearchParams) => void;
  readStored: () => StoredPage<F> | undefined;
  /** Writes the state; null removes it. Never throws: false if the storage did not take it */
  writeStored: (state: StoredPage<F> | null) => boolean;
  /** Everything back to the first visit (the storage and the address are not touched) */
  reset: () => void;
}

export const createPageState = <F extends object>(options: PageStateOptions<F>) => {
  const { router } = options;
  const stateSearch = () => new URLSearchParams(options.query()).toString();

  /**
   * Id of the inputs of this page in the storage, and whether the storage holds them under this
   * id (read or written here): only then their absence means "deleted elsewhere".
   */
  let storageId: string | undefined;
  let storageKnown = false;
  const ensureStorageId = () => (storageId ??= newStorageId());
  const historyTag = () =>
    (window.history.state as Record<string, unknown> | null)?.[options.historyTag] as unknown;

  /* ───── the address ───── */
  /**
   * Writes the state into the address of the current history entry and notes there that this
   * page wrote it, and for which inputs: after they are deleted, going back to the entry restores
   * nothing. Through the router (see useTaxMap, writeUrl).
   */
  let urlPending: string | undefined;
  let urlRun = 0;
  /** A navigation to another page is under way: the address of this one is left alone */
  let leaving = false;
  let disposed = false;
  const writeUrl = () => {
    if (disposed || leaving) return;
    const route = router.currentRoute.value;
    const state = options.query();
    // everything that is not part of the state stays (a campaign parameter)
    const query: LocationQueryRaw = {};
    for (const [name, value] of Object.entries(route.query)) {
      if (!options.stateParams.includes(name)) query[name] = value;
    }
    Object.assign(query, state);
    const tag = Object.keys(state).length ? ensureStorageId() : undefined;
    const to = { path: route.path, query, hash: route.hash };
    const target = `${router.resolve(to).fullPath}\n${tag ?? ''}`;
    const noted = historyTag();
    const current = `${route.fullPath}\n${typeof noted === 'string' ? noted : ''}`;
    // already there, or on its way
    if (target === (urlPending ?? current)) return;
    const run = ++urlRun;
    urlPending = target;
    router
      .replace({ ...to, force: true, state: { [options.historyTag]: tag } })
      .catch(() => undefined)
      .finally(() => {
        if (run === urlRun) urlPending = undefined;
      });
  };

  /* ───── browser storage: the inputs survive a reload ───── */
  /** The state of a first visit: it is never stored, "Angaben löschen" leaves nothing behind */
  const pristine = JSON.stringify(options.defaultFields());
  const isPristine = () => {
    const shared = options.shared();
    const first = defaultShared();
    return (
      shared.home === first.home &&
      shared.relationship === first.relationship &&
      shared.children === first.children &&
      JSON.stringify(options.fields()) === pristine
    );
  };
  let persistTimer: ReturnType<typeof setTimeout> | undefined;
  let persistReady = false;
  const resetState = () => {
    options.reset();
    storageId = undefined;
    storageKnown = false;
  };
  /**
   * Residence, civil status and children as the storage held them when this tab last looked. What
   * differs from it was edited here; what the storage holds differently was changed elsewhere.
   */
  let syncedShared = defaultShared();
  /** The id of the stored inputs of the income map they were read from (undefined: none) */
  let sharedId: string | undefined;
  /** The same for the inputs of this page: its stored state, field by field */
  let syncedFields = options.defaultFields();
  const fieldsOf = (stored: StoredPage<F> | undefined) => stored?.fields ?? options.defaultFields();
  /** Taking over what another tab changed is not an edit: nothing is written for it */
  let adopting = false;
  const adopt = (apply: () => void) => {
    adopting = true;
    apply();
    // the watchers of the inputs run before the next tick: they see `adopting`
    nextTick(() => (adopting = false));
    writeUrl();
  };
  /**
   * Looks at the shared inputs in the storage: what another tab changed is taken over, what was
   * edited here and is not stored yet stays. True: something was taken over.
   */
  /** The shared inputs of the page as this tab edited them (a replaced residence is no edit) */
  const sharedNow = (): SharedInputs => {
    const current = options.shared();
    return options.residence
      ? { ...current, home: options.residence.shared(syncedShared.home) }
      : current;
  };
  /** The stored inputs (their id) in which the page replaced a residence that is still to store */
  let replacedIn: string | undefined;
  const syncShared = () => {
    const merged = mergeShared(sharedNow(), syncedShared, readShared() ?? defaultShared());
    syncedShared = merged.synced;
    sharedId = readSharedId();
    if (!Object.keys(merged.adopt).length) return false;
    adopt(() => options.applyShared(merged.adopt));
    return true;
  };
  /**
   * The same for the inputs of this page: a tab that was left open takes over what another one
   * stored since, and keeps what was edited in it. What it writes afterwards is the stored state
   * with its own edits, never the inputs it once read. True: something was taken over.
   */
  const syncFields = () => {
    const stored = options.readStored();
    const merged = mergeFields(options.fields(), syncedFields, fieldsOf(stored));
    syncedFields = merged.synced;
    // inputs another tab started: they are this tab's stored inputs from now on
    const joined = !storageKnown && stored !== undefined;
    if (joined) {
      storageId = stored.id;
      storageKnown = true;
    }
    const taken = Object.keys(merged.adopt).length > 0;
    if (taken) adopt(() => options.applyFields(merged.adopt));
    else if (joined) writeUrl();
    return taken;
  };
  /** Takes the stored inputs as the state of the page */
  const applyStored = (
    stored: StoredPage<F> | undefined,
    sharedInputs: SharedInputs | undefined
  ) => {
    if (sharedInputs) options.setShared(sharedInputs);
    syncedShared = sharedInputs ?? defaultShared();
    sharedId = readSharedId();
    syncedFields = fieldsOf(stored);
    if (!stored) return;
    options.setFields(stored.fields);
    storageId = stored.id;
    storageKnown = true;
  };
  /**
   * Looks at the storage before anything is written, and whenever another tab changes it: inputs
   * that were deleted elsewhere (the privacy page, "Angaben löschen" in another tab or on another
   * map) are not written back, this page starts over too; inputs entered anew elsewhere replace
   * the ones here. A tab that has stored nothing of its own yet tells it from the inputs of the
   * income map it read: they are gone, or others. True: the state of the page was replaced.
   */
  const syncStorage = () => {
    const stored = options.readStored();
    const verdict = storageVerdict(storageKnown ? storageId : undefined, stored?.id);
    const sharedVerdict = storageKnown ? 'write' : storageVerdict(sharedId, readSharedId());
    if (verdict === 'write' && sharedVerdict === 'write') return false;
    clearTimeout(persistTimer);
    resetState();
    applyStored(stored, readShared());
    writeUrl();
    return true;
  };
  /**
   * The inputs were deleted in another tab (isClearSignal): this one starts over and writes
   * nothing that was still pending, also if it had not stored anything yet
   */
  const forget = () => {
    clearTimeout(persistTimer);
    resetState();
    applyStored(undefined, undefined);
    writeUrl();
  };
  /** Another tab changed the storage: deleted or replaced inputs, or single ones to take over */
  const syncTab = () => {
    if (syncStorage()) return;
    syncShared();
    syncFields();
  };
  const persist = () => {
    if (!persistReady || syncStorage()) return;
    // first what another tab changed meanwhile, then only what was edited here: a tab that was
    // left open never writes back the residence it once read
    syncShared();
    // a residence the page replaced itself: stored only over the number it replaces, in the
    // stored inputs it was read from. A residence stored meanwhile was taken over just now
    // (nothing is left to store); other stored inputs with the same number are the newer state:
    // the number is taken from them anew, which replaces it again and stores it next time
    const migrated = options.residence?.migrated(syncedShared.home);
    if (migrated && readSharedId() !== replacedIn) {
      options.residence?.stored();
      adopt(() => options.applyShared({ home: syncedShared.home }));
      persistOwn();
      return;
    }
    const edited = editedShared(sharedNow(), syncedShared);
    if (migrated) edited.home = migrated.home;
    if (Object.keys(edited).length && writeShared(edited)) {
      syncedShared = { ...syncedShared, ...edited };
      sharedId = readSharedId();
      options.residence?.stored();
    }
    // ... nor its own inputs: the stored inputs of this page with what was edited here
    syncFields();
    if (isPristine()) {
      // nothing entered (any more): nothing is kept, and nothing is known to be stored
      if (storageKnown) options.writeStored(null);
      storageKnown = false;
      syncedFields = options.defaultFields();
      return;
    }
    storageKnown = options.writeStored({
      id: ensureStorageId(),
      fields: options.fields(),
      search: stateSearch()
    });
    if (storageKnown) syncedFields = options.fields();
  };
  /**
   * Stores a change the page made itself, also while it takes over from another tab: the
   * residence taken over was a number of an earlier year and the page replaced it by the
   * municipality that continues it (lib/steuerkarte/residence.ts)
   */
  const persistOwn = () => {
    replacedIn = readSharedId();
    clearTimeout(persistTimer);
    persistTimer = setTimeout(persist, STORE_DEBOUNCE_MS);
  };
  const schedulePersist = () => {
    if (!adopting) persistOwn();
  };
  /**
   * Restores the inputs. A link wins: an address with parameters of this page is a whole state
   * of its own (what it does not name is the default, not the stored value); the stored state
   * then only adds, if the link is the stored state itself (a reload), what a link does not
   * carry: the inputs that do not apply right now (the spouse of a single person). An address
   * this page wrote itself for inputs that were deleted since is not a link: it restores nothing.
   */
  const restore = () => {
    const stored = options.readStored();
    const query = new URLSearchParams(window.location.search);
    const linked = options.stateParams.some((name) => query.has(name));
    const deleted = linked && isDeletedOwnAddress(historyTag(), stored?.id, storageAvailable());
    if (linked && !deleted) {
      options.readQuery(query);
      // what the link says differently from the storage counts as entered here: it is kept
      syncedShared = readShared() ?? defaultShared();
      sharedId = readSharedId();
      syncedFields = fieldsOf(stored);
      if (stored) {
        storageId = stored.id;
        storageKnown = true;
        if (stored.search === stateSearch()) options.setFields(stored.fields);
      }
      // notes the address as the one of these inputs
      writeUrl();
      return;
    }
    const sharedInputs = readShared();
    applyStored(stored, sharedInputs);
    // the address shows the restored state right away: it can be shared as it is
    if (stored || sharedInputs || deleted) writeUrl();
  };
  /** "Angaben löschen": everything back to the first visit, nothing left in the browser */
  const clearAll = () => {
    clearAllStored();
    forget();
  };

  /**
   * From now on the state is stored, and the storage and the navigation are followed. Called in
   * the init of the page after `restore`; returns what stops it (and stores the last input).
   */
  const start = () => {
    persistReady = true;
    const stopBefore = router.beforeEach((to, from) => {
      leaving = to.path !== from.path;
    });
    const stopAfter = router.afterEach((_to, _from, failure) => {
      if (!leaving || !failure) return;
      leaving = false;
      writeUrl();
    });
    // leaving the page must not lose the last input
    const flush = () => {
      clearTimeout(persistTimer);
      persist();
    };
    window.addEventListener('pagehide', flush);
    // another tab deleted or replaced the inputs: nothing of the old ones is written back
    // ... or changed the residence, the civil status or the children: they are taken over
    const onStorage = (event: StorageEvent) => {
      if (isClearSignal(event)) forget();
      else if (event.key === options.storageKey || event.key === STORAGE_KEY) syncTab();
    };
    window.addEventListener('storage', onStorage);
    // back from the page cache of the browser: the storage may have changed meanwhile
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) syncTab();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
      flush();
      // the page is left: its address belongs to the next one
      disposed = true;
      stopBefore();
      stopAfter();
    };
  };

  return { restore, start, writeUrl, schedulePersist, persistOwn, clearAll, stateSearch };
};
