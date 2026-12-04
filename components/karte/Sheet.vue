<template>
  <aside ref="sheet" class="listcard" :class="{ detail: showDetail }" aria-label="Rangliste">
    <button
      class="grab"
      type="button"
      :aria-label="grabLabel"
      @pointerdown="onDragStart"
      @pointermove="onDragMove"
      @pointerup="onDragEnd"
      @pointercancel="onDragEnd"
      @keydown.enter.prevent="cycle"
      @keydown.space.prevent="cycle"
    />
    <div
      ref="summary"
      class="sheet-sum"
      @pointerdown="onDragStart"
      @pointermove="onDragMove"
      @pointerup="onDragEnd"
      @pointercancel="onDragEnd"
    >
      <template v-if="!store.ready.value">
        <span class="sk-line" style="width: 46%; height: 18px" />
        <span class="sk-line" style="width: 80%; margin-top: 10px" />
      </template>
      <template v-else-if="summaryData">
        <!-- always the municipality, also in the canton view (the canton has its own rank) -->
        <div class="s1">
          <h2><small>Gemeinde</small> {{ store.homeName.value }}</h2>
          <span class="rank"
            >Rang {{ chf(summaryData.rank) }} <small>von {{ chf(summaryData.count) }}</small></span
          >
        </div>
        <p class="s2">
          <span
            ><i style="background: var(--c2)" /><b>{{ chf(summaryData.cheaper) }}</b>
            günstiger</span
          >
          <span
            ><i style="background: var(--c4); box-shadow: inset 0 0 0 1px var(--ink-3)" /><b>{{
              chf(summaryData.same)
            }}</b>
            gleich</span
          >
          <span
            ><i style="background: var(--c6)" /><b>{{ chf(summaryData.dearer) }}</b> teurer</span
          >
        </p>
      </template>
      <template v-else>
        <div class="s1">
          <h2>Wo wohnst du?</h2>
          <button class="btn pri" type="button" @pointerdown.stop @click="store.openInputs(true)">
            Wohnort wählen
          </button>
        </div>
        <p class="s2">Die Karte vergleicht bis dahin mit dem Schweizer Median.</p>
      </template>
    </div>
    <KarteRanking />
    <div ref="detail" class="sheet-detail">
      <KarteDetail
        v-if="showDetail && store.selectedDetail.value"
        :detail="store.selectedDetail.value"
        context="sheet"
      />
    </div>
  </aside>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';

/**
 * Card with the ranking. On small screens it is a non-modal bottom sheet over the map with
 * three positions (peek, half, full); a selection turns it into the detail of that place.
 */
const store = useTaxMapStore();
const sheet = ref<HTMLElement>();
const summary = ref<HTMLElement>();
const detail = ref<HTMLElement>();

const summaryData = computed(() => store.model.value?.summary);
const showDetail = computed(() => store.isMobile.value && store.selectedDetail.value !== undefined);
const grabLabel = computed(() =>
  store.sheet.state === 'detail' && !showDetail.value
    ? 'Rangliste öffnen'
    : {
        peek: 'Rangliste öffnen',
        half: 'Rangliste ganz öffnen',
        full: 'Rangliste verkleinern',
        detail: 'Details'
      }[store.sheet.state]
);

const workHeight = () =>
  sheet.value?.parentElement?.parentElement?.clientHeight ?? window.innerHeight;
const snapHeight = (state: 'peek' | 'half' | 'full' | 'detail') => {
  const work = workHeight();
  // the summary has no height while the detail hides it
  if (state === 'peek') return 24 + (summary.value?.offsetHeight || 74);
  if (state === 'full') return work - 58;
  if (state === 'detail') return Math.min(work - 110, (detail.value?.scrollHeight ?? 320) + 24);
  return Math.round(work * 0.44);
};
const order = ['peek', 'half', 'full'] as const;
/** Position of the ranking before a detail was opened: closing the detail goes back to it */
let previous: (typeof order)[number] = 'half';

const apply = (state = store.sheet.state) => {
  if (!store.isMobile.value) return;
  // the detail position only exists while a detail is shown: never a sheet without content
  if (state === 'detail' && !showDetail.value) state = previous;
  store.sheet.state = state;
  store.sheet.height = snapHeight(state);
};

/** The handle always opens the ranking: peek -> half -> full -> peek */
const cycle = () => {
  if (store.sheet.state === 'detail') {
    if (!showDetail.value) apply(previous);
    return;
  }
  apply(order[(order.indexOf(store.sheet.state) + 1) % order.length]);
};

/* ───── drag ───── */
let drag: { y: number; height: number; moved: boolean } | undefined;
const onDragStart = (event: PointerEvent) => {
  if (!store.isMobile.value) return;
  drag = { y: event.clientY, height: store.sheet.height, moved: false };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
};
const onDragMove = (event: PointerEvent) => {
  if (!drag) return;
  const dy = drag.y - event.clientY;
  if (Math.abs(dy) > 4 && !drag.moved) {
    drag.moved = true;
    store.sheet.dragging = true;
  }
  if (drag.moved) store.sheet.height = Math.max(72, Math.min(workHeight() - 58, drag.height + dy));
};
const onDragEnd = () => {
  if (!drag) return;
  const { moved } = drag;
  drag = undefined;
  store.sheet.dragging = false;
  const height = store.sheet.height;
  if (store.sheet.state === 'detail') {
    if (!showDetail.value) return cycle();
    // dragging the detail down closes it
    if (moved && height < snapHeight('detail') - 60) store.select(null);
    else apply('detail');
    return;
  }
  if (!moved) return cycle();
  const nearest = [...order].sort(
    (a, b) => Math.abs(snapHeight(a) - height) - Math.abs(snapHeight(b) - height)
  )[0];
  apply(nearest);
};

/* ───── lifecycle ───── */
watch(showDetail, async (show) => {
  if (!store.isMobile.value) return;
  if (show) {
    if (store.sheet.state !== 'detail') previous = store.sheet.state;
    await nextTick();
    if (showDetail.value) apply('detail');
  } else if (store.sheet.state === 'detail') {
    // after the update of the DOM: the summary and the list are back and have their height;
    // the list restores its scroll offset itself (Ranking)
    await nextTick();
    if (!showDetail.value) apply(previous);
  }
});
// another place or new numbers: the detail may have another height
watch(
  () => [store.selectedDetail.value, store.result.value] as const,
  async () => {
    if (store.sheet.state !== 'detail') return;
    await nextTick();
    // the detail may have been closed meanwhile: do not go back to the detail position
    if (showDetail.value && store.sheet.state === 'detail') apply('detail');
  }
);
watch(
  () => store.sheet.state,
  (state) => apply(state)
);
watch([store.isMobile, store.ready], async () => {
  await nextTick();
  apply(showDetail.value ? 'detail' : store.sheet.state === 'detail' ? 'half' : store.sheet.state);
});

const onResize = () => apply();
onMounted(() => {
  apply();
  window.addEventListener('resize', onResize);
});
onBeforeUnmount(() => window.removeEventListener('resize', onResize));
</script>
