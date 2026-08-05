// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-08-05',
  devtools: { enabled: true },

  // 3000 collides with an unrelated project's Docker stack on this machine
  // (bgv_system-frontend-1). Fixed port rather than "whatever's free" so it's
  // consistent across `pnpm dev` and Playwright's webServer.
  devServer: { port: 4000 },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Trace',
      titleTemplate: '%s — Trace',
    },
  },

  modules: ['@nuxt/ui', '@vueuse/motion/nuxt', '@nuxt/fonts'],

  fonts: {
    families: [
      { name: 'Geist', provider: 'google', global: true },
      { name: 'Geist Mono', provider: 'google', global: true },
    ],
  },

  css: [
    '~/assets/css/main.css',
    '@vue-flow/core/dist/style.css',
    '@vue-flow/core/dist/theme-default.css',
  ],

  runtimeConfig: {
    // Server-only. Override with NUXT_DATABASE_URL or DATABASE_URL.
    databaseUrl: process.env.DATABASE_URL ?? '',
  },

  typescript: {
    strict: true,
  },
})
