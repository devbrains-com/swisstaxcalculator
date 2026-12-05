<template>
  <span class="info" :class="{ open }">
    <button
      ref="button"
      type="button"
      class="info-btn"
      :aria-label="label"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-controls="open ? id : undefined"
      @click.stop.prevent="toggle"
      @keydown.esc="onButtonEsc"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5.2M12 7.6v.2" />
      </svg>
    </button>
    <Teleport v-if="open" to="#sk-pop">
      <!-- small screens: the bottom sheet of the page -->
      <KarteBottomSheet
        v-if="sheet"
        :id="id"
        ref="sheetRef"
        class="info-sheet"
        :open="true"
        :manage-focus="false"
        :label="title ?? label"
        :title="title ?? shortLabel"
        data-focus-scope
        @close="close(true)"
        @keydown.tab="onTab"
        @focusout="onFocusOut"
      >
        <div class="info-body"><slot /></div>
      </KarteBottomSheet>
      <div
        v-else
        :id="id"
        ref="popEl"
        class="info-pop"
        :class="{ above }"
        role="dialog"
        :aria-label="title ?? label"
        tabindex="-1"
        :style="style"
        @keydown.esc.stop.prevent="close(true)"
        @keydown.tab="onTab"
        @focusout="onFocusOut"
      >
        <button type="button" class="info-x" aria-label="Schliessen" @click="close(true)">
          <KarteIcon name="close" />
        </button>
        <b v-if="title" class="info-title">{{ title }}</b>
        <div class="info-body"><slot /></div>
      </div>
    </Teleport>
  </span>
</template>

<script lang="ts">
import { ref } from 'vue';

/** Only one explanation is open at a time */
const current = ref<string | null>(null);
</script>

<script setup lang="ts">
/**
 * An explanation behind a small info button: the one pattern of the page for everything that is
 * helpful but not needed to read a number. Wide screens: a popover at the button. Small screens:
 * a small sheet at the bottom. Opens by click, tap, Enter or Space; the focus moves into it once
 * it is rendered and placed. Escape, the close button and a tap on the backdrop close it and the
 * focus goes back to the button; after a click elsewhere the focus follows the click, and goes
 * back to the button if it would be lost.
 *
 * The small sheet keeps Tab inside itself (`data-focus-scope`: a sheet it was opened from leaves
 * the keys to it, see useModal); Tab past the last element of the popover closes it and goes on
 * in the page after the button (onTab).
 */
const props = withDefaults(defineProps<{ label?: string; title?: string }>(), {
  label: 'Erklärung',
  title: undefined
});
/** The sheet's title without a title of its own: "Erklärung: Alter" → "Alter" */
const shortLabel = computed(() => props.label.replace(/^Erklärung:\s*/, ''));

const id = useId();
const button = ref<HTMLElement>();
const popEl = ref<HTMLElement>();
const sheetRef = ref<{ el?: HTMLElement }>();
/** The popover, or the sheet on small screens */
const pop = computed(() => sheetRef.value?.el ?? popEl.value);
const sheet = ref(false);
const above = ref(false);
const style = ref<Record<string, string>>({});
const open = computed(() => current.value === id);

const MARGIN = 12;
const WIDTH = 320;

/** Places the popover at the button: below it, above if there is no room, inside the window */
const place = () => {
  const anchor = button.value;
  if (!anchor || sheet.value) return;
  const rect = anchor.getBoundingClientRect();
  // the button left the window (the page was scrolled): nothing to point at
  if (rect.bottom < 0 || rect.top > window.innerHeight) return close(false);
  const width = Math.min(WIDTH, window.innerWidth - 2 * MARGIN);
  const left = Math.max(
    MARGIN,
    Math.min(window.innerWidth - width - MARGIN, rect.left + rect.width / 2 - 28)
  );
  const height = pop.value?.offsetHeight ?? 0;
  const below = rect.bottom + 8;
  above.value = below + height > window.innerHeight - MARGIN && rect.top - 8 - height > MARGIN;
  style.value = {
    width: `${width}px`,
    left: `${left}px`,
    top: `${above.value ? rect.top - 8 - height : below}px`
  };
};

