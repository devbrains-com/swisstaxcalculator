<template>
  <section class="result" aria-live="polite" aria-label="Dein Wohnort im Vergleich">
    <!-- first load: the lines lie over an invisible copy of the summary that follows (quick
         start, home, compared municipalities: `data-sk-sum` on <html> says which, before the
         first paint), so the card is exactly as high and nothing below it moves -->
    <div v-if="!store.ready.value" class="result-wait" aria-hidden="true">
      <div class="lines">
        <span class="sk-line" style="width: 38%" />
        <span class="sk-line" style="width: 70%; height: 26px; margin: 12px 0 16px" />
        <span class="sk-line" style="width: 100%; height: 40px" />
      </div>
      <div class="ghost g-cta">
        <div class="rhead"><span class="micro">So startest du</span></div>
        <p class="cta">Wo wohnst du?</p>
        <p class="cta-text">Bis dahin: Vergleich mit dem Schweizer Median, CHF 10’000</p>
        <div class="cta-act"><span class="btn pri">Wohnort wählen</span></div>
      </div>
      <div class="ghost g-home">
        <div class="rhead"><span class="micro">Dein Wohnort heute</span></div>
        <div class="rmain">
          <p class="place">Ort<span class="kt">ZH</span></p>
          <div class="amount">
            <strong><small>CHF</small>10’000</strong>
            <span>pro Jahr</span>
          </div>
        </div>
        <div class="facts">
          <div v-for="n in 4" :key="n" class="fact" :class="{ rank: n === 1 }">
            <b class="num">1’000</b>
            <span>Orte</span>
          </div>
        </div>
      </div>
      <div class="ghost g-cmp cmpbar-side">
        <div class="r">
          <span class="micro">Im Vergleich</span>
          <span class="tocalc">Zur Berechnung <KarteIcon name="down" /></span>
        </div>
        <ul>
          <li><span class="cmpchip">Ort</span><span class="cmpx" /></li>
        </ul>
      </div>
    </div>

    <!-- quick start: no home yet -->
    <div v-else-if="!summary" class="result-body">
      <div class="rhead">
        <span class="micro">So startest du</span>
        <span class="micro">{{ previous ?? `Steuerjahr ${store.result.value?.year}` }}</span>
      </div>
      <p class="cta">Wo wohnst du?</p>
      <p class="cta-text">
        Bis dahin: Vergleich mit dem Schweizer Median, CHF
        {{ chf(store.model.value?.reference ?? 0) }}
      </p>
      <div class="cta-act">
        <button class="btn pri" type="button" @click="store.openInputs(true)">
          Wohnort wählen
        </button>
      </div>
      <KarteCompareBar />
    </div>

    <!-- home summary -->
    <div v-else class="result-body">
      <div class="rhead">
        <span class="micro">Dein Wohnort heute</span>
        <span class="micro">{{ previous ?? `Steuerjahr ${store.result.value?.year}` }}</span>
      </div>
      <div class="rmain">
        <p class="place">
          {{ store.homeName.value }}<span class="kt">{{ store.homeCanton.value }}</span>
        </p>
        <div class="amount">
          <strong><small>CHF</small>{{ chf(store.model.value?.reference ?? 0) }}</strong>
          <span>pro Jahr</span>
        </div>
      </div>
      <div class="facts">
        <div class="fact rank">
          <b class="num">#{{ chf(summary.rank) }}</b>
          <span>von {{ chf(summary.count) }}</span>
        </div>
        <div class="fact">
          <b class="num"><i style="background: var(--c2)" />{{ chf(summary.cheaper) }}</b>
          <span>günstiger</span>
        </div>
        <div class="fact">
          <b class="num"
            ><i style="background: var(--c4); box-shadow: inset 0 0 0 1px var(--ink-3)" />{{
              chf(summary.same)
            }}</b
          >
          <span :title="`±CHF ${chf(band)}`">etwa gleich</span>
        </div>
        <div class="fact">
          <b class="num"><i style="background: var(--c6)" />{{ chf(summary.dearer) }}</b>
          <span>teurer</span>
        </div>
      </div>
      <KarteCompareBar />
    </div>
  </section>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';

const store = useTaxMapStore();
/** «Letzte Berechnung · 60/40» while the result on screen is a previous one */
const previous = usePreviousResult();
const summary = computed(() => store.model.value?.summary);
const band = computed(() => store.model.value?.breaks.band ?? 100);
</script>
