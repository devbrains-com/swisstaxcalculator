<template>
  <div class="sk">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Map pages (/ and /datenschutz): own design tokens, self-hosted fonts, light and dark theme
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '~/assets/css/karte.css';
import '~/assets/css/karte-berechnung.css';
import { themeBootScript } from '~/composables/useKarteTheme';

useHead({
  bodyAttrs: { class: 'sk-body' },
  meta: [
    // the paper of the masthead (--paper)
    { name: 'theme-color', content: '#f4f1ea', media: '(prefers-color-scheme: light)' },
    { name: 'theme-color', content: '#0f151c', media: '(prefers-color-scheme: dark)' },
    { name: 'color-scheme', content: 'light dark' }
  ],
  link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
  // sets data-theme before the first paint (no flash of the wrong theme)
  script: [{ innerHTML: themeBootScript, tagPosition: 'head' }]
});
</script>
