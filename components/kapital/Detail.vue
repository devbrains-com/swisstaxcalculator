<template>
  <div class="detail kdetail">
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

    <!-- municipality -->
    <div v-if="detail.kind === 'g'" class="dcard-body">
      <div class="d-ranks">
        <span
          class="rchip num"
          :title="`Rang ${detail.cantonRank} von ${detail.cantonCount} Gemeinden im Kanton`"
          ><b>#{{ chf(detail.cantonRank) }}</b> von {{ chf(detail.cantonCount) }} in
          {{ detail.item.canton }}</span
        >
        <span
          class="rchip num"
          :title="`Rang ${detail.item.rank} von ${detail.count} Gemeinden der Schweiz`"
          ><b>#{{ chf(detail.item.rank) }}</b> in CH</span
        >
      </div>

      <div class="d-total">
        <strong class="num"><small>CHF</small>{{ chf(detail.item.value) }}</strong>
        <span>
          einmalig<template v-if="detail.effectiveRate !== undefined">
            · <b class="num">{{ percent(detail.effectiveRate) }} %</b> vom Kapital</template
          >
        </span>
      </div>

      <span class="pill" :class="pill.kind"
        ><i aria-hidden="true">{{ pill.sign }}</i
        >{{ pill.text }}<em v-if="pill.extra">{{ pill.extra }}</em></span
      >

      <div class="parts kparts" role="group" aria-label="Woraus die Steuer besteht">
        <div v-for="part in parts" :key="part.key">
          <b>{{ part.label }}</b>
          <span v-if="part.key === 'bund'"
            >überall gleich
            <KarteInfo label="Erklärung: Bundessteuer" title="Bundessteuer">
              <p><b>Ein Fünftel des normalen Tarifs</b>, höchstens 2,3 % des Kapitals.</p>
              <p>Überall gleich. Darum färbt sie die Karte nie.</p>
            </KarteInfo>
          </span>
          <span v-else-if="part.key === 'canton' && method"
            >{{ method[0] }}
            <KapitalMethod :canton="detail.item.canton" />
          </span>
          <span v-else />
          <b class="num">{{ chf(part.value) }}</b>
        </div>
      </div>

      <div v-if="years > 1 && yearly" class="d-split">
        <span>{{ years }} Bezüge à {{ payout }}</span>
        <span v-if="yearly.even"
          >je <b>CHF {{ chf(yearly.taxes[0]) }}</b></span
        >
        <!-- the years are not taxed alike: the average says so, each year is listed -->
        <template v-else>
          <span
            >Ø <b>CHF {{ chf(yearly.average) }}</b> pro Jahr</span
          >
          <ol class="d-years" aria-label="Steuern pro Jahr">
            <li v-for="(tax, index) in yearly.taxes" :key="index">
              <span>Jahr {{ index + 1 }}</span>
              <b class="num">{{ chf(tax) }}</b>
            </li>
          </ol>
        </template>
      </div>
      <p v-if="provisional" class="d-warn">
        <KapitalMethod :canton="detail.item.canton" label="Hinweis zum Kanton Schwyz" />
        <span>Schwyz veranlagt vorläufig noch nach altem, höherem Tarif.</span>
      </p>

      <div class="d-act k-act">
        <a class="btn" href="#staffelung" @click="toPlan"><KarteIcon name="steps" />Staffeln</a>
        <button
          v-if="!detail.isHome"
          class="btn"
          type="button"
          :aria-pressed="compared"
          :disabled="!compared && store.compare.value.length >= MAX_COMPARE"
          :title="compared ? 'Aus dem Vergleich entfernen' : `Zum Vergleich (max. ${MAX_COMPARE})`"
          @click="store.toggleCompare(detail.item.id)"
        >
          <KarteIcon :name="compared ? 'check' : 'plus'" />
          {{ compared ? 'Im Vergleich' : 'Vergleich' }}
        </button>
        <button v-if="!detail.isHome" class="btn pri wide" type="button" @click="setHome">
          Als Wohnort setzen
        </button>
      </div>
    </div>

    <!-- canton: the median of its municipalities against the residence, and its range -->
    <div v-else class="dcard-body">
      <div class="micro d-h first">Was hier verglichen wird · CHF einmalig</div>
      <div class="vs">
        <div>
          <span class="who"
            ><b>Median der {{ detail.aggregate.count }} Gemeinden</b>Kanton {{ detail.item.name }} ·
            {{ range(detail.low.total, detail.high.total) }}</span
          >
          <strong class="num">{{ chf(detail.item.value) }}</strong>
        </div>
        <div>
          <span v-if="store.homeName.value" class="who"
            ><b>Dein Wohnort {{ store.homeName.value }}</b
            >{{
              detail.home
                ? `Rang ${detail.home.rank} von ${detail.aggregate.count} im Kanton`
                : `Kanton ${homeCantonName}`
            }}</span
          >
          <span v-else class="who"><b>Schweizer Median</b>aller Gemeinden</span>
          <strong class="num">{{ chf(store.model.value?.reference ?? 0) }}</strong>
        </div>
        <div class="res">
          <span class="pill" :class="pill.kind"
            ><i aria-hidden="true">{{ pill.sign }}</i
            >{{ pill.text }}<em v-if="pill.extra">{{ pill.extra }}</em></span
          >
        </div>
      </div>

      <div class="parts kparts" role="group" aria-label="Woraus die Steuer besteht">
        <div>
          <b>Bund</b><span>überall gleich</span><b class="num">{{ chf(detail.bund) }}</b>
        </div>
        <div>
          <b>Kanton</b
          ><span v-if="method"
            >{{ method[0] }}
            <KapitalMethod :canton="detail.item.canton" />
          </span>
          <span v-else />
          <b class="num">{{ range(detail.cantonTax[0], detail.cantonTax[1]) }}</b>
        </div>
        <div>
          <b>Gemeinde</b><span>je nach Gemeinde</span
          ><b class="num">{{ range(detail.parts[0], detail.parts[detail.parts.length - 1]) }}</b>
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
            <b class="num">{{ chf(place.place.total) }}</b>
            <span>{{ place.place.name }}</span>
          </button>
        </li>
      </ul>
      <p v-if="provisional" class="d-warn">
        <KapitalMethod :canton="detail.item.canton" label="Hinweis zum Kanton Schwyz" />
        <span>Schwyz veranlagt vorläufig noch nach altem, höherem Tarif.</span>
      </p>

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
import {
  capitalMethods,
  payoutText,
  PROVISIONAL_CANTON,
  yearlyTaxes
} from '~/lib/steuerkarte/capital';
import { cantonName, cantonNumber } from '~/lib/steuerkarte/cantons';
import { MAX_COMPARE, percent } from '~/lib/steuerkarte/detail';
import { chf, chfAbs } from '~/lib/steuerkarte/format';

