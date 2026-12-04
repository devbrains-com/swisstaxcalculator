<template>
  <div class="toplist">
    <h4 class="micro">{{ title }}</h4>
    <ol>
      <template v-for="row in rows" :key="row.item.id">
        <li v-if="row.gap" class="gap" aria-hidden="true">⋯</li>
        <li>
          <button
            type="button"
            :class="{ own: row.item.id === store.home.value, sel: row.item.id === selected }"
            :aria-current="row.item.id === selected ? 'true' : undefined"
            @click="store.select(row.item.id, 'search')"
          >
            <span class="rk num">{{ chf(row.rank) }}</span>
            <span class="nm"
              >{{ row.item.name }}<span v-if="showCanton" class="kt">{{ row.item.canton }}</span
              ><span v-if="row.item.id === store.home.value" class="du">Du</span></span
            >
            <span class="vl num">{{ chf(row.item.value) }}</span>
          </button>
        </li>
      </template>
    </ol>
  </div>
</template>

<script setup lang="ts">
import type { TopRow } from '~/lib/steuerkarte/detail';
import { chf } from '~/lib/steuerkarte/format';

/** Short ranking: first places, own and selected municipality, last place */
defineProps<{ title: string; rows: TopRow[]; selected: number | null; showCanton?: boolean }>();
const store = useTaxMapStore();
</script>
