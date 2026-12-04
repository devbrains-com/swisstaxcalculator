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
    '/api/**': { security: { corsHandler: { origin: '*' } } }
  },
  devServer: {
    port: 3001
  },
  nitro: {
    serverAssets: [
      { baseName: 'migrations', dir: fileURLToPath(new URL('./migrations/', import.meta.url)) }
    ],
    prerender: {
      routes: ['/', '/poc/tax-map', '/admin'] // the POC page only calls the API on the client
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
      // Font for tailwind ui
      link: [
        { rel: 'stylesheet', href: 'https://rsms.me/inter/inter.css', crossorigin: 'anonymous' }
      ],
      htmlAttrs: {
        class: 'bg-normal-50 font-light text-normal-900',
        style: 'margin-left: calc(100vw - 100%);'
      },
      bodyAttrs: {
        class: ''
      }
    }
  }
});
