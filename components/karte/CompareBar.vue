<template>
  <div v-if="store.compareDetails.value.length" class="cmpbar-side">
    <div class="r">
      <span class="micro"
        >Im Vergleich · {{ store.compareDetails.value.length }} von {{ max }}</span
      >
      <button type="button" class="tocalc" @click="store.showCalculation()">
        Zur Berechnung <KarteIcon name="down" />
      </button>
    </div>
    <ul aria-label="Im Vergleich">
      <li v-for="d in store.compareDetails.value" :key="d.item.id">
        <button
          type="button"
          class="cmpchip"
          :title="`${d.item.name} anzeigen`"
          @click="store.select(d.item.id, 'search')"
        >
          {{ d.item.name }}
        </button>
        <button
          type="button"
          class="cmpx"
          :aria-label="`${d.item.name} aus dem Vergleich entfernen`"
          @click="store.toggleCompare(d.item.id)"
        >
          <KarteIcon name="close" />
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { MAX_COMPARE } from '~/lib/steuerkarte/detail';

/**
 * The compared municipalities: they are the columns of the calculation below the map. Only shown
 * once something is compared.
 */
const store = useTaxMapStore();
const max = MAX_COMPARE;
</script>
