<template>
  <!-- .cmpscale: the map of a comparison has its own two colours (heirat.css); .jahre: the frame
       of the year comparison (headline, bar above the map, summary, the section below the map) -->
  <div class="jahre reform cmpscale">
    <!-- small screens: the headline of the page for assistive technology (the visible one is in
         the inputs sheet, which is hidden while it is closed) -->
    <h1 class="mh1">{{ headline }}</h1>
    <KarteMasthead>
      <!-- small screens: sticky summary chip, the inputs open as a sheet -->
      <div class="chipbar">
        <!-- no home yet: the bar looks like the search field it opens (label, placeholder) -->
        <button
          v-if="chip !== 'home'"
          class="sumchip ask"
          :class="chip"
          type="button"
          aria-haspopup="dialog"
          :aria-expanded="store.inputsOpen.value"
          @click="store.openInputs(true)"
        >
          <KarteIcon name="search" />
          <span class="q"><b>Wo wohnst du?</b><span>Gemeinde oder PLZ</span></span>
        </button>
        <button
          v-else
          class="sumchip"
          type="button"
          aria-haspopup="dialog"
          :aria-expanded="store.inputsOpen.value"
          aria-label="Deine Angaben ändern"
          @click="store.openInputs()"
        >
          <span
            ><b>{{ store.homeName.value }}</b> · CHF {{ store.incomeText.value || '–' }} ·
            {{ relationshipText(store.relationship.value)
            }}{{ store.children.value ? ` · ${childrenText(store.children.value)}` : '' }}</span
          >
          <i><KarteIcon name="edit" /></i>
        </button>
      </div>

      <!-- small screens: the inputs sheet (its backdrop is next to it, in the stacking context of
           the masthead); wide screens: the hero of the page -->
      <KarteBottomSheet
        id="angaben"
        class="hero jhero"
        :open="store.inputsOpen.value"
        :sheet="store.isMobile.value"
        label="Deine Angaben"
        title="Deine Angaben"
        @close="closeInputs"
      >
        <div class="hero-l">
          <span class="micro eyebrow">Eigenmietwert · Regeln ab {{ store.reformYear.value }}</span>
          <!-- the headline is the answer; it has the room of its longest form from the start -->
          <!-- a result of other inputs (it is being calculated again, or that failed) is dimmed -->
          <component
            :is="headingTag"
            v-if="answer"
            class="kh1"
            :class="[answer.size, { old: store.stale.value }]"
          >
            Ohne Eigenmietwert <span class="pl">in {{ answer.home }}:</span>&nbsp;<em
              :class="answer.tone"
              >{{ answer.amount }}</em
            ><template v-if="answer.other"
              >, <span class="pl">in {{ answer.other.name }}</span
              >&nbsp;<em :class="answer.other.tone">{{ answer.other.amount }}</em></template
            >.
          </component>
          <component
            :is="headingTag"
            v-else
            class="kh1 q"
            :class="{ wait: !store.ready.value && !store.unavailable.value }"
          >
            <!-- two lines in any font: nothing wraps anew when the web font arrives -->
            Mehr oder weniger Steuern<br /><em>ohne Eigenmietwert?</em>
          </component>
          <!-- wide screens: the first-time buyer, right below the answer it changes -->
          <div class="h1sub ysub">
            <ReformFirstBuyer />
            <p class="ynote">{{ compared }}</p>
            <p v-if="buyerNote" class="ynote fbnote">{{ buyerNote }}</p>
          </div>
        </div>
        <div class="hero-r">
          <KarteLocationSearch @picked="onPicked" @message="message = $event" />
          <KarteInputs />
          <ReformHome />
          <p class="heronote">
            <template v-if="message">{{ message }}</template>
            <template v-else-if="store.adjusted.value">
              <b>{{ adjustedText }}</b> · <a href="#warum" @click="toMore">Mehr Angaben</a> ·
              <button type="button" @click="store.resetMore()">zurücksetzen</button>
            </template>
            <template v-else>
              <a href="#warum" @click="toMore">Mehr Angaben</a>{{ ' · ' }}Unterhalt, Steuerwert,
              Hypothek …
            </template>
          </p>
          <button class="btn pri donebtn" type="button" @click="closeInputs">Karte anzeigen</button>
        </div>
      </KarteBottomSheet>
    </KarteMasthead>

    <main class="wrap">
      <div v-if="store.error.value" class="errorbar" role="alert">
        <span>{{ store.error.value }}</span>
        <button type="button" @click="store.retry()">Nochmals versuchen</button>
      </div>
      <!-- small screens: the first-time buyer, above the map (the hero is a sheet there) -->
      <div class="ybar">
        <ReformFirstBuyer />
        <p class="ynote">{{ compared }}</p>
        <p v-if="buyerNote" class="ynote fbnote">{{ buyerNote }}</p>
      </div>
      <section
        id="karte"
        class="work"
        :class="{
          stale: store.stale.value,
          idle: !store.loading.value,
          unavailable: store.unavailable.value
        }"
        :aria-busy="!store.unavailable.value && (!store.ready.value || store.loading.value)"
      >
        <KarteMapView>
          <template #detail="{ detail }"><ReformDetail :detail="detail" /></template>
        </KarteMapView>
        <div class="side">
          <ReformSummary />
          <KarteSheet>
            <template #detail="{ detail }"><ReformDetail :detail="detail" /></template>
          </KarteSheet>
        </div>
      </section>

      <!-- one line next to the results; what it means is behind the info button -->
      <aside class="disclaimer" aria-label="Hinweis zur Berechnung">
        <b
          >Modellrechnung mit Tarifen und Steuerfüssen von {{ store.year.value ?? '…' }}: Die Tarife
          von {{ store.reformYear.value }} sind noch nicht bekannt</b
        >
        <KarteInfo label="Erklärung: Unsere Annahmen" title="Unsere Annahmen">
          <ul>
            <li>
              <b>Gleiches Steuerjahr:</b> Beide Seiten rechnen mit Tarifen, Abzügen und Steuerfüssen
              von {{ store.year.value ?? 'heute' }}. Nur die Regeln zum Eigenheim sind verschieden.
            </li>
            <li>
              <b>Ab {{ store.reformYear.value }}:</b> kein Eigenmietwert, kein Abzug für Unterhalt,
              keine Schuldzinsen ausser dem Abzug für Ersterwerber (angenommen: Voraussetzungen
              erfüllt, bei Ehepaaren für beide).
            </li>
            <li>
              <b>Nicht eingerechnet:</b> vermietete Liegenschaften, Zweitwohnungen und die neue
              kantonale Liegenschaftssteuer darauf, Kosten der Denkmalpflege (Bund) und kantonale
              Sonderabzüge etwa für Energiesparen.
            </li>
            <li>
              <b>Vermögenssteuer:</b> Steuerwert und Hypothek zählen wie heute. Im Kanton Bern kann
              die Vermögenssteuerbremse den Betrag ändern; sie ist nur eingerechnet, wenn das
              Eigenheim das einzige Vermögen ist.
            </li>
          </ul>
          <p>Deine tatsächlichen Steuern können abweichen.</p>
        </KarteInfo>
        <span class="links">
          <NuxtLink to="/datenschutz#eigenmietwert">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
        </span>
      </aside>

      <ReformCalc />
    </main>

    <KarteFooter />

    <!-- small screens: the sheets (ranking, detail, «Mehr Angaben»), each with its backdrop -->
    <div id="sk-overlays" class="overlays" />
  </div>
