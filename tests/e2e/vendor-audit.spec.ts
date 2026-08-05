import { expect, test } from '@playwright/test'

/**
 * The reviewer journey: land on a blocked session, correct the agent, watch
 * the chain complete — without a page reload.
 *
 * Each test creates its own session through the API rather than relying on
 * whatever happens to be in the database, so runs don't depend on each other.
 */

async function freshSession(request: import('@playwright/test').APIRequestContext) {
  const response = await request.post('/api/sessions')
  expect(response.ok()).toBeTruthy()
  const { id } = await response.json()
  return id as string
}

/**
 * Navigate and wait for hydration to finish.
 *
 * The page server-renders fully, so content is present before Vue takes over —
 * which means a click can land on markup that has no handler attached yet. The
 * graph is inside `<ClientOnly>`, so a node on the canvas is proof that
 * hydration completed.
 */
async function openSession(page: import('@playwright/test').Page, id: string) {
  await page.goto(`/session/${id}`)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()
}

test('the cold entry point seeds a workspace and the homepage table links into a vendor job view', async ({
  page,
}) => {
  await page.goto('/')
  // No client-only component here to prove hydration the way `.vue-flow__node`
  // does on the session pages — the homepage sets its own marker for this.
  await page.waitForSelector('[data-hydrated="true"]')

  // The current run's five vendors, as table rows — not a single button.
  await expect(page.getByTestId('audit-row-meridian-data-services')).toBeVisible()
  await expect(page.getByTestId('audit-row-orillion-cloud')).toBeVisible()

  await page.getByTestId('debug-meridian-data-services').click()
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}\/vendor\/meridian-data-services/)
})

test('blocked state is legible before any interaction', async ({ page, request }) => {
  await openSession(page, await freshSession(request))

  // Status without clicking anything.
  await expect(page.getByTestId('session-status')).toHaveText('Needs attention')

  // Blocked decision is auto-selected across panels on arrival.
  await expect(page.getByTestId('review-banner')).toBeVisible()
  await expect(page.getByTestId('vendor-meridian-data-services').locator('..')).toHaveClass(
    /ring-primary/,
  )

  // Every vendor is represented in the task panel.
  await expect(page.getByTestId('vendor-meridian-data-services')).toBeVisible()
  await expect(page.getByTestId('vendor-orillion-cloud')).toBeVisible()

  // The graph rendered client-side — a node is on the canvas, not just the
  // SSR fallback list.
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()
  const nodeCount = await page.locator('.vue-flow__node').count()
  // 4 vendors × 4 phases + the blocked vendor's 2 = 18 live events.
  expect(nodeCount).toBe(18)
})

test('manual node selection does not recenter the graph viewport', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  const viewportBefore = await page.locator('.vue-flow__viewport').evaluate((el) => {
    const t = getComputedStyle(el).transform
    return t === 'none' ? 'none' : t
  })

  await page.getByTestId('vendor-orillion-cloud').click()
  await page.locator('.vue-flow__node').first().click()

  const viewportAfter = await page.locator('.vue-flow__viewport').evaluate((el) => {
    const t = getComputedStyle(el).transform
    return t === 'none' ? 'none' : t
  })

  expect(viewportAfter).toBe(viewportBefore)
})

test('correcting the agent completes the chain without a page reload', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  // Sentinel: if the page reloads, this is gone.
  await page.evaluate(() => {
    ;(window as unknown as { __traceSentinel?: number }).__traceSentinel = Date.now()
  })
  const sentinel = await page.evaluate(
    () => (window as unknown as { __traceSentinel?: number }).__traceSentinel,
  )
  expect(sentinel).toBeTruthy()

  // The blocked decision is already in the detail panel on arrival — the
  // operator doesn't have to hunt for it.
  await expect(page.getByText(/SOC 2 Type II expired/)).toBeVisible()
  await expect(page.getByText(/Low confidence · 61%/)).toBeVisible()

  await page.getByTestId('start-correction').click()

  const textarea = page.getByRole('textbox')
  await expect(textarea).toBeFocused()
  await textarea.fill(
    'Signed DPA and interim attestation cover processor-tier obligations during the SOC 2 renewal window.',
  )

  await page.getByRole('button', { name: /correct and replay/i }).click()

  // The corrected chain completes: audit trail grows 18 → 21 with one superseded.
  await expect(page.getByTestId('audit-summary')).toHaveText(/21 events · 1 superseded/, {
    timeout: 15_000,
  })

  // Derived status flipped.
  await expect(page.getByTestId('session-status')).toHaveText('done')

  // And the page never reloaded.
  const after = await page.evaluate(
    () => (window as unknown as { __traceSentinel?: number }).__traceSentinel,
  )
  expect(after).toBe(sentinel)
})

