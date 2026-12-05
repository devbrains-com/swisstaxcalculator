<template>
  <section id="staffelung" class="plan" :aria-busy="!plan">
    <div class="plan-head">
      <div>
        <span class="micro"
          >Wann und wo{{ store.year.value ? ` · Steuerjahr ${store.year.value}` : '' }}</span
        >
        <h2>Staffeln oder <em>umziehen?</em></h2>
      </div>
      <p class="lead">
        Jedes Jahr wird für sich besteuert. Kleinere Bezüge, tieferer Satz
        <KapitalStaggerInfo />
      </p>
    </div>

    <div class="plan-grid">
      <!-- the three levers against the starting point: everything in one year, at home -->
      <div class="levers">
        <template v-if="plan">
          <div class="lv-base">
            <span class="micro">Alles in einem Jahr, in {{ plan.baseName }}</span>
            <strong class="num"><small>CHF</small>{{ chf(plan.baseTotal) }}</strong>
            <span>Steuern auf CHF {{ chf(plan.amount) }}</span>
          </div>
          <button
            v-for="lever in plan.levers"
            :key="lever.name"
            class="lv"
            type="button"
            @click="lever.apply"
          >
            <b>{{ lever.name }}</b>
            <span class="s num" :class="tone(-lever.saving)">{{ signed(-lever.saving) }}</span>
            <span class="w">{{ lever.what }}</span>
            <span class="t num">CHF {{ chf(lever.total) }}</span>
            <span class="track" aria-hidden="true"
              ><i :class="{ neg: lever.saving < 0 }" :style="{ width: `${lever.width}%` }"
            /></span>
          </button>
        </template>
        <div v-else class="plan-wait" aria-hidden="true">
          <span class="sk-line" style="width: 62%" />
          <span class="sk-line" style="width: 44%; height: 30px; margin: 12px 0 22px" />
          <span v-for="n in 3" :key="n" class="sk-line" style="height: 44px; margin-top: 22px" />
        </div>
      </div>

      <div>
        <!-- wide screens: places by years; a column sets the staggering of the whole page -->
        <div class="ptable">
          <!-- a table for assistive technology: places are the rows, years the columns -->
          <div
            class="pt-rows"
            role="table"
            aria-label="Steuern total in Franken: Orte nach Anzahl Jahren"
          >
            <div class="pt head" role="row">
              <div class="lab" role="columnheader">Steuern total, CHF</div>
              <div
                v-for="n in MAX_YEARS"
                :key="n"
                class="colh"
                :class="{ on: n === years }"
                role="columnheader"
              >
                <button
                  class="col"
                  type="button"
                  :aria-pressed="n === years"
                  :title="`Mit ${yearsText(n)} rechnen`"
                  @click="store.setYears(n)"
                >
                  <b>{{ yearsText(n) }}</b>
                  <span>{{ plan ? `à ${plan.payouts[n - 1]}` : ' ' }}</span>
                </button>
              </div>
            </div>
            <template v-if="plan">
              <div
                v-for="row in plan.rows"
                :key="row.id"
                class="pt"
                role="row"
                :class="{ home: row.isBase, prov: row.provisional }"
              >
                <div class="lab" role="rowheader">
                  <button
                    v-if="!row.isBase || store.home.value !== null"
                    class="nm"
                    type="button"
                    :title="`${row.name} auf der Karte zeigen`"
                    @click="show(row.id)"
                  >
                    {{ row.name }}
                  </button>
                  <span v-else class="nm">{{ row.name }}</span>
                  <span class="kt">{{ row.canton }}</span>
                  <span v-if="row.isBase && store.home.value !== null" class="du">Du</span>
                  <button
                    v-if="row.provisional"
                    class="rm"
                    type="button"
                    :disabled="store.compare.value.length >= MAX_COMPARE"
                    :aria-label="`${row.name} im Vergleich behalten`"
                    title="Im Vergleich behalten"
                    @click="store.toggleCompare(row.id)"
                  >
                    <KarteIcon name="plus" />
                  </button>
                  <button
                    v-else-if="!row.isBase"
                    class="rm"
                    type="button"
                    :aria-label="`${row.name} aus dem Vergleich entfernen`"
                    title="Entfernen"
                    @click="store.toggleCompare(row.id)"
                  >
                    <KarteIcon name="close" />
                  </button>
                </div>
                <div
                  v-for="cell in row.cells"
                  :key="cell.years"
                  class="n"
                  role="cell"
                  :class="{ on: cell.on }"
                >
                  <b>{{ chf(cell.total) }}</b>
                  <span v-if="cell.start" class="z">Ausgangslage</span>
                  <span v-else :class="tone(cell.diff)">{{ signed(cell.diff) }}</span>
                </div>
              </div>
            </template>
            <template v-else>
              <div v-for="n in waitRows" :key="n" class="pt" aria-hidden="true">
                <div class="lab"><span class="sk-line" style="width: 60%" /></div>
                <div v-for="m in MAX_YEARS" :key="m" class="n">
                  <span class="sk-line" style="height: 34px" />
                </div>
              </div>
            </template>
          </div>
          <div class="pt-foot">
            <span v-if="plan && plan.yearly && plan.years > 1"
              >Gewählt: <b>{{ plan.years }} Bezüge à {{ plan.payoutsChf[plan.years - 1] }}</b
              >, in {{ plan.baseName }}
              <template v-if="plan.yearly.even"
                >je <b>CHF {{ chf(plan.yearly.taxes[0]) }}</b> Steuern</template
              ><template v-else
                >Ø <b>CHF {{ chf(plan.yearly.average) }}</b> Steuern pro Jahr</template
              ></span
            >
            <span v-else
              >Tipp auf eine Spalte: Karte und Rangliste rechnen mit dieser Staffelung.</span
            >
            <span>Darunter: Differenz zur Ausgangslage</span>
          </div>
        </div>

        <!-- small screens: the table turned, years as rows, home and one other place -->
        <div class="plan-m">
          <!-- always there, one line: nothing below it moves when the places arrive -->
          <div class="pm-pick">
            <span class="micro">Vergleich</span>
            <template v-if="plan">
              <button
                v-for="row in plan.picks"
                :key="row.id"
                type="button"
                :aria-pressed="row.id === plan.column.id"
                @click="mobileColumn = row.id"
              >
                {{ row.name }}
              </button>
            </template>
            <span v-else class="sk-line pick-wait" aria-hidden="true" />
          </div>
          <!-- a table for assistive technology: years are the rows, the two places the columns -->
          <div
            class="pm-rows"
            role="table"
            aria-label="Steuern total in Franken: Anzahl Jahre nach Ort"
          >
            <div class="pm head" role="row">
              <div role="columnheader"><span class="micro">Steuern total, CHF</span></div>
              <div class="r homec" role="columnheader">
                <span class="nm">{{ plan?.baseName ?? ' ' }}</span>
                <span class="micro">{{ plan ? plan.baseTag : ' ' }}</span>
              </div>
              <div class="r" role="columnheader">
                <span class="nm">{{ plan?.column.name ?? ' ' }}</span>
                <span class="micro">{{ plan?.column.canton ?? ' ' }}</span>
              </div>
            </div>
            <div v-for="n in MAX_YEARS" :key="n" class="pm" :class="{ on: n === years }" role="row">
              <!-- the button of the year cell covers its row: a tap anywhere on it sets the years -->
              <div class="yr" role="rowheader">
                <button
                  type="button"
                  :aria-pressed="n === years"
                  :title="`Mit ${yearsText(n)} rechnen`"
                  @click="store.setYears(n)"
                >
                  <b>{{ yearsText(n) }}</b>
                  <span>{{ plan ? `à ${plan.payouts[n - 1]}` : ' ' }}</span>
                </button>
              </div>
              <template v-if="plan">
                <div
                  v-for="(cell, i) in [plan.rows[0].cells[n - 1], plan.column.cells[n - 1]]"
                  :key="i"
                  class="r"
                  :class="{ homec: i === 0 }"
                  role="cell"
                >
                  <b>{{ chf(cell.total) }}</b>
                  <span v-if="cell.start" class="z">Ausgangslage</span>
                  <span v-else :class="tone(cell.diff)">{{ signed(cell.diff) }}</span>
                </div>
              </template>
              <template v-else>
                <div class="r homec" role="cell"><span class="sk-line" aria-hidden="true" /></div>
                <div class="r" role="cell"><span class="sk-line" aria-hidden="true" /></div>
              </template>
            </div>
          </div>
          <div class="pt-foot"><span>Darunter: Differenz zur Ausgangslage</span></div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  inYearsText,
  MAX_YEARS,
  payoutText,
  yearlyTaxes,
  yearsText
} from '~/lib/steuerkarte/capital';
import { MAX_COMPARE } from '~/lib/steuerkarte/detail';
import { chf, signed } from '~/lib/steuerkarte/format';

