import { fileURLToPath } from 'node:url';

/**
 * Paths of this repository. It is also used as a Nuxt layer by other apps (`extends`), where `~`
 * and `~~` resolve to the app, not here: no global CSS or head from this config (the example page
 * sets its own, pages/index.vue), relative imports everywhere.
 */
const here = (relativePath: string) => fileURLToPath(new URL(relativePath, import.meta.url));

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  experimental: {
    noVueServer: false // Is set to true in the copyDataModule
  },
  routeRules: {
    '/api/**': { security: { corsHandler: { origin: '*' } } }
  },
  devServer: {
    port: 3001
  },
  nitro: {
    prerender: {
      routes: ['/']
    }
  },
  typescript: {
    shim: false
  },
  components: {
    dirs: [{ path: here('./components') }]
  },
  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {}
    }
  },
  modules: ['@formkit/nuxt', 'nuxt-headlessui', 'nuxt-vitest', 'nuxt-security'],
  build: {
    analyze: true
  }
});
