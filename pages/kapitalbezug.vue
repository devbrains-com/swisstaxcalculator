<template>
  <div class="kapital" :class="{ noamount: store.amountMissing.value }">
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
          aria-label="Deinen Bezug ändern"
          @click="store.openInputs()"
        >
          <span
            ><b>{{ store.homeName.value }}</b> · {{ chipText }}</span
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
        class="hero khero"
        tabindex="-1"
        :class="{ open: store.inputsOpen.value }"
        :role="store.isMobile.value ? 'dialog' : undefined"
        :aria-modal="store.isMobile.value ? 'true' : undefined"
        :aria-label="store.isMobile.value ? 'Dein Bezug' : undefined"
        @keydown.esc="closeInputs"
      >
        <div class="hero-sheet-head">
          <h2>Dein Bezug</h2>
          <button class="d-close" type="button" aria-label="Schliessen" @click="closeInputs">
            <KarteIcon name="close" />
          </button>
        </div>
        <div class="hero-l">
          <span class="micro eyebrow"
            >Pensionskasse und Säule 3a{{
              store.year.value ? ` · Steuerjahr ${store.year.value}` : ''
            }}</span
          >
          <!-- the headline is the answer; it has the room of its longest form from the start -->
          <component :is="headingTag" v-if="answer" class="kh1" :class="answer.size">
            CHF {{ chf(answer.amount) }}
            <template v-if="answer.years > 1">{{ inYearsText(answer.years) }}&nbsp;</template
            >beziehen: <span class="pl">in {{ answer.home }}</span
            >&nbsp;<em>CHF {{ chf(answer.homeTotal) }}</em> Steuern<template v-if="answer.other"
              >, <span class="pl">in {{ answer.other.name }}</span
              >&nbsp;<em :class="answer.other.tone">CHF {{ chf(answer.other.total) }}</em></template
            >.
          </component>
          <component :is="headingTag" v-else class="kh1 q" :class="{ wait: !store.ready.value }">
            Wo kostet dein Kapitalbezug <em>am wenigsten?</em>
          </component>
          <p class="h1sub">
            <template v-if="answer?.other">
              <span class="pill" :class="answer.other.tone"
                ><i aria-hidden="true">{{ answer.other.diff < 0 ? '−' : '+' }}</i
                >CHF {{ chfAbs(answer.other.diff) }}
                {{ answer.other.diff < 0 ? 'weniger' : 'mehr' }}</span
              >
              <span>einmalig, nicht pro Jahr <KapitalOnceInfo /></span>
            </template>
            <template v-else>
              <span>Einmalig, nicht pro Jahr <KapitalOnceInfo /></span>
              <span v-if="cheapest"
                >· am günstigsten: <b>{{ cheapest.name }}</b> mit CHF
                {{ chf(cheapest.value) }}</span
              >
            </template>
          </p>
        </div>
        <div class="hero-r">
          <KarteLocationSearch
            label="Wo wohnst du beim Bezug?"
            @picked="onPicked"
            @message="message = $event"
          >
            <template #info>
              <KarteInfo label="Erklärung: Welcher Wohnort zählt" title="Welcher Wohnort zählt?">
                <p>
                  Dein <b>Wohnsitz an dem Tag, an dem das Kapital fällig wird</b>. Nicht der Sitz
                  der Pensionskasse.
                </p>
                <p>
                  Ein Umzug muss echt sein: Zuzüge kurz vor dem Bezug prüfen die Steuerämter genau.
                </p>
              </KarteInfo>
            </template>
          </KarteLocationSearch>
          <KapitalInputs />
          <div ref="more" class="kmore-wrap" @keydown.esc="onMoreEsc">
            <p class="heronote">
              <span v-if="store.amountMissing.value" class="msg bad" role="alert"
                >Bitte gib dein Kapital ein ·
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
                aria-controls="sk-kmore"
                @click="moreOpen = !moreOpen"
              >
                Mehr Angaben
              </button>
            </p>
            <!-- wide screens: a popover below the line; small screens: rows of the sheet -->
            <div
              id="sk-kmore"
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
              <KapitalMore />
            </div>
          </div>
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
        :inert="store.amountMissing.value || undefined"
      >
        <KarteMapView>
          <template #detail="{ detail }"><KapitalDetail :detail="detail" /></template>
        </KarteMapView>
        <div class="side">
          <KapitalSummary />
          <KarteSheet>
            <template #detail="{ detail }"><KapitalDetail :detail="detail" /></template>
          </KarteSheet>
        </div>
      </section>

      <KapitalPlan :inert="store.amountMissing.value || undefined" />
      <!-- no capital entered: what is on screen belongs to the last amount, it is dimmed and
           says what is missing -->
      <p v-if="store.amountMissing.value" class="needamount" role="status">
        <span>Ohne Kapital keine Rechnung.</span>
        <button class="btn pri" type="button" @click="toAmount">Kapital eingeben</button>
      </p>

      <!-- one line next to the results; what it means is behind the info button -->
      <aside class="disclaimer" aria-label="Hinweis zur Berechnung">
        <b>Modellrechnung, keine Steuerrechnung</b>
        <KarteInfo label="Erklärung: Unsere Annahmen" title="Unsere Annahmen">
          <ul>
            <li>Ein Bezug pro Jahr, sonst keine Kapitalleistungen im selben Jahr.</li>
            <li>Gestaffelt: gleich grosse Teile, das Steueramt anerkennt die Staffelung.</li>
            <li>
              Tarife und Steuerfüsse {{ store.year.value }}, auch für spätere Jahre. Du wirst jedes
              Jahr ein Jahr älter.
            </li>
            <li>
              Verheiratet: Das Kapital gehört einer Person, solange du nichts anderes angibst.
            </li>
          </ul>
          <p>Deine tatsächliche Steuer kann abweichen.</p>
        </KarteInfo>
        <span class="links">
          <NuxtLink to="/datenschutz#kapitalbezug">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
        </span>
      </aside>
    </main>

    <KarteFooter />

    <!-- small screens: the sheets (ranking drawer, detail) and their backdrop -->
    <div id="sk-overlays" class="overlays">
      <div
        class="scrim"
        :class="{ open: store.drawer.value }"
        data-modal-backdrop
        @click="store.drawer.value = false"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { confessionText, inYearsText } from '~/lib/steuerkarte/capital';
