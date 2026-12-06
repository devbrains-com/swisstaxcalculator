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
    // Retry-After of a 503 (the admission of the calculations, the budget of large bodies), of a
    // 408 (a body that arrived too slowly) and of the 429 of the rate limiter on the calculation
    // routes can be read from another origin.
    '/api/**': {
      security: { corsHandler: { origin: '*', exposeHeaders: ['Retry-After'] } }
    },
    // The probes of the pod and the uptime monitor: never limited, whatever the calculator is
    // asked (the routes without a rule of their own share one count per address).
    '/api/health': { security: { rateLimiter: false } },
    // Rate limits (nuxt-security): one count per address and per rule below, 150 per 5 minutes
    // where no number is given. `headers: true` on the calculation routes only: they answer with
    // x-ratelimit-*, and their 429 gets its Retry-After from the reset time
    // (server/plugins/retryAfter.ts, lib/taxes/rateLimit.ts).
    //
    // the calculator: one request per calculation; its own count, apart from the lists and the
    // other /api routes
    '/api/taxes': { security: { rateLimiter: { headers: true } } },
    // tax map: one batch per input change (2 per second sustained); the tax rate curves are only
    // fetched when a panel opens (at most 200 calculations per request)
    '/api/tax-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000, headers: true }
      }
    },
    '/api/tax-map/detail': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 120, interval: 300000, headers: true }
      }
    },
    // calculation table: recalculated with every input change like the map (8 calculations)
    '/api/tax-map/ledger': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000, headers: true }
      }
    },
    // capital map: one request per input change like the tax map (five batches, about 40 ms)
    '/api/capital-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000, headers: true }
      }
    },
    // marriage map: one request per input change (three batches, about 60 ms); the slider of the
    // split sends at most one request per 70 ms while it is dragged, and none for a position it
    // had before
    '/api/marriage-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 900, interval: 300000, headers: true }
      }
    },
    // year comparison: one request per input change or year (two batches, one or none when a
    // year is kept on the server); the detail of a municipality: a few calculations
    '/api/year-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000, headers: true }
      }
    },
    '/api/year-map/detail': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000, headers: true }
      }
    },
    // the imputed rental value: one request per input change (two batches); the detail of a
    // municipality: two calculations
    '/api/reform-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000, headers: true }
      }
    },
    '/api/reform-map/detail': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000, headers: true }
      }
    },
    // static map data: the file name carries the year, so it can be cached for long
    '/geo/**': {
      headers: { 'cache-control': 'public, max-age=604800, stale-while-revalidate=2592000' }
    },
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
      routes: [
        '/',
        '/kapitalbezug',
        '/heirat',
        '/jahresvergleich',
        '/eigenmietwert',
        '/rechner',
        '/datenschutz',
        '/poc/tax-map',
        '/admin'
      ]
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
