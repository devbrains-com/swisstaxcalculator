import { fileURLToPath } from 'node:url';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  experimental: {
    noVueServer: false // Is set to true in the copyDataModule
  },
  routeRules: {
    // CSS child selectors contain literal '>'. Comments are rendered as plain text.
    '/api/admin/comments': { security: { xssValidator: { escapeHtml: false } } },
    '/api/**': { security: { corsHandler: { origin: '*' } } }
  },
  hooks: {
    async listen(_server, listener) {
      // Nitro receives dev traffic over IPC. Check the outer Nuxt listener before allowing
      // loopback development without a credential, including when the CLI starts a proxy.
      const urls: { url: string; type: string }[] = await listener.getURLs();
      const local = (url: string) =>
        ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);
      process.env.SWISSTAX_LOOPBACK_LISTENER = String(
        local(listener.url) &&
          urls.length > 0 &&
          urls.every((entry) => entry.type === 'local' && local(entry.url))
      );
    }
  },
  devServer: {
    port: 3001
  },
  nitro: {
    serverAssets: [
      { baseName: 'migrations', dir: fileURLToPath(new URL('./migrations/', import.meta.url)) }
    ],
    prerender: {
      routes: ['/', '/poc/tax-map'] // the POC page only calls the API on the client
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
