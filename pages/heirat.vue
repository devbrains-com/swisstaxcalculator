<template>
  <!-- the page shares the frame of the capital map (hero, inputs, "Mehr Angaben": kapital.css) -->
  <!-- .cmpscale: the map of a comparison has its own two colours (heirat.css) -->
  <div class="kapital heirat cmpscale" :class="{ noamount: store.amountMissing.value }">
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
            ><b>{{ store.homeName.value }}</b> · {{ chipText }}</span
          >
          <i><KarteIcon name="edit" /></i>
        </button>
      </div>

      <!-- small screens: the inputs sheet (its backdrop is next to it, in the stacking context of
           the masthead); wide screens: the hero of the page -->
      <KarteBottomSheet
        id="angaben"
        class="hero khero"
        :open="store.inputsOpen.value"
        :sheet="store.isMobile.value"
        label="Deine Angaben"
        title="Deine Angaben"
        @close="closeInputs"
      >
        <div class="hero-l">
          <span class="micro eyebrow"
            >Verheiratet oder unverheiratet{{
              store.year.value ? ` · Steuerjahr ${store.year.value}` : ''
            }}</span
          >
          <!-- the headline is the answer; it has the room of its longest form from the start -->
          <!-- a result of other inputs (it is being calculated again, or that failed) is dimmed -->
          <component
            :is="headingTag"
            v-if="answer"
            class="kh1"
            :class="[answer.size, { old: store.stale.value }]"
          >
            {{ answer.word }} <span class="pl">in {{ answer.home }}:</span>&nbsp;<em
              :class="answer.tone"
              >{{ answer.amount }}</em
            >
            pro Jahr<template v-if="answer.other"
              >, <span class="pl">in {{ answer.other.name }}</span
              >&nbsp;<template v-if="answer.other.word !== answer.word"
                >{{ answer.other.word }}{{ answer.other.about ? ':' : '' }}&nbsp;</template
              ><em :class="answer.other.tone">{{ answer.other.amount }}</em></template
            >.
          </component>
          <component
            :is="headingTag"
            v-else
            class="kh1 q"
            :class="{ wait: !store.ready.value && !store.unavailable.value }"
          >
            <!-- two lines in any font: nothing wraps anew when the web font arrives -->
            Heiratsstrafe oder<br /><em>Heiratsbonus?</em>
          </component>
          <!-- the one line about what comes: nothing is projected -->
          <p class="h1sub">
            <span
              >Ab 2032 wird jede Person einzeln besteuert. Die Kantone legen ihre Tarife noch fest.
              <HeiratReformInfo
            /></span>
          </p>
        </div>
        <div class="hero-r">
          <KarteLocationSearch
            label="Wo wohnst du?"
            @picked="onPicked"
            @message="message = $event"
          />
          <HeiratInputs />
          <div ref="more" class="kmore-wrap" @keydown.esc="onMoreEsc">
            <p class="heronote">
              <span v-if="store.amountMissing.value" class="msg bad" role="alert"
                >Bitte gib den Bruttolohn ein ·
              </span>
              <span v-else-if="message" class="msg">{{ message }} · </span>
              <span v-else class="morenote"
                ><b v-if="store.adjusted.value">{{ adjustedText }}</b
                ><template v-else>{{ moreText }}</template
                >{{ store.adjusted.value ? ' · ' : ': ' }}</span
              >
              <button
                ref="moreButton"
                class="morebtn"
                type="button"
                aria-haspopup="dialog"
                :aria-expanded="moreOpen"
                aria-controls="sk-hmore"
                @click="moreOpen = !moreOpen"
              >
                Mehr Angaben
              </button>
            </p>
            <!-- wide screens: a popover below the line; small screens: rows of the sheet -->
            <div
              id="sk-hmore"
              class="kmore-pop"
              :class="{ open: moreOpen }"
              :role="store.isMobile.value ? undefined : 'dialog'"
              aria-label="Mehr Angaben"
            >
              <div class="kmore-head">
                <b>Mehr Angaben</b>
                <button
                  class="info-x"
                  type="button"
                  aria-label="Schliessen"
                  @click="closeMore(true)"
                >
                  <KarteIcon name="close" />
                </button>
              </div>
              <HeiratMore />
            </div>
          </div>
          <button class="btn pri donebtn" type="button" @click="closeInputs">Karte anzeigen</button>
        </div>
      </KarteBottomSheet>
    </KarteMasthead>

    <main class="wrap">
      <div v-if="store.error.value" class="errorbar" role="alert">
        <span>{{ store.error.value }}</span>
        <button type="button" @click="store.retry()">Nochmals versuchen</button>
      </div>
      <!-- small screens, no residence yet: the household the map shows, and the way to change it
           (with a residence the bar at the top names both). Before mounting the stored inputs
           say whether it is there (data-sk-sum, see heirat.css), so nothing below it moves. -->
      <button
        v-if="!store.mounted.value || store.home.value === null"
        class="hhold"
        :class="{ boot: !store.mounted.value }"
        type="button"
        aria-haspopup="dialog"
        :aria-expanded="store.inputsOpen.value"
        @click="store.openInputs()"
      >
        <span class="micro">{{ example ? 'Beispielhaushalt' : 'Dein Haushalt' }}</span>
        <span class="hh-edit">Angaben ändern</span>
        <span class="hh-what num">{{ household }}</span>
      </button>
      <section
        id="karte"
        class="work"
        :class="{
          stale: store.stale.value,
          idle: !store.loading.value,
          unavailable: store.unavailable.value
        }"
        :aria-busy="!store.unavailable.value && (!store.ready.value || store.loading.value)"
        :inert="store.amountMissing.value || undefined"
      >
        <KarteMapView>
          <template #detail="{ detail }"><HeiratDetail :detail="detail" /></template>
        </KarteMapView>
        <div class="side">
          <HeiratSummary />
          <KarteSheet>
            <template #detail="{ detail }"><HeiratDetail :detail="detail" /></template>
          </KarteSheet>
        </div>
      </section>

      <!-- no income entered: what is on screen belongs to the last amount, it is dimmed and
           says what is missing -->
      <p v-if="store.amountMissing.value" class="needamount" role="status">
        <span>Ohne Lohn keine Rechnung.</span>
        <button class="btn pri" type="button" @click="toAmount">Lohn eingeben</button>
      </p>

      <!-- one line next to the results; what it means is behind the info button -->
      <aside class="disclaimer" aria-label="Hinweis zur Berechnung">
        <b>Modellrechnung nach heutigem Recht</b>
        <KarteInfo label="Erklärung: Unsere Annahmen" title="Unsere Annahmen">
          <ul>
            <li><b>Verheiratet:</b> eine gemeinsame Steuererklärung, wie heute.</li>
            <li>
              <b>Unverheiratet:</b> dieselben zwei Personen im Konkubinat, jede mit eigener
              Steuererklärung.
            </li>
            <li>
              <b>Kinder:</b> gemeinsame elterliche Sorge, keine Unterhaltszahlungen, die Kinder
              leben bei beiden. Bund und die meisten Kantone teilen die Kinderabzüge hälftig; den
              Elterntarif hat die Person mit dem höheren Einkommen. Einige Kantone regeln es anders.
            </li>
            <li>Vermögen je zur Hälfte, beide mit derselben Konfession.</li>
            <li>Lohn als einziges Einkommen, übliche Abzüge, keine Säule 3a.</li>
          </ul>
          <p>Deine tatsächliche Steuer kann abweichen.</p>
        </KarteInfo>
        <span class="y2032"
          >Ab 2032 wird jede Person einzeln besteuert. Die Kantone legen ihre Tarife noch fest.
          <HeiratReformInfo
        /></span>
        <span class="links">
          <NuxtLink to="/datenschutz#heirat">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
        </span>
      </aside>
    </main>

    <KarteFooter />

    <!-- small screens: the sheets (ranking, detail, «Mehr Angaben»), each with its backdrop -->
    <div id="sk-overlays" class="overlays" />
  </div>
