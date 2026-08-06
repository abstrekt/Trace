import { expect, test } from '@playwright/test'
import { vendors } from '../../fixtures/vendors'

/**
 * The homepage: the audit table, its filters and sorting, the vendor detail
 * card's in-place history preview, and the summary card — everything Wave 2
 * added to `/`.
 *
 * The homepage always renders whichever session is currently "latest" (see
 * `/api/demo-session`), not a session this file creates itself — every
 * session, whoever creates it, seeds the same fixed vendor set with the
 * same recommendations and statuses (see `server/utils/seed.ts`), so the
 * content asserted on here is stable even though other spec files are
 * concurrently creating their own throwaway sessions against the same dev
 * database.
 */

async function openHome(page: import('@playwright/test').Page) {
  await page.goto('/')
  // No client-only component here to prove hydration the way `.vue-flow__node`
  // does on the session pages — the homepage sets its own marker for this.
  await page.waitForSelector('[data-hydrated="true"]')
}

test('the cold entry point seeds a workspace and the homepage table links into a vendor job view', async ({
  page,
}) => {
  await openHome(page)

  // The current run's vendors, as table rows — not a single button.
  await expect(page.getByTestId('audit-row-meridian-data-services')).toBeVisible()
  await expect(page.getByTestId('audit-row-orillion-cloud')).toBeVisible()

  // The icon-only Debug button navigates via its own testid, distinct from
  // clicking the row (which only selects it into the detail card).
  await page.getByTestId('debug-meridian-data-services').click()
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}\/vendor\/meridian-data-services/)
})

