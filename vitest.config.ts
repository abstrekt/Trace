import { defineVitestConfig } from '@nuxt/test-utils/config'

export default defineVitestConfig({
  test: {
    // Unit tests run in Node by default. Tests needing a DOM or the Nuxt
    // runtime opt in per-file with `// @vitest-environment nuxt`.
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
  },
})
