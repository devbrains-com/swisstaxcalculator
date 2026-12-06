<template>
  <!-- .cmpscale: the map of a comparison has its own two colours (heirat.css) -->
  <div class="jahre cmpscale">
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
          <span class="micro eyebrow">Jahresvergleich · Steuerjahr {{ store.toYear.value }}</span>
          <!-- the headline is the answer; it has the room of its longest form from the start -->
          <!-- a result of other inputs (it is being calculated again, or that failed) is dimmed -->
          <component
            :is="headingTag"
            v-if="answer"
            class="kh1"
            :class="[answer.size, { old: store.stale.value }]"
          >
            Steuern <span class="pl">in {{ answer.home }}:</span>&nbsp;<em :class="answer.tone">{{
              answer.amount
            }}</em>
            {{ answer.than
            }}<template v-if="answer.other"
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
            Zahlst du mehr Steuern<br /><em>als {{ store.shownFrom.value }}?</em>
          </component>
          <!-- wide screens: the year to compare with, right below the answer it changes -->
          <div class="h1sub ysub">
            <JahreYearPicker />
            <p class="ynote">{{ sameSalary }}</p>
          </div>
        </div>
        <div class="hero-r">
          <KarteLocationSearch @picked="onPicked" @message="message = $event" />
          <KarteInputs />
          <p class="heronote">
            <template v-if="message">{{ message }}</template>
            <template v-else-if="store.adjusted.value">
              <b>{{ adjustedText }}</b> · <a href="#warum" @click="toMore">Mehr Angaben</a> ·
              <button type="button" @click="store.resetMore()">zurücksetzen</button>
            </template>
            <template v-else>
              <a href="#warum" @click="toMore">Mehr Angaben</a>{{ ' · ' }}Alter, Säule 3a, Vermögen
              …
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
      <!-- small screens: the year to compare with, above the map (the hero is a sheet there) -->
      <div class="ybar">
        <JahreYearPicker />
        <p class="ynote">{{ sameSalary }}</p>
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
          <template #detail="{ detail }"><JahreDetail :detail="detail" /></template>
        </KarteMapView>
        <div class="side">
          <JahreSummary />
          <KarteSheet>
            <template #detail="{ detail }"><JahreDetail :detail="detail" /></template>
          </KarteSheet>
        </div>
      </section>

      <!-- one line next to the results; what it means is behind the info button -->
      <aside class="disclaimer" aria-label="Hinweis zur Berechnung">
        <b>Modellrechnung, gleicher Lohn in beiden Jahren</b>
        <KarteInfo label="Erklärung: Unsere Annahmen" title="Unsere Annahmen">
          <ul>
            <li>
              <b>Gleicher Haushalt:</b> derselbe Bruttolohn und dieselben Angaben in beiden Jahren.
            </li>
            <li>
              <b>Nicht teuerungsbereinigt:</b> Die Beträge sind Franken des jeweiligen Jahres.
              Tarife und Abzüge, die der Teuerung folgen, sind eingerechnet.
            </li>
            <li>
              <b>Annahmen des Jahres:</b> Sozialabgaben, Pensionskasse und Pauschalen gelten so, wie
              sie im jeweiligen Jahr waren.
            </li>
            <li>
              <b>Fusionierte Gemeinden:</b> Für das frühere Jahr gilt das Mittel der damaligen
              Gemeinden, nach Einwohnern gewichtet.
            </li>
          </ul>
          <p>Deine tatsächlichen Steuern können abweichen.</p>
        </KarteInfo>
        <span class="links">
          <NuxtLink to="/datenschutz#jahresvergleich">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
        </span>
      </aside>

      <JahreCalc />
    </main>

    <KarteFooter />

    <!-- small screens: the sheets (ranking, detail, «Mehr Angaben»), each with its backdrop -->
    <div id="sk-overlays" class="overlays" />
  </div>
</template>

<script setup lang="ts">
import { childrenText, chfAbs, relationshipText } from '~/lib/steuerkarte/format';

definePageMeta({ layout: 'karte' });

const title = 'Jahresvergleich: Zahlst du mehr oder weniger Steuern als früher?';
const description =
  'Deine Steuern im Jahresvergleich, für alle Schweizer Gemeinden: Was derselbe Haushalt heute mehr oder weniger zahlt als im Vorjahr oder seit 2010, und warum. Karte und Rangliste, sofort neu gerechnet.';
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

const store = provideYearMap();

/** What is compared, at the year picker: the same gross salary, taxed by the rules of each year */
const sameSalary = computed(
  () => `Deine Steuern ${store.toYear.value} bei gleichem Bruttolohn wie im Vergleichsjahr`
);

/**
 * The bar at the top on small screens: the home, or the search field to enter it. Until the result
 * is there it is not known yet: before mounting the stored inputs say it (data-sk-sum, see
 * karte-mobile.css), after it the store; meanwhile the field shows no text.
 */
const chip = computed(() => {
  if (store.homeName.value !== undefined) return 'home';
  if (!store.mounted.value) return 'boot';
  // no result and none on its way: the field to enter the residence, not an empty one
  return store.home.value === null || store.unavailable.value ? 'ask' : 'wait';
});
const message = ref('');

/* ───── the headline: the answer ───── */
const tone = (cls: number) => (cls < 4 ? 'cheap' : cls > 4 ? 'dear' : 'same');
/** "CHF 226 tiefer", "CHF 1’200 höher", "gleich hoch" (exactly CHF 0 only) */
const amountOf = (diff: number) => {
  const rounded = Math.round(diff);
  return rounded === 0 ? 'gleich hoch' : `CHF ${chfAbs(diff)} ${rounded > 0 ? 'höher' : 'tiefer'}`;
};
/**
 * "Steuern in Zürich: CHF 226 tiefer als 2025, in Zug CHF 120 höher." From the result on screen,
 * so the amounts and the year always belong together; while that result is not the one of the
 * inputs (store.stale) the headline is dimmed with the map.
 */
const answer = computed(() => {
  const home = store.homeDetail.value;
  if (!home || !store.ready.value) return undefined;
  const other = store.selectedPlace.value;
  const longest = Math.max(home.item.name.length, other?.item.name.length ?? 0);
  const from = store.shownFrom.value;
  return {
    home: home.item.name,
    amount: amountOf(home.item.value),
    tone: tone(home.item.cls),
    than: Math.round(home.item.value) === 0 ? `wie ${from}` : `als ${from}`,
    other: other && {
      name: other.item.name,
      amount: amountOf(other.item.value),
      tone: tone(other.item.cls)
    },
    // long names get a smaller type: the headline keeps its three lines
    size: longest > 22 ? 'xlong' : longest > 13 ? 'long' : ''
  };
});
/** The headline as plain text */
const headline = computed(() => {
  const a = answer.value;
  // a result of other inputs is not the answer to these
  if (!a || !store.resultCurrent.value)
    return `Zahlst du mehr Steuern als ${store.shownFrom.value}?`;
  const other = a.other ? `, in ${a.other.name} ${a.other.amount}` : '';
  return `Steuern in ${a.home}: ${a.amount} ${a.than}${other}.`;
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
/** "Mehr Angaben" are next to the reasons below the map (small screens: a sheet) */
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
