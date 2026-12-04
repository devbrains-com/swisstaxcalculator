<template>
  <div class="brk">
    <template v-for="part in rows" :key="part.key">
      <div v-if="part.key === 'credit'" class="r credit">
        <span>{{ part.label }}</span>
        <b>{{ signed(part.value) }}</b>
      </div>
      <div v-else class="r">
        <span>{{ part.label }}</span>
        <span class="t" aria-hidden="true">
          <i :style="{ width: `${Math.max(0, part.value / detail.partsMax) * 100}%` }" />
          <u
            v-if="!detail.isHome && part.home !== undefined"
            :style="{ left: `calc(${Math.max(0, part.home / detail.partsMax) * 100}% - 1px)` }"
          />
        </span>
        <b>{{ chf(part.value) }}</b>
      </div>
    </template>
    <div class="key">
      <template v-if="!detail.isHome && store.homeName.value"
        ><u /> Wert in {{ store.homeName.value }} ·</template
      >
      Bund: überall gleich
    </div>
    <p v-if="note" class="d-note">{{ note }}</p>
  </div>
</template>

<script setup lang="ts">
import type { MunicipalityDetail } from '~/composables/useTaxMap';
import { chf, signed } from '~/lib/steuerkarte/format';

/** Taxes of a municipality by recipient, with the value of the home municipality as a marker */
const props = defineProps<{ detail: MunicipalityDetail }>();
const store = useTaxMapStore();

// church and personal tax only where there is something to show
const rows = computed(() =>
  props.detail.parts.filter(
    (part) =>
      !['church', 'personal'].includes(part.key) || part.value !== 0 || (part.home ?? 0) !== 0
  )
);
const note = computed(
  () => props.detail.parts.find((part) => part.note && part.key === 'canton')?.note
);
</script>