</template>

<script setup lang="ts">
import { childrenText, chfAbs, relationshipText } from '~/lib/steuerkarte/format';
import { firstBuyerAssumption, homeText } from '~/lib/steuerkarte/reform';

definePageMeta({ layout: 'karte' });

const title = 'Eigenmietwert-Abschaffung 2029: Zahlst du mehr oder weniger Steuern?';
const description =
  'Was die Abschaffung des Eigenmietwerts ab 2029 für dein Eigenheim bedeutet, für alle Schweizer Gemeinden: Steuern nach heutigen und neuen Regeln im Vergleich, mit Schuldzinsen, Unterhalt und Ersterwerberabzug. Karte und Rangliste, sofort neu gerechnet.';
useHead({
  title,
  htmlAttrs: { lang: 'de-CH' },
  meta: [
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:locale', content: 'de_CH' }
  ]
});

const store = provideReformMap();

/** What is compared, at the first-time buyer control: the home of the map, named as an example */
const compared = computed(
  () =>
    `${store.example.value ? 'Beispiel-Eigenheim' : 'Dein Eigenheim'}: ${homeText(store.homeInput.value)}`
);

/**
 * The bar at the top on small screens: the home, or the search field to enter it. Until the result
 * is there it is not known yet: before mounting the stored inputs say it (data-sk-sum, see
 * karte-mobile.css), after it the store; meanwhile the field shows no text.
 */
