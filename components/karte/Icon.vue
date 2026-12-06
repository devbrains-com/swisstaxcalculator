<template>
  <svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path :d="paths[name]" />
  </svg>
</template>

<script setup lang="ts">
const paths = {
  search: 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM20 20l-3.5-3.5',
  locate: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 2v4M12 18v4M2 12h4M18 12h4',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M6 12h12M12 6v12',
  minus: 'M6 12h12',
  reset: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  down: 'M12 5v14M6 13l6 6 6-6',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.6v.2',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  chevron: 'm6 9 6 6 6-6',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  chart: 'M4 19h16M5 15l4.5-5 3.5 3L19 6',
  up: 'M12 19V5M6 11l6-6 6 6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  table: 'M4 5h16v14H4zM4 10h16M10 10v9',
  // the two maps (masthead) and the inputs of the capital map
  wage: 'M4 19V9M10 19V5M16 19v-7M21 19H3',
  nest: 'M4 11c0 4.4 3.6 8 8 8s8-3.6 8-8zM9 11a3 3 0 0 1 6 0M12 5v1',
  steps: 'M4 19h5v-5h5V9h6',
  wallet:
    'M4 7.5h14a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7.5V6a2 2 0 0 1 2-2h10v3.5M16 13.8h.01',
  user: 'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20a7 7 0 0 1 14 0',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3.5V8M15 3.5V8',
  // the marriage map: two rings (masthead), two people, the order of its ranking
  rings:
    'M14 13a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM20 13a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM7.5 5.5 9 8M10.5 5.5 9 8',
  pair: 'M11 8.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM2.5 19a5.5 5.5 0 0 1 11 0M19 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM16 14.6a4.5 4.5 0 0 1 5.5 4.4',
  split: 'M4 12h16M12 5v14M7 8.5 4 12l3 3.5M17 8.5l3 3.5-3 3.5',
  swap: 'M8 5v14M4.5 15.5 8 19l3.5-3.5M16 19V5M12.5 8.5 16 5l3.5 3.5',
  kids: 'M12 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 20a5.5 5.5 0 0 1 11 0',
  // the year comparison (masthead): a clock
  years: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3.2 2',
  // the map of the imputed rental value (masthead): a house
  house: 'M3.5 11.5 12 4l8.5 7.5M6 9.6V20h12V9.6M10 20v-5.5h4V20'
} as const;

defineProps<{ name: keyof typeof paths }>();
</script>
