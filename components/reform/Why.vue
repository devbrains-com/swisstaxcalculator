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
            <td><span class="rside">Heute</span><span>Einkommen</span></td>
            <td>
              <span class="rside">{{ after }}</span
              ><span>nicht mehr besteuert</span>
            </td>
          </tr>
          <tr>
            <th scope="row">Unterhalt</th>
            <td>
              <span class="rside">Heute</span
              ><span>abziehbar: tatsächliche Kosten oder Pauschale</span>
            </td>
            <td>
              <span class="rside">{{ after }}</span
              ><span
                >kein Abzug mehr für gewöhnlichen Unterhalt. Ausserhalb des Modells: Kosten der
                Denkmalpflege (beim Bund weiter abziehbar) und kantonale Sonderabzüge für
                Denkmalpflege, Energiesparen und Umweltschutz (längstens bis 2050) und Rückbau</span
              >
            </td>
          </tr>
          <tr>
            <th scope="row">Schuldzinsen</th>
            <td>
              <span class="rside">Heute</span
              ><span>abziehbar bis Vermögensertrag plus CHF 50’000</span>
            </td>
            <td>
              <span class="rside">{{ after }}</span
              ><span
                >nur noch im Verhältnis der vermieteten oder verpachteten Liegenschaften zum
                gesamten Vermögen. Mit dem Eigenheim allein: kein Abzug</span
              >
            </td>
          </tr>
          <tr>
            <th scope="row">Ersterwerb</th>
            <td><span class="rside">Heute</span><span>–</span></td>
            <td>
              <span class="rside">{{ after }}</span
              ><span
                >Schuldzinsen des ersten Eigenheims, einmal im Leben: im ersten Steuerjahr nach dem
                Bezug höchstens CHF 10’000 (Ehepaare) oder CHF 5’000 (übrige); der Höchstbetrag
                sinkt jedes Jahr um 10 % des ursprünglichen Höchstbetrags, zehn Jahre lang</span
              >
            </td>
          </tr>
          <tr>
            <th scope="row">Vermögenssteuer</th>
            <td><span class="rside">Heute</span><span>Steuerwert abzüglich Schulden</span></td>
            <td>
              <span class="rside">{{ after }}</span
              ><span
                >Steuerwert und Schulden zählen wie heute. Kanton Bern: Die Vermögenssteuerbremse
                kann den Betrag ändern</span
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- the first-time buyer of the page: the deduction of every remaining year -->
    <div v-if="buyer" class="rwhy-buyer">
      <p>
        <b>{{ buyer.text }}.</b> Abziehbar sind die bezahlten Schuldzinsen bis zu diesem
        Höchstbetrag. Die Karte zeigt {{ store.reformYear.value }}. {{ buyer.assumption }}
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
        abhängen, rechnen mit dem Einkommen ohne Eigenmietwert. Wie die Kantone ihre Gesetze
        anpassen, ist offen.
      </li>
      <li>
        <b>Vermögenssteuerbremse im Kanton Bern:</b> Die Vermögenssteuer ist dort auf 25 % des
        Vermögensertrags begrenzt, mindestens 2,4 ‰ des Vermögens. Ohne Eigenmietwert sinkt der
        Ertrag, die Vermögenssteuer kann sinken. Der Ersterwerberabzug zählt dabei nicht als Kosten:
        So beantragt es der Regierungsrat, beschlossen ist es nicht. Eingerechnet ist die Bremse
        nur, wenn das Eigenheim das einzige Vermögen ist; mit weiterem Vermögen oder weiteren
        Schulden ist dessen Ertrag unbekannt und die Bremse auf beiden Seiten nicht berechnet.
      </li>
      <li>
        <b>Ersterwerb:</b> Die Karte nimmt an, dass die Voraussetzungen erfüllt sind: erstes
        selbstbewohntes Eigenheim, bei Ehepaaren für beide. Nicht abgebildet sind Fälle, die sie
        nicht kennen kann, etwa ein Ersatzobjekt, das die Laufdauer des ersten Eigenheims fortsetzt.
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
        <b>Sonderabzüge:</b> Welche Kantone Abzüge für Energiesparen, Umweltschutz, Denkmalpflege
        oder Rückbau behalten, steht noch nicht fest. Beim Bund bleiben nur die Kosten der
        Denkmalpflege abziehbar.
      </li>
      <li>
        <b>Ersterwerb:</b> Wann die zehn Jahre beginnen, folgt dem Verordnungsentwurf vom 18.11.2026
        (Vernehmlassung bis 4.3.2027): im Steuerjahr nach dem Jahr, in dem das Eigenheim bewohnt
        werden kann.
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
import {
  firstBuyerAssumption,
  firstBuyerRows,
  firstBuyerText,
  REFORM_SOURCES
} from '~/lib/steuerkarte/reform';

/**
 * «Warum?» of the map of the imputed rental value: the rules of today and of 2029 side by side,
 * the first-time buyer deduction of the household year by year, what the map assumes, what is not
 * known yet and the official sources.
 */
const store = useReformMapStore();
const sources = REFORM_SOURCES;
/** The column of the new rules: "Ab 2029" */
const after = computed(() => `Ab ${store.reformYear.value}`);
/** The first-time buyer deduction of the inputs: in words and per year */
const buyer = computed(() => {
  const year = store.firstBuyer.value;
  if (year === null) return undefined;
  const relationship = store.relationship.value;
  return {
    text: firstBuyerText(relationship, year),
    assumption: firstBuyerAssumption(relationship),
    rows: firstBuyerRows(relationship, year, store.homeInput.value.interest ?? 0)
  };
});
</script>
