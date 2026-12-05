<template>
  <div class="legend">
    <div class="lg-words">
      <span>← günstiger</span>
      <span class="lg-du">{{ model && !model.referenceIsMedian ? 'Du' : 'Median' }}</span>
      <span>teurer →</span>
    </div>
    <div class="lg-bar" role="group" aria-label="Klassen der Karte">
      <button
        v-for="cls in classes"
        :key="cls"
        type="button"
        :class="[`c${cls}`, { on: store.highlightClass.value === cls }]"
        :aria-label="`${counts[cls]} ${unit}: ${classText(cls)}`"
        :aria-pressed="store.highlightClass.value === cls"
        @pointerenter="onEnter($event, cls)"
        @pointerleave="onLeave($event)"
        @focus="store.highlightClass.value = cls"
        @blur="store.highlightClass.value = 0"
        @click="onClick($event, cls)"
      >
        <em>{{ model ? chf(counts[cls]) : '' }}</em>
        <i :style="{ height: barHeight(cls) }" />
      </button>
    </div>
    <div class="lg-ticks num" aria-hidden="true">
      <span v-for="(tick, i) in ticks" :key="i" :style="{ left: `${((i + 1) / 7) * 100}%` }">{{
        tick
      }}</span>
    </div>
  </div>
  <div class="lg-read">
    <span class="lg-t"
      >{{ title }}
      <KarteInfo label="Erklärung: Legende" title="Legende">
        <p>
          Balkenhöhe = Anzahl {{ unit }} in der Klasse. Fahr über eine Klasse oder tipp sie an: Die
          Karte hebt sie hervor.
        </p>
        <p v-if="store.view.value === 'k'">
          Kantone zeigen den Median ihrer Gemeinden. Jede Gemeinde zählt gleich.
        </p>
        <p v-if="store.result.value">
          Die Bundessteuer (CHF {{ chf(store.result.value.bund) }}) ist überall gleich und färbt die
          Karte nie.
        </p>
        <p v-if="capital">Bund: ein Fünftel des normalen Tarifs, höchstens 2,3 % des Kapitals.</p>
      </KarteInfo>
    </span>
    <!-- always one line: nothing moves when a class is highlighted -->
    <p v-if="store.highlightClass.value && model">
      <b>{{ chf(counts[store.highlightClass.value]) }} {{ unit }}:</b>
      {{ classText(store.highlightClass.value) }}
    </p>
    <p v-else>Balkenhöhe = Anzahl {{ unit }}</p>
  </div>
</template>

<script setup lang="ts">
import { chf, signed } from '~/lib/steuerkarte/format';

const store = useMapStore();
/** The capital map shows a tax that is paid once */
const capital = store.kind === 'capital';
const classes = [1, 2, 3, 4, 5, 6, 7];

const model = computed(() => store.model.value);
const counts = computed(() => store.viewModel.value?.counts ?? [0, 0, 0, 0, 0, 0, 0, 0]);
const unit = computed(() => (store.view.value === 'k' ? 'Kantone' : 'Gemeinden'));
const breaks = computed(() => model.value?.breaks ?? { band: 100, mid: 2500, outer: 5000 });

const ticks = computed(() => {
  const { band, mid, outer } = breaks.value;
  return model.value
    ? [-outer, -mid, -band, band, mid, outer].map(signed)
    : ['', '', '', '', '', ''];
});
const barHeight = (cls: number) => {
  const max = Math.max(1, ...counts.value);
  return `${(model.value ? 10 + (20 * counts.value[cls]) / max : 10).toFixed(1)}px`;
};
const classText = (cls: number) => {
  const { band, mid, outer } = breaks.value;
  return [
    '',
    `mehr als CHF ${chf(outer)} günstiger`,
    `CHF ${chf(mid)} bis ${chf(outer)} günstiger`,
    `CHF ${chf(band)} bis ${chf(mid)} günstiger`,
    `etwa gleich (±CHF ${chf(band)})`,
    `CHF ${chf(band)} bis ${chf(mid)} teurer`,
    `CHF ${chf(mid)} bis ${chf(outer)} teurer`,
    `mehr als CHF ${chf(outer)} teurer`
  ][cls];
};
const title = computed(() => {
  const reference = store.homeName.value ?? 'zum Schweizer Median';
  return `Differenz ${store.homeName.value ? `zu ${reference}` : reference}, ${capital ? 'CHF einmalig' : 'CHF pro Jahr'}`;
});

const onEnter = (event: PointerEvent, cls: number) => {
  if (event.pointerType === 'mouse') store.highlightClass.value = cls;
};
const onLeave = (event: PointerEvent) => {
  if (event.pointerType === 'mouse') store.highlightClass.value = 0;
};
// touch: tap toggles the highlight
const onClick = (event: MouseEvent, cls: number) => {
  const touch =
    (event as PointerEvent).pointerType && (event as PointerEvent).pointerType !== 'mouse';
  if (touch) store.highlightClass.value = store.highlightClass.value === cls ? 0 : cls;
};
</script>
