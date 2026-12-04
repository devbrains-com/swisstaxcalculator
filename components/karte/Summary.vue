<template>
  <section class="result" aria-live="polite" aria-label="Dein Wohnort im Vergleich">
    <!-- first load -->
    <div v-if="!store.ready.value" aria-hidden="true">
      <span class="sk-line" style="width: 38%" />
      <span class="sk-line" style="width: 70%; height: 26px; margin: 12px 0 16px" />
      <span class="sk-line" style="width: 100%; height: 40px" />
    </div>

    <!-- quick start: no home yet -->
    <div v-else-if="!summary" class="result-body">
      <div class="rhead">
        <span class="micro">So startest du</span>
        <span class="micro">Steuerjahr {{ store.result.value?.year }}</span>
      </div>
      <p class="cta">Wo wohnst du?</p>
      <p class="cta-text">
        Wähl deinen Wohnort: Dann siehst du deinen Rang und in wie vielen Gemeinden du weniger oder
        mehr zahlen würdest. Bis dahin vergleicht die Karte mit dem Schweizer Median (CHF
        {{ chf(store.model.value?.reference ?? 0) }}).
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
        <span class="micro">Steuerjahr {{ store.result.value?.year }}</span>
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
const summary = computed(() => store.model.value?.summary);
const band = computed(() => store.model.value?.breaks.band ?? 100);
</script>