/**
 * Detail card of the capital map: the tax of one withdrawal plan in a municipality (or the median
 * of a canton), once and in percent of the capital, by recipient. The method of the canton is
 * named in two words, the rule is behind its info button.
 */
const props = defineProps<{ detail: Detail }>();
const store = useCapitalMapStore();
/** «Letzte Berechnung · 60/40» while the result on screen is a previous one */
const previous = usePreviousResult();

const eyebrow = computed(() => {
  const d = props.detail;
  if (d.kind === 'k')
    return `${d.isHome ? 'Dein Kanton' : 'Kanton'} · Rang ${d.item.rank} von ${d.count}`;
  return d.isHome ? `Dein Wohnort · Kanton ${d.cantonName}` : `Gemeinde · Kanton ${d.cantonName}`;
});

const method = computed(() => capitalMethods[props.detail.item.canton]);
const provisional = computed(() => props.detail.item.canton === PROVISIONAL_CANTON);

/** The staggering of the result on the card (not the one being requested) */
const years = computed(() => store.capital.value?.years ?? 1);
const payout = computed(() =>
  payoutText(store.capital.value?.payouts[years.value - 1] ?? [], chf, 'CHF ')
);
/** The taxes of each year here: alike, or an average with the years listed */
const yearly = computed(() =>
  props.detail.kind === 'g' ? yearlyTaxes(store.yearlyOf(props.detail.item.id) ?? []) : undefined
);

// federal, cantonal and municipal tax always, the church tax where there is one
const parts = computed(() =>
  props.detail.kind === 'g'
    ? props.detail.parts.filter(
        (part) =>
          ['bund', 'canton', 'city'].includes(part.key) ||
          (part.key === 'church' && part.value !== 0)
      )
    : []
);

const pill = computed(() => {
  const { item } = props.detail;
  const home = store.homeName.value;
  if (props.detail.kind === 'g' && props.detail.isHome)
    return { kind: 'same', sign: '●', text: 'Dein Wohnort beim Bezug', extra: '' };
  const than = home ? `in ${home}` : 'der Median';
  if (item.cls === 4) return { kind: 'same', sign: '=', text: 'Etwa gleich', extra: `wie ${than}` };
  return item.diff < 0
    ? { kind: 'cheap', sign: '−', text: `CHF ${chfAbs(item.diff)} weniger`, extra: `als ${than}` }
    : { kind: 'dear', sign: '+', text: `CHF ${chfAbs(item.diff)} mehr`, extra: `als ${than}` };
});

/* ───── canton ───── */
const homeCantonName = computed(() =>
  store.homeCanton.value ? cantonName(store.homeCanton.value) : ''
);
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
        { label: 'Günstigste', place: props.detail.low },
        { label: 'Median', place: props.detail.mid },
        { label: 'Teuerste', place: props.detail.high }
      ]
    : []
);
const range = (low: number, high: number) =>
  low === high ? chf(low) : `${chf(low)} – ${chf(high)}`;
const toCantons = () => {
  const canton = props.detail.item.canton;
  store.setView('k');
  nextTick(() => store.select(cantonNumber(canton), 'search'));
};

/* ───── actions ───── */
const compared = computed(() => store.isCompared(props.detail.item.id));
const setHome = () => {
  store.setHome(props.detail.item.id);
  if (store.isMobile.value) store.select(null);
};
/** "Staffeln": to the section below the map (the place stays selected: it is a row there) */
const toPlan = (event: Event) => {
  event.preventDefault();
  document.getElementById('staffelung')?.scrollIntoView({
    behavior: store.reducedMotion.value ? 'auto' : 'smooth',
    block: 'start'
  });
};
</script>