/** A first-time buyer is chosen: what the year means and what the map assumes, at the control */
const buyerNote = computed(() =>
  store.firstBuyer.value === null ? '' : firstBuyerAssumption(store.relationship.value)
);

const chip = computed(() => {
  if (store.homeName.value !== undefined) return 'home';
  if (!store.mounted.value) return 'boot';
  // no result and none on its way: the field to enter the residence, not an empty one
  return store.home.value === null || store.unavailable.value ? 'ask' : 'wait';
});
const message = ref('');

/* ───── the headline: the answer ───── */
const tone = (cls: number) => (cls < 4 ? 'cheap' : cls > 4 ? 'dear' : 'same');
/** "CHF 2’629 tiefer", "CHF 1’200 höher", "gleich hoch" (exactly CHF 0 only) */
const amountOf = (diff: number) => {
  const rounded = Math.round(diff);
  return rounded === 0
    ? 'gleich viel Steuern'
    : `CHF ${chfAbs(diff)} ${rounded > 0 ? 'mehr' : 'weniger'} Steuern`;
};
/**
 * "Ohne Eigenmietwert in Zürich: CHF 2’629 weniger Steuern, in Zug CHF 1’480 weniger Steuern."
 * From the result on screen; while that result is not the one of the inputs (store.stale) the
 * headline is dimmed with the map.
 */
const answer = computed(() => {
  const home = store.homeDetail.value;
  if (!home || !store.ready.value) return undefined;
  const other = store.selectedPlace.value;
  const longest = Math.max(home.item.name.length, other?.item.name.length ?? 0);
  return {
    home: home.item.name,
    amount: amountOf(home.item.value),
    tone: tone(home.item.cls),
    other: other && {
      name: other.item.name,
      amount: amountOf(other.item.value),
      tone: tone(other.item.cls)
    },
    // long names get a smaller type: the headline keeps its three lines
    size: longest > 22 || other ? 'xlong' : longest > 13 ? 'long' : ''
  };
});
/** The headline as plain text */
const headline = computed(() => {
  const a = answer.value;
  // a result of other inputs is not the answer to these
  if (!a || !store.resultCurrent.value) return 'Mehr oder weniger Steuern ohne Eigenmietwert?';
  const other = a.other ? `, in ${a.other.name} ${a.other.amount}` : '';
  return `Ohne Eigenmietwert in ${a.home}: ${a.amount}${other}.`;
});
/**
 * Small screens: the page has its headline outside the sheet (.mh1), the one in the sheet is a
 * paragraph there, so there is one h1 whether the sheet is open or not.
 */
const headingTag = computed(() => (store.isMobile.value ? 'p' : 'h1'));

const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);

const closeInputs = () => {
  store.inputsOpen.value = false;
};
/** "Mehr Angaben" are next to the rows below the map (small screens: a sheet) */
const toMore = () => {
  if (!store.isMobile.value) return;
  closeInputs();
  nextTick(() => (store.profileOpen.value = true));
};
const onPicked = () => {
  message.value = '';
  // small screens: the place is chosen, show the map
  if (store.isMobile.value) closeInputs();
};

let stop: (() => void) | undefined;
onMounted(() => {
  stop = store.init();
  if (import.meta.client) {
    // measurements (see docs/steuerkarte.md): window.__steuerkarte.timings
    (window as unknown as { __steuerkarte?: unknown }).__steuerkarte = { timings: store.timings };
  }
});
onBeforeUnmount(() => stop?.());

// desktop: "Wohnort wählen" just focuses the search
watch(store.inputsOpen, (open) => {
  if (open && !store.isMobile.value) store.inputsOpen.value = false;
});
</script>
