<template>
  <div class="precise kprecise hprecise">
    <div class="field f-income" :class="{ invalid }">
      <label class="micro" for="sk-couple-income"
        ><KarteIcon name="wallet" />Bruttojahreslohn zusammen</label
      >
      <KarteAmount
        id="sk-couple-income"
        :model-value="store.inputs.value.income ?? undefined"
        :max="MAX_COUPLE_INCOME"
        describedby="sk-couple-income-hint"
        :invalid="invalid"
        @update:model-value="store.patch({ income: $event ?? null })"
      />
      <span id="sk-couple-income-hint" class="sr-only">
        {{
          invalid
            ? 'Bitte gib den Bruttolohn als Zahl ein.'
            : 'Bruttolohn beider Personen zusammen pro Jahr, vor Abzügen, in Franken.'
        }}
      </span>
    </div>
    <div class="field f-split">
      <label class="micro" for="sk-split"
        ><KarteIcon name="pair" /><span>Lohnaufteilung</span
        ><output class="num" for="sk-split">{{ splitText(split) }}</output></label
      >
      <!-- the slider of the split: from one salary (100 / 0) to two equal ones (50 / 50) -->
      <div class="split" :style="{ '--at': `${(split / MAX_SPLIT) * 100}%` }">
        <input
          id="sk-split"
          type="range"
          min="0"
          :max="MAX_SPLIT"
          :step="SPLIT_STEP"
          :value="split"
          :aria-valuetext="valueText"
          @input="onSplit"
        />
        <!-- what each of the two earns, named: not a scale of the slider -->
        <span class="split-who num" aria-hidden="true">
          <span
            >Person 1: <b>{{ unit }}{{ chf(store.incomes.value[0]) }}</b></span
          >
          <i>·</i>
          <span
            >Person 2: <b>{{ unit }}{{ chf(store.incomes.value[1]) }}</b></span
          >
        </span>
      </div>
    </div>
    <div class="field f-kids">
      <span id="sk-couple-kids" class="micro"><KarteIcon name="kids" />Kinder</span>
      <div class="stepper" role="group" aria-labelledby="sk-couple-kids">
        <button
          type="button"
          aria-label="Ein Kind weniger"
          :disabled="store.children.value <= 0"
          @click="store.setChildren(store.children.value - 1)"
        >
          <KarteIcon name="minus" />
        </button>
        <output aria-live="polite">{{ store.children.value }}</output>
        <button
          type="button"
          aria-label="Ein Kind mehr"
          :disabled="store.children.value >= MAX_COUPLE_CHILDREN"
          @click="store.setChildren(store.children.value + 1)"
        >
          <KarteIcon name="plus" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';
import {
  MAX_COUPLE_CHILDREN,
  MAX_COUPLE_INCOME,
  MAX_SPLIT,
  SPLIT_STEP,
  splitText
} from '~/lib/steuerkarte/marriage';

/**
 * The three inputs next to the residence: what both earn together, how it is split between them
 * (the slider: the more equal the salaries, the larger the penalty) and the children
 */
const store = useMarriageMapStore();

const split = computed(() => store.inputs.value.split);
const invalid = computed(() => store.amountMissing.value);
/** Millions: the line has no room for the currency twice (the field beside it names it) */
const unit = computed(() => ((store.inputs.value.income ?? 0) >= 1_000_000 ? '' : 'CHF '));
const valueText = computed(
  () =>
    `${100 - split.value} zu ${split.value} Prozent. Person 1: ${chf(store.incomes.value[0])} Franken, Person 2: ${chf(store.incomes.value[1])} Franken`
);
const onSplit = (event: Event) => store.setSplit(Number((event.target as HTMLInputElement).value));
</script>