</template>

<script setup lang="ts">
import { compareIsAbout, compareWord } from '~/lib/steuerkarte/compare';
import { childrenText, chf, chfAbs } from '~/lib/steuerkarte/format';
import {
  householdText,
  isExampleHousehold,
  marriageConfessionText,
  splitShort
} from '~/lib/steuerkarte/marriage';

definePageMeta({ layout: 'karte' });

const title = 'Heiratsstrafe: Was Heiraten an Steuern kostet, in jeder Gemeinde';
const description =
  'Heiratsstrafe oder Heiratsbonus? Die Steuern eines Paars verheiratet und unverheiratet im Vergleich, für alle Schweizer Gemeinden, nach heutigem Recht. Karte und Rangliste, sofort neu gerechnet.';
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

const store = provideMarriageMap();
const versus = store.versus.words;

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
const more = ref<HTMLElement>();
const moreButton = ref<HTMLElement>();
const message = ref('');

/* ───── the headline: the answer ───── */
const tone = (cls: number) => (cls < 4 ? 'cheap' : cls > 4 ? 'dear' : 'same');
const breaks = computed(() => store.model.value?.breaks ?? { band: 0 });
/**
 * A difference in the words of the page (compareWord): outside the neutral band the penalty or
 * the bonus and its amount, inside it "etwa gleich" and which way the small amount goes ("CHF 13
 * mehr"), "kein Unterschied" for exactly CHF 0 only
 */
