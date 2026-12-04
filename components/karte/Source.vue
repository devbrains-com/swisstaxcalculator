<template>
  <button
    v-if="edit && source !== 'law'"
    type="button"
    class="src"
    :class="cls"
    :title="`${label ?? 'Angabe'} anpassen`"
    :aria-label="`${text}: ${label ?? 'Angabe'} anpassen`"
    @click="store.editGroup(edit)"
  >
    {{ text }}
  </button>
  <span v-else class="src" :class="cls">{{ text }}</span>
</template>

<script setup lang="ts">
import type { ProfileGroup } from '~/composables/useTaxMap';
import type { TaxDeductionSource } from '~/lib/taxes/typesClient';

/**
 * Where a value of the calculation comes from: entered, estimated, a flat rate or the law. A
 * value the user can replace is a button that opens its field in "Mehr Angaben".
 */
const props = defineProps<{ source: TaxDeductionSource; edit?: ProfileGroup; label?: string }>();
const store = useTaxMapStore();

const names: Record<TaxDeductionSource, [cls: string, text: string]> = {
  input: ['in', 'eingegeben'],
  estimate: ['est', 'geschätzt'],
  flat: ['flat', 'pauschal'],
  law: ['law', 'Gesetz']
};
const cls = computed(() => names[props.source][0]);
const text = computed(() => names[props.source][1]);
</script>
