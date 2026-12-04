<template>
  <div class="precise">
    <div class="field f-income">
      <label class="micro" for="sk-income">{{
        store.relationship.value === 'm' ? 'Bruttolohn Haushalt pro Jahr' : 'Bruttolohn pro Jahr'
      }}</label>
      <div class="inp" :class="{ invalid }">
        <span>CHF</span>
        <input
          id="sk-income"
          ref="incomeInput"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          :value="store.incomeText.value"
          :aria-invalid="invalid"
          aria-describedby="sk-income-hint"
          @input="onIncome"
        />
      </div>
      <span id="sk-income-hint" class="sr-only">
        {{
          invalid
            ? 'Bitte gib deinen Bruttolohn als Zahl ein.'
            : 'Jahreslohn vor Abzügen, in Franken.'
        }}
      </span>
    </div>
    <div class="field">
      <span id="sk-civil" class="micro">Zivilstand</span>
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
      <span id="sk-kids" class="micro">Kinder</span>
      <div class="stepper" role="group" aria-labelledby="sk-kids">
        <button
          type="button"
          aria-label="Ein Kind weniger"
          :disabled="store.children.value <= 0"
          @click="store.children.value--"
        >
          <KarteIcon name="minus" />
        </button>
        <output aria-live="polite">{{ store.children.value }}</output>
        <button
          type="button"
          aria-label="Ein Kind mehr"
          :disabled="store.children.value >= MAX_CHILDREN"
          @click="store.children.value++"
        >
          <KarteIcon name="plus" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';
import { MAX_CHILDREN } from '~/composables/useTaxMap';

const store = useTaxMapStore();
const incomeInput = ref<HTMLInputElement>();
const relationships = [
  { value: 's', label: 'ledig' },
  { value: 'm', label: 'verheiratet' }
] as const;

const invalid = computed(() => store.income.value === undefined);

/** Formats while typing (100’000) and keeps the caret behind the same digit */
const onIncome = (event: Event) => {
  const el = event.target as HTMLInputElement;
  const caret = el.selectionStart ?? el.value.length;
  const digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
  const digits = el.value
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 9);
  const formatted = digits ? chf(Number(digits)) : '';
  store.incomeText.value = formatted;
  el.value = formatted;
  let position = 0;
  let seen = 0;
  while (position < formatted.length && seen < digitsBefore) {
    if (/\d/.test(formatted[position])) seen++;
    position++;
  }
  el.setSelectionRange(position, position);
};
</script>
