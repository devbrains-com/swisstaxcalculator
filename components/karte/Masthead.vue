<template>
  <header class="mast" :class="{ slim }">
    <KarteContours />
    <div class="wrap">
      <div class="top">
        <NuxtLink class="brand" to="/">
          <KarteMark />
          Steuerkarte Schweiz
        </NuxtLink>
        <span class="micro meta">{{ year ? `Steuerjahr ${year} · ` : '' }}alle Gemeinden</span>
        <nav aria-label="Seiten">
          <NuxtLink v-if="slim" to="/">Karte</NuxtLink>
          <NuxtLink to="/datenschutz#methodik">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
          <NuxtLink :to="store?.calculatorLink.value ?? '/rechner'">Detaillierter Rechner</NuxtLink>
          <KarteThemeButton />
        </nav>
      </div>
      <slot />
    </div>
  </header>
</template>

<script setup lang="ts">
defineProps<{ slim?: boolean }>();

// the tax year is the year of the result (text pages have no result: no year)
const store = useOptionalTaxMapStore();
const year = computed(() => store?.year.value);
</script>
