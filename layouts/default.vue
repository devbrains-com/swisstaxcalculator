<template>
  <slot />
</template>

<script setup lang="ts">
// Calculator pages (/rechner, /poc): Tailwind UI look with the Inter font
useHead({
  link: [
    { rel: 'stylesheet', href: 'https://rsms.me/inter/inter.css', crossorigin: 'anonymous' },
    { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }
  ],
  htmlAttrs: {
    class: 'bg-normal-50 font-light text-normal-900',
    style: 'margin-left: calc(100vw - 100%);'
  }
});
</script>
