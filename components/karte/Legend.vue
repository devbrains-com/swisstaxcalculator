<template>
  <div class="legend">
    <!-- small screens (the lines beside the legend are hidden there): the class that was tapped,
         in the place of the caption (compare mode: what the numbers of the scale are) or of the
         words of the scale, so nothing moves -->
    <p v-if="versus" class="lg-cap">{{ picked ?? title }}</p>
    <div class="lg-words" :class="{ picked: !versus && picked }">
      <span v-if="!versus && picked" class="lg-pick">{{ picked }}</span>
      <span>← {{ versus ? versus.negative : 'günstiger' }}</span>
      <span class="lg-du">{{
        versus ? '0' : model && !model.referenceIsMedian ? 'Du' : 'Median'
      }}</span>
      <span>{{ versus ? versus.positive : 'teurer' }} →</span>
    </div>
    <div class="lg-bar" role="group" aria-label="Klassen der Karte">
      <button
        v-for="cls in classes"
        :key="cls"
        type="button"
        :class="[`c${cls}`, { on: store.highlightClass.value === cls }]"
        :aria-label="`${counts[cls]} ${unitOf(counts[cls])}: ${classText(cls)}`"
        :aria-pressed="store.highlightClass.value === cls"
        @pointerdown="onTouch"
        @pointerup="onTouch"
        @pointerenter="onEnter($event, cls)"
        @pointerleave="onLeave($event)"
        @focus="onFocus(cls)"
        @blur="onBlur"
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
        <p v-if="versus && store.result.value">
          Null ist die Mitte: {{ versus.a }} und {{ versus.b }} kosten gleich viel.
          {{ neutralText }}: höchstens CHF {{ chf(breaks.band) }} Unterschied.
        </p>
        <p v-if="versus && store.result.value">
          Der Bundesanteil ({{ signed(store.result.value.bund) }}) ist für diesen Haushalt in jeder
          Gemeinde gleich<template v-if="store.versus?.federalExcept?.value"
            >, ausser {{ store.versus.federalExcept.value }}</template
          >. Die Kartenfarbe enthält ihn.
        </p>
        <p v-else-if="store.result.value">
          Die Bundessteuer (CHF {{ chf(store.result.value.bund) }}) ist überall gleich und färbt die
          Karte nie.
        </p>
        <p v-if="capital">Bund: ein Fünftel des normalen Tarifs, höchstens 2,3 % des Kapitals.</p>
      </KarteInfo>
    </span>
    <!-- always one line: nothing moves when a class is highlighted -->
    <p v-if="store.highlightClass.value && model">
      <b
        >{{ chf(counts[store.highlightClass.value]) }}
        {{ unitOf(counts[store.highlightClass.value]) }}:</b
      >
      {{ classText(store.highlightClass.value) }}
    </p>
    <p v-else>Balkenhöhe = Anzahl {{ unit }}</p>
  </div>
</template>

<script setup lang="ts">
import { compareNeutralText } from '~/lib/steuerkarte/compare';
import { chf, signed } from '~/lib/steuerkarte/format';

const store = useMapStore();
/** The capital map shows a tax that is paid once */
const capital = store.kind === 'capital';
const classes = [1, 2, 3, 4, 5, 6, 7];

const model = computed(() => store.model.value);
const counts = computed(() => store.viewModel.value?.counts ?? [0, 0, 0, 0, 0, 0, 0, 0]);
const unit = computed(() => (store.view.value === 'k' ? 'Kantone' : 'Gemeinden'));
/** "1 Kanton", "8 Kantone" */
const unitOf = (count: number) =>
  count === 1 ? (store.view.value === 'k' ? 'Kanton' : 'Gemeinde') : unit.value;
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
/** Compare mode: the map shows a − b of two scenarios, centred on 0 */
const versus = computed(() => store.versus?.words);
const classText = (cls: number) => {
  const { band, mid, outer } = breaks.value;
  const v = versus.value;
  if (v) {
    const side = cls < 4 ? v.negative : v.positive;
    const range = [
      '',
      `über CHF ${chf(outer)}`,
      `CHF ${chf(mid)} bis ${chf(outer)}`,
      `CHF ${chf(band)} bis ${chf(mid)}`
    ][cls < 4 ? cls : 8 - cls];
    if (cls === 4) return compareNeutralText(breaks.value);
    // "Heiratsstrafe über CHF 3’000", "über CHF 3’000 höher"
    return v.adjective ? `${range} ${side}` : `${side} ${range}`;
  }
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
const neutralText = computed(() => {
  const text = compareNeutralText(breaks.value);
  return text.charAt(0).toUpperCase() + text.slice(1);
});
const title = computed(() => {
  // compare mode: what the difference is; a canton is the median of its municipalities
  if (versus.value)
    return `${versus.value.caption}${store.view.value === 'k' ? ' · Median je Kanton' : ''}`;
  const reference = store.homeName.value ?? 'zum Schweizer Median';
  return `Differenz ${store.homeName.value ? `zu ${reference}` : reference}, ${capital ? 'CHF einmalig' : 'CHF pro Jahr'}`;
});

/** Small screens: the highlighted class in words ("8 Kantone: etwa gleich (±CHF 20)") */
const picked = computed(() => {
  const cls = store.highlightClass.value;
  return cls && model.value
    ? `${chf(counts.value[cls])} ${unitOf(counts.value[cls])}: ${classText(cls)}`
    : undefined;
});

/*
 * Who highlights a class: the mouse while it is over it, the keyboard while the focus is on it,
 * a tap until the next tap. A tap also focuses the button (before its click): that focus is not
 * the keyboard's, or the click that follows would switch the class off again.
 */
/** Time of the last touch on a class (pointerdown, pointerup) */
let touchedAt = -Infinity;
/** The highlight is the one of the keyboard focus: it goes with the focus */
let byFocus = false;
const isTouch = (event: PointerEvent) => !!event.pointerType && event.pointerType !== 'mouse';
const onTouch = (event: PointerEvent) => {
  if (isTouch(event)) touchedAt = performance.now();
};
const onEnter = (event: PointerEvent, cls: number) => {
  if (event.pointerType === 'mouse') store.highlightClass.value = cls;
};
const onLeave = (event: PointerEvent) => {
  if (event.pointerType === 'mouse') store.highlightClass.value = 0;
};
const onFocus = (cls: number) => {
  // the focus of a tap: the click decides
  if (performance.now() - touchedAt < 1000) return;
  byFocus = true;
  store.highlightClass.value = cls;
};
const onBlur = () => {
  if (!byFocus) return;
  byFocus = false;
  store.highlightClass.value = 0;
};
// touch: a tap toggles the highlight, and it stays when the focus moves on
const onClick = (event: MouseEvent, cls: number) => {
  if (!isTouch(event as PointerEvent) && performance.now() - touchedAt >= 1000) return;
  touchedAt = -Infinity;
  byFocus = false;
  store.highlightClass.value = store.highlightClass.value === cls ? 0 : cls;
};
</script>
