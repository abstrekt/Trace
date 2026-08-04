import { drizzle } from 'drizzle-orm/postgres-js'
import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { VENDOR_ID, vendorChain } from '../../fixtures/vendor-chain'
import * as schema from '../../server/db/schema'
import { agentEvents, sessions } from '../../server/db/schema'
import { applyCorrection } from '../../server/utils/corrections'

/**
 * The one claim worth proving where it actually operates.
 *
 * `replay.test.ts` proves the *plan* never expresses a mutation. This proves
 * the plan is *applied* without one — real SQL, real transaction, real rows.
 *
 * Skips (doesn't fail) without a database, so `pnpm test` stays green on a
 * fresh clone. Run `pnpm db:up` first to exercise it.
 */
const DATABASE_URL = process.env.DATABASE_URL

describe.skipIf(!DATABASE_URL)('correction against real Postgres', () => {
  let client: ReturnType<typeof postgres>
  let db: ReturnType<typeof drizzle<typeof schema>>
  let sessionId: string

  beforeAll(async () => {
    client = postgres(DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })

    const [session] = await db.insert(sessions).values({ status: 'blocked' }).returning()
    sessionId = session!.id

    await db.insert(agentEvents).values(
      vendorChain.map((e) => ({
        ...e,
        sessionId,
        vendorId: VENDOR_ID,
        actor: 'agent' as const,
        branchId: crypto.randomUUID(),
      })),
    )
  })

  afterAll(async () => {
    if (sessionId) await db.delete(sessions).where(eq(sessions.id, sessionId))
    await client?.end()
  })

  it('never mutates or deletes prior events', async () => {
    const before = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, sessionId))

    const target = before.find((e) => e.phase === 'decide')!
    const originalOutput = structuredClone(target.output)

    const result = await applyCorrection(db, sessionId, target.id, {
      recommendation: 'retain',
      reasoning: 'DPA and interim attestation cover processor-tier obligations.',
    })

    expect(result.ok).toBe(true)

    const after = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, sessionId))

    // Grew, not changed: perceive + original decide + corrected decide + act + observe.
    expect(after).toHaveLength(before.length + 3)

    // Every pre-existing row still exists, and its content is byte-identical.
    // Only `supersededBy` — a pointer, not content — is allowed to differ.
    for (const original of before) {
      const current = after.find((e) => e.id === original.id)
      expect(current, `event ${original.phase} was deleted`).toBeDefined()
      expect({ ...current!, supersededBy: null }).toEqual({
        ...original,
        supersededBy: null,
      })
    }

    // The wrong recommendation is still on the record, exactly as the agent left it.
    const originalDecide = after.find((e) => e.id === target.id)!
    expect(originalDecide.output).toEqual(originalOutput)
    expect((originalDecide.output as any).recommendation).toBe('revoke')
    expect(originalDecide.supersededBy).not.toBeNull()

    // And the corrected chain is live on one new branch.
    const live = after.filter((e) => e.supersededBy === null)
    expect(live.map((e) => e.phase).sort()).toEqual(['act', 'decide', 'observe', 'perceive'])
  })

  it('refuses a second correction of the same event', async () => {
    const events = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, sessionId))

    const superseded = events.find((e) => e.supersededBy !== null)!

    const result = await applyCorrection(db, sessionId, superseded.id, {
      recommendation: 'revoke',
      reasoning: 'second attempt',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.failure.reason).toBe('already-superseded')
  })
})
