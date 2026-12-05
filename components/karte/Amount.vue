<template>
  <div class="inp" :class="{ est: estimated && modelValue === undefined, signed }">
    <button
      v-if="signed"
      type="button"
      class="sign"
      :aria-pressed="negative"
      :aria-label="signLabel ?? 'Negativer Betrag'"
      :title="signLabel ?? 'Negativer Betrag'"
      @click="flip"
    >
      −
    </button>
    <span>CHF</span>
    <input
      :id="id"
      ref="input"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :value="text"
      :placeholder="placeholder"
      :aria-describedby="describedby"
      :aria-required="required || undefined"
      :aria-invalid="invalid || undefined"
      @input="onInput"
      @focus="focused = true"
      @blur="onBlur"
    />
  </div>
</template>

<script setup lang="ts">
import { amountText, parseAmount } from '~/lib/steuerkarte/amount';

/**
 * Amount in francs: formatted while typing (12’345), the caret stays behind the same digit. An
 * empty field is `undefined` (the estimate or nothing, the caller decides).
 *
 * `signed`: the amount can be negative (−50’000: debts). The minus sign is typed, or set with the
 * button in front of the field (the numeric keyboard of a phone has no minus key).
 */
const props = defineProps<{
  modelValue: number | undefined;
  id: string;
  max: number;
  placeholder?: string;
  describedby?: string;
  /** The field has to be filled in for its group to count (announced, never blocks) */
  required?: boolean;
  /** The field holds no valid amount and one is needed (announced with its description) */
  invalid?: boolean;
  /** The placeholder is an estimate that is used while the field is empty */
  estimated?: boolean;
  /** Negative amounts are allowed (down to −max) */
  signed?: boolean;
  /** What the sign button says (default: "Negativer Betrag") */
  signLabel?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: number | undefined] }>();

const input = ref<HTMLInputElement>();
const focused = ref(false);
/** A minus sign without digits yet: no amount, but the next digits are negative */
const pending = ref(false);
const format = (value: number | undefined) =>
  amountText({ value, minus: pending.value && !!props.signed && !value });
const text = ref(format(props.modelValue));
const negative = computed(() =>
  props.modelValue === undefined || props.modelValue === 0 ? pending.value : props.modelValue < 0
);

const parse = (raw: string) => parseAmount(raw, props.max, props.signed);

// a value set from outside ("Maximum", reset, the address) replaces the text; typing does not
watch(
  () => props.modelValue,
  (value) => {
    if (value !== undefined && value !== 0) pending.value = false;
    if (!focused.value || value !== parse(text.value).value) text.value = format(value);
  }
);
// the field no longer takes a sign (the own home is gone): a waiting minus goes with it
watch(
  () => props.signed,
  () => {
    pending.value = false;
    text.value = format(props.modelValue);
  }
);

const onInput = (event: Event) => {
  const el = event.target as HTMLInputElement;
  const caret = el.selectionStart ?? el.value.length;
  const digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
  const parsed = parse(el.value);
  pending.value = parsed.minus && !parsed.value;
  const formatted = amountText(parsed);
  text.value = formatted;
  el.value = formatted;
  // behind the same digit, never in front of the sign
  let position = formatted.startsWith('−') ? 1 : 0;
  let seen = 0;
  while (position < formatted.length && seen < digitsBefore) {
    if (/\d/.test(formatted[position])) seen++;
    position++;
  }
  el.setSelectionRange(position, position);
  emit('update:modelValue', parsed.value);
};
const onBlur = () => {
  focused.value = false;
  // a minus without an amount is nothing entered
  pending.value = false;
  text.value = format(props.modelValue);
};
/** The sign button: turns the amount around; without an amount the next digits are negative */
const flip = () => {
  const value = props.modelValue;
  if (value) return emit('update:modelValue', -value);
  pending.value = !pending.value;
  text.value = format(value);
  input.value?.focus();
};

defineExpose({ focus: () => input.value?.focus() });
</script>
