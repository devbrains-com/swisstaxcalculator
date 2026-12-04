import type { Ref } from 'vue';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusable = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  );

/**
 * Focus handling of a sheet or dialog.
 *
 * - `open`: the focus moves into the dialog (to `initialFocus`, else to the dialog itself, unless
 *   something inside already has it) and goes back to the element that opened it on close.
 * - `modal` (small screens, where the dialog covers the page): additionally Tab stays inside, the
 *   rest of the page is inert (not focusable, not clickable, hidden from screen readers) and does
 *   not scroll. Elements with `data-modal-backdrop` stay active: a tap on the backdrop closes.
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

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || !trapped) return;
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
      document.documentElement.style.overflow = '';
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
    document.documentElement.style.overflow = 'hidden';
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
      await sync();
      const el = root.value;
      if (!el || !open()) return;
      // something inside asked for the focus itself (e.g. the search field)
      await nextTick();
      if (!el.contains(document.activeElement)) {
        (options.initialFocus?.(el) ?? el).focus({ preventScroll: true });
      }
    } else {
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

  onBeforeUnmount(() => {
    if (import.meta.client) release();
  });
};