test('the homepage vendor history panel shows past audit runs', async ({ page, request }) => {
  const historyBefore = await (
    await request.get('/api/vendors/meridian-data-services/history')
  ).json()

  await openHome(page)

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

test('selecting a filter narrows the table, and Clear resets it', async ({ page }) => {
  await openHome(page)

  await expect(page.getByTestId('audit-row-northwind-logistics')).toBeVisible()
  await expect(page.getByTestId('audit-row-orillion-cloud')).toBeVisible()
  await expect(page.getByTestId('audit-row-meridian-data-services')).toBeVisible()

  // Northwind Logistics is one of several "vendor"-tier vendors (alongside
  // Cobalt Freight and Ferrous Distribution) — filtered on tier rather than
  // status, since status is mutable: `vendor-audit.spec.ts` corrects
  // Meridian's blocked decision concurrently against this same dev database,
  // and the homepage always renders whichever session is currently latest.
  // Orillion and Meridian are both processor-tier, so they drop out of a
  // vendor-tier filter regardless of how many other vendor-tier rows exist.
  // The tier facet lives in a toolbar popover above the table, so it has to be
  // opened before its checkboxes exist.
  await page.getByRole('button', { name: /^tier/i }).click()
  await page.getByRole('checkbox', { name: /vendor tier/i }).click()
  await page.keyboard.press('Escape')

  await expect(page.getByTestId('audit-row-northwind-logistics')).toBeVisible()
  await expect(page.getByTestId('audit-row-orillion-cloud')).not.toBeVisible()
  await expect(page.getByTestId('audit-row-meridian-data-services')).not.toBeVisible()

  const clearButton = page.getByRole('button', { name: 'Clear 1' })
  await expect(clearButton).toBeVisible()
  await clearButton.click()

  // Clearing brings every row back, and the button itself disappears — there
  // is nothing left to clear.
  await expect(page.getByTestId('audit-row-orillion-cloud')).toBeVisible()
  await expect(page.getByTestId('audit-row-meridian-data-services')).toBeVisible()
  await expect(clearButton).not.toBeVisible()
})

test('the Decision column renders separately from Summary, colour+icon coded', async ({
  page,
}) => {
  await openHome(page)

  // Orillion Cloud and Northwind Logistics are never blocked and never
  // corrected — their recommendations are fixed by the seed fixture — so
  // this stays deterministic even while `vendor-audit.spec.ts` is correcting
  // Meridian's decision concurrently against the same dev database.
  const revokeRow = page.getByTestId('audit-row-orillion-cloud')
  const revokeDecision = revokeRow.locator('td').nth(1)
  await expect(revokeDecision).toHaveText(/revoke access/i)
  await expect(revokeDecision.locator('span').first()).toHaveClass(/text-error/)
  await expect(revokeDecision.locator('.iconify')).toHaveClass(/shield-off/)

  // Summary is a separate cell carrying the reasoning sentence — not a
  // restatement of the recommendation label.
  const revokeSummary = revokeRow.locator('td').nth(4)
  // Columns: Vendor, Decision, Confidence, Status, Summary, Actions.
  await expect(revokeSummary).not.toHaveText(/revoke access/i)
  await expect(revokeSummary).toContainText(/no dpa on file/i)

  const retainRow = page.getByTestId('audit-row-northwind-logistics')
  const retainDecision = retainRow.locator('td').nth(1)
  await expect(retainDecision).toHaveText(/retain access/i)
  await expect(retainDecision.locator('span').first()).toHaveClass(/text-success/)
  await expect(retainDecision.locator('.iconify')).toHaveClass(/circle-check/)
})

test('sorting a column header re-orders the table, and re-sorts in reverse on a second click', async ({
  page,
}) => {
  await openHome(page)

  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(vendors.length)

  await page.getByRole('button', { name: 'Sort by Vendor' }).click()
  await expect(rows.first()).toHaveAttribute('data-testid', 'audit-row-bellhaven-print')

  const expectedAsc = [
    'audit-row-bellhaven-print',
    'audit-row-briarcliff-events',
    'audit-row-calyx-analytics',
    'audit-row-cobalt-freight',
    'audit-row-driftwood-integrations',
    'audit-row-ferrous-distribution',
    'audit-row-halcyon-metrics',
    'audit-row-ledgerline-analytics',
    'audit-row-meridian-data-services',
    'audit-row-northwind-logistics',
    'audit-row-orillion-cloud',
    'audit-row-pinecrest-support',
    'audit-row-solstice-crm',
    'audit-row-vantage-payroll',
    'audit-row-willowmere-promo',
  ]
  expect(
    await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid'))),
  ).toEqual(expectedAsc)

  await page.getByRole('button', { name: 'Sort by Vendor' }).click()
  await expect(rows.first()).toHaveAttribute('data-testid', 'audit-row-willowmere-promo')
  expect(
    await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid'))),
  ).toEqual([...expectedAsc].reverse())
})

test('the agent card renders vendor and attention counts', async ({ page, request }) => {
  const agentCard = page.locator('section', { hasText: 'Vendor Access Audit' })

  // The "needs attention" count is read live against the same session the
  // page rendered, rather than hardcoded — `vendor-audit.spec.ts` corrects
  // Meridian's blocked decision concurrently against this same dev database,
  // and the homepage always renders whichever session is currently latest.
  // Retried as a whole: if a correction lands on this exact session between
  // the page load and the ground-truth fetch, a fresh reload picks up either
  // a still-consistent snapshot or the newer one.
  await expect(async () => {
    await openHome(page)

    const graphLinkHref = await page
      .getByRole('link', { name: /view full audit graph/i })
      .getAttribute('href')
    const sessionId = graphLinkHref?.split('/').pop()
    const { events } = await (await request.get(`/api/sessions/${sessionId}`)).json()
    // Active path only. A correction supersedes the blocked decide event
    // rather than deleting it, so counting every blocked row in the log keeps
    // claiming a vendor needs attention after an operator has cleared it —
    // which is what the card, correctly, stops saying.
    const expectedAttentionCount = events.filter(
      (e: { phase: string; status: string; supersededBy: string | null }) =>
        e.phase === 'decide' && e.status === 'blocked' && !e.supersededBy,
    ).length

    await expect(agentCard.getByText('Vendors', { exact: true })).toBeVisible()
    expect((await agentCard.locator('dd').nth(0).textContent())?.trim()).toBe(
      String(vendors.length),
    )
    await expect(agentCard.getByText('Needs attention', { exact: true })).toBeVisible()
    expect((await agentCard.locator('dd').nth(1).textContent())?.trim()).toBe(
      String(expectedAttentionCount),
    )
  }).toPass({ timeout: 30_000 })
})

test('detail card: a history row body swaps the "This run" preview in place; its trailing link still navigates', async ({
  page,
}) => {
  await openHome(page)

  await page.getByTestId('audit-row-meridian-data-services').click()
  await expect(page.getByText('This run', { exact: true })).toBeVisible()

  const historyRow = page
    .locator('li')
    .filter({ has: page.getByTestId('history-run-open') })
    .first()
  await expect(historyRow).toBeVisible()

  // The row body is a button, not a link — clicking it swaps the preview
  // without leaving the page.
  await historyRow.locator('button').first().click()

  await expect(page.getByText(/^Run from /)).toBeVisible()
  await expect(page.getByText('This run', { exact: true })).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Back to current' })).toBeVisible()
  // Still on the homepage — the query carries the row selection (see the
  // page's `select()`), so assert the path rather than the whole URL.
  await expect(page).toHaveURL(/^[^?]*\/(\?vendor=meridian-data-services)?$/)

  await page.getByRole('button', { name: 'Back to current' }).click()
  await expect(page.getByText('This run', { exact: true })).toBeVisible()

  // The trailing icon link, by contrast, is a real navigation into the
  // vendor's full debug view for that run.
  await historyRow.getByTestId('history-run-open').click()
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}\/vendor\/meridian-data-services/)
})