const onOutside = (event: PointerEvent) => {
  const target = event.target as Node | null;
  if (target && (pop.value?.contains(target) || button.value?.contains(target))) return;
  // the sheet: everything outside is its backdrop, which closes on the click (not here on the
  // pointerdown: the tap would then land on what is under the backdrop, e.g. close the sheet
  // the explanation was opened from)
  if (sheet.value) return;
  close(false);
};
const listen = (on: boolean) => {
  const method = on ? 'addEventListener' : 'removeEventListener';
  document[method]('pointerdown', onOutside as EventListener, true);
  window[method]('scroll', place, true);
  window[method]('resize', place);
};

const focusButton = () => button.value?.focus({ preventScroll: true });
const close = (refocus: boolean) => {
  if (!open.value) return;
  const held = !!pop.value?.contains(document.activeElement);
  current.value = null;
  if (refocus) return focusButton();
  // closed by a click or a scroll: the focus was in the explanation that is gone now. If the
  // click did not put it somewhere else, it goes back to the button and not to the page
  if (held) {
    setTimeout(() => {
      const active = document.activeElement;
      if (!open.value && (!active || active === document.body)) focusButton();
    });
  }
};
/**
 * Moves the focus into the explanation. It is only focusable once it is rendered, placed and
 * visible (it is hidden until it is placed, and a transition can show it a frame later), so the
 * attempt is repeated for a few frames until the focus is inside.
 */
const focusPop = () => {
  let tries = 0;
  const attempt = () => {
    const el = pop.value;
    if (!open.value || !el) return;
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    if (el.contains(document.activeElement)) return;
    if (++tries < 30) requestAnimationFrame(attempt);
  };
  attempt();
};
const toggle = async () => {
  if (open.value) return close(true);
  sheet.value = window.matchMedia('(max-width: 760px)').matches;
  // hidden until it is placed, but already as wide as it will be: its height decides the side
  style.value = sheet.value
    ? {}
    : { visibility: 'hidden', width: `${Math.min(WIDTH, window.innerWidth - 2 * MARGIN)}px` };
  current.value = id;
  // rendered …
  await nextTick();
  place();
  // … and placed (the position is in the DOM): now it can take the focus
  await nextTick();
  focusPop();
};
const onButtonEsc = (event: KeyboardEvent) => {
  if (!open.value) return;
  // Escape closes the explanation, not the sheet it sits in
  event.stopPropagation();
  close(true);
};
/** The focus moved on (Tab): the explanation closes */
const onFocusOut = (event: FocusEvent) => {
  const next = event.relatedTarget as Node | null;
  if (next && !pop.value?.contains(next) && !button.value?.contains(next)) close(false);
};
/**
 * Tab at the edge of the explanation.
 * - The small sheet covers the page: Tab stays inside it.
 * - The popover is rendered at the end of the document, not where it was opened: from its last
 *   element Tab would leave the page (to the browser) and the popover would stay open. It closes
 *   instead and the tab order of the page goes on from the button: the focus is put there and
 *   the browser moves on from it (Shift+Tab from the first element: back to the button).
 */
const onTab = (event: KeyboardEvent) => {
  const el = pop.value;
  if (!el) return;
  const items = [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')].filter(
    (item) => item.getClientRects().length > 0
  );
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (!sheet.value) {
    const edge = event.shiftKey ? !first || active === first || active === el : active === last;
    if (!edge && first) return;
    // Shift+Tab ends on the button; Tab is left to the browser, which goes on from the button
    if (event.shiftKey) event.preventDefault();
    close(true);
    return;
  }
  event.stopPropagation();
  if (!first) return event.preventDefault();
  if (event.shiftKey && (active === first || active === el)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !el.contains(active))) {
    event.preventDefault();
    first.focus();
  }
};

watch(open, (isOpen) => listen(isOpen));
onBeforeUnmount(() => {
  if (open.value) current.value = null;
  listen(false);
});
</script>
