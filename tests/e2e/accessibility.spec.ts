import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Automated WCAG 2.1 AA verification against the real rendered DOM.
 *
 * Reasoning about accessibility isn't proof — Phase 4 already showed
 * assumptions about what's actually rendering are frequently wrong. This runs
 * axe-core against the two states with the most interactive markup: the
 * review flow at rest, and mid-correction with the form open.
 *
 * Parameterized over both color modes: the dark: palette used to be
 * unreachable without an OS preference, and the restyle's contrast values
 * (particularly --ui-text-muted, the most-used token in the app) were tuned
 * per-mode — each state needs checking in both.
 */

const COLOR_MODES = ['light', 'dark'] as const

async function freshSession(request: import('@playwright/test').APIRequestContext) {
  const { id } = await (await request.post('/api/sessions')).json()
  return id as string
}

async function setColorMode(page: Page, mode: (typeof COLOR_MODES)[number]) {
  await page.emulateMedia({ colorScheme: mode })
}

/**
 * Nuxt DevTools injects its own floating panel into the page in dev mode —
 * not part of the product, never present in a production build, but still
 * live DOM axe-core will happily flag (its own contrast varies with content
 * like a live request counter, which is what made this intermittent rather
 * than a real regression). Excluded rather than ignored per-violation, so a
 * genuine failure elsewhere still fails the test.
 */
async function runAxe(page: Page) {
  return new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .exclude('#nuxt-devtools-container')
    .analyze()
}

for (const mode of COLOR_MODES) {
  test.describe(`color mode: ${mode}`, () => {
    test('session page at rest has no WCAG 2A/AA violations', async ({ page, request }) => {
      await setColorMode(page, mode)
      await page.goto(`/session/${await freshSession(request)}`)
      await expect(page.locator('.vue-flow__node').first()).toBeVisible()
      await expect(page.getByTestId('review-banner')).toBeVisible()

      const results = await runAxe(page)

      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
    })

    test('correction form, the highest-stakes interaction, has no violations', async ({
      page,
      request,
    }) => {
      await setColorMode(page, mode)
      await page.goto(`/session/${await freshSession(request)}`)
      await expect(page.locator('.vue-flow__node').first()).toBeVisible()

      await page.getByTestId('start-correction').click()
      await expect(page.getByRole('textbox')).toBeFocused()

      const results = await runAxe(page)

      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
    })

    test('a superseded event, shown with a warning alert, has no violations', async ({
      page,
      request,
    }) => {
      await setColorMode(page, mode)
      const sessionId = await freshSession(request)
      const { events } = await (await request.get(`/api/sessions/${sessionId}`)).json()
      const blocked = events.find((e: { status: string }) => e.status === 'blocked')
      await request.post(`/api/sessions/${sessionId}/events/${blocked.id}/correct`, {
        data: { recommendation: 'retain', reasoning: 'Covers the gap during renewal.' },
      })

      await page.goto(`/session/${sessionId}`)
      await expect(page.locator('.vue-flow__node').first()).toBeVisible()

      // Three vendors are still at the gate, so the session auto-selects one
      // of those and scopes the audit trail to it. Select the corrected vendor
      // to bring its superseded original back into the trail.
      await page.getByTestId(`vendor-${blocked.vendorId}`).click()
      await page.getByText(/replaced by a later correction/i).first().click()
      await expect(page.getByText('Superseded', { exact: true })).toBeVisible()

      const results = await runAxe(page)
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
    })

    test('the graph with superseded history expanded has no violations', async ({
      page,
      request,
    }) => {
      await setColorMode(page, mode)
      const sessionId = await freshSession(request)
      const { events } = await (await request.get(`/api/sessions/${sessionId}`)).json()
      const blocked = events.find((e: { status: string }) => e.status === 'blocked')
      await request.post(`/api/sessions/${sessionId}/events/${blocked.id}/correct`, {
        data: { recommendation: 'retain', reasoning: 'Covers the gap during renewal.' },
      })

      await page.goto(`/session/${sessionId}`)
      await expect(page.locator('.vue-flow__node').first()).toBeVisible()
      await page.getByRole('checkbox', { name: /show superseded history/i }).check()
      // 55 live events after the correction (51 untouched + 4 for the corrected
      // vendor), the 1 superseded decision now shown, and 6 pending
      // placeholders for the three vendors still at the gate.
      await expect(page.locator('.vue-flow__node')).toHaveCount(61)

      const results = await runAxe(page)
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
    })

    test('a failed correction, shown as an alert, has no violations', async ({
      page,
      request,
    }) => {
      await setColorMode(page, mode)
      const sessionId = await freshSession(request)
      await page.goto(`/session/${sessionId}`)
      await expect(page.locator('.vue-flow__node').first()).toBeVisible()

      await page.getByTestId('start-correction').click()
      await page.getByRole('textbox').fill('x')
      // Correct it once via the API first, so the UI submission hits 409.
      const { events } = await (await request.get(`/api/sessions/${sessionId}`)).json()
      const blocked = events.find((e: { status: string }) => e.status === 'blocked')
      await request.post(`/api/sessions/${sessionId}/events/${blocked.id}/correct`, {
        data: { recommendation: 'retain', reasoning: 'raced by the API call above' },
      })
      await page.getByRole('button', { name: /correct and replay/i }).click()
      // Two elements now legitimately carry this text: the visible alert and the
      // sr-only aria-live region announcing it — scope to the visible one.
      await expect(page.locator('#node-detail').getByText(/already been superseded/i)).toBeVisible()

      const results = await runAxe(page)

      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
    })
  })
}
