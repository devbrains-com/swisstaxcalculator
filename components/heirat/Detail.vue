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
        <span class="micro">{{ previous ?? eyebrow }}</span>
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
          >{{ pill }}</span
        >
      </div>
      <!-- inside the neutral band: the small difference in words -->
      <p v-if="about" class="d-what">{{ aboutText }}</p>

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
              <small v-if="part.key === 'bund'"
                >{{ federalLabel(part.except) }}
                <KarteInfo label="Erklärung: Bundessteuer" title="Bundessteuer">
                  <p v-if="part.everywhere">
                    Der Bundesanteil ist für diesen Haushalt in jeder Gemeinde gleich. Die
                    Kartenfarbe enthält ihn.
                  </p>
                  <!-- a canton with a practice of its own for the federal tax (TI) -->
                  <p v-else>
                    Der Bundesanteil ist für diesen Haushalt überall gleich, ausser
                    {{ store.federalExcept.value }}: Dort gehen die Kinderabzüge auch beim Bund ganz
                    an die Person mit Einkommen. Die Kartenfarbe enthält ihn.
                  </p>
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
          >{{ pill }}</span
        >
      </div>
      <p class="d-what">
        Median der {{ detail.aggregate.count }} Gemeinden, pro Jahr<template v-if="about"
          >: {{ aboutText }}</template
        >
      </p>
      <div class="parts kparts" role="group" aria-label="Woraus die Differenz besteht">
        <div>
          <b>Bund</b><span>{{ federalLabel(cantonFederal) }}</span
          ><b class="num">{{ signed(cantonBund) }}</b>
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
import {
  compareAmountText,
  compareIsAbout,
  compareNeutralText,
  compareWord,
  federalLabel
} from '~/lib/steuerkarte/compare';
import { chf, signed } from '~/lib/steuerkarte/format';

/**
 * Detail card of the marriage map: what the couple pays in a municipality married and unmarried,
 * by recipient, and the difference of each line (the federal one is the same everywhere). A
 * canton shows the median of its municipalities and how far they are apart.
 */
const props = defineProps<{ detail: Detail }>();
const store = useMarriageMapStore();
/** «Letzte Berechnung · 60/40» while the result on screen is a previous one */
const previous = usePreviousResult();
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

/**
 * The side of the difference in a word, by the rule of the whole page (compareWord): outside the
 * neutral band the penalty or the bonus, inside it "etwa gleich" with the band and the small
 * amount in words, "kein Unterschied" for exactly CHF 0 only
 */
const breaks = computed(() => store.model.value?.breaks ?? { band: 0 });
const value = computed(() => props.detail.item.value);
const about = computed(() => compareIsAbout(value.value, breaks.value));
const pill = computed(() =>
  about.value ? compareNeutralText(breaks.value) : compareWord(value.value, versus, breaks.value)
);
/** "Verheiratet CHF 13 mehr pro Jahr" */
const aboutText = computed(
  () =>
    `${versus.a.charAt(0).toUpperCase()}${versus.a.slice(1)} ${compareAmountText(value.value, versus)}`
);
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
const side = (diff: number) => {
  const value = Math.round(diff);
  return value > 0 ? 'more' : value < 0 ? 'less' : 'zero';
};

/* ───── canton ───── */
/**
 * The federal share in the canton: the one of its municipalities (the same everywhere, unless a
 * canton has a practice of its own for the federal tax)
 */
const cantonBund = computed(() =>
  props.detail.kind === 'k'
    ? (store.sharesOf(props.detail.low.id)?.bund ?? store.bundDiff.value)
    : store.bundDiff.value
);
const cantonFederal = computed(() => {
  const cantons = store.federalCantons.value;
  return cantons.length ? { cantons, here: cantons.includes(props.detail.item.canton) } : undefined;
});
/** The part of a difference that is not federal tax */
const local = (total: number) => total - cantonBund.value;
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
