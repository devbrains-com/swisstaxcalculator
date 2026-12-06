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
        an den Server: Wohngemeinde, Bruttoeinkommen, Zivilstand, Anzahl Kinder und was du unter
        «Mehr Angaben» einträgst. Zurück kommen die Steuern aller Gemeinden.
      </p>
      <p>
        Beim <NuxtLink to="/kapitalbezug">Kapitalbezug</NuxtLink> ist es dasselbe: An den Server
        gehen Wohngemeinde, Kapital, Zivilstand, auf wie viele Jahre du den Bezug verteilst und was
        du unter «Mehr Angaben» einträgst (Alter, Geschlecht, Konfession, Kinder, Anteil des
        Ehepartners).
      </p>
      <p>
        Bei der <NuxtLink to="/heirat">Heiratsstrafe</NuxtLink> gehen Wohngemeinde, die beiden
        Löhne, Anzahl Kinder, Vermögen und Konfession an den Server.
      </p>
      <p>
        Der <NuxtLink to="/jahresvergleich">Jahresvergleich</NuxtLink> schickt dieselben Angaben wie
        die Einkommenskarte, dazu das Vergleichsjahr. Damit ein weiteres Jahr schneller rechnet,
        behält der Server die Steuerbeträge der letzten Berechnungen für kurze Zeit im
        Arbeitsspeicher: ohne Bezug zu dir, nicht auf der Festplatte und nicht im Protokoll.
      </p>
      <p>
        Die Karte zum <NuxtLink to="/eigenmietwert">Eigenmietwert</NuxtLink> schickt dieselben
        Angaben wie die Einkommenskarte mit den Beträgen deines Eigenheims, dazu das Bezugsjahr
        eines Ersterwerbs. Die Beträge des Eigenheims und das Bezugsjahr stehen nicht im Protokoll.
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
            <td>Karte</td>
            <td>Einkommen, Kapitalbezug, Heiratsstrafe, Jahresvergleich oder Eigenmietwert</td>
          </tr>
          <tr>
            <td>Gemeinde</td>
            <td>die gewählte Wohngemeinde (leer, solange du keine gewählt hast)</td>
          </tr>
          <tr>
            <td>Bruttoeinkommen oder Kapital</td>
            <td>
              gerundet auf CHF 1’000 (Heiratsstrafe: beide Löhne zusammen, ohne ihre Aufteilung)
            </td>
          </tr>
          <tr>
            <td>Jahre</td>
            <td>nur beim Kapitalbezug: auf wie viele Jahre er verteilt ist (1 bis 5)</td>
          </tr>
          <tr>
            <td>Vergleichsjahr</td>
            <td>nur beim Jahresvergleich: das frühere Steuerjahr (zum Beispiel 2025)</td>
          </tr>
          <tr>
            <td>Zivilstand</td>
            <td>ledig oder verheiratet (Heiratsstrafe: immer verheiratet)</td>
          </tr>
          <tr>
            <td>Kinder</td>
            <td>Anzahl</td>
          </tr>
          <tr>
            <td>Mehr Angaben</td>
            <td>
              nur wie viele Angaben du angepasst hast (eine Zahl, zum Beispiel 3). Die Angaben
              selbst, also Alter, Geschlecht, Konfession, Vermögen, Pensionskasse, Säule 3a und alle
              anderen Beträge, speichern wir nicht
            </td>
          </tr>
          <tr>
            <td>Geräteklasse</td>
            <td>
              Mobil oder Desktop, abgeleitet aus der Browserkennung (User-Agent); die Kennung selbst
              speichern wir nicht
            </td>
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
          <b>Keine IP-Adresse</b>, nirgends: nicht im Nutzungsprotokoll und auch sonst auf dem
          ganzen Weg deiner Anfrage nicht. Der vorgeschaltete Server (Reverse Proxy) führt kein
          Zugriffsprotokoll, die Anwendung schreibt keine IP-Adressen in ihre Protokolle, und die
          Datenbank sieht nur unseren eigenen Server.
        </li>
        <li>
          <b>Kein User-Agent</b> (Browserkennung). Wir leiten daraus nur ab, ob du mobil oder am
          Desktop bist.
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

      <h3 id="browser">Was auf deinem Gerät bleibt</h3>
      <ul>
        <li>
          <b>Deine Angaben:</b> Damit nach dem Neuladen alles noch da ist, merkt sich dein Browser
          deine Angaben im lokalen Speicher (localStorage, Eintrag «{{ STORAGE_KEY }}»): Wohnort,
          Lohn, Zivilstand, Kinder, alles unter «Mehr Angaben», deinen Vergleich und die Ansicht der
          Karte. Die Angaben zum Kapitalbezug (Kapital, Jahre, «Mehr Angaben», Vergleich) stehen in
          einem eigenen Eintrag («{{ CAPITAL_STORAGE_KEY }}»), die zur Heiratsstrafe (Lohn,
          Aufteilung, Vermögen, Konfession) ebenfalls («{{ MARRIAGE_STORAGE_KEY }}»); Wohnort,
          Zivilstand und Kinder gelten für alle Karten. Das ist kein Cookie und wird nicht
          übertragen: Der Speicher bleibt in diesem Browser auf diesem Gerät. An den Server gehen
          deine Angaben nur für die Berechnung, wie oben beschrieben. «Angaben löschen» unter «Mehr
          Angaben» leert alle Einträge, auch für andere offene Tabs und fürs Zurückblättern. Oder
          gleich hier:
          <button class="btn sm" type="button" @click="clearStored">
            Gespeicherte Angaben löschen
          </button>
          <span class="cleared" role="status">{{ cleared ? 'Gelöscht.' : '' }}</span>
        </li>
        <li>
          <b>Hell oder dunkel:</b> Wenn du das Farbschema umstellst, merkt sich dein Browser die
          Wahl ebenfalls im lokalen Speicher (Eintrag «sk-theme»).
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
        Die Seite lädt nichts von fremden Servern: Schriften, Kartengeometrie und Wappen liegen bei
        uns. Das gilt auch für den <NuxtLink to="/rechner">detaillierten Rechner</NuxtLink>. Um dir
        die Seite zu schicken, verarbeitet unser Server technisch bedingt deine IP-Adresse;
        gespeichert oder protokolliert wird sie nicht.
      </p>
      <p>Webserver und Datenbank stehen bei Hetzner, Rechenzentrum Nürnberg (Deutschland).</p>

      <h2 id="methodik">Methodik</h2>
      <p>
        Die Karte beantwortet eine Frage: Was würdest du mit deinem Lohn in jeder anderen Gemeinde
        an Steuern zahlen? Bei jeder Änderung rechnet der Server alle Gemeinden der Schweiz in einem
        Durchgang neu, mit dem Steuerrecht des Bundes, aller 26 Kantone und den Steuerfüssen der
        Gemeinden. Das Steuerjahr steht auf der Karte; Gemeindegrenzen, Gemeindeliste und
        Postleitzahlen sind immer die dieses Jahres.
      </p>

      <h3>Der einfache Fall, mit dem wir beginnen</h3>
      <ul>
        <li>
          Dein Bruttolohn ist das einzige Einkommen. Kein Vermögen, also keine Vermögenssteuer.
        </li>
        <li>Vom Bruttolohn gehen die Beiträge an AHV/IV/EO, ALV und Nichtberufsunfall ab.</li>
        <li>
          Dazu kommen die Beiträge an die Pensionskasse. Wie hoch deine sind, wissen wir nicht; wir
          schätzen sie für das Alter 40 so wie der Steuerrechner der ESTV (Werte 2026): Versichert
          ist ab einem Jahreslohn über CHF 22’680. Auf den Lohnteil zwischen CHF 26’460
          (Koordinationsabzug) und CHF 90’720, mindestens CHF 3’780, fallen 10 % Altersgutschrift
          an, das gesetzliche Minimum (BVG). Auf den Lohn darüber rechnen wir 7 %, denn viele
          Pensionskassen versichern auch ihn. Die Hälfte davon zahlst du. Bei CHF 100’000 Lohn sind
          das CHF 3’538 im Jahr, bei CHF 150’000 CHF 5’288. Deine Kasse kann mehr oder weniger
          abziehen: Mit dem Betrag aus deinem Lohnausweis (Ziffer 10.1) wird die Rechnung genauer.
          Bis zu einem Jahreslohn von CHF 22’680 rechnen wir ohne Pensionskasse, ebenso nach dem
          Pensionsalter (wir fragen das Geschlecht nicht ab und rechnen mit 65), solange du keinen
          Beitrag eingibst. Einzahlungen in die Säule 3a rechnen wir erst ein, wenn du sie angibst.
        </li>
        <li>
          Abzüge von Bund und Kanton: die Pauschale für Berufskosten, geschätzte
          Versicherungsprämien (CHF 4’560 pro erwachsene Person), Kinderabzüge und die weiteren
          Sozialabzüge. Welcher Wert eine Annahme, von dir eingegeben oder gesetzlich fest ist,
          steht Zeile für Zeile in der <NuxtLink to="/#berechnung">Berechnung</NuxtLink> unter der
          Karte.
        </li>
        <li>Keine Kirchensteuer. Alter 40.</li>
        <li>
          Kein Abzug für auswärtige Verpflegung: Ob du ihn hast, hängt vom Arbeitsort ab (Kantine,
          Weg nach Hause), nicht vom Lohn. Darum nehmen wir ihn nicht an, bis du ihn angibst.
        </li>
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

      <h3>Mehr Angaben</h3>
      <p>
        Jede dieser Annahmen kannst du in der Berechnung unter «Mehr Angaben» ersetzen: Alter und
        Konfession (mit Kirchensteuer), den Lohn der zweiten Person, Alter, Ausbildung und
        Betreuungskosten der Kinder, deinen Pensionskassenbeitrag, Einzahlungen in die Säule 3a,
        Fahrkosten, Versicherungsprämien und dein Vermögen (mit Vermögenssteuer). Ein volljähriges
        Kind, das nicht in Ausbildung ist, zählt steuerlich nicht mehr als Kind: kein Kinderabzug
        und kein Elterntarif. Dazu kommen auswärtige Verpflegung, tatsächliche Berufskosten, die
        Miete (Mietzinsabzug in Zug und Waadt) und übrige Abzüge. Jede Änderung rechnet alle
        Gemeinden neu; Karte, Rangliste und Berechnung zeigen immer dieselben Zahlen.
      </p>
      <p>
        Wohneigentum: Unter «Weitere Angabe» trägst du Eigenmietwert, Hypothekarzinsen, Steuerwert
        und Hypothek aus deiner Steuerveranlagung ein, auf Wunsch auch die tatsächlichen
        Unterhaltskosten, das Baujahr und einen abweichenden Eigenmietwert des Bundes. Wir rechnen
        in jeder Gemeinde mit denselben Werten. In Wirklichkeit schätzt jeder Kanton Eigenmietwert
        und Steuerwert nach eigener Methode: Der Vergleich stimmt im Groben, einzelne Beträge sind
        ungefähr. Für den Unterhalt gilt die Pauschale des Kantons (je nach Alter des Gebäudes), wo
        sie höher ist als deine Kosten; Schuldzinsen sind bis zum Eigenmietwert plus CHF 50’000
        abziehbar. Das gilt bis zum Steuerjahr 2028, ab 2029 fällt der Eigenmietwert weg.
      </p>
      <p>
        Noch nicht möglich sind Renten statt Lohn, Erträge aus Wertschriften und Konkubinat. Wer an
        der Quelle besteuert wird (zum Beispiel mit Ausweis B), zahlt nach einem kantonalen Tarif:
        Die Gemeinde zählt dann erst mit einer ordentlichen Veranlagung.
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

      <h3>Negative Beträge und Steuersätze</h3>
      <p>
        Einige Kantone zahlen eine Gutschrift pro Kind aus, auch wenn sie höher ist als die Steuer
        (zum Beispiel Schaffhausen). Dann ist der Betrag negativ: eine Rückerstattung. Wir zeigen
        ihn mit Minuszeichen. Die <b>Steuerbelastung</b> ist der Betrag geteilt durch den
        Bruttolohn, der <b>Grenzsteuersatz</b> der Anteil, der von CHF 1’000 mehr Lohn an die
        Steuern geht. Beide Werte sind an deinem Lohn exakt gerechnet, auch in der Kurve.
      </p>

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
          <NuxtLink to="/rechner">detaillierten Rechner</NuxtLink> oder frag dein Steueramt. Alle
          Angaben ohne Gewähr.
        </p>
      </div>

      <h3 id="kapitalbezug">Kapitalbezug</h3>
      <p>
        Die Karte <NuxtLink to="/kapitalbezug">Kapitalbezug</NuxtLink> rechnet die Steuer auf
        Kapital aus Pensionskasse, Freizügigkeit und Säule 3a. Sie wird getrennt vom übrigen
        Einkommen erhoben, einmal im Jahr des Bezugs und ohne Abzüge: beim Bund zu einem Fünftel des
        normalen Tarifs, in den Kantonen nach 26 eigenen Regeln. Welche Regel dein Kanton anwendet,
        steht auf der Karte beim Ort.
      </p>
      <ul>
        <li>
          Alle Bezüge eines Jahres zählen zusammen, ausser in Basel-Stadt und Basel-Landschaft auch
          die deines Ehepartners. Wir rechnen mit einem Betrag für Pensionskasse und Säule 3a.
        </li>
        <li>
          <b>Auf mehrere Jahre verteilt</b> heisst: gleich grosse Teile auf den Franken genau, jeder
          für sich besteuert und zusammengezählt. Für jedes Jahr gelten die Tarife und Steuerfüsse
          des gezeigten Steuerjahres (spätere kennt niemand), du wirst jedes Jahr ein Jahr älter
          (zählt nur im Tessin und im Wallis), sonst bleibt alles gleich. Ob dein Steueramt die
          Staffelung anerkennt und was deine Pensionskasse erlaubt, kann die Karte nicht wissen.
        </li>
        <li>
          Ohne weitere Angaben: Alter 65, konfessionslos, keine Kinder im Haushalt; bei Ehepaaren
          gehört das Kapital einer Person.
        </li>
        <li>
          <b>Schwyz:</b> Das geltende Gesetz begrenzt die einfache Steuer seit 2026 auf 1,5 %.
          Dagegen läuft eine Beschwerde am Bundesgericht; bis zum Entscheid veranlagt der Kanton
          vorläufig nach dem alten Tarif (höchstens 2,5 %) und korrigiert danach. Die Karte zeigt
          das geltende Gesetz und weist bei jeder Schwyzer Gemeinde darauf hin.
        </li>
      </ul>

      <h3 id="heirat">Heiratsstrafe</h3>
      <p>
        Die Karte <NuxtLink to="/heirat">Heiratsstrafe</NuxtLink> rechnet für dasselbe Paar zweimal:
        verheiratet (eine gemeinsame Steuererklärung, wie heute) und unverheiratet (zwei
        Steuererklärungen). Sie zeigt die Differenz: über null die Heiratsstrafe, unter null den
        Heiratsbonus. Beide Rechnungen gelten nach dem Recht des gezeigten Steuerjahres.
      </p>
      <ul>
        <li>
          <b>Unverheiratet</b> heisst hier: dieselben zwei Personen im Konkubinat, jede mit ihrem
          Lohn, den Abzügen und dem Tarif einer unverheirateten Person, die nicht allein wohnt.
        </li>
        <li>
          <b>Kinder</b> sind gemeinsame Kinder: gemeinsame elterliche Sorge, keine
          Unterhaltszahlungen, die Kinder leben bei beiden. Wie das Gesetz sie dann zuteilt, ist je
          nach Steuer verschieden:
          <ul>
            <li>
              <b>Bund und die meisten Kantone</b> (ZH, BE, LU, OW, NW, FR, SO, BS, SH, AR, AI, TI,
              NE, GE): Kinderabzug und Versicherungsabzug für das Kind je zur Hälfte; den
              Elterntarif hat die Person, die mehr zum Unterhalt beiträgt. Wir nehmen dafür die
              Person mit dem höheren Reineinkommen, also dem Lohn nach den Abzügen (Kreisschreiben
              Nr. 30 der ESTV). In BE, FR, OW, TI und GE gehen die Abzüge ganz an eine Person, wenn
              die andere kein oder fast kein Einkommen hat. Das Tessin wendet das auch bei der
              Bundessteuer an.
            </li>
            <li>
              <b>SZ, GL, BL, SG, GR, AG, TG, ZG:</b> Kinderabzug und Elterntarif ganz bei der Person
              mit dem höheren Reineinkommen (in Zug wird der Versicherungsabzug für das Kind
              geteilt).
            </li>
            <li>
              <b>UR, JU:</b> halbe Kinderabzüge, kein Elterntarif für Paare im Konkubinat.
              <b>VD, VS:</b> halbe Kinderabzüge, dazu je die Hälfte des Familienquotienten für das
              Kind (VD) und des Familienrabatts (VS).
            </li>
          </ul>
          Der Rechner der ESTV kann ein Kind nur einer Person zuteilen. Wo das Gesetz teilt, weicht
          die Karte darum bewusst von ihm ab. Beispiel Waadt, zwei Kinder: Der Rechner gibt einer
          Person 2,0 Anteile am Familienquotienten und der anderen 1,0. Das Gesetz gibt beiden 1,5.
          In Graubünden nehmen wir an, dass die Abzüge an die Person mit dem höheren Reineinkommen
          übertragen werden, wie es das Gesetz erlaubt.
        </li>
        <li>
          <b>Vermögen</b> gehört beiden je zur Hälfte, beide haben dieselbe Konfession. Der Lohn ist
          das einzige Einkommen, ohne Einzahlungen in die Säule 3a. Wo ein Kanton die Miete abzieht
          (VD, ZG), rechnen wir mit einer Haushaltsmiete: verheiratet und unverheiratet gleich hoch.
        </li>
        <li>
          <b>Bundessteuer:</b> Bei diesen Eingaben ist der Unterschied bei der Bundessteuer in allen
          Gemeinden gleich, mit einer Ausnahme: im Tessin, wenn das Paar gemeinsame Kinder hat und
          eine Person kein oder nur ein kleines Einkommen hat. Die Farbe der Karte zeigt die gesamte
          Differenz, einschliesslich Bund.
        </li>
        <li>
          <b>Nicht berücksichtigt:</b> Unterhaltszahlungen, andere Regelungen der Obhut,
          verschiedene Konfessionen und kantonale Abzüge für die Unterstützung der Partnerin oder
          des Partners.
        </li>
        <li>
          <b>Ab 2032</b> gilt die Individualbesteuerung (angenommen am 8. März 2026): Jede Person
          wird einzeln besteuert. Die Kantone legen ihre neuen Tarife noch fest; die Karte rechnet
          dazu nichts voraus.
        </li>
      </ul>

      <h3 id="eigenmietwert">Eigenmietwert</h3>
      <p>
        Die Karte <NuxtLink to="/eigenmietwert">Eigenmietwert</NuxtLink> rechnet denselben Haushalt
        mit Eigenheim zweimal: nach den heutigen Regeln und nach den Regeln, die ab dem Steuerjahr
        2029 gelten (Bundesgesetz über den Systemwechsel bei der Wohneigentumsbesteuerung vom
        20.12.2024, Volksabstimmung vom 28.9.2025, Inkrafttreten am 1.1.2029). Unter null zahlst du
        nach der Reform weniger, über null mehr.
      </p>
      <ul>
        <li>
          <b>Gleiches Steuerjahr:</b> Beide Seiten rechnen mit Tarifen, Abzügen und Steuerfüssen des
          neusten vollständigen Steuerjahrs. Die Tarife und Steuerfüsse von 2029 sind noch nicht
          bekannt. Verschieden sind nur die Regeln zum Eigenheim.
        </li>
        <li>
          <b>Ab 2029:</b> Der Eigenmietwert ist kein Einkommen mehr, Unterhalt ist nicht mehr
          abziehbar. Schuldzinsen sind nur noch im Verhältnis der vermieteten oder verpachteten
          Liegenschaften zum gesamten Vermögen abziehbar; mit dem Eigenheim allein ist das null. Die
          Vermögenssteuer bleibt.
        </li>
        <li>
          <b>Ersterwerb:</b> Wer zum ersten Mal ein selbstbewohntes Eigenheim erwirbt, zieht
          Schuldzinsen bis zu einem Höchstbetrag ab: im ersten Steuerjahr CHF 10’000 (Ehepaare) oder
          CHF 5’000 (übrige), jedes Jahr 10 % des Höchstbetrags weniger. Die zehn Jahre beginnen im
          Steuerjahr nach dem Jahr, in dem das Eigenheim bewohnt werden konnte (Bezug); so steht es
          im Verordnungsentwurf vom 18.11.2026, der noch nicht beschlossen ist. Die Karte zeigt den
          Abzug von 2029, für einen Bezug von 2019 bis 2028. Der Abzug steht jeder Person einmal im
          Leben zu; bei Ehepaaren nehmen wir an, dass beide zum ersten Mal erwerben. Ein
          Ersatzobjekt, das die Laufdauer fortsetzt, bilden wir nicht ab.
        </li>
        <li>
          <b>Dein Eigenheim:</b> Ohne eigene Angaben rechnet die Karte mit einem Beispiel:
          Eigenmietwert CHF 24’000, Schuldzinsen CHF 9’000, Steuerwert CHF 800’000, Hypothek CHF
          600’000, Unterhalt pauschal. Dieselben Beträge gelten in jeder Gemeinde, obwohl jeder
          Kanton den Eigenmietwert anders schätzt.
        </li>
        <li>
          <b>Kantonale Folgen:</b> Abzüge und Begrenzungen, die vom Einkommen abhängen, rechnen wir
          nach heutigem kantonalem Recht mit dem neuen Einkommen. Wie die Kantone ihre Gesetze
          anpassen, ist offen.
        </li>
        <li>
          <b>Vermögenssteuer:</b> Steuerwert und Hypothek zählen wie heute. Im Kanton Bern begrenzt
          die Vermögenssteuerbremse die Vermögenssteuer auf 25 % des Vermögensertrags; ohne
          Eigenmietwert sinkt dieser Ertrag und damit allenfalls die Vermögenssteuer. Den
          Ersterwerberabzug zählen wir dabei nicht als Kosten, wie es der Regierungsrat beantragt.
          Eingerechnet ist die Bremse nur, wenn das Eigenheim das einzige Vermögen ist: Den Ertrag
          von weiterem Vermögen kennen wir nicht, die Bremse ist dann nicht berechnet.
        </li>
        <li>
          <b>Nicht eingerechnet:</b> vermietete Liegenschaften und Zweitwohnungen; die
          Liegenschaftssteuer, die Kantone neu auf überwiegend selbstgenutzten Zweitliegenschaften
          erheben dürfen; die Kosten der Denkmalpflege, die beim Bund abziehbar bleiben; Abzüge für
          Energiesparen, Umweltschutz, Denkmalpflege und Rückbau, die Kantone weiter zulassen
          dürfen.
        </li>
      </ul>

      <h3 id="jahresvergleich">Jahresvergleich</h3>
      <p>
        Die Karte <NuxtLink to="/jahresvergleich">Jahresvergleich</NuxtLink> rechnet denselben
        Haushalt in zwei Steuerjahren und zeigt die Differenz: über null zahlst du heute mehr, unter
        null weniger. Verglichen wird das neuste vollständige Steuerjahr mit dem Vorjahr oder einem
        früheren Jahr ab 2010.
      </p>
      <ul>
        <li>
          <b>Gleicher Haushalt:</b> derselbe Bruttolohn und dieselben Angaben in beiden Jahren. Die
          Beträge sind Franken des jeweiligen Jahres, nicht teuerungsbereinigt. Was sich mit dem
          Jahr ändert, ist eingerechnet: Sozialabgaben, das gesetzliche Minimum der Pensionskasse,
          Pauschalen, Abzüge und Tarife.
        </li>
        <li>
          <b>Fusionierte Gemeinden:</b> Die Karte zeigt die Gemeinden von heute. Ist eine Gemeinde
          seither aus mehreren entstanden, gilt für das frühere Jahr das Mittel der Steuern in den
          damaligen Gemeinden, gewichtet nach ihren Einwohnern. Wir rechnen dafür jede damalige
          Gemeinde einzeln. Gebietsteile, die eine Gemeinde von einer anderen erhalten hat, sind
          nicht eingerechnet; die Detailansicht weist darauf hin.
        </li>
        <li>
          <b>Warum:</b> Die Differenz teilen wir in drei Teile. <b>Abzüge:</b> ein anderes
          steuerbares Einkommen bei gleichem Lohn. <b>Steuerfuss:</b> die Steuerfüsse von Kanton,
          Gemeinde und Kirche. <b>Tarif:</b> eine andere Steuer auf dasselbe steuerbare Einkommen,
          also der Steuertarif mit dem Ausgleich der kalten Progression und die Regeln zum
          Steuerbetrag, beim Bund etwa die Ermässigung pro Kind. Für jeden Teil rechnen wir die
          Steuer neu, einmal mit dem Stand des einen und einmal mit dem des anderen Jahres. Weil
          sich die Teile gegenseitig beeinflussen, ist jeder über alle Reihenfolgen gemittelt.
          Zusammen ergeben sie genau die Differenz.
        </li>
        <li>
          <b>Daten:</b> Tarife, Abzüge und Steuerfüsse stammen für alle Jahre von der ESTV. Einen
          Wert haben wir korrigiert: Den Gemeindesteuerfuss von Hundwil 2013 führt die ESTV mit 43
          statt 430 Prozent (Rechenschaftsbericht 2013 des Kantons Appenzell Ausserrhoden, S. 75).
        </li>
      </ul>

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
              Bundesamt für Statistik (BFS), GEOSTAT, generalisierte Gemeindegrenzen zum Stand des
              Steuerjahres; aufbereitet mit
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
            <td>
              Fraunces, Geist, Geist Mono und Inter (SIL Open Font License), alle bei uns gehostet
            </td>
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
import {
  CAPITAL_STORAGE_KEY,
  clearAllStored,
  MARRIAGE_STORAGE_KEY,
  STORAGE_KEY
} from '~/lib/steuerkarte/storage';

definePageMeta({ layout: 'karte' });

/** Empties what the two maps keep in this browser (the next visit starts with the defaults) */
const cleared = ref(false);
const clearStored = () => {
  clearAllStored();
  cleared.value = true;
};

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
