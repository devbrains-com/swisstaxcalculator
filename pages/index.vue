<template>
  <div>
    <KarteMasthead>
      <!-- small screens: sticky summary chip, the inputs open as a sheet -->
      <div class="chipbar">
        <KarteMark class="brandmark" />
        <button
          class="sumchip"
          :class="{ cta: store.mounted.value && store.home.value === null }"
          type="button"
          aria-haspopup="dialog"
          :aria-expanded="store.inputsOpen.value"
          aria-label="Deine Angaben ändern"
          @click="store.openInputs(store.home.value === null)"
        >
          <span v-if="store.homeName.value"
            ><b>{{ store.homeName.value }}</b> · CHF {{ store.incomeText.value || '–' }} ·
            {{ relationshipText(store.relationship.value)
            }}{{ store.children.value ? ` · ${childrenText(store.children.value)}` : '' }}</span
          >
          <span v-else><b>Wo wohnst du?</b> · CHF {{ store.incomeText.value || '–' }}</span>
          <i><KarteIcon name="edit" /></i>
        </button>
        <KarteThemeButton />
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
          <span class="micro eyebrow"
            >Alle {{ municipalityCount }} Gemeinden im Vergleich zu deiner</span
          >
          <h1>Was würdest du <em>anderswo</em> an Steuern zahlen?</h1>
        </div>
        <div class="hero-r">
          <KarteLocationSearch @picked="onPicked" @message="message = $event" />
          <KarteInputs />
          <p class="heronote">
            <template v-if="message">{{ message }}</template>
            <template v-else>
              Quellensteuer (z. B. Ausweis B)? Dann zählt die Gemeinde erst mit einer ordentlichen
              Veranlagung.
              <NuxtLink to="/datenschutz#quellensteuer">Mehr dazu</NuxtLink>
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
        :class="{
          stale: store.stale.value,
          dragging: store.sheet.dragging,
          'sheet-full': store.sheet.state === 'full',
          'sheet-detail': store.sheet.state === 'detail'
        }"
        :style="sheetStyle"
        :aria-busy="!store.ready.value || store.stale.value"
      >
        <KarteMapView />
        <div class="side">
          <KarteSummary />
          <KarteSheet />
          <KartePanel />
        </div>
      </section>

      <aside class="disclaimer" aria-label="Hinweis zur Berechnung">
        <KarteIcon name="info" />
        <p>
          <b>Das ist eine Modellrechnung, keine Steuerrechnung.</b>
          Wir rechnen einen einfachen Fall: Bruttolohn als einziges Einkommen, kein Vermögen, keine
          Kirchensteuer, Abzüge nach den üblichen Pauschalen, Pensionskasse nach gesetzlichem
          Minimum; bei Verheirateten verdient eine Person allein. Deine tatsächlichen Steuern können
          davon abweichen.
          <NuxtLink to="/datenschutz#methodik">So rechnen wir</NuxtLink> ·
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
        </p>
      </aside>
    </main>

    <KarteFooter />
  </div>
</template>

<script setup lang="ts">
import { childrenText, chf, relationshipText } from '~/lib/steuerkarte/format';

definePageMeta({ layout: 'karte' });

const title = 'Steuerkarte Schweiz: Was würdest du anderswo an Steuern zahlen?';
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
const hero = ref<HTMLElement>();
const message = ref('');

const municipalityCount = computed(() => chf(store.locations.value?.bfs.length ?? 2110));
const sheetStyle = computed(() =>
  store.isMobile.value && store.sheet.height
    ? { '--sheet-h': `${store.sheet.height}px` }
    : undefined
);

const closeInputs = () => {
  store.inputsOpen.value = false;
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
