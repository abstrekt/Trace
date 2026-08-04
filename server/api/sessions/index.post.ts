import { VENDOR_ID, vendorChain } from '../../../fixtures/vendor-chain'
import { useDb } from '../../db'
import { agentEvents, sessions } from '../../db/schema'

/**
 * Creates a session pre-parked at the blocked state, seeded from the fixture.
 *
 * Phase 1 seeds a single vendor. The full 5-vendor orchestrator lands in
 * Phase 3.
 */
export default defineEventHandler(async () => {
  const db = useDb()

  return await db.transaction(async (tx) => {
    const [session] = await tx
      .insert(sessions)
      .values({ status: 'blocked' })
      .returning()

    if (!session) {
      throw createError({ statusCode: 500, statusMessage: 'Session insert failed' })
    }

    // One branch for the agent's original run.
    const branchId = crypto.randomUUID()

    const events = await tx
      .insert(agentEvents)
      .values(
        vendorChain.map((event) => ({
          ...event,
          sessionId: session.id,
          vendorId: VENDOR_ID,
          actor: 'agent' as const,
          branchId,
        })),
      )
      .returning()

    return { id: session.id, status: session.status, events }
  })
})
