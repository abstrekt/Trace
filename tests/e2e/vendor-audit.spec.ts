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

/** The vendor whose gated decision the session auto-selects — the first
 *  blocked decision in vendor-register order, which is how the seed timestamps
 *  events and therefore how the API returns them. */
const LEAD_GATE = 'meridian-data-services'

test('blocked state is legible before any interaction', async ({ page, request }) => {
  await openSession(page, await freshSession(request))

  // Status without clicking anything.
  await expect(page.getByTestId('session-status')).toHaveText('Needs attention')

  // The head of the attention queue is auto-selected across panels on arrival:
  // the first gated decision in register order, so the operator lands on a
  // decision rather than an empty canvas.
  await expect(page.getByTestId('review-banner')).toBeVisible()
  await expect(page.getByTestId(`vendor-${LEAD_GATE}`).locator('..')).toHaveClass(
    /ring-primary/,
  )

  // All four gates are in the queue, alongside the vendors that completed.
  for (const id of [
    'ferrous-distribution',
    'ledgerline-analytics',
    'meridian-data-services',
    'solstice-crm',
  ]) {
    await expect(page.getByTestId(`vendor-${id}`)).toBeVisible()
  }
  await expect(page.getByTestId('vendor-orillion-cloud')).toBeVisible()

  // The graph rendered client-side — a node is on the canvas, not just the
  // SSR fallback list.
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()
  const nodeCount = await page.locator('.vue-flow__node').count()
  // 52 live events (11 vendors × 4 phases + 4 gated vendors × 2), plus the
  // two pending placeholders each gated vendor shows for act and observe.
  expect(nodeCount).toBe(60)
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

  // Four decisions are at the gate, and Meridian's leads the queue — already
  // in the detail panel on arrival, so the operator doesn't have to hunt.
  await expect(page.getByText(/SOC 2 Type II expired/)).toBeVisible()
  await expect(page.getByText(/Low confidence · 61%/)).toBeVisible()

  await page.getByTestId('start-correction').click()

  const textarea = page.getByRole('textbox')
  await expect(textarea).toBeFocused()
  await textarea.fill(
    'Signed DPA and interim attestation cover processor-tier obligations during the SOC 2 renewal window.',
  )

  await page.getByRole('button', { name: /correct and replay/i }).click()

  // The corrected chain completes: audit trail grows 52 → 55 with one superseded.
  await expect(page.getByTestId('audit-summary')).toHaveText(/55 events · 1 superseded/, {
    timeout: 15_000,
  })

  // Meridian is resolved, but three vendors are still at the gate — the
  // session holds rather than flipping to done on the first correction.
  await expect(page.getByTestId('session-status')).toHaveText('Needs attention')
  await expect(page.getByText('12/15 vendors resolved')).toBeVisible()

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
  // Four decisions are at the gate; correct Meridian's so the reasoning below
  // matches the record it is overriding.
  const blocked = events.find(
    (e: { status: string; vendorId: string }) =>
      e.status === 'blocked' && e.vendorId === 'meridian-data-services',
  )
  await request.post(`/api/sessions/${sessionId}/events/${blocked.id}/correct`, {
    data: { recommendation: 'retain', reasoning: 'Attestation covers the renewal window.' },
  })

  await openSession(page, sessionId)

  // Default: live path only — 55 live events, less the superseded decision
  // now hidden, plus 6 pending placeholders for the three vendors still gated.
  const liveOnly = await page.locator('.vue-flow__node').count()
  expect(liveOnly).toBe(60)

  await page.getByRole('checkbox', { name: /show superseded history/i }).check()

  // The superseded decision joins the canvas.
  await expect(page.locator('.vue-flow__node')).toHaveCount(61)
  await expect(page.locator('.vue-flow__node').getByText('superseded').first()).toBeVisible()

  await page.getByRole('checkbox', { name: /show superseded history/i }).uncheck()
  await expect(page.locator('.vue-flow__node')).toHaveCount(60)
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

  await expect(page.getByTestId('audit-summary')).toHaveText(/55 events · 1 superseded/, {
    timeout: 15_000,
  })
})

test('the needs-attention filter narrows the graph to blocked vendors', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  expect(await page.locator('.vue-flow__node').count()).toBe(60)

  // Four vendors at the gate: two ran phases and two pending placeholders each.
  await page.getByTestId('attention-only-filter').click()
  await expect(page.locator('.vue-flow__node')).toHaveCount(16)

  await page.getByTestId('attention-only-filter').click()
  await expect(page.locator('.vue-flow__node')).toHaveCount(60)
})

test('a vendor job view scopes the graph and audit trail to one vendor', async ({
  page,
  request,
}) => {
  const sessionId = await freshSession(request)
  await page.goto(`/session/${sessionId}/vendor/meridian-data-services`)
  await expect(page.locator('.vue-flow__node').first()).toBeVisible()

  // Just this vendor's chain — perceive + the blocked decide, plus its two
  // pending placeholders. Not all 60.
  expect(await page.locator('.vue-flow__node').count()).toBe(4)
  await expect(page.getByTestId('start-correction')).toBeVisible()
})

test('selecting a vendor changes what the detail panel shows', async ({
  page,
  request,
}) => {
  await openSession(page, await freshSession(request))

  // Arrives showing the blocked decision at the head of the queue.
  await expect(page.locator('h2').nth(1)).toHaveText(/decide · needs attention/i)

  await page.getByTestId('vendor-orillion-cloud').click()
  await expect(page.locator('h2').nth(1)).toHaveText(/decide · done/i)

  // And the graph is wired to the same selection.
  await page.locator('.vue-flow__node').first().click()
  await expect(page.locator('h2').nth(1)).toHaveText(/perceive · done/i)
})
