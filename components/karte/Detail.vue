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
      <button class="d-close" type="button" aria-label="Schliessen" @click="store.select(null)">
        <KarteIcon name="close" />
      </button>
    </div>

    <div class="dcard-body">
      <div class="d-ranks">
        <template v-if="detail.kind === 'g'">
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
        </template>
        <span v-else class="rchip num"
          ><b>#{{ detail.item.rank }}</b> von {{ detail.count }} Kantonen</span
        >
      </div>

      <div class="d-total">
        <strong class="num"><small>CHF</small>{{ chf(detail.item.value) }}</strong>
        <span v-if="detail.kind === 'g'">
          pro Jahr<template v-if="detail.item.value < 0"> (Rückerstattung)</template
          ><template v-if="detail.effectiveRate !== undefined">
            · <b class="num">{{ percent(detail.effectiveRate) }} %</b> vom Bruttolohn</template
          >
        </span>
        <span v-else>pro Jahr · Median der {{ detail.aggregate.count }} Gemeinden</span>
      </div>

      <span class="pill" :class="pill.kind"
        ><i aria-hidden="true">{{ pill.sign }}</i
        >{{ pill.text }}<em v-if="pill.extra">{{ pill.extra }}</em></span
      >
      <p v-if="decade" class="d-decade">
        über 10 Jahre:
        <b
          >CHF {{ chfAbs(detail.item.diff * 10) }}
          {{ detail.item.diff < 0 ? 'günstiger' : 'teurer' }}</b
        >
      </p>

      <KarteBreakdown v-if="detail.kind === 'g'" :detail="detail" />

      <ul v-else class="d-quick">
        <li v-for="row in cantonRows" :key="row.label">
          <button type="button" @click="openMunicipality(row.item.id)">
            <span class="micro">{{ row.label }}</span>
            <span class="q-name">{{ row.item.name }}</span>
            <span class="q-diff num">CHF {{ chf(row.item.value) }}</span>
          </button>
        </li>
      </ul>
      <p v-if="detail.kind === 'k'" class="d-note">
        Kantone zeigen den Median ihrer Gemeinden: Die Hälfte der Gemeinden ist günstiger, die
        Hälfte teurer. Jede Gemeinde zählt gleich.
      </p>

      <div class="d-act">
        <template v-if="detail.kind === 'g'">
          <button
            class="btn"
            :class="{ pri: detail.isHome }"
            type="button"
            @click="store.openPanel('details')"
          >
            <KarteIcon name="chart" /> Details
          </button>
          <button
            v-if="!detail.isHome"
            class="btn"
            type="button"
            :aria-pressed="store.isCompared(detail.item.id)"
            :disabled="
              !store.isCompared(detail.item.id) && store.compare.value.length >= MAX_COMPARE
            "
            :title="
              store.isCompared(detail.item.id)
                ? 'Aus dem Vergleich entfernen'
                : `Zum Vergleich (max. ${MAX_COMPARE})`
            "
            @click="store.toggleCompare(detail.item.id)"
          >
            <KarteIcon :name="store.isCompared(detail.item.id) ? 'check' : 'plus'" />
            {{ store.isCompared(detail.item.id) ? 'Im Vergleich' : 'Vergleich' }}
          </button>
          <button v-if="!detail.isHome" class="btn pri wide" type="button" @click="setHome">
            Als Wohnort setzen
          </button>
          <button v-if="context === 'sheet'" class="btn wide" type="button" @click="showInList">
            In Rangliste zeigen
          </button>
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
      <p v-if="context === 'sheet'" class="d-note">
        Modellrechnung, deine Steuerrechnung kann abweichen.
        <NuxtLink to="/datenschutz#methodik">So rechnen wir</NuxtLink>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Detail } from '~/composables/useTaxMap';
import { cantonName } from '~/lib/steuerkarte/cantons';
import { MAX_COMPARE, percent } from '~/lib/steuerkarte/detail';
import { chf, chfAbs, signed } from '~/lib/steuerkarte/format';

const props = defineProps<{ detail: Detail; context: 'card' | 'sheet' }>();
const store = useTaxMapStore();

const eyebrow = computed(() => {
  const d = props.detail;
  if (d.kind === 'k')
    return d.isHome ? `Dein Kanton · ${d.item.canton}` : `Kanton · ${d.item.canton}`;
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
  const than = model?.referenceIsMedian ? ' als der Median' : '';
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

/** The difference over ten years makes small yearly amounts tangible */
const decade = computed(
  () => props.detail.item.cls !== 4 && !(props.detail.kind === 'g' && props.detail.isHome)
);

const cantonRows = computed(() =>
  props.detail.kind === 'k'
    ? [
        { label: 'Günstigste Gemeinde', item: props.detail.cheapest },
        { label: 'Teuerste Gemeinde', item: props.detail.dearest }
      ]
    : []
);

const openMunicipality = async (bfs: number) => {
  store.setView('g');
  await nextTick();
  store.select(bfs, 'search');
};

const setHome = () => {
  store.setHome(props.detail.item.id);
  if (store.isMobile.value) store.select(null);
};

const showInList = () => {
  const id = props.detail.item.id;
  store.select(null);
  store.sheet.state = 'full';
  store.revealRequest.value = { id, smooth: false, n: Date.now() };
};
</script>
