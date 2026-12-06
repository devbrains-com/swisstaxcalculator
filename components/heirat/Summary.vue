<template>
  <section class="result kresult hresult" aria-live="polite" aria-label="Dein Wohnort">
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
        <p class="cta-text">Heiratsstrafe in 1’000 von 2’000 Gemeinden</p>
        <div class="cta-act"><span class="btn pri">Wohnort wählen</span></div>
      </div>
      <div class="ghost g-home">
        <div class="rhead"><span class="micro">Dein Wohnort</span></div>
        <div class="rmain">
          <p class="place">Ort<span class="kt">ZH</span></p>
          <div class="amount">
            <strong><small>CHF</small>+1’000</strong>
            <span>Heiratsstrafe</span>
          </div>
        </div>
        <p class="rsub"><span>verheiratet</span></p>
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
        <span class="micro">{{ previous ?? `Steuerjahr ${store.result.value?.year}` }}</span>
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
        <span class="micro">{{ previous ?? `Steuerjahr ${store.result.value?.year}` }}</span>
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
          >verheiratet <b class="num">{{ chf(home.total.a) }}</b></span
        >
        <span
          >unverheiratet <b class="num">{{ chf(home.total.b) }}</b></span
        >
      </p>
      <div class="facts">
        <div class="fact rank">
          <b class="num">{{ signed(bund) }}</b>
          <span :title="bundTitle">davon Bund</span>
        </div>
        <div class="fact">
          <b class="num"><i style="background: var(--c6)" />{{ chf(counts.positive) }}</b>
          <span>Strafe</span>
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
          <span>Bonus</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { compareNeutralText, compareWord } from '~/lib/steuerkarte/compare';
import { chf, signed } from '~/lib/steuerkarte/format';

/**
 * The residence on the marriage map: what marrying costs or saves there per year, the taxes of
 * both ways of living, the federal share (the same everywhere) and how the municipalities of the
 * country divide into penalty, about no difference and bonus.
 */
const store = useMarriageMapStore();
/** «Letzte Berechnung · 60/40» while the result on screen is a previous one */
const previous = usePreviousResult();
const home = computed(() => store.partsOf(store.home.value));
/** The federal share at the residence */
const bund = computed(
  () => home.value?.parts.find((part) => part.key === 'bund')?.diff ?? store.bundDiff.value
);
const bundTitle = computed(() =>
  store.federalExcept.value
    ? `Die Bundessteuer ist überall gleich, ausser ${store.federalExcept.value}`
    : 'Die Bundessteuer ist überall gleich'
);
const counts = computed(() => store.municipalityCounts.value);
const breaks = computed(() => store.model.value?.breaks ?? { band: 100 });
/** "etwa gleich (±CHF 20)": the band depends on the amounts */
const neutral = computed(() => compareNeutralText(breaks.value));
/** The same rule as everywhere on the page: "kein Unterschied" is exactly CHF 0 only */
const word = computed(() =>
  compareWord(home.value?.total.diff ?? 0, store.versus.words, breaks.value)
);
const tone = computed(() => {
  const cls = store.homeDetail.value?.item.cls ?? 4;
  return cls > 4 ? 'dear' : cls < 4 ? 'cheap' : 'same';
});
/** Without a residence: on which side of 0 most municipalities are */
const overview = computed(() => {
  const { positive, negative, same } = counts.value;
  const all = positive + negative + same;
  return positive >= negative
    ? `${store.versus.words.positive} in ${chf(positive)} von ${chf(all)} Gemeinden`
    : `${store.versus.words.negative} in ${chf(negative)} von ${chf(all)} Gemeinden`;
});
</script>
