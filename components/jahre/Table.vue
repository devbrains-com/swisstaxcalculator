<template>
  <!-- the taxes of both years by recipient, the earlier year first -->
  <table class="htable ytable num">
    <caption class="sr-only">
      Steuern pro Jahr in
      {{
        name
      }}:
      {{
        from
      }},
      {{
        to
      }}
      und die Differenz
    </caption>
    <thead>
      <tr>
        <td>CHF/Jahr</td>
        <th scope="col">{{ from }}</th>
        <th scope="col">{{ to }}</th>
        <th scope="col">Differenz</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="part in parts.parts" :key="part.key">
        <th scope="row">
          {{ part.label }}
          <small v-if="part.key === 'bund'">überall gleich</small>
        </th>
        <td>{{ chf(part.b) }}</td>
        <td>{{ chf(part.a) }}</td>
        <td :class="side(part.diff)">{{ signed(part.diff) }}</td>
      </tr>
    </tbody>
    <tfoot>
      <tr>
        <th scope="row">Total</th>
        <td>{{ chf(parts.total.b) }}</td>
        <td>{{ chf(parts.total.a) }}</td>
        <td :class="side(parts.total.diff)">{{ signed(parts.total.diff) }}</td>
      </tr>
    </tfoot>
  </table>
</template>

<script setup lang="ts">
import type { ComparePart } from '~/lib/steuerkarte/compare';
import { chf, signed } from '~/lib/steuerkarte/format';

/**
 * The taxes of a municipality in both years by recipient (a: the later year, b: the earlier one;
 * shown in the order of time) and what changed per line.
 */
defineProps<{
  name: string;
  /** The columns: two tax years, or two sets of rules («Heute», «Ab 2029») */
  from: number | string;
  to: number | string;
  parts: { parts: ComparePart[]; total: Omit<ComparePart, 'key' | 'label'> };
}>();

const side = (diff: number) => {
  const value = Math.round(diff);
  return value > 0 ? 'more' : value < 0 ? 'less' : 'zero';
};
</script>
