import { asc, eq } from 'drizzle-orm'
import { useDb } from '../../../db'
import { agentEvents, sessions } from '../../../db/schema'

/**
 * One vendor's outcome across every audit run it's been reviewed in.
 *
 * Scoped only by `vendorId`, not by which sessions "count" as part of the
 * demo workspace — a throwaway session from `POST /api/sessions` (used by
 * tests) will also surface here. Acceptable for this demo's scope: a fresh
 * deploy only ever has the seeded workspace, and e2e tests don't hit this
 * route.
 */
export default defineEventHandler(async (event) => {
  const vendorId = getRouterParam(event, 'vendorId')
  if (!vendorId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing vendor id' })
  }

  const db = useDb()

  const rows = await db
    .select({ event: agentEvents, sessionCreatedAt: sessions.createdAt })
    .from(agentEvents)
    .innerJoin(sessions, eq(agentEvents.sessionId, sessions.id))
    .where(eq(agentEvents.vendorId, vendorId))
    .orderBy(asc(agentEvents.sequence), asc(agentEvents.createdAt))

  const flattened = rows.map(({ event, sessionCreatedAt }) => ({ ...event, sessionCreatedAt }))

  return { vendorId, runs: vendorHistory(flattened) }
})
