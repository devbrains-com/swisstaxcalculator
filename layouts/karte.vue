<template>
  <div class="sk">
    <slot />
    <!-- explanations behind an info button open here (KarteInfo): above the page and its sheets,
         and never inert while a sheet is modal (data-modal-backdrop, see useModal) -->
    <div id="sk-pop" data-modal-backdrop />
  </div>
</template>

<script setup lang="ts">
// Map pages (/, /kapitalbezug, /heirat, /jahresvergleich, /eigenmietwert and /datenschutz): own design tokens, self-hosted fonts, light and dark theme
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '~/assets/css/karte.css';
import '~/assets/css/karte-berechnung.css';
import '~/assets/css/kapital.css';
import '~/assets/css/heirat.css';
import '~/assets/css/jahre.css';
import '~/assets/css/reform.css';
import '~/assets/css/karte-sheet.css';
import '~/assets/css/karte-mobile.css';
import { themeBootScript } from '~/composables/useKarteTheme';
import {
  ledgerBootScript,
  noteLayout,
  scrollBootScript,
  summaryBootScript,
  viewBootScript
} from '~/lib/steuerkarte/boot';

useHead({
  bodyAttrs: { class: 'sk-body' },
  meta: [
    // the paper of the masthead (--paper)
    { name: 'theme-color', content: '#f4f1ea', media: '(prefers-color-scheme: light)' },
    { name: 'theme-color', content: '#0f151c', media: '(prefers-color-scheme: dark)' },
    { name: 'color-scheme', content: 'light dark' }
  ],
  link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
  // before the first paint: data-theme (no flash of the wrong theme), what the summary of the
  // restored inputs will show (data-sk-sum: its skeleton reserves that height), the view of the
  // map switch, the height of the calculation table; at the end of the body, before the app
  // starts: the scroll position of a reload (see lib/steuerkarte/boot.ts)
  script: [
    { innerHTML: themeBootScript, tagPosition: 'head' },
    { innerHTML: summaryBootScript, tagPosition: 'head' },
    { innerHTML: viewBootScript, tagPosition: 'head' },
    { innerHTML: ledgerBootScript, tagPosition: 'head' },
    { innerHTML: scrollBootScript, tagPosition: 'bodyClose' }
  ]
});

/**
 * Leaving the page (also a reload): its scroll position and the height of the calculation table,
 * for the boot scripts of the next load. A table that is still loading keeps the height it had.
 */
const onPageHide = () => {
  const ledger = document.querySelector<HTMLElement>('.sk .ledger');
  const loading = !!ledger?.querySelector('.ledger-empty .sk-line');
  const empty = !ledger || !!ledger.querySelector('.ledger-empty');
  noteLayout({
    y: Math.round(window.scrollY),
    ...(loading ? {} : { h: empty ? 0 : Math.round(ledger?.getBoundingClientRect().height ?? 0) })
  });
};
onMounted(() => window.addEventListener('pagehide', onPageHide));
onBeforeUnmount(() => window.removeEventListener('pagehide', onPageHide));
</script>
