<template>
  <div class="ratecurve" :class="{ open: store.curveOpen.value }">
    <button
      type="button"
      class="rc-toggle"
      :aria-expanded="store.curveOpen.value"
      aria-controls="sk-ratecurve"
      @click="store.curveOpen.value = !store.curveOpen.value"
    >
      <KarteIcon name="chart" />
      Steuerbelastung über dem Bruttolohn
      <span class="chev"><KarteIcon name="chevron" /></span>
    </button>
    <div v-if="store.curveOpen.value" id="sk-ratecurve" class="rc-body">
      <KarteCurve v-if="lines.length" :lines="lines" :income="income" :max-income="maxIncome" />
      <div v-else class="curve-wait" :class="{ failed: store.curveError.value }">
        <template v-if="store.curveError.value">
          Die Kurve konnte nicht geladen werden.
          <button type="button" @click="store.retryCurve()">Nochmals versuchen</button>
        </template>
      </div>
      <p class="d-note">
        Steuern geteilt durch Bruttolohn, mit deinen Angaben und einem anderen Lohn. Gestrichelt:
        der Grenzsteuersatz{{ names[0] ? ` in ${names[0]}` : '' }}.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CurveLine } from './Curve.vue';
import { effectiveRates, marginalRates, withSample } from '~/lib/steuerkarte/detail';

/**
 * Tax rates over the gross income for the columns of the calculation, on request (the curves
 * cost 50 calculations per municipality): the first column in ink with its marginal rate, the
 * compared municipalities in their own hues.
 */
const store = useTaxMapStore();

const income = computed(() => store.curve.value?.income ?? 0);
const maxIncome = computed(() => {
  const incomes = store.curve.value?.incomes;
  return incomes?.length ? incomes[incomes.length - 1] : 250000;
});
const names = computed(() => {
  const locations = store.locations.value;
  return store.ledgerIds.value.map((bfs) => {
    const index = locations?.indexByBfs.get(bfs);
    return index === undefined ? '' : (locations?.display[index] ?? '');
  });
});

const lines = computed<CurveLine[]>(() => {
  const curve = store.curve.value;
  const ids = store.ledgerIds.value;
  if (!curve) return [];
  const hues = ['var(--ink)', 'var(--q1)', 'var(--q2)', 'var(--q3)'];
  const result: CurveLine[] = [];
  for (const [i, bfs] of ids.entries()) {
    const series = store.curveOf(bfs);
    if (!series) return [];
    const effective = effectiveRates(curve.incomes, series.total);
    result.push({
      key: String(bfs),
      label: `Steuerbelastung ${names.value[i]}`,
      short: names.value[i],
      // the exact value at the income of the user is a point of the line
      points:
        curve.income > 0
          ? withSample(effective, curve.income, (series.at / curve.income) * 100)
          : effective,
      color: hues[i],
      width: i === 0 ? 2.25 : 1.9
    });
    if (i === 0) {
      const marginal = marginalRates(curve.incomes, series.total);
      result.push({
        key: 'marginal',
        label: 'Grenzsteuersatz',
        points: curve.income > 0 ? withSample(marginal, curve.income, series.marginal) : marginal,
        color: 'var(--ink-2)',
        dash: true,
        width: 1.5
      });
    }
  }
  return result;
});
</script>