const partOf = (diff: number, cls: number) => {
  const about = compareIsAbout(diff, breaks.value);
  return {
    word: compareWord(diff, versus, breaks.value),
    about,
    amount: `CHF ${chfAbs(diff)}${about ? (Math.round(diff) > 0 ? ' mehr' : ' weniger') : ''}`,
    tone: tone(cls)
  };
};
const capitalized = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
/**
 * "Heiratsstrafe in Zürich: CHF 2’672 pro Jahr, in Zug CHF 267." From the result on screen, so
 * the amounts and the words always belong together; while that result is not the one of the
 * inputs (store.stale) the headline is dimmed with the map.
 */
const answer = computed(() => {
  const home = store.homeDetail.value;
  // no valid income: the amounts on screen answer nothing
  if (!home || !store.ready.value || store.amountMissing.value) return undefined;
  const other = store.selectedPlace.value;
  const longest = Math.max(home.item.name.length, other?.item.name.length ?? 0);
  const own = partOf(home.item.value, home.item.cls);
  return {
    ...own,
    word: capitalized(own.word),
    home: home.item.name,
    other: other && { name: other.item.name, ...partOf(other.item.value, other.item.cls) },
    // long names get a smaller type: the headline keeps its three lines
    size: longest > 22 ? 'xlong' : longest > 13 ? 'long' : ''
  };
});
/** The headline as plain text */
const headline = computed(() => {
  const a = answer.value;
  // a result of other inputs is not the answer to these
  if (!a || !store.resultCurrent.value) return 'Heiratsstrafe oder Heiratsbonus?';
  const other = a.other
    ? `, in ${a.other.name} ${a.other.word !== a.word ? `${a.other.word}${a.other.about ? ':' : ''} ` : ''}${a.other.amount}`
    : '';
  return `${a.word} in ${a.home}: ${a.amount} pro Jahr${other}.`;
});
/**
 * Small screens: the page has its headline outside the sheet (.mh1), the one in the sheet is a
 * paragraph there, so there is one h1 whether the sheet is open or not.
 */
const headingTag = computed(() => (store.isMobile.value ? 'p' : 'h1'));

/* ───── the inputs in words ───── */
const chipText = computed(() => {
  const { income, split } = store.inputs.value;
  const kids = store.children.value;
  return `${income === null ? '–' : chf(income)} · ${splitShort(split)}${
    kids ? ` · ${childrenText(kids)}` : ''
  }`;
});
/** The household in a line, and whether it is still the example of a first visit */
const household = computed(() => householdText(store.inputs.value, store.children.value, chf));
const example = computed(() => isExampleHousehold(store.inputs.value, store.children.value));
const moreText = computed(() => {
  const { wealth, confession } = store.inputs.value;
  return `${wealth ? `Vermögen ${chf(wealth)}` : 'Kein Vermögen'} · ${marriageConfessionText(confession)}`;
});
const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);

/* ───── "Mehr Angaben": a popover on wide screens ───── */
const moreOpen = ref(false);
const closeMore = (refocus = false) => {
  if (!moreOpen.value) return;
  moreOpen.value = false;
  if (refocus) moreButton.value?.focus({ preventScroll: true });
};
const onMoreEsc = (event: KeyboardEvent) => {
  if (!moreOpen.value || store.isMobile.value) return;
  event.stopPropagation();
  closeMore(true);
};
const onOutside = (event: PointerEvent) => {
  const target = event.target as Element | null;
  // an explanation opened from inside it belongs to it
  if (!target || more.value?.contains(target) || target.closest('#sk-pop')) return;
  closeMore();
};
watch(moreOpen, (open) => {
  const method = open ? 'addEventListener' : 'removeEventListener';
  document[method]('pointerdown', onOutside as EventListener, true);
});

const closeInputs = () => {
  store.inputsOpen.value = false;
};
/** To the field of the income (small screens: the inputs sheet opens first) */
const toAmount = async () => {
  if (store.isMobile.value) store.inputsOpen.value = true;
  await nextTick();
  document.getElementById('sk-couple-income')?.focus();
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
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside as EventListener, true);
  stop?.();
});

// desktop: "Wohnort wählen" just focuses the search
watch(store.inputsOpen, (open) => {
  if (open && !store.isMobile.value) store.inputsOpen.value = false;
});
</script>
