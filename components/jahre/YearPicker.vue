<template>
  <!-- year A: the year before, every fifth year, the first one; every other year in the list -->
  <div class="ypick" role="group" :aria-label="`Steuern ${store.toYear.value} vergleichen mit`">
    <span class="micro yp-l">Vergleich mit</span>
    <div class="seg yp-seg">
      <button
        v-for="choice in store.choices.value"
        :key="choice.year"
        type="button"
        :aria-pressed="store.pickedFrom.value === choice.year"
        :title="choice.previous ? 'Vorjahr' : undefined"
        @click="store.setFrom(choice.year)"
      >
        {{ choice.year }}
      </button>
      <label class="yp-more" :class="{ on: other }">
        <span class="sr-only">Anderes Jahr</span>
        <select :value="other ? store.pickedFrom.value : ''" @change="onSelect">
          <option value="" disabled>Jahr</option>
          <option v-for="year in all" :key="year" :value="year">{{ year }}</option>
        </select>
        <KarteIcon name="chevron" />
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The year the taxes of the latest year are compared with. A few years at a glance, all of them
 * in a native list (the keyboard and the wheel of a phone come with it). The page renders it
 * twice (below the headline on wide screens, above the map on small ones): no ids in here.
 */
const store = useYearMapStore();

/** Every year A, the latest first */
const all = computed(() => [...store.fromYears.value].reverse());
/** The chosen year is not one of the buttons: the list shows it */
const other = computed(
  () => !store.choices.value.some((choice) => choice.year === store.pickedFrom.value)
);
const onSelect = (event: Event) => {
  const year = Number((event.target as HTMLSelectElement).value);
  if (Number.isInteger(year)) store.setFrom(year);
};
</script>
