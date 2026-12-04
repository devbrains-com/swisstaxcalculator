<template>
  <div>
    <KarteMasthead slim />
    <main class="prose">
      <span class="micro">Datenschutz · Methodik · Quellen</span>
      <h1>Was wir speichern und wie wir rechnen</h1>
      <p class="lead">
        Kurz gesagt: Die Steuerkarte kommt ohne Cookies, ohne Werbung und ohne Tracking aus. Wir
        merken uns nur, was gerechnet wurde, nicht wer gerechnet hat.
      </p>
      <ul class="toc" aria-label="Inhalt">
        <li><a href="#datenschutz">Datenschutz</a></li>
        <li><a href="#methodik">Methodik</a></li>
        <li><a href="#quellensteuer">Quellensteuer</a></li>
        <li><a href="#quellen">Quellen</a></li>
        <li><a href="#impressum">Impressum</a></li>
      </ul>

      <h2 id="datenschutz">Datenschutz</h2>
      <h3>Was bei einer Berechnung passiert</h3>
      <p>
        Die Steuern rechnet unser Server, nicht dein Browser. Dafür schickt die Seite deine Angaben
        an den Server: Wohngemeinde, Bruttoeinkommen, Zivilstand und Anzahl Kinder. Zurück kommen
        die Steuern aller Gemeinden.
      </p>

      <h3>Was wir speichern</h3>
      <p>
        Um zu verstehen, wie die Karte genutzt wird, führen wir ein Nutzungsprotokoll. Pro
        Berechnung steht darin genau das:
      </p>
      <table>
        <thead>
          <tr>
            <th>Angabe</th>
            <th>In welcher Form</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Gemeinde</td>
            <td>die gewählte Wohngemeinde</td>
          </tr>
          <tr>
            <td>Bruttoeinkommen</td>
            <td>gerundet auf CHF 1’000</td>
          </tr>
          <tr>
            <td>Zivilstand</td>
            <td>ledig oder verheiratet</td>
          </tr>
          <tr>
            <td>Kinder</td>
            <td>Anzahl</td>
          </tr>
          <tr>
            <td>Geräteklasse</td>
            <td>Mobil oder Desktop</td>
          </tr>
          <tr>
            <td>Antwortzeit</td>
            <td>wie lange die Berechnung gedauert hat</td>
          </tr>
          <tr>
            <td>Zeitpunkt</td>
            <td>auf die Stunde gekürzt</td>
          </tr>
        </tbody>
      </table>

      <h3>Was wir nicht speichern</h3>
      <ul>
        <li>
          <b>Keine IP-Adresse</b> und <b>kein User-Agent</b> (Browserkennung) im Nutzungsprotokoll.
        </li>
        <li>
          <b>Keine Cookies</b> für Besucherinnen und Besucher. Das einzige Cookie der Seite ist ein
          Sitzungs-Cookie für die Anmeldung des Betreibers.
        </li>
        <li>
          Kein Konto, keine E-Mail-Adresse, kein Name. Keine Werbung, keine Analyse-Dienste von
          Dritten.
        </li>
      </ul>
      <p>
        Aus diesen Angaben lässt sich nicht ablesen, wer gerechnet hat. Wir geben sie nicht weiter
        und verkaufen sie nicht.
      </p>

      <h3>Was auf deinem Gerät bleibt</h3>
      <ul>
        <li>
          <b>Hell oder dunkel:</b> Wenn du das Farbschema umstellst, merkt sich dein Browser die
          Wahl im lokalen Speicher (kein Cookie, wird nicht übertragen).
        </li>
        <li>
          <b>Standort:</b> «Standort verwenden» fragt deinen Browser nach der Position. Welche
          Gemeinde dazu gehört, bestimmt die Seite direkt auf deinem Gerät. Die Koordinaten
          verlassen deinen Browser nicht; an den Server geht nur die Gemeinde, wie bei jeder anderen
          Auswahl.
        </li>
        <li>
          <b>Adresszeile:</b> Deine Angaben stehen im Link der Seite, damit du ihn speichern oder
          teilen kannst. Wer den Link bekommt, sieht diese Angaben.
        </li>
      </ul>

      <h3>Technik und Dritte</h3>
      <p>
        Die Karte lädt nichts von fremden Servern: Schriften, Kartengeometrie und Wappen liegen bei
        uns. Um dir die Seite zu schicken, sieht unser Server technisch bedingt deine IP-Adresse;
        ins Nutzungsprotokoll schreiben wir sie nicht. Der Server steht bei Hetzner in Europa.
      </p>
      <p>
        Eine Ausnahme: Der ältere <NuxtLink to="/rechner">Steuerrechner im Detail</NuxtLink> lädt
        seine Schrift (Inter) von rsms.me. Dabei erfährt dieser Anbieter deine IP-Adresse.
      </p>

      <h2 id="methodik">Methodik</h2>
      <p>
        Die Karte beantwortet eine Frage: Was würdest du mit deinem Lohn in jeder anderen Gemeinde
        an Steuern zahlen? Bei jeder Änderung rechnet der Server alle Gemeinden der Schweiz in einem
        Durchgang neu, mit dem Steuerrecht des Bundes, aller 26 Kantone und den Steuerfüssen der
        Gemeinden für das Steuerjahr 2026.
      </p>

      <h3>Der einfache Fall, den wir rechnen</h3>
      <ul>
        <li>
          Dein Bruttolohn ist das einzige Einkommen. Kein Vermögen, also keine Vermögenssteuer.
        </li>
        <li>
          Vom Bruttolohn gehen die Beiträge an AHV/IV/EO, ALV und Nichtberufsunfall ab. Beiträge an
          die Pensionskasse und Einzahlungen in die Säule 3a berücksichtigen wir nicht; damit fallen
          die Steuern eher etwas zu hoch aus.
        </li>
        <li>
          Abzüge nach den üblichen Pauschalen von Bund und Kanton: Berufskosten,
          Versicherungsprämien, Kinderabzüge und die weiteren Sozialabzüge.
        </li>
        <li>Keine Kirchensteuer. Alter 40.</li>
        <li>
          Verheiratet heisst hier: Eine Person verdient den ganzen Lohn, die andere hat kein
          Einkommen.
        </li>
      </ul>
      <p>
        Im Betrag enthalten sind die Einkommenssteuern von Bund, Kanton und Gemeinde sowie die
        Personalsteuer, wo es sie gibt. Die Bundessteuer ist überall gleich hoch; die Unterschiede
        kommen von Kanton und Gemeinde.
      </p>

      <h3>Wie die Karte zu lesen ist</h3>
      <ul>
        <li>
          <b>Farben:</b> Jede Gemeinde ist nach der Differenz zu deiner Wohngemeinde eingefärbt, in
          Franken pro Jahr. Solange du keine Wohngemeinde gewählt hast, vergleichen wir mit dem
          Schweizer Median, also der Gemeinde in der Mitte der Rangliste.
        </li>
        <li>
          <b>Stufen:</b> Sieben Klassen mit runden Grenzen, symmetrisch um «etwa gleich». Die
          Grenzen richten sich nach der Streuung für deine Angaben, damit die Karte bei jedem
          Einkommen Unterschiede zeigt. Die Legende nennt die Grenzen und wie viele Gemeinden in
          jede Klasse fallen.
        </li>
        <li>
          <b>Rang:</b> Rang 1 ist die günstigste Gemeinde. Gemeinden mit dem gleichen Betrag teilen
          sich den Rang.
        </li>
        <li>
          <b>Kantonsansicht:</b> Der Wert eines Kantons ist der Median seiner Gemeinden, jede
          Gemeinde zählt gleich (nicht nach Einwohnerzahl gewichtet).
        </li>
        <li><b>Steuerbelastung in Prozent:</b> Steuern geteilt durch den Bruttolohn.</li>
        <li>
          <b>Stadt Basel:</b> Die Stadt erhebt keine eigene Gemeindesteuer, der Kanton besteuert
          beides. Wir zeigen darum einen Betrag «Kanton (inkl. Stadt Basel)». Riehen und Bettingen
          haben eine eigene Gemeindesteuer.
        </li>
      </ul>

      <h3>Wie wir prüfen</h3>
      <p>
        Wir vergleichen unsere Berechnung laufend mit dem Steuerrechner der Eidgenössischen
        Steuerverwaltung (ESTV): pro Kanton zwei Gemeinden mit je 96 Fällen, dazu Fälle mit
        Bruttolohn und Abzügen. Wo wir bewusst vom ESTV-Rechner abweichen, weil das Gesetz etwas
        anderes sagt, ist das mit Rechtsgrundlage dokumentiert. Alle Beträge sind auf ganze Franken
        gerundet.
      </p>
      <div class="box">
        <p>
          <b>Das ist eine Modellrechnung, keine Steuerrechnung.</b> Deine tatsächlichen Steuern
          hängen von deinen Abzügen, deinem Vermögen, deiner Konfession und weiteren Umständen ab.
          Für deinen genauen Fall nimm den
          <NuxtLink to="/rechner">Steuerrechner im Detail</NuxtLink> oder frag dein Steueramt. Alle
          Angaben ohne Gewähr.
        </p>
      </div>

      <h2 id="quellensteuer">Quellensteuer</h2>
      <p>
        Wenn du an der Quelle besteuert wirst (zum Beispiel mit Ausweis B oder L), zieht dir der
        Arbeitgeber die Steuer direkt vom Lohn ab, nach einem Tarif deines Kantons. Dieser Tarif ist
        im ganzen Kanton gleich: In welcher Gemeinde du wohnst, spielt dafür keine Rolle.
      </p>
      <p>
        Die Gemeinde zählt erst mit einer <b>nachträglichen ordentlichen Veranlagung</b>. Sie ist
        obligatorisch, wenn dein Bruttolohn in einem Jahr CHF 120’000 erreicht, und du kannst sie
        bis Ende März des Folgejahres freiwillig beantragen. Dann wirst du wie alle anderen nach den
        Steuerfüssen deiner Wohngemeinde besteuert, und die Karte gilt auch für dich. Achtung: Wer
        einmal ordentlich veranlagt wurde, bleibt es in den folgenden Jahren.
      </p>

      <h2 id="quellen">Quellen</h2>
      <table>
        <thead>
          <tr>
            <th>Daten</th>
            <th>Herkunft</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Tarife, Steuerfüsse, Abzüge</td>
            <td>
              Eidgenössische Steuerverwaltung (ESTV),
              <a href="https://swisstaxcalculator.estv.admin.ch" rel="noopener">Steuerrechner</a>;
              Steuergesetze der Kantone
            </td>
          </tr>
          <tr>
            <td>Gemeinde- und Kantonsgrenzen, Seen</td>
            <td>
              Bundesamt für Statistik (BFS), GEOSTAT, generalisierte Gemeindegrenzen, Stand 2026;
              aufbereitet mit
              <a href="https://github.com/interactivethings/swiss-maps" rel="noopener"
                >swiss-maps</a
              >
            </td>
          </tr>
          <tr>
            <td>Postleitzahlen</td>
            <td>Bundesamt für Landestopografie (swisstopo), Amtliches Ortschaftenverzeichnis</td>
          </tr>
          <tr>
            <td>Kantonswappen</td>
            <td>Wikimedia Commons, gemeinfrei</td>
          </tr>
          <tr>
            <td>Schriften</td>
            <td>Fraunces, Geist und Geist Mono (SIL Open Font License), bei uns gehostet</td>
          </tr>
        </tbody>
      </table>

      <h2 id="impressum">Impressum</h2>
      <div class="box placeholder">
        <p>
          Die Angaben zum Betreiber (Name, Adresse, Kontakt) folgen hier vor der Veröffentlichung.
        </p>
      </div>
    </main>
    <KarteFooter />
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'karte' });

const title = 'Datenschutz und Methodik · Steuerkarte Schweiz';
const description =
  'Was die Steuerkarte Schweiz speichert (keine IP-Adresse, keine Cookies), wie die Steuern berechnet werden und woher die Daten stammen.';
useHead({
  title,
  htmlAttrs: { lang: 'de-CH' },
  meta: [
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description }
  ]
});
</script>
