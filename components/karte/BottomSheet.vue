<template>
  <!-- its own backdrop, next to it: the same stacking context wherever the sheet is rendered -->
  <div
    v-if="sheet && modal"
    ref="scrim"
    class="bs-scrim"
    :class="{ open: shown }"
    data-modal-backdrop
    aria-hidden="true"
    @click="emit('close')"
  />
  <component
    :is="tag"
    ref="root"
    v-bind="$attrs"
    class="bsheet"
    :class="{ open: shown, 'bs-full': size === 'full', 'bs-inner': scroll === 'inner' }"
    :role="sheet ? 'dialog' : undefined"
    :aria-modal="sheet && modal ? 'true' : undefined"
    :aria-label="sheet ? label : undefined"
    :inert="sheet && !open ? true : undefined"
    tabindex="-1"
    @keydown.esc="onEsc"
  >
    <!-- the head never scrolls: the grab handle, the title and the close button -->
    <div
      class="bs-head"
      @pointerdown="onHeadDown"
      @pointermove="onHeadMove"
      @pointerup="onHeadUp"
      @pointercancel="onHeadUp"
    >
      <span class="bs-grab" aria-hidden="true" />
      <div class="bs-bar">
        <div class="bs-title">
          <slot name="title"
            ><h2 v-if="title">{{ title }}</h2></slot
          >
        </div>
        <button class="bs-close" type="button" :aria-label="closeLabel" @click="emit('close')">
          <KarteIcon name="close" />
        </button>
      </div>
    </div>
    <div ref="body" class="bs-body" :class="{ scrolled }" @scroll.passive="onScroll">
      <slot />
    </div>
    <div v-if="$slots.foot" class="bs-foot"><slot name="foot" /></div>
  </component>
</template>

<script setup lang="ts">
import { lockPageScroll } from '~/composables/useModal';

/**
 * The one bottom sheet of the map pages on small screens (up to 760 px): the inputs, the ranking,
 * the selected place, «Mehr Angaben» and the explanations. See docs/steuerkarte.md, «Sheets».
 *
 * - A head that never scrolls (grab handle, title, close button) and a body that scrolls only
 *   when its content is taller than the sheet may be (no scroll chaining to the page).
 * - Drag the head down, or the body while it is scrolled to the top: the sheet follows the finger
 *   and closes past a distance or with a quick flick, otherwise it snaps back.
 * - Backdrop tap and Escape close; modal sheets keep the focus inside (useModal) and the page
 *   behind them does not scroll. The on-screen keyboard shrinks the sheet (visualViewport).
 * - `sheet` false (wide screens, or before the page knows): the content stays in the page, head
 *   and foot are hidden by CSS and the body does not box its content (display: contents).
 */
defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    open: boolean;
    /** Behaves as a sheet (small screens); otherwise its content is part of the page */
    sheet?: boolean;
    /** Backdrop, focus trap and inert page (the detail of a place is not modal) */
    modal?: boolean;
    /** The focus handling of useModal (off: the content does it itself, e.g. KarteInfo) */
    manageFocus?: boolean;
    title?: string;
    label?: string;
    closeLabel?: string;
    /** `content`: as tall as its content, up to the maximum; `full`: always the maximum */
    size?: 'content' | 'full';
    /** `inner`: the content scrolls a part of itself (the ranking's list), the body does not */
    scroll?: 'body' | 'inner';
    tag?: string;
    initialFocus?: (root: HTMLElement) => HTMLElement | null | undefined;
  }>(),
  {
    sheet: true,
    modal: true,
    manageFocus: true,
    title: undefined,
    label: undefined,
    closeLabel: 'Schliessen',
    size: 'content',
    scroll: 'body',
    tag: 'section',
    initialFocus: undefined
  }
);
const emit = defineEmits<{ close: [] }>();

const root = ref<HTMLElement>();
const body = ref<HTMLElement>();
const scrim = ref<HTMLElement>();
defineExpose({ el: root });

/**
 * `open` as shown: a sheet that is created open (an explanation) starts closed for one frame, so
 * it slides in like the others
 */
const shown = ref(false);
const active = computed(() => props.sheet && props.open);
watch(
  () => props.open,
  (open) => {
    if (!open) shown.value = false;
    else if (root.value) shown.value = true;
  }
);
onMounted(() => {
  if (props.open) requestAnimationFrame(() => (shown.value = props.open));
});

const onEsc = (event: KeyboardEvent) => {
  if (!props.sheet) return;
  event.stopPropagation();
  emit('close');
};

/* ───── focus, inert page, scroll lock ───── */
useModal(
  root,
  () => active.value && props.manageFocus,
  () => active.value && props.manageFocus && props.modal,
  { initialFocus: (el) => props.initialFocus?.(el) ?? el.querySelector<HTMLElement>('.bs-close') }
);
// without useModal (an explanation) the page behind a modal sheet still must not scroll
let unlock: (() => void) | undefined;
watch(
  () => active.value && props.modal && !props.manageFocus,
  (lock) => {
    if (lock) unlock ??= lockPageScroll();
    else {
      unlock?.();
      unlock = undefined;
    }
  },
  { immediate: true }
);

/* ───── the head gets a hairline once the body is scrolled ───── */
const scrolled = ref(false);
const onScroll = () => {
  scrolled.value = (body.value?.scrollTop ?? 0) > 2;
};

