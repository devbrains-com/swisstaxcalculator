<template>
  <div class="stc">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Example page: its own design tokens, self-hosted fonts and light / dark theme (scoped to
// html.stc-root, see assets/css/example.css), nothing global for an app that extends this layer
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '../assets/css/main.css';
import '../assets/css/example.css';
import { themeBootScript } from '../lib/example/theme';

useHead({
  htmlAttrs: { class: 'stc-root', lang: 'de-CH' },
  meta: [
    { name: 'color-scheme', content: 'light dark' },
    { name: 'theme-color', content: '#f4f1ea', media: '(prefers-color-scheme: light)' },
    { name: 'theme-color', content: '#0f151c', media: '(prefers-color-scheme: dark)' }
  ],
  // the chosen theme before the first paint (no flash of the other theme)
  script: [{ innerHTML: themeBootScript, tagPosition: 'head' }]
});
</script>
