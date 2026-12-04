// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  experimental: {
    noVueServer: false // Is set to true in the copyDataModule
  },
  routeRules: {
    '/api/**': { security: { corsHandler: { origin: '*' } } },
    // static map data: the file name carries the year, so it can be cached for long
    '/geo/**': { headers: { 'cache-control': 'public, max-age=604800, stale-while-revalidate=2592000' } },
    '/wappen/**': { headers: { 'cache-control': 'public, max-age=2592000' } }
  },
  devServer: {
    port: 3001
  },
  nitro: {
    // .gz and .br next to the static files (map geometry: 358 KB -> 88 KB)
    compressPublicAssets: true,
    prerender: {
      // every page is prerendered (the server has no Vue renderer, see copyDataModule);
      // the pages only call the API on the client
      routes: ['/', '/rechner', '/datenschutz', '/poc/tax-map']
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
