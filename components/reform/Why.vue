<template>
  <!-- the rules of both sides, what is assumed, what is not known yet, and the sources -->
  <div class="card rwhy">
    <h3>Warum? Die Regeln im Vergleich</h3>
    <div class="rwhy-scroll">
      <table class="rrules">
        <thead>
          <tr>
            <td />
            <th scope="col">Heute</th>
            <th scope="col">Ab {{ store.reformYear.value }}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Eigenmietwert</th>
            <td data-side="Heute">Einkommen</td>
            <td :data-side="`Ab ${store.reformYear.value}`">nicht mehr besteuert</td>
          </tr>
          <tr>
            <th scope="row">Unterhalt</th>
            <td data-side="Heute">abziehbar: tatsächliche Kosten oder Pauschale</td>
            <td :data-side="`Ab ${store.reformYear.value}`">
              kein Abzug mehr. Kantone dürfen Abzüge für Denkmalpflege, für Energiesparen und
              Umweltschutz (längstens bis 2050) und für Rückbau weiter zulassen: nicht eingerechnet
            </td>
          </tr>
          <tr>
            <th scope="row">Schuldzinsen</th>
            <td data-side="Heute">abziehbar bis Vermögensertrag plus CHF 50’000</td>
            <td :data-side="`Ab ${store.reformYear.value}`">
              nur noch im Verhältnis der vermieteten oder verpachteten Liegenschaften zum gesamten
              Vermögen. Mit dem Eigenheim allein: kein Abzug
            </td>
          </tr>
          <tr>
            <th scope="row">Ersterwerb</th>
            <td data-side="Heute">–</td>
            <td :data-side="`Ab ${store.reformYear.value}`">
              Schuldzinsen des ersten Eigenheims: im ersten Steuerjahr nach dem Kauf bis CHF 10’000
              (Ehepaare) oder CHF 5’000 (übrige), jedes Jahr 10 % des Höchstbetrags weniger, zehn
              Jahre lang
            </td>
          </tr>
          <tr>
            <th scope="row">Vermögenssteuer</th>
            <td data-side="Heute">Steuerwert abzüglich Schulden</td>
            <td :data-side="`Ab ${store.reformYear.value}`">unverändert</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- the first-time buyer of the page: the deduction of every remaining year -->
    <div v-if="buyer" class="rwhy-buyer">
      <p>
        <b>{{ buyer.text }}.</b> Die Karte zeigt {{ store.reformYear.value }}; mit jedem Jahr
        steigen die Steuern etwas, bis der Abzug weg ist.
      </p>
      <ol class="rsched num" aria-label="Abziehbare Schuldzinsen pro Steuerjahr">
        <li v-for="row in buyer.rows" :key="row.year">
          <span>{{ row.year }}</span
          ><b>{{ chf(row.deducted) }}</b>
        </li>
      </ol>
    </div>

    <h4>So rechnet die Karte</h4>
    <ul class="rnotes">
      <li>
        <b>Gleiches Steuerjahr auf beiden Seiten:</b> Tarife, Abzüge und Steuerfüsse von
        {{ store.year.value ?? '–' }}. Die Tarife von {{ store.reformYear.value }} sind noch nicht
        bekannt. Nur die Regeln zum Eigenheim sind verschieden.
      </li>
      <li>
        <b>Gleiches Eigenheim überall:</b> dieselben Beträge in jeder Gemeinde, obwohl jeder Kanton
        den Eigenmietwert anders schätzt.
      </li>
      <li>
        <b>Nur das selbstbewohnte Eigenheim:</b> keine vermieteten Liegenschaften (ihr Anteil der
        Schuldzinsen bliebe abziehbar) und keine Zweitwohnung.
      </li>
      <li>
        <b>Kantonale Folgen wie im heutigen Gesetz:</b> Abzüge und Begrenzungen, die vom Einkommen
        abhängen, rechnen mit dem Einkommen ohne Eigenmietwert, im Kanton Bern auch die
        Vermögenssteuerbremse. Wie die Kantone ihre Gesetze anpassen, ist offen.
      </li>
    </ul>

    <h4>Noch nicht bekannt</h4>
    <ul class="rnotes">
      <li>
        <b>Liegenschaftssteuer auf Zweitliegenschaften:</b> Die Kantone dürfen neu eine solche
        Steuer auf überwiegend selbstgenutzten Zweitliegenschaften einführen. Ob und wie,
        entscheidet jeder Kanton selbst: nicht eingerechnet.
      </li>
      <li>
        <b>Kantonale Abzüge:</b> Welche Kantone Abzüge für Energiesparen, Umweltschutz,
        Denkmalpflege oder Rückbau behalten, steht noch nicht fest.
      </li>
      <li>
        <b>Ersterwerb:</b> Die Zählung der zehn Jahre folgt dem Verordnungsentwurf vom 18.11.2026
        (Vernehmlassung bis 4.3.2027): Der Abzug beginnt im Steuerjahr nach dem Kaufjahr.
      </li>
    </ul>

    <h4>Quellen</h4>
    <ul class="rsources">
      <li v-for="source in sources" :key="source.url">
        <a :href="source.url" target="_blank" rel="noopener">{{ source.label }}</a>
        <span>{{ source.what }}</span>
      </li>
    </ul>
    <p class="rwhy-foot">
      Modellrechnung, keine Steuerberatung.
      <NuxtLink to="/datenschutz#eigenmietwert">Methodik</NuxtLink>
    </p>
  </div>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';
import { firstBuyerRows, firstBuyerText, REFORM_SOURCES } from '~/lib/steuerkarte/reform';

/**
 * «Warum?» of the map of the imputed rental value: the rules of today and of 2029 side by side,
 * the first-time buyer deduction of the household year by year, what the map assumes, what is not
 * known yet and the official sources.
 */
const store = useReformMapStore();
const sources = REFORM_SOURCES;
/** The first-time buyer deduction of the inputs: in words and per year */
const buyer = computed(() => {
  const year = store.firstBuyer.value;
  if (year === null) return undefined;
  const relationship = store.relationship.value;
  return {
    text: firstBuyerText(relationship, year),
    rows: firstBuyerRows(relationship, year, store.homeInput.value.interest ?? 0)
  };
});
</script>
