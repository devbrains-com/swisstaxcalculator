<template>
  <section id="warum" class="calc ycalc rcalc" aria-labelledby="sk-why-title">
    <div class="calc-head">
      <div>
        <span class="micro">Eigenmietwert · Regeln ab {{ store.reformYear.value }}</span>
        <h2 id="sk-why-title" tabindex="-1">
          Was sich ändert<template v-if="store.homeName.value">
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
              ? `${store.homeName.value}, ab ${store.reformYear.value} gegenüber heute`
              : 'Kein Wohnort gewählt'
          }}
          <b v-if="home">CHF {{ signed(home.total.diff) }}</b>
        </template>
      </KarteProfilePanel>
      <div class="rcol">
        <!-- the residence under both sets of rules, and the rows that change -->
        <div class="card ywhycard" :class="{ old: store.stale.value }">
          <template v-if="home && store.home.value !== null">
            <JahreTable
              :name="store.homeName.value ?? ''"
              from="Heute"
              :to="`Ab ${store.reformYear.value}`"
              :parts="home"
            />
            <ReformRows :bfs="store.home.value" wide />
          </template>
          <div v-else-if="store.ready.value && store.home.value === null" class="ledger-empty">
            <h3>Wo wohnst du?</h3>
            <p>
              Mit deinem Wohnort siehst du hier, was sich für dich ändert: Eigenmietwert, Unterhalt,
              Schuldzinsen und die Steuern von Bund, Kanton und Gemeinde.
            </p>
            <button class="btn pri" type="button" @click="store.openInputs(true)">
              Wohnort wählen
            </button>
          </div>
          <div v-else class="ywhy-wait" aria-hidden="true">
            <span v-for="n in 6" :key="n" class="sk-line" />
          </div>
        </div>
        <ReformWhy />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { signed } from '~/lib/steuerkarte/format';

/**
 * Below the map of the imputed rental value: the residence under both sets of rules by recipient
 * and the rows that change, the rules themselves with their sources («Warum?»), next to the
 * inputs that refine the household ("Mehr Angaben", the ones of the income map with the own
 * home).
 */
const store = useReformMapStore();
const home = computed(() => store.partsOf(store.home.value));
</script>
