<template>
  <div class="detail">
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
          pro Jahr<template v-if="detail.item.value < 0"> (Rückerstattung)</template
          ><template v-if="detail.effectiveRate !== undefined">
            · <b class="num">{{ percent(detail.effectiveRate) }} %</b> vom Bruttolohn</template
          >
        </span>
      </div>

      <span class="pill" :class="pill.kind"
        ><i aria-hidden="true">{{ pill.sign }}</i
        >{{ pill.text }}<em v-if="pill.extra">{{ pill.extra }}</em></span
      >

      <KarteBreakdown :detail="detail" />
      <p v-if="fuss" class="d-fuss num">
        <span>Steuerfuss</span>
        <template v-if="fuss.city"
          >Gemeinde <b>{{ fuss.city }} %</b> ·
        </template>
        Kanton <b>{{ fuss.canton }} %</b>
      </p>

      <!-- with a home municipality the next step is to compare, not to move -->
      <div class="d-act">
        <button
          v-if="!detail.isHome && hasHome"
          class="btn"
          :class="{ pri: !compared }"
          type="button"
          :aria-pressed="compared"
          :disabled="!compared && store.compare.value.length >= MAX_COMPARE"
          :title="compared ? 'Aus dem Vergleich entfernen' : `Zum Vergleich (max. ${MAX_COMPARE})`"
          @click="store.toggleCompare(detail.item.id)"
        >
          <KarteIcon :name="compared ? 'check' : 'plus'" />
          {{ compared ? 'Im Vergleich' : 'Vergleichen' }}
        </button>
        <button
          class="btn"
          :class="{ pri: detail.isHome || (hasHome && compared) }"
          type="button"
          title="So rechnen wir: Zeile für Zeile"
          @click="store.showCalculation(detail.item.id)"
        >
          <KarteIcon name="table" /> Details
        </button>
        <template v-if="!detail.isHome">
          <button v-if="hasHome" class="d-set" type="button" @click="setHome">
            Als Wohnort setzen
          </button>
          <template v-else>
            <button
              class="btn"
              type="button"
              :aria-pressed="compared"
              :disabled="!compared && store.compare.value.length >= MAX_COMPARE"
              :title="
                compared ? 'Aus dem Vergleich entfernen' : `Zum Vergleich (max. ${MAX_COMPARE})`
              "
              @click="store.toggleCompare(detail.item.id)"
            >
              <KarteIcon :name="compared ? 'check' : 'plus'" />
              {{ compared ? 'Im Vergleich' : 'Vergleichen' }}
            </button>
            <button class="btn pri wide" type="button" @click="setHome">Als Wohnort setzen</button>
          </template>
        </template>
      </div>
    </div>

    <!-- canton: what is compared, what the taxes consist of, the range of its municipalities -->
    <div v-else class="dcard-body">
      <div class="micro d-h first">Was hier verglichen wird · CHF pro Jahr</div>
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

      <div class="parts" role="group" aria-label="Woraus die Steuer besteht">
        <div>
          <b>Bund</b><span>überall gleich</span><b class="num">{{ chf(detail.bund) }}</b>
        </div>
        <div>
          <b>Kanton</b
          ><span>{{
            cantonFuss
              ? `Steuerfuss ${cantonFuss.canton} %`
              : detail.cantonTax[0] === detail.cantonTax[1]
                ? 'im ganzen Kanton gleich'
                : 'je nach Gemeinde'
          }}</span
          ><b class="num">{{ range(detail.cantonTax[0], detail.cantonTax[1]) }}</b>
        </div>
        <div v-if="detail.personal">
          <b>Personalsteuer</b><span>fester Betrag</span
          ><b class="num">{{ chf(detail.personal) }}</b>
        </div>
        <div>
          <b>Gemeinde</b
          ><span
            >{{ cantonFuss?.city ? `Steuerfuss ${cantonFuss.city} %` : 'je nach Gemeinde'
            }}{{ churchNote }}</span
          ><b class="num">{{ range(detail.parts[0], detail.parts[detail.parts.length - 1]) }}</b>
        </div>
      </div>
      <div class="strip" aria-hidden="true">
        <i v-for="(part, i) in detail.parts" :key="i" :style="{ left: `${at(part)}%` }" />
        <i
          v-for="place in named"
          :key="place.label"
          class="k"
          :style="{ left: `${at(place.place.part)}%` }"
        />
        <u v-if="detail.home" :style="{ left: `${at(detail.home.part)}%` }">Du</u>
      </div>
      <ul class="range">
        <li v-for="place in named" :key="place.label">
          <button
            type="button"
            :title="`${place.place.name} anzeigen`"
            @click="openMunicipality(place.place.id)"
          >
            <span class="micro">{{ place.label }}</span>
            <b class="num">{{ chf(place.place.part) }}</b>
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
import type { Detail } from '~/composables/useTaxMap';
import { cantonName, cantonNumber } from '~/lib/steuerkarte/cantons';
import { MAX_COMPARE, percent } from '~/lib/steuerkarte/detail';
import { chf, chfAbs, signed, steuerfuss } from '~/lib/steuerkarte/format';

