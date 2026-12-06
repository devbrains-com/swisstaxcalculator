<template>
  <!-- why the federal share is (not) the same in every municipality: next to «Bund» in the
       detail and next to «davon Bund» in the summary -->
  <KarteInfo label="Erklärung: Bundessteuer" title="Bundessteuer">
    <p v-if="!store.federalExcept.value">
      Der Bundesanteil ist für diesen Haushalt in jeder Gemeinde gleich. Die Kartenfarbe enthält
      ihn.
    </p>
    <!-- a canton with a practice of its own for the federal tax (TI) -->
    <p v-else>
      Der Bundesanteil ist für diesen Haushalt überall gleich, ausser
      {{ store.federalExcept.value }}: Dort gehen die Kinderabzüge auch beim Bund ganz an die Person
      mit dem höheren Einkommen. Die Kartenfarbe enthält ihn.
    </p>
  </KarteInfo>
</template>

<script setup lang="ts">
const store = useMarriageMapStore();
</script>
