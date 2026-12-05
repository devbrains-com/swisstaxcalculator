<template>
  <!-- the ranking: a card of the side column, on small screens a drawer the user opens -->
  <KarteMove to="#sk-overlays" :active="mobile">
    <aside
      ref="drawer"
      class="listcard"
      :class="{ drawer: mobile, open: store.drawer.value }"
      :role="mobile ? 'dialog' : undefined"
      :aria-modal="mobile ? 'true' : undefined"
      aria-label="Rangliste"
      tabindex="-1"
      @keydown.esc="closeDrawer"
    >
      <div
        v-if="mobile"
        class="drawer-grip"
        @pointerdown="onDragStart"
        @pointermove="onDragMove"
        @pointerup="onDragEnd"
        @pointercancel="onDragEnd"
      >
        <span class="grab" aria-hidden="true" />
        <button
          class="iconbtn"
          type="button"
          aria-label="Rangliste schliessen"
          @pointerdown.stop
          @click="closeDrawer"
        >
          <KarteIcon name="chevron" />
        </button>
      </div>
      <KarteRanking />
    </aside>
  </KarteMove>

  <Teleport v-if="mobile" to="#sk-overlays">
    <!-- closed drawer: a dock at the bottom of the page -->
    <button
      class="dock"
      :class="{ away: showDetail }"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="store.drawer.value"
      :tabindex="showDetail ? -1 : undefined"
      @click="store.drawer.value = true"
    >
      <span class="ico"><KarteIcon name="list" /></span>
      <span class="t"
        ><b>Rangliste</b><span>{{ dockText }}</span></span
      >
      <span class="go">Öffnen <KarteIcon name="up" /></span>
    </button>

    <!-- detail of the selection (not modal): takes the place of the dock -->
    <section
      ref="detail"
      class="msheet"
      :class="{ open: showDetail }"
      aria-label="Ausgewählter Ort"
      tabindex="-1"
      :inert="!showDetail"
      @keydown.esc="store.closeDetail()"
    >
      <button class="back" type="button" @click="backToList">
        <KarteIcon name="left" />Rangliste
      </button>
      <slot v-if="store.selectedDetail.value" name="detail" :detail="store.selectedDetail.value">
        <KarteDetail :detail="store.selectedDetail.value" context="sheet" />
      </slot>
    </section>
  </Teleport>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';

/**
 * The ranking card. Small screens: the page scrolls normally and the ranking is a modal drawer
 * behind a dock at the bottom (the list scrolls inside the drawer, nothing lies over the page
 * while it is closed). A selection shows its detail in a sheet in place of the dock; "Rangliste"
 * goes back to the list, which is where it was.
 */
const store = useMapStore();
const drawer = ref<HTMLElement>();
const detail = ref<HTMLElement>();

const mobile = computed(() => store.isMobile.value);
const showDetail = computed(
  () => mobile.value && !store.drawer.value && store.selectedDetail.value !== undefined
);

const dockText = computed(() => {
  if (!store.ready.value) return 'wird berechnet …';
  const model = store.viewModel.value;
  const unit = store.view.value === 'k' ? 'Kantone' : 'Gemeinden';
  const count = `${chf(model?.items.length ?? 0)} ${unit}`;
  return model?.home
    ? `${count} · du: Rang ${chf(model.home.rank)}`
    : `${count} · günstigste zuerst`;
});

const closeDrawer = () => {
  store.drawer.value = false;
};
/** "Rangliste" in the detail: the focus goes back to the list, not to the close button */
let toList = false;
const backToList = () => {
  toList = true;
  store.closeDetail();
  store.focusCard.value = false;
  store.drawer.value = true;
};

// a selection in the drawer closes it and shows the detail in place of the dock: the focus
// follows into the detail (the dock, the opener of the drawer, is away)
watch(showDetail, (shown) => {
  if (!shown) return;
  let tries = 0;
  const attempt = () => {
    const el = detail.value;
    if (!el || !showDetail.value) return;
    // not while the user already moved on inside the detail
    if (el.contains(document.activeElement) && document.activeElement !== el) return;
    el.focus({ preventScroll: true });
    // the drawer gives the focus back to its opener when it closes: take it again for a moment
    if (++tries < 12) requestAnimationFrame(attempt);
  };
  nextTick(attempt);
});

/* dragging the grip down closes the drawer */
let drag: { y: number; moved: number } | undefined;
const onDragStart = (event: PointerEvent) => {
  drag = { y: event.clientY, moved: 0 };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
};
const onDragMove = (event: PointerEvent) => {
  if (!drag || !drawer.value) return;
  drag.moved = Math.max(0, event.clientY - drag.y);
  drawer.value.style.transition = 'none';
  drawer.value.style.transform = `translateY(${drag.moved}px)`;
};
const onDragEnd = () => {
  if (!drag || !drawer.value) return;
  const { moved } = drag;
  drag = undefined;
  drawer.value.style.transition = '';
  drawer.value.style.transform = '';
  // a tap on the grip closes too
  if (moved > 70 || moved < 4) closeDrawer();
};

// the drawer is modal: the focus stays in it, the page behind it is inert and does not scroll
const drawerOpen = () => store.drawer.value && mobile.value;
useModal(drawer, drawerOpen, drawerOpen, {
  initialFocus: (el) => {
    const target = toList ? '.list' : '.drawer-grip .iconbtn';
    return el.querySelector<HTMLElement>(target);
  }
});
watch(drawerOpen, (open) => {
  if (!open) toList = false;
});
</script>