/**
 * "Staffeln oder umziehen?": the two things one can decide about a withdrawal, side by side.
 * Left the three levers against the starting point (everything in one year, at home), right the
 * places (home, compared, selected) by one to five yearly withdrawals. A column sets the
 * staggering of the whole page: the map and the ranking are recalculated with it.
 */
const store = useCapitalMapStore();
const years = computed(() => store.inputs.value.years);
/** Small screens: the place next to the home municipality */
const mobileColumn = ref<number | null>(null);
/** Rows of the skeleton: the home and what is compared */
const waitRows = computed(() => 1 + store.compare.value.length);

interface Cell {
  years: number;
  total: number;
  /** Difference to the starting point */
  diff: number;
  /** The starting point itself */
  start: boolean;
  on: boolean;
}
interface Row {
  id: number;
  name: string;
  canton: string;
  isBase: boolean;
  /** Selected on the map, not (yet) kept in the comparison */
  provisional: boolean;
  cells: Cell[];
}

const plan = computed(() => {
  const model = store.model.value;
  const data = store.capital.value;
  if (!model || !data || !model.g.items.length) return undefined;
  const items = model.g.items;
  // without a residence the municipality in the middle stands in for it: the middle of everything
  // in one year, so the starting point is the same whatever staggering is on screen
  const median = store.medianHome.value;
  const base = model.g.home ?? (median === undefined ? undefined : model.g.byId.get(median));
  if (!base) return undefined;
  const baseTotals = store.totalsOf(base.id);
  if (!baseTotals) return undefined;
  const baseTotal = baseTotals[0];
  const hasHome = model.g.home !== undefined;
  const baseName = hasHome ? base.name : 'der Median-Gemeinde';

  const row = (id: number, provisional = false): Row | undefined => {
    const item = model.g.byId.get(id);
    const totals = store.totalsOf(id);
    if (!item || !totals) return undefined;
    return {
      id,
      name: item.name,
      canton: item.canton,
      isBase: id === base.id,
      provisional,
      cells: totals.map((total, index) => ({
        years: index + 1,
        total,
        diff: total - baseTotal,
        start: id === base.id && index === 0,
        on: index + 1 === years.value
      }))
    };
  };

  const selected = store.selectedPlace.value?.item.id;
  const ids = [base.id, ...store.compare.value.filter((id) => id !== base.id)];
  const rows = ids.map((id) => row(id)).filter((r): r is Row => r !== undefined);
  if (selected !== undefined && !ids.includes(selected)) {
    const extra = row(selected, true);
    if (extra) rows.push(extra);
  }
  if (!rows.length || !rows[0].isBase) return undefined;

  // the levers: stagger at home, move in one year, or both
  const staggered = years.value > 1 ? years.value : 3;
  const target = rows.find((r) => r.id === selected) ?? rows[1] ?? row(items[0].id);
  const lever = (name: string, what: string, total: number, apply: () => void) => {
    const saving = baseTotal - total;
    return {
      name,
      what,
      total,
      saving,
      width: baseTotal > 0 ? Math.min(100, (Math.abs(saving) / baseTotal) * 100) : 0,
      apply
    };
  };
  const levers = [
    lever('Staffeln', `${inYearsText(staggered)}, in ${baseName}`, baseTotals[staggered - 1], () =>
      store.setYears(staggered)
    )
  ];
  if (target && !target.isBase) {
    levers.push(
      lever('Umziehen', `nach ${target.name}, in einem Jahr`, target.cells[0].total, () => {
        store.setYears(1);
        show(target.id);
      }),
      lever(
        'Beides',
        `${inYearsText(staggered)}, in ${target.name}`,
        target.cells[staggered - 1].total,
        () => {
          store.setYears(staggered);
          show(target.id);
        }
      )
    );
  }

  const others = rows.filter((r) => !r.isBase);
  const column = others.find((r) => r.id === mobileColumn.value) ?? others[0] ?? target ?? rows[0];
  return {
    amount: data.amount,
    /** The staggering of the result on screen */
    years: data.years,
    payouts: data.payouts.map((parts) => payoutText(parts, chf)),
    payoutsChf: data.payouts.map((parts) => payoutText(parts, chf, 'CHF ')),
    /** The taxes of each year at the starting place: alike, or an average */
    yearly: yearlyTaxes(store.yearlyOf(base.id) ?? []),
    baseName,
    baseTag: `${hasHome ? 'Du · ' : ''}${base.canton}`,
    baseTotal,
    rows,
    picks: others.length ? others : [column],
    column,
    levers
  };
});

const tone = (diff: number) => (diff < 0 ? 'cheap' : diff > 0 ? 'dear' : 'z');

/** Shows a place on the map: the map is above this section */
const show = async (bfs: number) => {
  await store.showPlace(bfs);
  document.getElementById('karte')?.scrollIntoView({
    behavior: store.reducedMotion.value ? 'auto' : 'smooth',
    block: 'start'
  });
};
</script>
