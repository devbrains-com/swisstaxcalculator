<template>
  <div class="precise kprecise">
    <div class="field f-income" :class="{ invalid }">
      <label class="micro" for="sk-capital"><KarteIcon name="wallet" />Kapital aus PK und 3a</label>
      <KarteAmount
        id="sk-capital"
        :model-value="store.inputs.value.amount ?? undefined"
        :max="MAX_CAPITAL"
        describedby="sk-capital-hint"
        :invalid="invalid"
        @update:model-value="store.patch({ amount: $event ?? null })"
      />
      <span id="sk-capital-hint" class="sr-only">
        {{
          invalid
            ? 'Bitte gib das Kapital als Zahl ein.'
            : 'Alles, was du aus Pensionskasse, Freizügigkeit und Säule 3a beziehst, in Franken.'
        }}
      </span>
    </div>
    <div class="field">
      <span id="sk-civil" class="micro"><KarteIcon name="user" />Zivilstand</span>
      <div class="seg" role="group" aria-labelledby="sk-civil">
        <button
          v-for="option in relationships"
          :key="option.value"
          type="button"
          :aria-pressed="store.relationship.value === option.value"
          @click="store.relationship.value = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <div class="field">
      <span class="micro"
        ><KarteIcon name="calendar" /><span id="sk-years">Verteilt auf</span>
        <KapitalStaggerInfo />
      </span>
      <div class="stepper kyears" role="group" aria-labelledby="sk-years">
        <button
          type="button"
          aria-label="Ein Jahr weniger"
          :disabled="years <= 1"
          @click="store.setYears(years - 1)"
        >
          <KarteIcon name="minus" />
        </button>
        <output aria-live="polite">{{ yearsText(years) }}</output>
        <button
          type="button"
          aria-label="Ein Jahr mehr"
          :disabled="years >= MAX_YEARS"
          @click="store.setYears(years + 1)"
        >
          <KarteIcon name="plus" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { MAX_CAPITAL, MAX_YEARS, yearsText } from '~/lib/steuerkarte/capital';

/** The three inputs next to the residence: the capital, the civil status and the staggering */
const store = useCapitalMapStore();
const relationships = [
  { value: 's', label: 'ledig' },
  { value: 'm', label: 'verheiratet' }
] as const;

const years = computed(() => store.inputs.value.years);
const invalid = computed(() => store.amountMissing.value);
</script>
