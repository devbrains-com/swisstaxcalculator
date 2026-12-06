import { fileURLToPath } from 'node:url';
import { taxesMaxBodyBytes } from './lib/taxes/bodyLimit';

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
    // Retry-After (503 of the admission, 429 of the rate limit) can be read from another origin
    '/api/**': {
      security: { corsHandler: { origin: '*', exposeHeaders: ['Retry-After'] } }
    },
    // a batch of 2'000 inputs: read with a limit of its own (server/middleware/0.tax-map-body.ts,
    // also without Content-Length); the general limit of 2 MB would refuse the largest valid ones
    '/api/taxes': {
      security: { requestSizeLimiter: { maxRequestSizeInBytes: taxesMaxBodyBytes + 1 } }
    },
    '/api/taxes/': {
      security: { requestSizeLimiter: { maxRequestSizeInBytes: taxesMaxBodyBytes + 1 } }
    },
    // tax map: one batch per input change (2 per second sustained); the tax rate curves are only
    // fetched when a panel opens (at most 200 calculations per request)
    '/api/tax-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000 }
      }
    },
    '/api/tax-map/detail': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 120, interval: 300000 }
      }
    },
    // calculation table: recalculated with every input change like the map (8 calculations)
    '/api/tax-map/ledger': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000 }
      }
    },
    // capital map: one request per input change like the tax map (five batches, about 40 ms)
    '/api/capital-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000 }
      }
    },
    // marriage map: one request per input change (three batches, about 60 ms); the slider of the
    // split sends at most one request per 70 ms while it is dragged, and none for a position it
    // had before
    '/api/marriage-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 900, interval: 300000 }
      }
    },
    // year comparison: one request per input change or year (two batches, one or none when a
    // year is kept on the server); the detail of a municipality: a few calculations
    '/api/year-map': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000 }
      }
    },
    '/api/year-map/detail': {
      security: {
        corsHandler: { origin: '*' },
        rateLimiter: { tokensPerInterval: 600, interval: 300000 }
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
