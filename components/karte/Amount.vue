<template>
  <div class="inp" :class="{ est: estimated && modelValue === undefined }">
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
      @input="onInput"
      @focus="focused = true"
      @blur="onBlur"
    />
  </div>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';

/**
 * Amount in francs: formatted while typing (12’345), the caret stays behind the same digit. An
 * empty field is `undefined` (the estimate or nothing, the caller decides).
 */
const props = defineProps<{
  modelValue: number | undefined;
  id: string;
  max: number;
  placeholder?: string;
  describedby?: string;
  /** The placeholder is an estimate that is used while the field is empty */
  estimated?: boolean;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: number | undefined] }>();

const input = ref<HTMLInputElement>();
const focused = ref(false);
const format = (value: number | undefined) => (value === undefined ? '' : chf(value));
const text = ref(format(props.modelValue));

// a value set from outside ("Maximum", reset, the address) replaces the text; typing does not
watch(
  () => props.modelValue,
  (value) => {
    if (!focused.value || value !== parse(text.value)) text.value = format(value);
  }
);

const parse = (raw: string) => {
  const digits = raw.replace(/\D/g, '');
  return digits ? Math.min(props.max, Number(digits.slice(0, 10))) : undefined;
};

const onInput = (event: Event) => {
  const el = event.target as HTMLInputElement;
  const caret = el.selectionStart ?? el.value.length;
  const digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
  const value = parse(el.value);
  const formatted = format(value);
  text.value = formatted;
  el.value = formatted;
  let position = 0;
  let seen = 0;
  while (position < formatted.length && seen < digitsBefore) {
    if (/\d/.test(formatted[position])) seen++;
    position++;
  }
  el.setSelectionRange(position, position);
  emit('update:modelValue', value);
};
const onBlur = () => {
  focused.value = false;
  text.value = format(props.modelValue);
};

defineExpose({ focus: () => input.value?.focus() });
</script>
