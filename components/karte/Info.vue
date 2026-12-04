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
      <div v-if="sheet" class="info-scrim" @click="close(true)" />
      <div
        :id="id"
        ref="pop"
        class="info-pop"
        :class="{ sheet, above }"
        role="dialog"
        :aria-label="title ?? label"
        tabindex="-1"
        :style="style"
        @keydown.esc.stop.prevent="close(true)"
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
 * a small sheet at the bottom. Opens by click, tap, Enter or Space; Escape, the close button and
 * a click elsewhere close it and the focus goes back to the button.
 */
withDefaults(defineProps<{ label?: string; title?: string }>(), {
  label: 'Erklärung',
  title: undefined
});

const id = useId();
const button = ref<HTMLElement>();
const pop = ref<HTMLElement>();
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
  close(false);
};
const listen = (on: boolean) => {
  const method = on ? 'addEventListener' : 'removeEventListener';
  document[method]('pointerdown', onOutside as EventListener, true);
  window[method]('scroll', place, true);
  window[method]('resize', place);
};

const close = (refocus: boolean) => {
  if (!open.value) return;
  current.value = null;
  if (refocus) button.value?.focus({ preventScroll: true });
};
const toggle = async () => {
  if (open.value) return close(true);
  sheet.value = window.matchMedia('(max-width: 760px)').matches;
  style.value = sheet.value ? {} : { visibility: 'hidden' };
  current.value = id;
  await nextTick();
  place();
  pop.value?.focus({ preventScroll: true });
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

watch(open, (isOpen) => listen(isOpen));
onBeforeUnmount(() => {
  if (open.value) current.value = null;
  listen(false);
});
</script>
