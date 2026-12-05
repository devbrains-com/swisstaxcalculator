import type { Ref } from 'vue';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The page behind a sheet does not scroll. Counted: a sheet opened from another one (an
 * explanation from the inputs) gives the page back only when the last of them closes.
 */
let scrollLocks = 0;
export const lockPageScroll = () => {
  let held = true;
  if (scrollLocks++ === 0) {
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
  }
  return () => {
    if (!held) return;
    held = false;
    if (--scrollLocks === 0) {
      document.documentElement.style.overflow = '';
      document.documentElement.style.overscrollBehavior = '';
    }
  };
};

const focusable = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  );

/**
 * Focus handling of a sheet or dialog.
 *
 * - `open`: the focus moves into the dialog (to `initialFocus`, else to its first focusable
 *   element, unless something inside already has it) and goes back to the element that opened it
 *   on close. If the focused element disappears while the dialog is open (the panel switches
 *   from the details to the comparison, a button is no longer offered), the focus goes to the
 *   first focusable element again instead of falling back to the page.
 * - `modal` (small screens, where the dialog covers the page): additionally Tab stays inside, the
 *   rest of the page is inert (not focusable, not clickable, hidden from screen readers) and does
 *   not scroll. Elements with `data-modal-backdrop` stay active: a tap on the backdrop closes.
 *   While the focus is in a layer above the dialog that traps Tab itself (`data-focus-scope`),
 *   the dialog leaves Tab to it.
 */
export const useModal = (
  root: Ref<HTMLElement | undefined>,
  open: () => boolean,
  modal: () => boolean,
  options: { initialFocus?: (root: HTMLElement) => HTMLElement | null | undefined } = {}
) => {
  let opener: HTMLElement | null = null;
  let inerted: HTMLElement[] = [];
  let trapped: HTMLElement | undefined;
  let unlock: (() => void) | undefined;
  /** Element inside the dialog that had the focus last (to notice when it disappears) */
  let lastInside: HTMLElement | null = null;
  let focusRun = 0;

  /**
   * Moves the focus into the dialog. An element that just became visible may not take the focus
   * yet: with prefers-reduced-motion every element has a (0.01 ms) transition, and a transition
   * of the inherited `visibility` only shows the element in the next frame. So the attempt is
   * repeated for a few frames until the focus is inside.
   */
  const focusInto = (el: HTMLElement) => {
    const run = ++focusRun;
    let tries = 0;
    const attempt = () => {
      if (run !== focusRun || !open() || root.value !== el) return;
      if (el.contains(document.activeElement) && document.activeElement !== el) return;
      const target = options.initialFocus?.(el) ?? focusable(el)[0] ?? el;
      target.focus({ preventScroll: true });
      if (document.activeElement === target && target !== el) return;
      if (++tries < 30) requestAnimationFrame(attempt);
    };
    attempt();
  };
  const onFocusIn = (event: FocusEvent) => {
    const el = root.value;
    if (el && event.target instanceof HTMLElement && el.contains(event.target))
      lastInside = event.target;
    else lastInside = null;
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || !trapped) return;
    // a layer opened from inside the dialog keeps Tab to itself (the small info sheet): pulling
    // the focus back into the dialog would close it under the user's hands
    const layer = document.activeElement?.closest('[data-focus-scope]');
    if (layer && !trapped.contains(layer)) return;
    const items = focusable(trapped);
    if (!items.length) {
      event.preventDefault();
      trapped.focus({ preventScroll: true });
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === trapped)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    } else if (!trapped.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  const release = () => {
    for (const el of inerted) el.inert = false;
    inerted = [];
    if (trapped) {
      document.removeEventListener('keydown', onKeydown, true);
      unlock?.();
      unlock = undefined;
      trapped = undefined;
    }
  };

  const trap = (el: HTMLElement) => {
    release();
    trapped = el;
    // everything that is not on the path from the dialog to the body
    for (let node: HTMLElement | null = el; node && node !== document.body; ) {
      const parent: HTMLElement | null = node.parentElement;
      if (!parent) break;
      for (const sibling of parent.children) {
        if (sibling === node || !(sibling instanceof HTMLElement)) continue;
        if (sibling.inert || sibling.hasAttribute('data-modal-backdrop')) continue;
        if (sibling.tagName === 'SCRIPT' || sibling.tagName === 'STYLE') continue;
        sibling.inert = true;
        inerted.push(sibling);
      }
      node = parent;
    }
    document.addEventListener('keydown', onKeydown, true);
    unlock = lockPageScroll();
  };

  const sync = async () => {
    const isOpen = open();
    if (!isOpen) {
      release();
      return;
    }
    await nextTick();
    const el = root.value;
    if (!el || !open()) return;
    if (modal()) {
      if (trapped !== el) trap(el);
    } else {
      release();
    }
  };

  watch(open, async (isOpen) => {
    if (isOpen) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      document.addEventListener('focusin', onFocusIn, true);
      await sync();
      const el = root.value;
      if (!el || !open()) return;
      // something inside asked for the focus itself (e.g. the search field)
      await nextTick();
      observe(el);
      focusInto(el);
    } else {
      focusRun++;
      lastInside = null;
      observer?.disconnect();
      document.removeEventListener('focusin', onFocusIn, true);
      release();
      const target = opener;
      opener = null;
      await nextTick();
      if (target?.isConnected && target.getClientRects().length > 0) {
        target.focus({ preventScroll: true });
      }
    }
  });
  watch(modal, () => {
    if (open()) sync();
  });

  // The focused element of the dialog is gone (removed from the DOM): back to the first one.
  // Observed in the DOM, not in a component hook: the content of the dialog is rendered by other
  // components too (slot of <Transition>).
  let observer: MutationObserver | undefined;
  const onMutation = () => {
    const el = root.value;
    if (!el || !open() || !lastInside || lastInside.isConnected) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement) return;
    lastInside = null;
    focusInto(el);
  };
  const observe = (el: HTMLElement) => {
    observer?.disconnect();
    observer = new MutationObserver(onMutation);
    observer.observe(el, { childList: true, subtree: true });
  };

  onBeforeUnmount(() => {
    if (!import.meta.client) return;
    focusRun++;
    observer?.disconnect();
    document.removeEventListener('focusin', onFocusIn, true);
    release();
  });
};