/* ───── on-screen keyboard: the sheet stays above it ───── */
const onViewport = () => {
  const el = root.value;
  const viewport = window.visualViewport;
  if (!el || !viewport) return;
  const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
  if (covered > 40) {
    el.style.setProperty('--bs-kb', `${Math.round(covered)}px`);
    el.style.setProperty('--bs-vh', `${Math.round(viewport.height)}px`);
    // the field being typed into stays visible
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && body.value?.contains(focused)) {
      requestAnimationFrame(() => focused.scrollIntoView({ block: 'nearest' }));
    }
  } else {
    el.style.removeProperty('--bs-kb');
    el.style.removeProperty('--bs-vh');
  }
};
watch(active, (on) => {
  const viewport = import.meta.client ? window.visualViewport : null;
  if (!viewport) return;
  const method = on ? 'addEventListener' : 'removeEventListener';
  viewport[method]('resize', onViewport);
  viewport[method]('scroll', onViewport);
  if (on) onViewport();
  else {
    root.value?.style.removeProperty('--bs-kb');
    root.value?.style.removeProperty('--bs-vh');
  }
});

/* ───── dragging down closes ───── */
/** Past this share of the height, or this many pixels, a release closes */
const CLOSE_SHARE = 0.3;
const CLOSE_PX = 140;
/** A flick: px per ms */
const CLOSE_VELOCITY = 0.5;

let drag:
  | { y0: number; dy: number; height: number; samples: [number, number][]; pointer?: number }
  | undefined;

const startDrag = (y: number, pointer?: number) => {
  const el = root.value;
  if (!el) return;
  drag = { y0: y, dy: 0, height: el.offsetHeight, samples: [[performance.now(), y]], pointer };
  el.style.transition = 'none';
  if (scrim.value) scrim.value.style.transition = 'none';
};
const moveDrag = (y: number) => {
  const el = root.value;
  if (!drag || !el) return;
  const raw = y - drag.y0;
  // upwards it resists: the sheet is already as tall as it gets
  drag.dy = raw >= 0 ? raw : -Math.sqrt(-raw) * 2;
  drag.samples.push([performance.now(), y]);
  if (drag.samples.length > 6) drag.samples.shift();
  el.style.transform = `translateY(${drag.dy}px)`;
  if (scrim.value) {
    scrim.value.style.opacity = String(1 - Math.max(0, drag.dy) / drag.height);
  }
};
const endDrag = () => {
  const el = root.value;
  if (!drag || !el) return;
  const { dy, height, samples } = drag;
  drag = undefined;
  const [t0, y0] = samples[0];
  const [t1, y1] = samples[samples.length - 1];
  const velocity = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;
  const close =
    dy > Math.min(CLOSE_PX, height * CLOSE_SHARE) || (velocity > CLOSE_VELOCITY && dy > 12);
  // the CSS transition runs from where the finger left the sheet: to closed, or back
  el.style.transition = '';
  el.style.transform = '';
  if (scrim.value) {
    scrim.value.style.transition = '';
    scrim.value.style.opacity = '';
  }
  if (close) emit('close');
};

const onHeadDown = (event: PointerEvent) => {
  if (!props.sheet || !props.open || event.button > 0) return;
  // the close button (and whatever else is clickable in the head) is not a grip
  if ((event.target as Element).closest('button, a, input, select, textarea')) return;
  startDrag(event.clientY, event.pointerId);
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
};
const onHeadMove = (event: PointerEvent) => {
  if (drag?.pointer === event.pointerId) moveDrag(event.clientY);
};
const onHeadUp = (event: PointerEvent) => {
  if (drag?.pointer === event.pointerId) endDrag();
};

/**
 * Body: a downward swipe while what is under the finger is scrolled to the top drags the sheet
 * instead (touch only; touch events, because the decision is made after the gesture started
 * and the page must not scroll meanwhile)
 */
let touch: { x: number; y: number; mode?: 'drag' | 'scroll' } | undefined;
const scrollerAt = (target: EventTarget | null) => {
  const stop = body.value;
  for (let el = target as HTMLElement | null; el && stop; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
    if (el === stop) break;
  }
  return null;
};
const onTouchStart = (event: TouchEvent) => {
  if (!props.sheet || !props.open || event.touches.length !== 1 || drag) {
    touch = undefined;
    return;
  }
  const target = event.target as Element;
  if (target.closest('input[type="range"], textarea, [data-sheet-nodrag]')) {
    touch = undefined;
    return;
  }
  touch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
};
const onTouchMove = (event: TouchEvent) => {
  if (!touch) return;
  const point = event.touches[0];
  if (!touch.mode) {
    const dx = point.clientX - touch.x;
    const dy = point.clientY - touch.y;
    if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
    const scroller = scrollerAt(event.target);
    touch.mode =
      dy > 0 && Math.abs(dy) > Math.abs(dx) && (!scroller || scroller.scrollTop <= 0)
        ? 'drag'
        : 'scroll';
    if (touch.mode === 'drag') startDrag(touch.y);
  }
  if (touch.mode !== 'drag') return;
  if (event.cancelable) event.preventDefault();
  moveDrag(point.clientY);
};
const onTouchEnd = () => {
  if (touch?.mode === 'drag') endDrag();
  touch = undefined;
};
onMounted(() => {
  const el = body.value;
  if (!el) return;
  el.addEventListener('touchstart', onTouchStart, { passive: true });
  el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('touchend', onTouchEnd);
  el.addEventListener('touchcancel', onTouchEnd);
});
onBeforeUnmount(() => {
  unlock?.();
  const viewport = window.visualViewport;
  viewport?.removeEventListener('resize', onViewport);
  viewport?.removeEventListener('scroll', onViewport);
});
</script>