import { childrenText, chf, chfAbs } from '~/lib/steuerkarte/format';

definePageMeta({ layout: 'karte' });

const title = 'Kapitalbezug: Steuern auf Pensionskasse und Säule 3a in jeder Gemeinde';
const description =
  'Was kostet der Bezug von Pensionskassen- und 3a-Kapital an Steuern? Karte und Rangliste aller Schweizer Gemeinden, einmalig oder auf bis zu fünf Jahre verteilt, sofort neu gerechnet.';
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

const store = provideCapitalMap();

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
const more = ref<HTMLElement>();
const moreButton = ref<HTMLElement>();
const message = ref('');

/* ───── the headline: the answer ───── */
const tone = (cls: number) => (cls < 4 ? 'cheap' : cls > 4 ? 'dear' : 'same');
/**
 * "CHF 500’000 beziehen: in Opfikon CHF 32’198 Steuern, in Wollerau CHF 23’551." From the result
 * on screen, so the amounts and the words always belong together.
 */
const answer = computed(() => {
  const home = store.homeDetail.value;
  const data = store.capital.value;
  // no valid capital: the amounts on screen answer nothing
  if (!home || !data || !store.ready.value || store.amountMissing.value) return undefined;
  const other = store.selectedPlace.value;
  const longest = Math.max(home.item.name.length, other?.item.name.length ?? 0);
  return {
    amount: data.amount,
    years: data.years,
    home: home.item.name,
    homeTotal: home.item.value,
    other: other && {
      name: other.item.name,
      total: other.item.value,
      diff: other.item.diff,
      tone: tone(other.item.cls)
    },
    // long names get a smaller type: the headline keeps its three lines
    size: longest > 22 ? 'xlong' : longest > 13 ? 'long' : ''
  };
});
const cheapest = computed(() =>
  store.ready.value && !store.amountMissing.value ? store.model.value?.g.items[0] : undefined
);
/** The headline as plain text */
const headline = computed(() => {
  const a = answer.value;
  if (!a) return 'Wo kostet dein Kapitalbezug am wenigsten?';
  const staggered = a.years > 1 ? ` ${inYearsText(a.years)}` : '';
  const other = a.other ? `, in ${a.other.name} CHF ${chf(a.other.total)}` : '';
  return `CHF ${chf(a.amount)}${staggered} beziehen: in ${a.home} CHF ${chf(a.homeTotal)} Steuern${other}.`;
});
/**
 * Small screens: the page has its headline outside the sheet (.mh1), the one in the sheet is a
 * paragraph there, so there is one h1 whether the sheet is open or not.
 */
const headingTag = computed(() => (store.isMobile.value ? 'p' : 'h1'));

/* ───── the inputs in words ───── */
const chipText = computed(() => {
  const { amount, years } = store.inputs.value;
  const staggered = years > 1;
  const married = store.relationship.value === 'm';
  const capital = amount === null ? '–' : chf(amount);
  return `${staggered ? '' : 'CHF '}${capital} · ${
    married ? (staggered ? 'verh.' : 'verheiratet') : 'ledig'
  }${staggered ? ` · ${years} J.` : ''}`;
});
const moreText = computed(() => {
  const { age, confession } = store.inputs.value;
  return `Alter ${age} · ${confessionText(confession)} · ${childrenText(store.children.value)}`;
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
/** To the field of the capital (small screens: the inputs sheet opens first) */
const toAmount = async () => {
  if (store.isMobile.value) store.inputsOpen.value = true;
  await nextTick();
  document.getElementById('sk-capital')?.focus();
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
