<template>
  <div class="sk">
    <slot />
    <!-- explanations behind an info button open here (KarteInfo): above the page and its sheets,
         and never inert while a sheet is modal (data-modal-backdrop, see useModal) -->
    <div id="sk-pop" data-modal-backdrop />
  </div>
</template>

<script setup lang="ts">
// Map pages (/, /kapitalbezug and /datenschutz): own design tokens, self-hosted fonts, light and dark theme
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '~/assets/css/karte.css';
import '~/assets/css/karte-berechnung.css';
import '~/assets/css/kapital.css';
import '~/assets/css/karte-mobile.css';
import { themeBootScript } from '~/composables/useKarteTheme';
import { summaryBootScript } from '~/lib/steuerkarte/storage';

useHead({
  bodyAttrs: { class: 'sk-body' },
  meta: [
    // the paper of the masthead (--paper)
    { name: 'theme-color', content: '#f4f1ea', media: '(prefers-color-scheme: light)' },
    { name: 'theme-color', content: '#0f151c', media: '(prefers-color-scheme: dark)' },
    { name: 'color-scheme', content: 'light dark' }
  ],
  link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
  // before the first paint: data-theme (no flash of the wrong theme) and what the summary of
  // the restored inputs will show (data-sk-sum: its skeleton reserves that height)
  script: [
    { innerHTML: themeBootScript, tagPosition: 'head' },
    { innerHTML: summaryBootScript, tagPosition: 'head' }
  ]
});
</script>
