import { fileURLToPath } from 'node:url';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  experimental: {
    noVueServer: false // Is set to true in the copyDataModule
  },
  routeRules: {
    '/admin': { headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
    // Login accepts an opaque credential, including punctuation. Only its digest is compared.
    '/api/admin/login': { security: { xssValidator: false } },
    // CSS child selectors contain literal '>'. Comments are rendered as plain text.
    '/api/admin/comments': { security: { xssValidator: { escapeHtml: false } } },
    '/api/**': { security: { corsHandler: { origin: '*' } } },
    // static map data: the file name carries the year, so it can be cached for long
    '/geo/**': { headers: { 'cache-control': 'public, max-age=604800, stale-while-revalidate=2592000' } },
    '/wappen/**': { headers: { 'cache-control': 'public, max-age=2592000' } }
  },
  devServer: {
    port: 3001
  },
  nitro: {
    // .gz and .br next to the static files (map geometry: 358 KB -> 85 KB)
    compressPublicAssets: true,
    serverAssets: [
      { baseName: 'migrations', dir: fileURLToPath(new URL('./migrations/', import.meta.url)) }
    ],
    prerender: {
      // every page is prerendered (the server has no Vue renderer, see copyDataModule);
      // the pages only call the API on the client
      routes: ['/', '/rechner', '/datenschutz', '/poc/tax-map', '/admin']
    }
  },
  security: {
    headers: {
      // "Standort verwenden" on the Steuerkarte (the position never leaves the browser)
      permissionsPolicy: { geolocation: ['self'] }
    }
  },
  typescript: {
    shim: false
  },
  components: {
    dirs: [{ path: '~/components' }]
  },
  css: ['~/assets/css/main.css'],
  postcss: {
    plugins: {
      'tailwindcss/nesting': {},
      tailwindcss: {},
      autoprefixer: {}
    }
  },
  modules: ['@formkit/nuxt', 'nuxt-headlessui', 'nuxt-vitest', 'nuxt-security'],
  build: {
    analyze: true
  },
  app: {
    head: {
      // page specific head: layouts/default.vue (calculator) and layouts/karte.vue (map pages)
      htmlAttrs: { lang: 'de-CH' }
    }
  }
});
