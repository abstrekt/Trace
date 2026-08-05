import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

/**
 * Automated WCAG 2.1 AA verification against the real rendered DOM.
 *
 * Reasoning about accessibility isn't proof — Phase 4 already showed
 * assumptions about what's actually rendering are frequently wrong. This runs
 * axe-core against the two states with the most interactive markup: the
 * review flow at rest, and mid-correction with the form open.
 */

async function freshSession(request: import('@playwright/test').APIRequestContext) {
  const { id } = await (await request.post('/api/sessions')).json()
  return id as string
}

test('session page at rest has no WCAG 2A/AA violations', async ({ page, request }) => {
  await page.goto(`/session/${await freshSession(request)}`)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze()

  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
})

test('correction form, the highest-stakes interaction, has no violations', async ({
  page,
  request,
}) => {
  await page.goto(`/session/${await freshSession(request)}`)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()

  await page.getByTestId('start-correction').click()
  await expect(page.getByRole('textbox')).toBeFocused()

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze()

  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
})

test('a superseded event, shown with a warning alert, has no violations', async ({
  page,
  request,
}) => {
  const sessionId = await freshSession(request)
  const { events } = await (await request.get(`/api/sessions/${sessionId}`)).json()
  const blocked = events.find((e: { status: string }) => e.status === 'blocked')
  await request.post(`/api/sessions/${sessionId}/events/${blocked.id}/correct`, {
    data: { recommendation: 'retain', reasoning: 'Covers the gap during renewal.' },
  })

  await page.goto(`/session/${sessionId}`)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()

  // Select the now-superseded original decision from the audit trail.
  await page.getByText(/superseded by/i).first().click()
  await expect(page.getByText('Superseded', { exact: true })).toBeVisible()

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
})

test('the graph with superseded history expanded has no violations', async ({
  page,
  request,
}) => {
  const sessionId = await freshSession(request)
  const { events } = await (await request.get(`/api/sessions/${sessionId}`)).json()
  const blocked = events.find((e: { status: string }) => e.status === 'blocked')
  await request.post(`/api/sessions/${sessionId}/events/${blocked.id}/correct`, {
    data: { recommendation: 'retain', reasoning: 'Covers the gap during renewal.' },
  })

  await page.goto(`/session/${sessionId}`)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()
  await page.getByRole('checkbox', { name: /show superseded history/i }).check()
  // 20 live events after the correction (16 untouched + 4 for the corrected
  // vendor) plus the 1 superseded decision now shown.
  await expect(page.locator('.vue-flow__node')).toHaveCount(21)

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
})

test('a failed correction, shown as an alert, has no violations', async ({
  page,
  request,
}) => {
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

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze()

  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
})
