<template>
  <section id="warum" class="calc ycalc" aria-labelledby="sk-why-title">
    <div class="calc-head">
      <div>
        <span class="micro">Jahresvergleich · {{ years }}</span>
        <h2 id="sk-why-title" tabindex="-1">
          Was sich geändert hat<template v-if="store.homeName.value">
            <em> in {{ store.homeName.value }}</em></template
          >
        </h2>
      </div>
    </div>
    <div class="calc-grid">
      <KarteProfilePanel>
        <template #live>
          {{
            store.homeName.value
              ? `${store.homeName.value}, ${store.toYear.value} gegenüber ${store.shownFrom.value}`
              : 'Kein Wohnort gewählt'
          }}
          <b v-if="home">CHF {{ signed(home.total.diff) }}</b>
        </template>
      </KarteProfilePanel>
      <!-- the residence in both years, and why -->
      <div class="card ywhycard" :class="{ old: store.stale.value }">
        <template v-if="home && store.home.value !== null">
          <JahreTable
            :name="store.homeName.value ?? ''"
            :from="store.shownFrom.value"
            :to="store.toYear.value"
            :parts="home"
          />
          <JahreWhy :bfs="store.home.value" wide />
        </template>
        <div v-else-if="store.ready.value && store.home.value === null" class="ledger-empty">
          <h3>Wo wohnst du?</h3>
          <p>
            Mit deinem Wohnort siehst du hier, was sich für dich geändert hat: Steuerfuss, Tarif,
            Abzüge.
          </p>
          <button class="btn pri" type="button" @click="store.openInputs(true)">
            Wohnort wählen
          </button>
        </div>
        <div v-else class="ywhy-wait" aria-hidden="true">
          <span v-for="n in 6" :key="n" class="sk-line" />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { signed } from '~/lib/steuerkarte/format';

/**
 * Below the map of the year comparison: the residence in both years by recipient and why its
 * taxes changed, next to the inputs that refine the household ("Mehr Angaben", the ones of the
 * income map).
 */
const store = useYearMapStore();
const home = computed(() => store.partsOf(store.home.value));
const years = computed(() => `${store.toYear.value} gegenüber ${store.shownFrom.value}`);
</script>
