// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2026-08-05",
  devtools: { enabled: true },

  // 3000 collides with an unrelated project's Docker stack on this machine
  // (bgv_system-frontend-1). Fixed port rather than "whatever's free" so it's
  // consistent across runs.
  devServer: { port: 4000 },

  app: {
    head: {
      htmlAttrs: { lang: "en" },
      title: "Trace",
      titleTemplate: "%s — Trace",
    },
  },

  modules: ["@nuxt/ui", "@vueuse/motion/nuxt", "@nuxt/fonts"],

  fonts: {
    families: [
      { name: "Geist", provider: "google", global: true },
      { name: "Geist Mono", provider: "google", global: true },
    ],
  },

  css: [
    "~/assets/css/main.css",
    "@vue-flow/core/dist/style.css",
    "@vue-flow/core/dist/theme-default.css",
  ],

  runtimeConfig: {
    // Server-only. Override with NUXT_DATABASE_URL or DATABASE_URL.
    databaseUrl: process.env.DATABASE_URL ?? "",

    // Server-only, and deliberately not under `runtimeConfig.public` — a key
    // exposed to the client bundle in a public repo is a security finding, not
    // a bug. Absent is a supported state: the challenge surface disables
    // itself and the form-based correction path is unaffected.
    groqApiKey: process.env.GROQ_API_KEY ?? "",

    // Picked by probing the four gated vendors rather than from a spec sheet:
    // it was the only candidate that refused to cite a document an operator
    // invented. Overridable so the choice can move without a code change.
    challengeModel: process.env.CHALLENGE_MODEL ?? "openai/gpt-oss-120b",
  },

  typescript: {
    strict: true,
  },
});
