<template>
  <header class="mast" :class="{ slim }">
    <KarteContours />
    <div class="wrap">
      <div class="top">
        <NuxtLink class="brand" to="/">
          <KarteMark />
          Steuerkarte Schweiz
        </NuxtLink>
        <span class="micro meta">Steuerjahr 2026 · alle Gemeinden</span>
        <nav aria-label="Seiten">
          <NuxtLink v-if="slim" to="/">Karte</NuxtLink>
          <NuxtLink to="/datenschutz#methodik">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
          <NuxtLink to="/rechner">Rechner</NuxtLink>
          <KarteThemeButton />
        </nav>
      </div>
      <slot />
    </div>
  </header>
</template>

<script setup lang="ts">
defineProps<{ slim?: boolean }>();
</script>
