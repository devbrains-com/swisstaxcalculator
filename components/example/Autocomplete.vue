<template>
  <HeadlessCombobox v-model="selectedOption" as="div" by="value" :nullable="true">
    <div class="relative">
      <svg
        class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-3"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        aria-hidden="true"
      >
        <circle cx="8.5" cy="8.5" r="5.5" />
        <path d="m13 13 4 4" stroke-linecap="round" />
      </svg>
      <HeadlessComboboxInput
        class="w-full h-11 rounded-[10px] border border-line bg-surface pl-10 pr-3 text-[15px] font-medium text-ink placeholder:font-normal placeholder:text-ink-3 focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink formkit-disabled:bg-sunken formkit-disabled:text-ink-3"
        :display-value="(option: any) => option?.label"
        :placeholder="props.context.attrs.placeholder"
        @change="query = $event.target.value"
      />
      <HeadlessComboboxButton
        class="absolute inset-y-0 right-0 flex items-center rounded-r-md px-2 focus:outline-none"
      >
      </HeadlessComboboxButton>

      <HeadlessComboboxOptions
        v-if="filteredOptions.length > 0"
        class="absolute z-20 mt-1.5 max-h-72 w-full overflow-auto rounded-[14px] border border-line bg-surface p-1.5 text-[15px] text-ink shadow-[var(--stc-shadow-pop)] focus:outline-none"
      >
        <HeadlessComboboxOption
          v-for="option in filteredOptions"
          :key="option.value"
          v-slot="{ active, selected }"
          :value="option"
          as="template"
        >
          <li
            :class="[
              'relative cursor-pointer select-none rounded-[9px] py-2.5 pl-3 pr-9',
              active ? 'bg-sunken' : ''
            ]"
          >
            <span class="flex items-center gap-2">
              <span :class="['truncate', selected && 'font-semibold']">
                {{ splitLabel(option.label).name }}
              </span>
              <span
                v-if="splitLabel(option.label).canton"
                class="flex-none rounded-[5px] border border-line bg-surface px-1.5 py-0.5 font-mono text-[10.5px] font-medium leading-none tracking-wide text-ink-2"
              >
                {{ splitLabel(option.label).canton }}
              </span>
            </span>

            <span
              v-if="selected"
              class="absolute inset-y-0 right-0 flex items-center pr-3 text-ink"
            >
              <svg
                class="h-4 w-4"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="m4.5 10.5 3.5 3.5 7.5-8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
          </li>
        </HeadlessComboboxOption>
      </HeadlessComboboxOptions>
    </div>
  </HeadlessCombobox>
</template>

<script setup lang="ts">
import { FormKitFrameworkContext } from '@formkit/core';

type Option = {
  label: string;
  value: any;
};

const props = defineProps({
  context: {
    type: Object as PropType<FormKitFrameworkContext>,
    required: true
  }
});

const options = computed(() => props.context.options ?? []);

const selectedOption = ref<Option | undefined>(
  options.value.find((option) => option.value === props.context._value)
);

watch(selectedOption, (value) => {
  props.context.node.input(value?.value);
});

watch(options, (value) => {
  selectedOption.value = value.find((option) => option.value === props.context._value);
});

// "Zürich (ZH)" → name and canton badge
const splitLabel = (label: string) => {
  const match = /^(.*) \(([A-Z]{2})\)$/.exec(label);
  return match ? { name: match[1], canton: match[2] } : { name: label, canton: '' };
};

const query = ref('');
const filteredOptions = computed(() => {
  if (query.value.length < Number(props.context.filterMinLength ?? 0)) return [];

  return query.value === ''
    ? options.value
    : options.value.filter((item) => {
        return item.label.toLowerCase().includes(query.value.toLowerCase());
      });
});
</script>
