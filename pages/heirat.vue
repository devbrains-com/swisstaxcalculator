<template>
  <!-- the page shares the frame of the capital map (hero, inputs, "Mehr Angaben": kapital.css) -->
  <div class="kapital heirat" :class="{ noamount: store.amountMissing.value }">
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
          <component :is="headingTag" v-if="answer" class="kh1" :class="answer.size">
            {{ answer.word }} <span class="pl">in {{ answer.home }}:</span>&nbsp;<em
              :class="answer.tone"
              >CHF {{ chfAbs(answer.diff) }}</em
            >
            pro Jahr<template v-if="answer.other"
              >, <span class="pl">in {{ answer.other.name }}</span
              >&nbsp;<template v-if="answer.other.word !== answer.word"
                >{{ answer.other.word }}&nbsp;</template
              ><em :class="answer.other.tone">CHF {{ chfAbs(answer.other.diff) }}</em></template
            >.
          </component>
          <component :is="headingTag" v-else class="kh1 q" :class="{ wait: !store.ready.value }">
            Heiratsstrafe oder <em>Heiratsbonus?</em>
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
      <section
        id="karte"
        class="work"
        :class="{ stale: store.stale.value }"
        :aria-busy="!store.ready.value || store.stale.value"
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
              Kinder zählen bei der Person mit dem höheren Lohn: Sie hat die Kinderabzüge und den
              Elterntarif.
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
import { childrenText, chf, chfAbs } from '~/lib/steuerkarte/format';
import { marriageConfessionText, splitText } from '~/lib/steuerkarte/marriage';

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
  return store.home.value === null ? 'ask' : 'wait';
});
const more = ref<HTMLElement>();
const moreButton = ref<HTMLElement>();
const message = ref('');

/* ───── the headline: the answer ───── */
const tone = (cls: number) => (cls < 4 ? 'cheap' : cls > 4 ? 'dear' : 'same');
const wordOf = (diff: number) => {
  const rounded = Math.round(diff);
  return rounded > 0 ? versus.positive : rounded < 0 ? versus.negative : 'Kein Unterschied';
};
/**
 * "Heiratsstrafe in Zürich: CHF 2’672 pro Jahr, in Zug CHF 267." From the result on screen, so
 * the amounts and the words always belong together.
 */
const answer = computed(() => {
  const home = store.homeDetail.value;
  // no valid income: the amounts on screen answer nothing
  if (!home || !store.ready.value || store.amountMissing.value) return undefined;
  const other = store.selectedPlace.value;
  const longest = Math.max(home.item.name.length, other?.item.name.length ?? 0);
  return {
    word: wordOf(home.item.value),
    home: home.item.name,
    diff: home.item.value,
    tone: tone(home.item.cls),
    other: other && {
      name: other.item.name,
      word: wordOf(other.item.value),
      diff: other.item.value,
      tone: tone(other.item.cls)
    },
    // long names get a smaller type: the headline keeps its three lines
    size: longest > 22 ? 'xlong' : longest > 13 ? 'long' : ''
  };
});
/** The headline as plain text */
const headline = computed(() => {
  const a = answer.value;
  if (!a) return 'Heiratsstrafe oder Heiratsbonus?';
  const other = a.other
    ? `, in ${a.other.name} ${a.other.word !== a.word ? `${a.other.word} ` : ''}CHF ${chfAbs(a.other.diff)}`
    : '';
  return `${a.word} in ${a.home}: CHF ${chfAbs(a.diff)} pro Jahr${other}.`;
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
  return `${income === null ? '–' : chf(income)} · ${splitText(split)}${
    kids ? ` · ${childrenText(kids)}` : ''
  }`;
});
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
