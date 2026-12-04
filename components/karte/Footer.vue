<template>
  <footer class="wrap">
    <div class="foot">
      <p>
        <b>Berechnung</b>
        <template v-if="year">Steuerjahr {{ year }}. </template>Steuern von Bund, Kanton und
        Gemeinde sowie Personalsteuer, gerechnet aus dem Bruttolohn. Was wir dabei schätzen oder
        pauschal abziehen, steht Zeile für Zeile in der
        <NuxtLink to="/#berechnung">Berechnung</NuxtLink>. Modellrechnung ohne Gewähr: deine
        Steuerrechnung kann abweichen.
        <NuxtLink to="/datenschutz#methodik">So rechnen wir</NuxtLink>
      </p>
      <p>
        <b>Quellen</b>
        Steuertarife, Steuerfüsse und Abzüge: Eidgenössische Steuerverwaltung (ESTV), Kantone.
        Gemeindegrenzen: Bundesamt für Statistik (BFS), GEOSTAT<template v-if="year"
          >, Stand {{ year }}</template
        >, via swiss-maps. Postleitzahlen: swisstopo, Amtliches Ortschaftenverzeichnis.
        Kantonswappen: Wikimedia Commons (gemeinfrei).
      </p>
      <p>
        <b>Deine Daten</b>
        Keine Cookies, keine Werbung, kein Tracking. Die Seite lädt nichts von Dritten. Wir
        speichern nur, was gerechnet wurde, nicht wer gerechnet hat.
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
