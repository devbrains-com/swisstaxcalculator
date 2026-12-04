<template>
  <Transition name="panel">
    <section
      v-if="open"
      ref="root"
      class="panel"
      role="dialog"
      :aria-modal="store.isMobile.value ? 'true' : undefined"
      :aria-label="
        store.panel.value === 'compare' ? 'Vergleich' : `Details ${detail?.item.name ?? ''}`
      "
      tabindex="-1"
      @keydown.esc.stop="store.closePanel()"
    >
      <!-- details of the selected municipality -->
      <template v-if="store.panel.value === 'details' && detail">
        <header class="p-head">
          <img
            class="d-arms"
            :src="`/wappen/${detail.item.canton.toLowerCase()}.svg`"
            :alt="`Wappen des Kantons ${detail.cantonName}`"
            width="30"
            height="36"
          />
          <div class="d-title">
            <span class="micro">Details · Kanton {{ detail.cantonName }}</span>
            <h3 class="d-name">{{ detail.item.name }}</h3>
          </div>
          <button
            class="d-close"
            type="button"
            aria-label="Details schliessen"
            @click="store.closePanel()"
          >
            <KarteIcon name="close" />
          </button>
        </header>
        <div class="p-body">
          <div class="p-only-sheet">
            <div class="d-total">
              <strong class="num"><small>CHF</small>{{ chf(detail.item.value) }}</strong>
              <span>pro Jahr · {{ diffText(detail) }}</span>
            </div>
            <KarteBreakdown :detail="detail" />
          </div>

          <div class="rates">
            <div>
              <b class="num"
                >{{ detail.effectiveRate === undefined ? '–' : percent(detail.effectiveRate) }} %</b
              >
              <span>Steuerbelastung<br />Steuern geteilt durch Bruttolohn</span>
            </div>
            <div>
              <b class="num">{{ series ? percent(series.marginal) : '–' }} %</b>
              <span>Grenzsteuersatz<br />{{ marginalText }}</span>
            </div>
          </div>

          <h4 class="micro p-h">Steuersatzkurve · {{ householdText }}</h4>
          <KarteCurve
            v-if="detailLines.length"
            :lines="detailLines"
            :income="income"
            :max-income="maxIncome"
          />
          <div v-else class="curve-wait" :class="{ failed: store.curveError.value }">
            <template v-if="store.curveError.value">
              Die Kurve konnte nicht geladen werden.
              <button type="button" @click="store.retryCurve()">Nochmals versuchen</button>
            </template>
          </div>

          <div class="toplists">
            <KarteTopList
              :title="`Top im Kanton ${detail.item.canton}`"
              :rows="cantonTop"
              :selected="detail.item.id"
            />
            <KarteTopList
              title="Top in der Schweiz"
              :rows="swissTop"
              :selected="detail.item.id"
              show-canton
            />
          </div>

          <div class="d-act">
            <button
              v-if="!detail.isHome"
              class="btn pri"
              type="button"
              @click="store.setHome(detail.item.id)"
            >
              Als Wohnort setzen
            </button>
            <button
              v-if="!detail.isHome"
              class="btn"
              type="button"
              :aria-pressed="store.isCompared(detail.item.id)"
              :disabled="!store.isCompared(detail.item.id) && compareFull"
              @click="store.toggleCompare(detail.item.id)"
            >
              <KarteIcon :name="store.isCompared(detail.item.id) ? 'check' : 'plus'" />
              {{ store.isCompared(detail.item.id) ? 'Im Vergleich' : 'Zum Vergleich' }}
            </button>
            <button
              v-if="store.compare.value.length"
              class="btn"
              type="button"
              @click="store.openPanel('compare')"
            >
              Vergleich öffnen
            </button>
          </div>
          <p class="d-note">
            Modellrechnung für deinen Bruttolohn, deine Steuerrechnung kann abweichen.
            <NuxtLink to="/datenschutz#methodik">So rechnen wir</NuxtLink>
          </p>
        </div>
      </template>

      <!-- comparison of the pinned municipalities with the home municipality -->
      <template v-else-if="store.panel.value === 'compare'">
        <header class="p-head">
          <div class="d-title">
            <span class="micro">Zum Vergleich · {{ householdText }}</span>
            <h3 class="d-name">
              {{
                store.homeName.value
                  ? `${store.homeName.value} und ${others}`
                  : 'Gemeinden im Vergleich'
              }}
            </h3>
          </div>
          <button
            class="d-close"
            type="button"
            aria-label="Vergleich schliessen"
            @click="store.closePanel()"
          >
            <KarteIcon name="close" />
          </button>
        </header>
        <div class="p-body">
          <div class="cmp-scroll">
            <table class="cmp" :style="{ '--cols': columns.length }">
              <thead>
                <tr>
                  <td />
                  <th v-for="(col, i) in columns" :key="col.item.id" scope="col">
                    <i class="swatch" :style="{ background: colors[i] }" />
                    <button
                      type="button"
                      class="cmp-name"
                      @click="store.select(col.item.id, 'search')"
                    >
                      {{ col.item.name }}
                    </button>
                    <span class="cmp-sub">
                      <template v-if="col.isHome">Dein Wohnort</template>
                      <template v-else>
                        {{ col.item.canton }}
                        <button
                          type="button"
                          class="cmpx"
                          :aria-label="`${col.item.name} entfernen`"
                          @click="store.toggleCompare(col.item.id)"
                        >
                          <KarteIcon name="close" />
                        </button>
                      </template>
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr class="main">
                  <th scope="row">Steuern pro Jahr</th>
                  <td v-for="col in columns" :key="col.item.id" class="num">
                    {{ chf(col.item.value) }}
                  </td>
                </tr>
                <tr v-if="store.homeDetail.value">
                  <th scope="row">Differenz</th>
                  <td v-for="col in columns" :key="col.item.id" class="num" :class="diffClass(col)">
                    {{ col.isHome ? '–' : signed(col.item.diff) }}
                  </td>
                </tr>
                <tr v-if="store.homeDetail.value">
                  <th scope="row">über 10 Jahre</th>
                  <td v-for="col in columns" :key="col.item.id" class="num" :class="diffClass(col)">
                    {{ col.isHome ? '–' : signed(col.item.diff * 10) }}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Steuerbelastung</th>
                  <td v-for="col in columns" :key="col.item.id" class="num">
                    {{ col.effectiveRate === undefined ? '–' : `${percent(col.effectiveRate)} %` }}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Grenzsteuersatz</th>
                  <td v-for="col in columns" :key="col.item.id" class="num">
                    {{ marginalOf(col.item.id) }}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Rang Schweiz</th>
                  <td v-for="col in columns" :key="col.item.id" class="num">
                    #{{ chf(col.item.rank) }}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Rang im Kanton</th>
                  <td v-for="col in columns" :key="col.item.id" class="num">
                    #{{ chf(col.cantonRank) }}<small> / {{ chf(col.cantonCount) }}</small>
                  </td>
                </tr>
                <tr v-for="row in partRows" :key="row.key" class="part">
                  <th scope="row">{{ row.label }}</th>
                  <td v-for="(value, i) in row.values" :key="i" class="num">{{ value }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h4 class="micro p-h">Steuerbelastung über dem Bruttolohn</h4>
          <KarteCurve
            v-if="compareLines.length"
            :lines="compareLines"
            :income="income"
            :max-income="maxIncome"
          />
          <div v-else class="curve-wait" :class="{ failed: store.curveError.value }">
            <template v-if="store.curveError.value">
              Die Kurve konnte nicht geladen werden.
              <button type="button" @click="store.retryCurve()">Nochmals versuchen</button>
            </template>
          </div>
          <p class="d-note">
            Bis zu {{ MAX_COMPARE }} Gemeinden: Wähl eine Gemeinde auf der Karte oder in der
            Rangliste und dann «Zum Vergleich». Der Vergleich steht im Link der Seite, du kannst ihn
            teilen.
          </p>
        </div>
      </template>
    </section>
  </Transition>
</template>

<script setup lang="ts">
import type { CurveLine } from './Curve.vue';
import type { MunicipalityDetail } from '~/composables/useTaxMap';
import {
  MAX_COMPARE,
  effectiveRates,
  marginalRates,
  percent,
  topList,
  withSample
} from '~/lib/steuerkarte/detail';
import type { RatePoint } from '~/lib/steuerkarte/detail';
import { chf, chfAbs, childrenText, relationshipText, signed } from '~/lib/steuerkarte/format';

/**
 * Expanded panel over the ranking (small screens: full sheet): the details of the selected
 * municipality (tax rates, tax rate curve, short rankings) or the comparison of the pinned
 * municipalities. Only opened on request, the curves are fetched when it opens.
 */
const store = useTaxMapStore();
const root = ref<HTMLElement>();

const detail = computed(() => {
  const d = store.selectedDetail.value;
  return d?.kind === 'g' ? d : undefined;
});
const open = computed(
  () =>
    (store.panel.value === 'details' && detail.value !== undefined) ||
    store.panel.value === 'compare'
);

const income = computed(() => store.result.value?.income ?? 0);
const maxIncome = computed(() => {
  const incomes = store.curve.value?.incomes;
  return incomes?.length ? incomes[incomes.length - 1] : 250000;
});
const householdText = computed(() => {
  const r = store.result.value;
  if (!r) return '';
  return `${relationshipText(r.relationship)}${r.children ? `, ${childrenText(r.children)}` : ''}`;
});

/* ───── details ───── */
const series = computed(() => store.curveOf(detail.value?.item.id ?? null));
const marginalText = computed(() => {
  if (!series.value) return 'Steuer auf dem nächsten Franken Lohn';
  const francs = Math.round(series.value.marginal * 10);
  return francs < 0
    ? `mit CHF 1’000 mehr Lohn sinken die Steuern um CHF ${chfAbs(francs)}`
    : `von CHF 1’000 mehr Lohn gehen CHF ${chf(francs)} an die Steuern`;
});

/**
 * Lines of the chart with the exactly calculated values at the income of the user as one of
 * their points: the marker and the readout agree with the numbers above the chart.
 */
type Series = NonNullable<ReturnType<typeof store.curveOf>>;
const effectiveLine = (s: Series): RatePoint[] => {
  const c = store.curve.value;
  if (!c) return [];
  const points = effectiveRates(c.incomes, s.total);
  return c.income > 0 ? withSample(points, c.income, (s.at / c.income) * 100) : points;
};
const marginalLine = (s: Series): RatePoint[] => {
  const c = store.curve.value;
  if (!c) return [];
  const points = marginalRates(c.incomes, s.total);
  return c.income > 0 ? withSample(points, c.income, s.marginal) : points;
};
const diffText = (d: MunicipalityDetail) => {
  if (d.isHome) return 'dein Wohnort';
  const than = store.homeName.value ?? 'der Schweizer Median';
  if (d.item.cls === 4) return `etwa gleich wie ${than}`;
  return `CHF ${chfAbs(d.item.diff)} ${d.item.diff < 0 ? 'günstiger' : 'teurer'} als ${than}`;
};

const detailLines = computed<CurveLine[]>(() => {
  const d = detail.value;
  const c = store.curve.value;
  const own = series.value;
  if (!d || !c || !own) return [];
  const lines: CurveLine[] = [
    {
      key: 'effective',
      label: `Steuerbelastung ${d.item.name}`,
      short: d.item.name,
      points: effectiveLine(own),
      color: 'var(--ink)',
      width: 2.25
    },
    {
      key: 'marginal',
      label: 'Grenzsteuersatz',
      points: marginalLine(own),
      color: 'var(--ink-2)',
      dash: true,
      width: 1.5
    }
  ];
  const home = d.isHome ? undefined : store.curveOf(store.home.value);
  if (home && store.homeName.value) {
    lines.push({
      key: 'home',
      label: `Steuerbelastung ${store.homeName.value} (dein Wohnort)`,
      short: store.homeName.value,
      points: effectiveLine(home),
      color: 'var(--q-home)',
      width: 1.75
    });
  }
  return lines;
});

const cantonTop = computed(() => {
  const d = detail.value;
  const items = store.model.value?.g.items;
  if (!d || !items) return [];
  return topList(
    items.filter((item) => item.canton === d.item.canton),
    [d.item.id, store.home.value]
  );
});
const swissTop = computed(() => {
  const d = detail.value;
  const items = store.model.value?.g.items;
  return d && items ? topList(items, [d.item.id, store.home.value]) : [];
});
const compareFull = computed(() => store.compare.value.length >= MAX_COMPARE);

/* ───── comparison ───── */
const columns = computed(() => {
  const home = store.homeDetail.value;
  return [
    ...(home ? [home] : []),
    ...store.compareDetails.value.filter((d) => d.item.id !== home?.item.id)
  ];
});
/** The home municipality is ink, the compared ones have their own hue (not the map colors) */
const colors = computed(() => {
  const hues = ['var(--q1)', 'var(--q2)', 'var(--q3)'];
  return store.homeDetail.value ? ['var(--ink)', ...hues] : hues;
});
const others = computed(() => {
  const n = columns.value.length - 1;
  return n === 1 ? columns.value[1].item.name : `${n} weitere`;
});
const diffClass = (col: MunicipalityDetail) =>
  col.isHome || col.item.cls === 4 ? undefined : col.item.diff < 0 ? 'cheap' : 'dear';
const marginalOf = (bfs: number) => {
  const s = store.curveOf(bfs);
  return s ? `${percent(s.marginal)} %` : '–';
};
const partRows = computed(() => {
  const keys: [string, string][] = [
    ['bund', 'Bund'],
    ['canton', 'Kanton'],
    ['city', 'Gemeinde'],
    ['personal', 'Personalsteuer'],
    ['credit', 'Kinder-Gutschrift']
  ];
  return keys
    .map(([key, label]) => {
      const parts = columns.value.map((col) => col.parts.find((part) => part.key === key));
      return {
        key,
        label,
        any: parts.some((part) => part && part.value !== 0),
        values: parts.map((part, i) =>
          part
            ? key === 'credit'
              ? signed(part.value)
              : chf(part.value)
            : key === 'city' && columns.value[i].parts.some((p) => p.key === 'canton' && p.note)
              ? 'im Kanton'
              : '–'
        )
      };
    })
    .filter((row) => row.any);
});
const compareLines = computed<CurveLine[]>(() => {
  const c = store.curve.value;
  if (!c) return [];
  const lines: CurveLine[] = [];
  columns.value.forEach((col, i) => {
    const s = store.curveOf(col.item.id);
    if (!s) return;
    lines.push({
      key: String(col.item.id),
      label: col.item.name,
      points: effectiveLine(s),
      color: colors.value[i],
      width: col.isHome ? 2.25 : 1.9
    });
  });
  return lines.length === columns.value.length ? lines : [];
});

/* ───── focus ───── */
// the focus moves into the panel and back to the button that opened it; on small screens the
// panel covers the page and is modal (focus trap, inert and still page behind it)
useModal(
  root,
  () => open.value,
  () => open.value && store.isMobile.value
);
</script>
