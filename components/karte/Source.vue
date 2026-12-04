<template>
  <button
    v-if="edit && source !== 'law'"
    type="button"
    class="src"
    :class="cls"
    :title="`${label ?? 'Angabe'} ändern`"
    :aria-label="`${text}: ${label ?? 'Angabe'} ändern`"
    @click="store.editGroup(edit, field)"
  >
    {{ text }}
  </button>
  <span v-else class="src" :class="cls">{{ text }}</span>
</template>

<script setup lang="ts">
import type { ProfileGroup } from '~/composables/useTaxMap';
import type { TaxDeductionSource } from '~/lib/taxes/typesClient';
import { sourceNames } from '~/lib/steuerkarte/source';

/**
 * Where a value of the calculation comes from, in three words: "eingegeben" (from you),
 * "Annahme" (ours, until you change it: estimates, defaults and flat rates instead of your actual
 * costs) and "Gesetz" (fixed, nothing to change). A value you can change is a button: it opens
 * its field in "Mehr Angaben" and puts the focus there.
 */
const props = defineProps<{
  source: TaxDeductionSource;
  edit?: ProfileGroup;
  label?: string;
  /** Id of the field to focus (default: the first field of the group) */
  field?: string;
}>();
const store = useTaxMapStore();

const cls = computed(() => sourceNames[props.source][0]);
const text = computed(() => sourceNames[props.source][1]);
</script>
