<template>
  <section class="result kresult hresult yresult" aria-live="polite" aria-label="Dein Wohnort">
    <!-- first load: the lines lie over an invisible copy of the summary that follows (quick
         start or residence: `data-sk-sum` on <html> says which, before the first paint), so the
         card is exactly as high and nothing below it moves -->
    <div v-if="!store.ready.value" class="result-wait" aria-hidden="true">
      <div class="lines">
        <span class="sk-line" style="width: 38%" />
        <span class="sk-line" style="width: 70%; height: 26px; margin: 12px 0 16px" />
        <span class="sk-line" style="width: 100%; height: 40px" />
      </div>
      <div class="ghost g-cta">
        <div class="rhead"><span class="micro">So startest du</span></div>
        <p class="cta">Wo wohnst du?</p>
        <p class="cta-text">Tiefere Steuern in 1’000 von 2’000 Gemeinden</p>
        <div class="cta-act"><span class="btn pri">Wohnort wählen</span></div>
      </div>
      <div class="ghost g-home">
        <div class="rhead"><span class="micro">Dein Wohnort</span></div>
        <div class="rmain">
          <p class="place">Ort<span class="kt">ZH</span></p>
          <div class="amount">
            <strong><small>CHF</small>+1’000</strong>
            <span>tiefer als heute</span>
          </div>
        </div>
        <p class="rsub"><span>2000</span></p>
        <p class="ywhy">Warum</p>
        <div class="facts">
          <div v-for="n in 4" :key="n" class="fact" :class="{ rank: n === 1 }">
            <b class="num">1’000</b>
            <span>Bund</span>
          </div>
        </div>
      </div>
    </div>

    <!-- quick start: no residence yet -->
    <div v-else-if="!home" class="result-body">
      <div class="rhead">
        <span class="micro">So startest du</span>
        <span class="micro">{{ previous ?? rules }}</span>
      </div>
      <p class="cta">Wo wohnst du?</p>
      <p class="cta-text">{{ overview }}</p>
      <div class="cta-act">
        <button class="btn pri" type="button" @click="store.openInputs(true)">
          Wohnort wählen
        </button>
      </div>
    </div>

    <!-- the residence -->
    <div v-else class="result-body">
      <div class="rhead">
        <span class="micro">Dein Wohnort</span>
        <span class="micro">{{ previous ?? rules }}</span>
      </div>
      <div class="rmain">
        <p class="place">
          {{ store.homeName.value }}<span class="kt">{{ store.homeCanton.value }}</span>
        </p>
        <div class="amount" :class="tone">
          <strong><small>CHF</small>{{ signed(home.total.diff) }}</strong>
          <span>{{ word }}</span>
        </div>
      </div>
      <p class="rsub">
        <span
          >Heute <b class="num">{{ chf(home.total.b) }}</b></span
        >
        <span
          >Ab {{ store.reformYear.value }} <b class="num">{{ chf(home.total.a) }}</b></span
        >
      </p>
      <!-- the main reason in a line (its room is there from the start) -->
      <p class="ywhy" :class="{ old: detailOld }">
        <template v-if="reason"
          ><span>{{ reason }}</span> <a href="#warum" @click="toWhy">Warum?</a></template
        >
        <span v-else-if="!failed" class="sk-line" aria-hidden="true" />
      </p>
      <div class="facts">
        <div class="fact rank">
          <b class="num">{{ percent ?? '–' }}</b>
          <span>Veränderung</span>
        </div>
        <div class="fact">
          <b class="num"><i style="background: var(--c6)" />{{ chf(counts.positive) }}</b>
          <span>höher</span>
        </div>
        <div class="fact">
          <b class="num"
            ><i style="background: var(--c4); box-shadow: inset 0 0 0 1px var(--ink-3)" />{{
              chf(counts.same)
            }}</b
          >
          <span :title="neutral" :aria-label="neutral">etwa gleich</span>
        </div>
        <div class="fact">
          <b class="num"><i style="background: var(--c2)" />{{ chf(counts.negative) }}</b>
          <span>tiefer</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { compareNeutralText } from '~/lib/steuerkarte/compare';
import { chf, signed } from '~/lib/steuerkarte/format';
import { reformReasonText } from '~/lib/steuerkarte/reform';
import { percentChange } from '~/lib/steuerkarte/years';

/**
 * The residence on the map of the imputed rental value: what the household pays more or less
 * under the rules of 2029, the taxes under both sets of rules, the reason in a line, and how the
 * municipalities of the country divide into higher, about the same and lower taxes.
 */
const store = useReformMapStore();
/** «Letzte Berechnung · …» while the result on screen is a previous one */
const previous = usePreviousResult();
const home = computed(() => store.partsOf(store.home.value));
const rules = computed(() => `Ab ${store.reformYear.value} gegenüber heute`);
const counts = computed(() => store.municipalityCounts.value);
const breaks = computed(() => store.model.value?.breaks ?? { band: 100 });
/** "etwa gleich (±CHF 20)": the band depends on the amounts */
const neutral = computed(() => compareNeutralText(breaks.value));
/** "tiefer als heute", "gleich wie heute" (exactly CHF 0 only) */
const word = computed(() => {
  const diff = Math.round(home.value?.total.diff ?? 0);
  return diff === 0 ? 'gleich wie heute' : `${diff > 0 ? 'höher' : 'tiefer'} als heute`;
});
const tone = computed(() => {
  const cls = store.homeDetail.value?.item.cls ?? 4;
  return cls > 4 ? 'dear' : cls < 4 ? 'cheap' : 'same';
});
const percent = computed(() =>
  home.value ? percentChange(home.value.total.b, home.value.total.a) : undefined
);

/* ───── the reason ───── */
const { detail, old: detailOld, failed } = useReformDetail(() => store.home.value);
const reason = computed(() =>
  detail.value ? (reformReasonText(detail.value) ?? 'Die Reform ändert hier nichts') : undefined
);
/** To the rows below the map */
const toWhy = (event: Event) => {
  event.preventDefault();
  const section = document.getElementById('warum');
  section?.scrollIntoView({
    behavior: store.reducedMotion.value ? 'auto' : 'smooth',
    block: 'start'
  });
  document.getElementById('sk-why-title')?.focus({ preventScroll: true });
};

/** Without a residence: on which side of 0 most municipalities are */
const overview = computed(() => {
  const { positive, negative, same } = counts.value;
  const all = positive + negative + same;
  if (same === all) return `Etwa gleiche Steuern in allen ${chf(all)} Gemeinden`;
  return positive > negative
    ? `Höhere Steuern in ${chf(positive)} von ${chf(all)} Gemeinden`
    : `Tiefere Steuern in ${chf(negative)} von ${chf(all)} Gemeinden`;
});
</script>
