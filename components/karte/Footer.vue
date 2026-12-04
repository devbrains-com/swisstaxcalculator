<template>
  <footer class="wrap">
    <div class="foot">
      <p>
        <b>Berechnung</b>
        <template v-if="year">Steuerjahr {{ year }}. </template>Modellrechnung ohne Gewähr.
        <NuxtLink to="/datenschutz#methodik">So rechnen wir</NuxtLink>
      </p>
      <p>
        <b>Quellen</b>
        Tarife, Steuerfüsse, Abzüge: ESTV und Kantone. Grenzen: BFS, GEOSTAT{{
          year ? ` ${year}` : ''
        }}, via swiss-maps. Postleitzahlen: swisstopo. Wappen: Wikimedia Commons.
      </p>
      <p>
        <b>Deine Daten</b>
        Keine Cookies, keine Werbung, kein Tracking.
        <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
      </p>
      <div>
        <b>Mehr</b>
        <ul>
          <li>
            <NuxtLink :to="store?.calculatorLink.value ?? '/rechner'"
              >Detaillierter Rechner</NuxtLink
            >
          </li>
          <li><NuxtLink to="/datenschutz#methodik">Methodik</NuxtLink></li>
          <li><NuxtLink to="/datenschutz">Datenschutz</NuxtLink></li>
          <li><NuxtLink to="/datenschutz#impressum">Impressum</NuxtLink></li>
        </ul>
      </div>
    </div>
    <div class="footline">
      <span>Steuerkarte Schweiz{{ year ? ` · Steuerjahr ${year}` : '' }}</span>
      <span>Gehostet bei Hetzner in Nürnberg (Deutschland)</span>
    </div>
  </footer>
</template>

<script setup lang="ts">
// the tax year is the year of the result (text pages have no result: no year)
const store = useOptionalTaxMapStore();
const year = computed(() => store?.year.value);
</script>
