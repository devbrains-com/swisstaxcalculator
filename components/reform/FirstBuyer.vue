<template>
  <!-- first-time buyer: no / yes, and the year the home could first be lived in -->
  <div class="ypick fbpick" role="group" aria-label="Ersterwerb des Eigenheims">
    <span class="micro yp-l">Ersterwerb</span>
    <div class="seg yp-seg">
      <button type="button" :aria-pressed="!on" @click="store.setFirstBuyer(null)">Nein</button>
      <label class="yp-more fb-year" :class="{ on }">
        <span class="sr-only">Jahr, in dem du dein erstes Eigenheim beziehen konntest</span>
        <select :value="store.firstBuyer.value ?? ''" @change="onSelect">
          <option value="" disabled>Ja, bezogen …</option>
          <option v-for="year in years" :key="year" :value="year">Bezug {{ year }}</option>
        </select>
        <KarteIcon name="chevron" />
      </label>
    </div>
    <KarteInfo label="Erklärung: Ersterwerb" title="Ersterwerb">
      <p>
        Wer zum ersten Mal ein selbstbewohntes Eigenheim in der Schweiz erwirbt, darf dessen
        Schuldzinsen noch zehn Steuerjahre lang abziehen: im ersten Jahr höchstens CHF 10’000
        (Ehepaare) oder CHF 5’000 (übrige), danach sinkt der Höchstbetrag jedes Jahr um einen
        Zehntel.
      </p>
      <p>
        <b>Bezug:</b> Die zehn Jahre beginnen im Steuerjahr nach dem Jahr, in dem du das Eigenheim
        tatsächlich und rechtlich bewohnen konntest. Bei einem fertigen Haus ist das meist das
        Kaufjahr, bei einem Neubau das Jahr, in dem er bezugsbereit war. Bezug {{ years[0] }} zählt
        {{ store.reformYear.value }} voll, Bezug {{ years[years.length - 1] }} noch mit einem
        Zehntel.
      </p>
      <p>
        <b>Angenommen:</b> Der Abzug steht jeder Person einmal im Leben zu. Ehepaare erhalten den
        vollen Betrag nur, wenn beide zum ersten Mal Wohneigentum erwerben.
      </p>
      <p>
        <b>Nicht abgebildet:</b> Fälle, die die Karte nicht kennen kann, etwa ein Ersatzobjekt, das
        die Laufdauer des ersten Eigenheims fortsetzt, oder ein Ehepaar, bei dem nur eine Person zum
        ersten Mal erwirbt.
      </p>
      <p>
        Die Karte rechnet mit dem Betrag des Jahres {{ store.reformYear.value }}. Die Regeln zur
        Laufdauer stehen in einer Verordnung, die noch in der Vernehmlassung ist.
      </p>
    </KarteInfo>
  </div>
</template>

<script setup lang="ts">
import { firstBuyerChoices } from '~/lib/steuerkarte/reform';

/**
 * The first-time buyer deduction (DBG art. 33a): off, or the year the first home could be lived
 * in (draft Liegenschaftskostenverordnung art. 10 al. 2: the duration starts in the tax year
 * after it). A native list for the year (the keyboard and the wheel of a phone come with it). The
 * page renders it twice (below the headline on wide screens, above the map on small ones): no
 * ids in here.
 */
const store = useReformMapStore();
const years = firstBuyerChoices();
const on = computed(() => store.firstBuyer.value !== null);
const onSelect = (event: Event) => {
  const year = Number((event.target as HTMLSelectElement).value);
  if (years.includes(year)) store.setFirstBuyer(year);
};
</script>
