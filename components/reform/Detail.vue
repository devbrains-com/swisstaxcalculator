<template>
  <div class="detail kdetail hdetail ydetail">
    <div class="d-head">
      <img
        class="d-arms"
        :src="`/wappen/${detail.item.canton.toLowerCase()}.svg`"
        :alt="`Wappen des Kantons ${cantonName(detail.item.canton)}`"
        width="30"
        height="36"
        loading="lazy"
        decoding="async"
      />
      <div class="d-title">
        <span class="micro">{{ previous ?? eyebrow }}</span>
        <h3 class="d-name">{{ detail.item.name }}</h3>
      </div>
      <button class="d-close" type="button" aria-label="Schliessen" @click="store.closeDetail()">
        <KarteIcon name="close" />
      </button>
    </div>

    <!-- municipality: both sets of rules by recipient, their difference, and the rows behind -->
    <div v-if="detail.kind === 'g'" class="dcard-body">
      <div class="d-total">
        <strong class="num"><small>CHF</small>{{ signed(detail.item.value) }}</strong>
        <span class="pill" :class="tone"
          ><i aria-hidden="true">{{ sign }}</i
          >{{ pill }}</span
        >
      </div>
      <JahreTable
        v-if="places"
        :name="detail.item.name"
        from="Heute"
        :to="`Ab ${store.reformYear.value}`"
        :parts="places"
      />
      <ReformRows :bfs="detail.item.id" />

      <div v-if="!detail.isHome" class="d-act">
        <button class="btn pri" type="button" @click="setHome">Als Wohnort setzen</button>
      </div>
    </div>

    <!-- canton: the median of its municipalities, and how far they are apart -->
    <div v-else class="dcard-body">
      <div class="d-total">
        <strong class="num"><small>CHF</small>{{ signed(detail.item.value) }}</strong>
        <span class="pill" :class="tone"
          ><i aria-hidden="true">{{ sign }}</i
          >{{ pill }}</span
        >
      </div>
      <p class="d-what">Median der {{ detail.aggregate.count }} Gemeinden, pro Jahr</p>
      <div class="parts kparts" role="group" aria-label="Woraus die Veränderung besteht">
        <div>
          <b>Bund</b><span>überall gleich</span
          ><b class="num">{{ signed(store.bundDiff.value) }}</b>
        </div>
        <div>
          <b>Kanton, Gemeinde</b><span />
          <b class="num">{{ range(local(detail.low.total), local(detail.high.total)) }}</b>
        </div>
      </div>
      <ul class="range">
        <li v-for="place in named" :key="place.label">
          <button
            type="button"
            :title="`${place.place.name} anzeigen`"
            @click="store.showPlace(place.place.id)"
          >
            <span class="micro">{{ place.label }}</span>
            <b class="num">{{ signed(place.place.total) }}</b>
            <span>{{ place.place.name }}</span>
          </button>
        </li>
      </ul>

      <div class="d-act">
        <template v-if="framed">
          <button class="btn" type="button" @click="store.focusCanton(null)">Ganze Schweiz</button>
          <button class="btn" type="button" @click="toCantons">Kantone</button>
        </template>
        <button
          v-else
          class="btn pri"
          type="button"
          @click="store.showMunicipalitiesOf(detail.item.canton)"
        >
          Gemeinden anzeigen
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Detail } from '~/lib/steuerkarte/detailOf';
import { cantonName, cantonNumber } from '~/lib/steuerkarte/cantons';
import { compareIsAbout, compareNeutralText } from '~/lib/steuerkarte/compare';
import { signed } from '~/lib/steuerkarte/format';

/**
 * Detail card of the map of the imputed rental value: what the household pays in a municipality
 * under today's rules and under those of 2029, by recipient, the difference of each line and the
 * rows of the taxable income that change (ReformRows). A canton shows the median of its
 * municipalities and how far they are apart.
 */
const props = defineProps<{ detail: Detail }>();
const store = useReformMapStore();
/** «Letzte Berechnung · …» while the result on screen is a previous one */
const previous = usePreviousResult();

const eyebrow = computed(() => {
  const d = props.detail;
  if (d.kind === 'k') return d.isHome ? 'Dein Kanton' : 'Kanton';
  return d.isHome ? `Dein Wohnort · Kanton ${d.cantonName}` : `Gemeinde · Kanton ${d.cantonName}`;
});

/** Both sets of rules in the municipality by recipient */
const places = computed(() =>
  props.detail.kind === 'g' ? store.partsOf(props.detail.item.id) : undefined
);

/**
 * The side of the difference in a few words: "tiefer als heute", inside the neutral band "etwa
 * gleich" with the band, "gleich wie heute" for exactly CHF 0 only
 */
const breaks = computed(() => store.model.value?.breaks ?? { band: 0 });
const value = computed(() => props.detail.item.value);
const about = computed(() => compareIsAbout(value.value, breaks.value));
const pill = computed(() => {
  if (about.value) return compareNeutralText(breaks.value);
  const rounded = Math.round(value.value);
  return rounded === 0 ? 'gleich wie heute' : `${rounded > 0 ? 'höher' : 'tiefer'} als heute`;
});
const sign = computed(() => {
  if (about.value) return '≈';
  const rounded = Math.round(value.value);
  return rounded > 0 ? '+' : rounded < 0 ? '−' : '=';
});
/** The colour of the class on the map (class 4: about no difference) */
const tone = computed(() => {
  const { cls } = props.detail.item;
  return cls > 4 ? 'dear' : cls < 4 ? 'cheap' : 'same';
});

/* ───── canton ───── */
/** The part of a change that is not federal tax */
const local = (total: number) => total - store.bundDiff.value;
const range = (low: number, high: number) =>
  Math.round(low) === Math.round(high) ? signed(low) : `${signed(low)} bis ${signed(high)}`;
/** The canton is framed in the municipality view ("Gemeinden anzeigen") */
const framed = computed(
  () =>
    props.detail.kind === 'k' &&
    store.view.value === 'g' &&
    store.cantonFilter.value === props.detail.item.canton
);
const named = computed(() =>
  props.detail.kind === 'k'
    ? [
        { label: 'Tiefste', place: props.detail.low },
        // the headline is the median of all municipalities (between two of them if their number
        // is even); this is the municipality next to it
        { label: 'Nahe am Median', place: props.detail.mid },
        { label: 'Höchste', place: props.detail.high }
      ]
    : []
);
const toCantons = () => {
  const canton = props.detail.item.canton;
  store.setView('k');
  nextTick(() => store.select(cantonNumber(canton), 'search'));
};

/* ───── actions ───── */
const setHome = () => {
  store.setHome(props.detail.item.id);
  if (store.isMobile.value) store.select(null);
};
</script>
