<template>
  <div v-if="store.compareDetails.value.length" class="cmpbar">
    <ul aria-label="Zum Vergleich gemerkt">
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
    <button class="btn pri" type="button" @click="store.openPanel('compare')">
      Vergleichen <KarteIcon name="arrow" />
    </button>
  </div>
</template>

<script setup lang="ts">
/** Pinned municipalities; only shown once something is pinned */
const store = useTaxMapStore();
</script>