const props = defineProps<{ detail: Detail; context: 'card' | 'sheet' }>();
const store = useTaxMapStore();

const eyebrow = computed(() => {
  const d = props.detail;
  if (d.kind === 'k')
    return `${d.isHome ? 'Dein Kanton' : 'Kanton'} · Rang ${d.item.rank} von ${d.count}`;
  return d.isHome ? `Dein Wohnort · Kanton ${d.cantonName}` : `Gemeinde · Kanton ${d.cantonName}`;
});

const reference = computed(() => store.homeName.value ?? 'der Schweizer Median');

const pill = computed(() => {
  const { item } = props.detail;
  const model = store.model.value;
  const base = model?.reference ?? 0;
  const pct = base > 0 ? Math.round((item.diff / base) * 100) : undefined;
  if (props.detail.kind === 'g' && props.detail.isHome) {
    return { kind: 'same', sign: '●', text: 'Dein Wohnort', extra: '' };
  }
  if (item.cls === 4) {
    return {
      kind: 'same',
      sign: '=',
      text: `etwa gleich wie ${reference.value}`,
      extra: `(${signed(item.diff)})`
    };
  }
  // the canton card names both sides right above the difference, the municipality card has the
  // legend of the map
  const than = props.detail.kind !== 'k' && model?.referenceIsMedian ? ' als der Median' : '';
  return item.diff < 0
    ? {
        kind: 'cheap',
        sign: '−',
        text: `CHF ${chfAbs(item.diff)} günstiger${than}`,
        extra: pct === undefined ? '' : `(−${Math.abs(pct)} %)`
      }
    : {
        kind: 'dear',
        sign: '+',
        text: `CHF ${chfAbs(item.diff)} teurer${than}`,
        extra: pct === undefined ? '' : `(+${pct} %)`
      };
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
/** Position on the range strip of the municipal part, in percent */
const at = (part: number) => {
  if (props.detail.kind !== 'k') return 50;
  const parts = props.detail.parts;
  const low = parts[0];
  const high = parts[parts.length - 1];
  return high === low ? 50 : 3 + (94 * (part - low)) / (high - low);
};
const range = (low: number, high: number) =>
  low === high ? chf(low) : `${chf(low)} – ${chf(high)}`;
/** The municipal part contains the church tax of the persons with a confession */
const churchNote = computed(() =>
  store.moreFitted.value.persons?.some(
    (person) => person.confession && person.confession !== 'other'
  )
    ? ', mit Kirche'
    : ''
);

/* ───── Steuerfuss ───── */
const hasHome = computed(() => store.home.value !== null);
const compared = computed(() => store.isCompared(props.detail.item.id));
/** Published multipliers of the municipality and its canton (Basel: one tax, no municipal one) */
const fuss = computed(() => {
  const locations = store.locations.value;
  if (props.detail.kind !== 'g' || !locations?.rateCanton) return undefined;
  const index = props.detail.item.index;
  const canton = locations.rateCanton[index];
  const city = locations.rateCity?.[index];
  if (!canton) return undefined;
  return { canton: steuerfuss(canton), city: city ? steuerfuss(city) : '' };
});
/** The multiplier of the canton and the range of the ones of its municipalities */
const cantonFuss = computed(() => {
  const locations = store.locations.value;
  if (props.detail.kind !== 'k' || !locations?.rateCanton || !locations.rateCity) return undefined;
  const indices = locations.byCanton[props.detail.item.index] ?? [];
  const canton = new Set(indices.map((index) => locations.rateCanton[index]));
  // one multiplier for the whole canton, else it is not a number to show
  if (canton.size !== 1 || !indices.length) return undefined;
  const cities = indices.map((index) => locations.rateCity[index]).filter((rate) => rate > 0);
  const low = Math.min(...cities);
  const high = Math.max(...cities);
  return {
    canton: steuerfuss([...canton][0]),
    city: !cities.length
      ? ''
      : low === high
        ? steuerfuss(low)
        : `${steuerfuss(low)}–${steuerfuss(high)}`
  };
});
const toCantons = () => {
  const canton = props.detail.item.canton;
  store.setView('k');
  nextTick(() => store.select(cantonNumber(canton), 'search'));
};

const openMunicipality = async (bfs: number) => {
  store.setView('g');
  await nextTick();
  store.select(bfs, 'search');
};

const setHome = () => {
  store.setHome(props.detail.item.id);
  if (store.isMobile.value) store.select(null);
};
</script>
