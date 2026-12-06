<template>
  <section class="result kresult" aria-live="polite" aria-label="Dein Wohnort beim Bezug">
    <!-- first load: the lines lie over an invisible copy of the summary that follows (quick
         start or residence: `data-sk-sum` on <html> says which, before the first paint), so the
         card is exactly as high and nothing below it moves -->
    <div v-if="!store.ready.value" class="result-wait" aria-hidden="true">
      <div class="lines">
        <span class="sk-line" style="width: 38%" />
        <span class="sk-line" style="width: 70%; height: 26px; margin: 12px 0 16px" />
        <span class="sk-line" style="width: 100%; height: 40px" />
      </div>
      <div class="ghost g-cta">
        <div class="rhead"><span class="micro">So startest du</span></div>
        <p class="cta">Wo wohnst du beim Bezug?</p>
        <p class="cta-text">Bis dahin: Vergleich mit dem Schweizer Median, CHF 10’000</p>
        <div class="cta-act"><span class="btn pri">Wohnort wählen</span></div>
      </div>
      <div class="ghost g-home">
        <div class="rhead"><span class="micro">Dein Wohnort beim Bezug</span></div>
        <div class="rmain">
          <p class="place">Ort<span class="kt">ZH</span></p>
          <div class="amount">
            <strong><small>CHF</small>10’000</strong>
            <span>einmalig</span>
          </div>
        </div>
        <p class="rsub"><span>1,0 % vom Kapital</span></p>
        <div class="facts">
          <div v-for="n in 4" :key="n" class="fact" :class="{ rank: n === 1 }">
            <b class="num">1’000</b>
            <span>Orte</span>
          </div>
        </div>
      </div>
    </div>

    <!-- quick start: no residence yet -->
    <div v-else-if="!summary" class="result-body">
      <div class="rhead">
        <span class="micro">So startest du</span>
        <span class="micro">{{ previous ?? `Steuerjahr ${store.result.value?.year}` }}</span>
      </div>
      <p class="cta">Wo wohnst du beim Bezug?</p>
      <p class="cta-text">
        Bis dahin: Vergleich mit dem Schweizer Median, CHF {{ chf(reference) }}
      </p>
      <div class="cta-act">
        <button class="btn pri" type="button" @click="store.openInputs(true)">
          Wohnort wählen
        </button>
      </div>
    </div>

    <!-- the residence -->
    <div v-else class="result-body">
      <div class="rhead">
        <span class="micro">Dein Wohnort beim Bezug</span>
        <!-- Schwyz: the note of the detail card, in the place of the tax year (it is in the
             line above the headline too): the card keeps its height -->
        <span v-if="provisional" class="micro rwarn">
          <KapitalMethod :canton="PROVISIONAL_CANTON" label="Hinweis zum Kanton Schwyz" />
          <span>vorläufig höher veranlagt</span>
        </span>
        <span v-else class="micro">{{ previous ?? `Steuerjahr ${store.result.value?.year}` }}</span>
      </div>
      <div class="rmain">
        <p class="place">
          {{ store.homeName.value }}<span class="kt">{{ store.homeCanton.value }}</span>
        </p>
        <div class="amount">
          <strong><small>CHF</small>{{ chf(reference) }}</strong>
          <span>einmalig</span>
        </div>
      </div>
      <p class="rsub">
        <span
          ><b class="num">{{ share }} %</b> vom Kapital
          <KarteInfo label="Erklärung: Prozent vom Kapital" title="Prozent vom Kapital">
            <p>Steuer geteilt durch das bezogene Kapital.</p>
            <p>Der Satz steigt mit dem Betrag: Darum lohnt sich das Verteilen auf mehrere Jahre.</p>
          </KarteInfo>
        </span>
        <span
          >dir bleiben <b class="num">CHF {{ chf(amount - reference) }}</b></span
        >
      </p>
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
    </div>
  </section>
</template>

<script setup lang="ts">
import { PROVISIONAL_CANTON } from '~/lib/steuerkarte/capital';
import { percent } from '~/lib/steuerkarte/detail';
import { chf } from '~/lib/steuerkarte/format';

/** The residence at the withdrawal: the tax once, in percent of the capital, and its rank */
const store = useCapitalMapStore();
/** «Letzte Berechnung · 60/40» while the result on screen is a previous one */
const previous = usePreviousResult();
const summary = computed(() => store.model.value?.summary);
/** Schwyz still assesses with the former, higher tariff: said wherever its taxes are shown */
const provisional = computed(() => store.homeCanton.value === PROVISIONAL_CANTON);
const band = computed(() => store.model.value?.breaks.band ?? 100);
const reference = computed(() => store.model.value?.reference ?? 0);
/** The capital of the result on screen */
const amount = computed(() => store.capital.value?.amount ?? 0);
const share = computed(() =>
  amount.value > 0 ? percent((reference.value / amount.value) * 100) : '0,0'
);
</script>
