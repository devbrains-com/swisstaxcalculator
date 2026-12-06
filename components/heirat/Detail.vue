<template>
  <div class="detail kdetail hdetail">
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
        <span class="micro">{{ eyebrow }}</span>
        <h3 class="d-name">{{ detail.item.name }}</h3>
      </div>
      <button class="d-close" type="button" aria-label="Schliessen" @click="store.closeDetail()">
        <KarteIcon name="close" />
      </button>
    </div>

    <!-- municipality: both ways of living by recipient, and their difference -->
    <div v-if="detail.kind === 'g'" class="dcard-body">
      <div class="d-total">
        <strong class="num"><small>CHF</small>{{ signed(detail.item.value) }}</strong>
        <span class="pill" :class="tone"
          ><i aria-hidden="true">{{ sign }}</i
          >{{ word }}</span
        >
      </div>

      <table v-if="places" class="htable num">
        <caption class="sr-only">
          Steuern pro Jahr in
          {{
            detail.item.name
          }}: verheiratet, unverheiratet und die Differenz
        </caption>
        <thead>
          <tr>
            <td>CHF/Jahr</td>
            <th scope="col">{{ versus.a }}</th>
            <th scope="col">{{ versus.b }}</th>
            <th scope="col">Differenz</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="part in places.parts" :key="part.key">
            <th scope="row">
              {{ part.label }}
              <small v-if="part.everywhere"
                >überall gleich
                <KarteInfo label="Erklärung: Bundessteuer" title="Bundessteuer">
                  <p>
                    Die direkte Bundessteuer ist in jeder Gemeinde gleich. Dieser Teil der Differenz
                    gilt darum <b>überall</b>.
                  </p>
                  <p>Die Farben der Karte kommen von Kanton, Gemeinde und Kirche.</p>
                </KarteInfo>
              </small>
            </th>
            <td>{{ chf(part.a) }}</td>
            <td>{{ chf(part.b) }}</td>
            <td :class="side(part.diff)">{{ signed(part.diff) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{{ chf(places.total.a) }}</td>
            <td>{{ chf(places.total.b) }}</td>
            <td :class="side(places.total.diff)">{{ signed(places.total.diff) }}</td>
          </tr>
        </tfoot>
      </table>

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
          >{{ word }}</span
        >
      </div>
      <p class="d-what">Median der {{ detail.aggregate.count }} Gemeinden, pro Jahr</p>
      <div class="parts kparts" role="group" aria-label="Woraus die Differenz besteht">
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
import { chf, signed } from '~/lib/steuerkarte/format';

/**
 * Detail card of the marriage map: what the couple pays in a municipality married and unmarried,
 * by recipient, and the difference of each line (the federal one is the same everywhere). A
 * canton shows the median of its municipalities and how far they are apart.
 */
const props = defineProps<{ detail: Detail }>();
const store = useMarriageMapStore();
const versus = store.versus.words;

const eyebrow = computed(() => {
  const d = props.detail;
  if (d.kind === 'k') return d.isHome ? 'Dein Kanton' : 'Kanton';
  return d.isHome ? `Dein Wohnort · Kanton ${d.cantonName}` : `Gemeinde · Kanton ${d.cantonName}`;
});

/** Both scenarios of the municipality by recipient */
const places = computed(() =>
  props.detail.kind === 'g' ? store.partsOf(props.detail.item.id) : undefined
);

const rounded = computed(() => Math.round(props.detail.item.value));
const word = computed(() =>
  rounded.value > 0 ? versus.positive : rounded.value < 0 ? versus.negative : 'kein Unterschied'
);
const sign = computed(() => (rounded.value > 0 ? '+' : rounded.value < 0 ? '−' : '='));
/** The colour of the class on the map (class 4: about no difference) */
const tone = computed(() => {
  const { cls } = props.detail.item;
  return cls > 4 ? 'dear' : cls < 4 ? 'cheap' : 'same';
});
const side = (diff: number) => {
  const value = Math.round(diff);
  return value > 0 ? 'more' : value < 0 ? 'less' : 'zero';
};

/* ───── canton ───── */
/** The part of a difference that is not federal tax */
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
        { label: 'Median', place: props.detail.mid },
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
