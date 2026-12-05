<template>
  <KarteInfo
    label="Erklärung: Bezug auf mehrere Jahre verteilen"
    title="Auf mehrere Jahre verteilen"
  >
    <p>
      <b>Jedes Steuerjahr zählt für sich.</b> Alle Bezüge eines Jahres werden zusammengezählt, fast
      überall auch die deines Ehepartners.
    </p>
    <ul>
      <li>
        <b>Säule 3a:</b> jedes Konto nur ganz, frühestens 5 Jahre vor dem Referenzalter. Mehrere
        Konten, mehrere Jahre.
      </li>
      <li>
        <b>Pensionskasse:</b> Teilbezüge in höchstens 3 Schritten, wenn dein Reglement es erlaubt.
      </li>
      <li>Wir rechnen mit gleich grossen Teilen und dem Tarif {{ year }} für jedes Jahr.</li>
    </ul>
    <p>Das Steueramt kann sehr eng gestaffelte Bezüge zusammenrechnen.</p>
  </KarteInfo>
</template>

<script setup lang="ts">
/** What staggering a withdrawal means, and what the page assumes for it */
const store = useCapitalMapStore();
const year = computed(() => store.year.value ?? '');
</script>
