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

  // Light by default rather than following the OS/browser preference — a
  // reviewer's system theme shouldn't decide which mode they land on.
  // `UiColorModeToggle` still sets `colorMode.preference` explicitly on
  // click, so manual switching (and its `localStorage` persistence) is
  // unaffected; this only changes the unvisited-session default.
  colorMode: {
    preference: "light",
    fallback: "light",
  },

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

    // Server-only. Signs each agent-authored challenge turn so a transcript
    // can't be forged client-side and stored as if the model said it — see
    // `server/utils/challengeSigning.ts`. Not a real secret-management story
    // (nothing in this demo has one); the point is to require the server's
    // cooperation to mint a valid agent turn, not to survive a hostile host.
    challengeSignSecret:
      process.env.CHALLENGE_SIGN_SECRET ?? "trace-dev-transcript-signing-key",
  },

  typescript: {
    strict: true,
  },
});
