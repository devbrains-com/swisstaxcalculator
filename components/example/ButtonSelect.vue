<template>
  <HeadlessRadioGroup
    :default-value="props.context._value"
    @update:model-value="(value) => props.context.node.input(value, true)"
  >
    <HeadlessRadioGroupLabel class="sr-only">{{ props.context.label }}</HeadlessRadioGroupLabel>
    <div :class="trackClasses">
      <HeadlessRadioGroupOption
        v-for="child in props.context.options"
        :key="child.value"
        v-slot="{ checked, active }"
        as="template"
        :value="child.value"
      >
        <div
          :class="[
            'flex min-h-[36px] flex-1 cursor-pointer items-center justify-center rounded-lg px-3 py-1.5 text-center text-sm font-medium leading-tight transition-colors focus:outline-none',
            active ? 'ring-2 ring-inset ring-focus' : '',
            checked ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-surface hover:text-ink'
          ]"
        >
          <HeadlessRadioGroupLabel as="span">{{ child.label }}</HeadlessRadioGroupLabel>
        </div>
      </HeadlessRadioGroupOption>
    </div>
  </HeadlessRadioGroup>
</template>

<script setup lang="ts">
import { FormKitFrameworkContext } from '@formkit/core';

// Segmented control: a sunken track, the chosen option in ink. columns="2": two per row
const props = defineProps({
  context: {
    type: Object as PropType<FormKitFrameworkContext>,
    required: true
  }
});

const trackClasses = [
  props.context.attrs.columns === '2' || props.context.attrs.columns === 2
    ? 'grid grid-cols-2'
    : 'flex flex-wrap',
  'gap-0.5 rounded-[11px] border border-line bg-sunken p-[3px]'
];
</script>
