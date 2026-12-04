<template>
  <button
    class="iconbtn themebtn"
    type="button"
    :aria-label="theme === 'dark' ? 'Helles Design einschalten' : 'Dunkles Design einschalten'"
    :aria-pressed="theme === 'dark'"
    title="Hell / Dunkel"
    @click="toggle"
  >
    <KarteIcon class="moon" name="moon" />
    <KarteIcon class="sun" name="sun" />
  </button>
</template>

<script setup lang="ts">
const { theme, toggle } = useKarteTheme();
</script>
