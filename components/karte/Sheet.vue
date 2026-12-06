<template>
  <!-- the ranking: a card of the side column, on small screens a sheet the user opens -->
  <KarteMove to="#sk-overlays" :active="mobile">
    <KarteBottomSheet
      tag="aside"
      class="listcard"
      :class="{ drawer: mobile, old: !!previous }"
      :open="store.drawer.value"
      :sheet="mobile"
      size="full"
      scroll="inner"
      label="Rangliste"
      close-label="Rangliste schliessen"
      :initial-focus="initialFocus"
      @close="closeDrawer"
    >
      <template #title>
        <div>
          <h2>Rangliste</h2>
          <!-- a previous result says so in the place of the count -->
          <span class="bs-sub"
            ><b v-if="previous" class="prev">{{ previous }}</b
            ><template v-else>{{ subText }}</template
            ><template v-if="store.versus && store.ready.value">
              <button class="lsort" type="button" @click="store.versus.toggleOrder()">
                {{ first }} zuerst<KarteIcon name="swap" />
              </button> </template
          ></span>
        </div>
      </template>
      <KarteRanking />
    </KarteBottomSheet>
  </KarteMove>

  <!-- closed ranking on small screens: a dock at the bottom of the page. Rendered by the server
       (CSS shows it on small screens only): it is there from the first frame -->
  <button
    class="dock"
    :class="{ away: showDetail }"
    type="button"
    aria-haspopup="dialog"
    :aria-expanded="store.drawer.value"
    :tabindex="showDetail ? -1 : undefined"
    @click="store.drawer.value = true"
    @pointerdown="onDockDown"
    @pointerup="onDockUp"
    @pointercancel="dockY = undefined"
  >
    <span class="ico"><KarteIcon name="list" /></span>
    <span class="t"
      ><b>Rangliste</b><span>{{ dockText }}</span></span
    >
    <span class="go">Öffnen <KarteIcon name="up" /></span>
  </button>

  <!-- detail of the selection (not modal): takes the place of the dock -->
  <KarteMove v-if="mobile" to="#sk-overlays" :active="true">
    <KarteBottomSheet
      ref="detail"
      class="msheet"
      :class="{ old: !!previous }"
      :open="showDetail"
      :modal="false"
      :manage-focus="false"
      label="Ausgewählter Ort"
      @close="store.closeDetail()"
    >
      <template #title>
        <button class="back" type="button" @click="backToList">
          <KarteIcon name="left" />Rangliste
        </button>
      </template>
      <slot v-if="store.selectedDetail.value" name="detail" :detail="store.selectedDetail.value">
        <KarteDetail :detail="store.selectedDetail.value" context="sheet" />
      </slot>
    </KarteBottomSheet>
  </KarteMove>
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
/** «Letzte Berechnung · 60/40» while the result on screen is a previous one */
const previous = usePreviousResult();
const detail = ref<{ el?: HTMLElement }>();

const mobile = computed(() => store.isMobile.value);
const showDetail = computed(
  () => mobile.value && !store.drawer.value && store.selectedDetail.value !== undefined
);

const countText = computed(() => {
  const model = store.viewModel.value;
  const unit = store.view.value === 'k' ? 'Kantone' : 'Gemeinden';
  return `${chf(model?.items.length ?? 0)} ${unit}`;
});
/** Compare mode: the unit of the amounts in the list (its column heads are hidden in the sheet) */
const unitText = computed(() => {
  const versus = store.versus;
  if (!versus) return '';
  const unit = versus.words.unit.replace(' pro ', '/');
  // after the pair of a comparison ("2026 gegenüber 2013 · Median in CHF/Jahr")
  if (versus.words.pair) return store.view.value === 'k' ? `Median in ${unit}` : unit;
  return `${store.view.value === 'k' ? 'Median · ' : ''}${unit}`;
});
/** Below the title: the count, in compare mode what is compared (if it has words) and the unit */
const subText = computed(() => {
  if (store.unavailable.value) return 'derzeit nicht verfügbar';
  if (!store.ready.value) return 'wird berechnet …';
  const versus = store.versus;
  if (!versus) return countText.value;
  return `${versus.words.pair ?? countText.value} · ${unitText.value}`;
});
/** What the ranking starts with (compare mode: the side of the difference, e.g. "Heiratsstrafe") */
const first = computed(() => {
  const versus = store.versus;
  if (!versus) return 'günstigste';
  return versus.order.value === 'desc' ? versus.words.positive : versus.words.negative;
});
const dockText = computed(() => {
  if (store.unavailable.value) return 'derzeit nicht verfügbar';
  if (!store.ready.value) return 'wird berechnet …';
  if (previous.value) return previous.value;
  const model = store.viewModel.value;
  return model?.home
    ? `${countText.value} · du: Rang ${chf(model.home.rank)}`
    : `${countText.value} · ${first.value} zuerst`;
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
    const el = detail.value?.el;
    if (!el || !showDetail.value) return;
    // not while the user already moved on inside the detail
    if (el.contains(document.activeElement) && document.activeElement !== el) return;
    el.focus({ preventScroll: true });
    // the drawer gives the focus back to its opener when it closes: take it again for a moment
    if (++tries < 12) requestAnimationFrame(attempt);
  };
  nextTick(attempt);
});

/* a swipe up on the dock opens the ranking, like pulling up a sheet */
const dockY = ref<number>();
const onDockDown = (event: PointerEvent) => {
  dockY.value = event.clientY;
};
const onDockUp = (event: PointerEvent) => {
  if (dockY.value !== undefined && dockY.value - event.clientY > 24) store.drawer.value = true;
  dockY.value = undefined;
};

// the focus goes to the list when coming back from a place, else to the close button
const initialFocus = (el: HTMLElement) =>
  el.querySelector<HTMLElement>(toList ? '.list' : '.bs-close');
watch(
  () => store.drawer.value && mobile.value,
  (open) => {
    if (!open) toList = false;
  }
);
</script>
