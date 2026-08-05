import { drizzle } from 'drizzle-orm/postgres-js'
import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildSessionEvents } from '../../fixtures/orchestrator'
import { BLOCKED_VENDOR_ID } from '../../fixtures/vendors'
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

    const [session] = await db.insert(sessions).values({}).returning()
    sessionId = session!.id

    await db.insert(agentEvents).values(buildSessionEvents(sessionId))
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

    const target = before.find(
      (e) => e.phase === 'decide' && e.status === 'blocked',
    )!
    expect(target.vendorId).toBe(BLOCKED_VENDOR_ID)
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

    // The corrected vendor's live chain now runs the full loop.
    const liveForVendor = after
      .filter((e) => e.supersededBy === null && e.vendorId === BLOCKED_VENDOR_ID)
      .sort((a, b) => a.sequence - b.sequence)
    expect(liveForVendor.map((e) => e.phase)).toEqual([
      'perceive',
      'decide',
      'act',
      'observe',
    ])

    // FR8 at the database level: correcting one vendor writes nothing for any
    // other. Every row belonging to another vendor is untouched, including its
    // supersededBy pointer.
    const others = before.filter((e) => e.vendorId !== BLOCKED_VENDOR_ID)
    expect(others.length).toBeGreaterThan(0)
    for (const original of others) {
      expect(after.find((e) => e.id === original.id)).toEqual(original)
    }
    expect(after.filter((e) => e.vendorId !== BLOCKED_VENDOR_ID)).toHaveLength(
      others.length,
    )
  })

  it('round-trips disputedCriterion through a real correction', async () => {
    // Own session, independent of the shared one above — this test only
    // needs one clean blocked vendor and shouldn't depend on ordering.
    const [session] = await db.insert(sessions).values({}).returning()
    const ownSessionId = session!.id
    await db.insert(agentEvents).values(buildSessionEvents(ownSessionId))

    const events = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, ownSessionId))
    const target = events.find((e) => e.phase === 'decide' && e.status === 'blocked')!

    const result = await applyCorrection(db, ownSessionId, target.id, {
      recommendation: 'retain',
      reasoning: 'DPA and interim attestation cover it.',
      disputedCriterion: 'Signed DPA required',
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.created[0]!.output).toMatchObject({
        disputedCriterion: 'Signed DPA required',
      })
    }

    await db.delete(sessions).where(eq(sessions.id, ownSessionId))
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
