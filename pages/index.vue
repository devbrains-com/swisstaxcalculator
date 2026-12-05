<template>
  <div>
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

      <!-- inside the masthead, below the sheet: both are in its stacking context -->
      <div
        class="scrim"
        :class="{ open: store.inputsOpen.value }"
        data-modal-backdrop
        @click="closeInputs"
      />
      <section
        id="angaben"
        ref="hero"
        class="hero"
        tabindex="-1"
        :class="{ open: store.inputsOpen.value }"
        :role="store.isMobile.value ? 'dialog' : undefined"
        :aria-modal="store.isMobile.value ? 'true' : undefined"
        :aria-label="store.isMobile.value ? 'Deine Angaben' : undefined"
        @keydown.esc="closeInputs"
      >
        <div class="hero-sheet-head">
          <h2>Deine Angaben</h2>
          <button class="d-close" type="button" aria-label="Schliessen" @click="closeInputs">
            <KarteIcon name="close" />
          </button>
        </div>
        <div class="hero-l">
          <span class="micro eyebrow">Alle {{ municipalityCount }} Gemeinden im Vergleich</span>
          <h1>Wo zahlst du <em>wie viel</em> Steuern?</h1>
        </div>
        <div class="hero-r">
          <KarteLocationSearch @picked="onPicked" @message="message = $event" />
          <KarteInputs />
          <p class="heronote">
            <template v-if="message">{{ message }}</template>
            <template v-else-if="store.adjusted.value">
              <b>{{ adjustedText }}</b> · <a href="#berechnung" @click="toMore">Mehr Angaben</a> ·
              <button type="button" @click="store.resetMore()">zurücksetzen</button>
            </template>
            <template v-else>
              <a href="#berechnung" @click="toMore">Mehr Angaben</a>{{ ' · ' }}Alter, Säule 3a,
              Vermögen …
            </template>
          </p>
          <button class="btn pri donebtn" type="button" @click="closeInputs">Karte anzeigen</button>
        </div>
      </section>
    </KarteMasthead>

    <main class="wrap">
      <div v-if="store.error.value" class="errorbar" role="alert">
        <span>{{ store.error.value }}</span>
        <button type="button" @click="store.retry()">Nochmals versuchen</button>
      </div>
      <section
        id="karte"
        class="work"
        :class="{ stale: store.stale.value }"
        :aria-busy="!store.ready.value || store.stale.value"
      >
        <KarteMapView />
        <div class="side">
          <KarteSummary />
          <KarteSheet />
        </div>
      </section>

      <!-- one line next to the results; what it means is behind the info button -->
      <aside class="disclaimer" aria-label="Hinweis zur Berechnung">
        <b>Modellrechnung, keine Steuerrechnung</b>
        <KarteInfo label="Erklärung: Modellrechnung" title="Modellrechnung">
          <p>
            Was wir annehmen, steht Zeile für Zeile in der Berechnung: zum Beispiel Pensionskasse,
            Berufskosten und Versicherungsprämien. Unter «Mehr Angaben» ersetzt du Annahmen durch
            deine Werte.
          </p>
          <p>Deine tatsächlichen Steuern können trotzdem abweichen.</p>
        </KarteInfo>
        <span class="links">
          <NuxtLink to="/datenschutz#methodik">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
        </span>
      </aside>

      <KarteCalc />
    </main>

    <KarteFooter />

    <!-- small screens: the sheets (ranking drawer, detail, "Mehr Angaben") and their backdrop -->
    <div id="sk-overlays" class="overlays">
      <div
        class="scrim"
        :class="{ open: store.drawer.value || store.profileOpen.value }"
        data-modal-backdrop
        @click="closeSheets"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { childrenText, chf, relationshipText } from '~/lib/steuerkarte/format';

definePageMeta({ layout: 'karte' });

const title = 'Steuerkarte Schweiz: Wo zahlst du wie viel Steuern?';
const description =
  'Vergleich deine Steuern mit allen Schweizer Gemeinden: Karte, Rangliste und Differenz in Franken, sofort neu gerechnet für deinen Lohn, Zivilstand und deine Kinder.';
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

const store = provideTaxMap();

/**
 * The bar at the top on small screens: the home, or the search field to enter it. Until the result
 * is there it is not known yet: before mounting the stored inputs say it (data-sk-sum, see
 * karte-mobile.css), after it the store; meanwhile the field shows no text.
 */
const chip = computed(() => {
  if (store.homeName.value !== undefined) return 'home';
  if (!store.mounted.value) return 'boot';
  return store.home.value === null ? 'ask' : 'wait';
});
const hero = ref<HTMLElement>();
const message = ref('');

const municipalityCount = computed(() => chf(store.locations.value?.bfs.length ?? 2110));
const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);

const closeInputs = () => {
  store.inputsOpen.value = false;
};
const closeSheets = () => {
  store.drawer.value = false;
  store.profileOpen.value = false;
};
/** "Mehr Angaben" are part of the calculation below the map (small screens: a sheet) */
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

// the inputs sheet is modal on small screens: the focus stays in it, the page behind it is inert
// and does not scroll, closing gives the focus back to the button that opened it
const sheetOpen = () => store.inputsOpen.value && store.isMobile.value;
useModal(hero, sheetOpen, sheetOpen, {
  initialFocus: (el) => el.querySelector<HTMLElement>('.d-close')
});
// desktop: "Wohnort wählen" just focuses the search
watch(store.inputsOpen, (open) => {
  if (open && !store.isMobile.value) store.inputsOpen.value = false;
});
</script>
