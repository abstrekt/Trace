// E2E is opt-in via `pnpm test:e2e:run`. Default `pnpm test:e2e` is disabled (demo cost).
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'html' : 'list',

  /**
   * The default 5s is tuned for a prebuilt app. These run against `pnpm dev`,
   * which compiles routes on first hit — so with workers in parallel the
   * first few page loads genuinely take longer than 5s, and the graph (client
   * -only, behind `<ClientOnly>`) is the last thing to appear. That surfaced
   * as intermittent "`.vue-flow__node` not found" failures that had nothing to
   * do with the assertion being made. Raising the ceiling costs passing runs
   * nothing — a timeout only elapses when something is already wrong.
   */
  expect: { timeout: 15_000 },

  use: {
    baseURL: 'http://localhost:4000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:4000/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
