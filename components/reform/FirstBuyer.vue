<template>
  <!-- first-time buyer: no / yes, and the year of the purchase -->
  <div class="ypick fbpick" role="group" aria-label="Ersterwerb des Eigenheims">
    <span class="micro yp-l">Ersterwerb</span>
    <div class="seg yp-seg">
      <button type="button" :aria-pressed="!on" @click="store.setFirstBuyer(null)">Nein</button>
      <label class="yp-more fb-year" :class="{ on }">
        <span class="sr-only">Kaufjahr des ersten Eigenheims</span>
        <select :value="store.firstBuyer.value ?? ''" @change="onSelect">
          <option value="" disabled>Ja, gekauft …</option>
          <option v-for="year in years" :key="year" :value="year">Kauf {{ year }}</option>
        </select>
        <KarteIcon name="chevron" />
      </label>
    </div>
    <KarteInfo label="Erklärung: Ersterwerb" title="Ersterwerb">
      <p>
        Wer zum ersten Mal ein selbstbewohntes Eigenheim in der Schweiz kauft, darf dessen
        Schuldzinsen noch zehn Steuerjahre lang abziehen: im ersten Steuerjahr nach dem Kauf bis CHF
        10’000 (Ehepaare) oder CHF 5’000 (übrige), danach jedes Jahr einen Zehntel weniger.
      </p>
      <p>
        Das gilt auch für Käufe vor {{ store.reformYear.value }}, für die verbleibenden Jahre: Kauf
        {{ years[0] }} zählt {{ store.reformYear.value }} voll, Kauf {{ years[years.length - 1] }}
        noch mit einem Zehntel.
      </p>
      <p>
        Die Karte rechnet mit dem Betrag des Jahres {{ store.reformYear.value }}. Wie die Jahre
        genau gezählt werden, regelt eine Verordnung, die noch in der Vernehmlassung ist.
      </p>
    </KarteInfo>
  </div>
</template>

<script setup lang="ts">
import { firstBuyerChoices } from '~/lib/steuerkarte/reform';

/**
 * The first-time buyer deduction (DBG art. 33a): off, or the year of the first purchase. A native
 * list for the year (the keyboard and the wheel of a phone come with it). The page renders it
 * twice (below the headline on wide screens, above the map on small ones): no ids in here.
 */
const store = useReformMapStore();
const years = firstBuyerChoices();
const on = computed(() => store.firstBuyer.value !== null);
const onSelect = (event: Event) => {
  const year = Number((event.target as HTMLSelectElement).value);
  if (years.includes(year)) store.setFirstBuyer(year);
};
</script>