test('superseded history is hidden by default and revealed on demand', async ({
  page,
  request,
}) => {
  const sessionId = await freshSession(request)

  // Correct through the API so this test focuses on the toggle.
  const { events } = await (await request.get(`/api/sessions/${sessionId}`)).json()
  const blocked = events.find((e: { status: string }) => e.status === 'blocked')
  await request.post(`/api/sessions/${sessionId}/events/${blocked.id}/correct`, {
    data: { recommendation: 'retain', reasoning: 'Attestation covers the renewal window.' },
  })

  await openSession(page, sessionId)

  // Default: live path only — 20 live events, no superseded node on the canvas.
  const liveOnly = await page.locator('.vue-flow__node').count()
  expect(liveOnly).toBe(20)

  await page.getByRole('checkbox', { name: /show superseded history/i }).check()

  // The superseded decision joins the canvas.
  await expect(page.locator('.vue-flow__node')).toHaveCount(21)
  await expect(page.locator('.vue-flow__node').getByText('superseded').first()).toBeVisible()

  await page.getByRole('checkbox', { name: /show superseded history/i }).uncheck()
  await expect(page.locator('.vue-flow__node')).toHaveCount(20)
})

test('an empty correction is refused without leaving the form', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  await expect(page.getByText(/SOC 2 Type II expired/)).toBeVisible()
  await page.getByTestId('start-correction').click()

  // Submit stays disabled with nothing typed — the guard is in the machine.
  await expect(page.getByRole('button', { name: /correct and replay/i })).toBeDisabled()

  await page.getByRole('textbox').fill('   ')
  await expect(page.getByRole('button', { name: /correct and replay/i })).toBeDisabled()
})

test('the correction flow is completable with the keyboard alone', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  const correctButton = page.getByTestId('start-correction')
  await expect(correctButton).toBeVisible()
  await correctButton.focus()
  await expect(correctButton).toBeFocused()
  await page.keyboard.press('Enter')

  // Focus moves into the textarea on its own — no hunting.
  await expect(page.getByRole('textbox')).toBeFocused()
  await page.keyboard.type('Attestation and DPA cover the gap while SOC 2 renews.')

  const submit = page.getByRole('button', { name: /correct and replay/i })
  await submit.focus()
  await page.keyboard.press('Enter')

  await expect(page.getByTestId('audit-summary')).toHaveText(/21 events · 1 superseded/, {
    timeout: 15_000,
  })
})

test('the needs-attention filter narrows the graph to blocked vendors', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  expect(await page.locator('.vue-flow__node').count()).toBe(18)

  await page.getByTestId('attention-only-filter').click()
  await expect(page.locator('.vue-flow__node')).toHaveCount(2)

  await page.getByTestId('attention-only-filter').click()
  await expect(page.locator('.vue-flow__node')).toHaveCount(18)
})

test('a vendor job view scopes the graph and audit trail to one vendor', async ({
  page,
  request,
}) => {
  const sessionId = await freshSession(request)
  await page.goto(`/session/${sessionId}/vendor/meridian-data-services`)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()

  // Just this vendor's chain — perceive + the blocked decide, not all 18.
  expect(await page.locator('.vue-flow__node').count()).toBe(2)
  await expect(page.getByTestId('start-correction')).toBeVisible()
})

test('the homepage vendor history panel shows past audit runs', async ({ page, request }) => {
  const historyBefore = await (
    await request.get('/api/vendors/meridian-data-services/history')
  ).json()

  await page.goto('/')
  await page.waitForSelector('[data-hydrated="true"]')

  await page.getByTestId('audit-row-meridian-data-services').click()

  // At least the seeded storyline's three runs — this quarter (blocked
  // again) plus two closed historical ones. Not an exact count: other tests
  // in this suite create their own throwaway Meridian sessions via
  // `POST /api/sessions` against the same dev-server database, and those
  // legitimately show up in this vendor's history too (a documented,
  // accepted limitation of the history endpoint at this demo's scope).
  const historyLinks = page.locator('a[href*="/vendor/meridian-data-services"]')
  await expect(async () => {
    expect(await historyLinks.count()).toBeGreaterThanOrEqual(historyBefore.runs.length + 1)
  }).toPass()

  await historyLinks.first().click()
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}\/vendor\/meridian-data-services/)
})

test('selecting a vendor changes what the detail panel shows', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  // Arrives showing the blocked decision.
  await expect(page.locator('h2').nth(1)).toHaveText(/decide · needs attention/i)

  await page.getByTestId('vendor-orillion-cloud').click()
  await expect(page.locator('h2').nth(1)).toHaveText(/decide · done/i)

  // And the graph is wired to the same selection.
  await page.locator('.vue-flow__node').first().click()
  await expect(page.locator('h2').nth(1)).toHaveText(/perceive · done/i)
})
