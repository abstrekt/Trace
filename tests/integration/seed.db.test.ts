import { drizzle } from 'drizzle-orm/postgres-js'
import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BLOCKED_VENDOR_ID } from '../../fixtures/vendors'
import * as schema from '../../server/db/schema'
import { agentEvents, sessions } from '../../server/db/schema'
import { seedDemoWorkspace } from '../../server/utils/seed'

/**
 * Proves the seeded storyline actually lands correctly in real Postgres —
 * three sessions, correctly backdated, with Meridian's Q2 fork/supersede
 * resolved the same way a live correction would be.
 *
 * Skips (doesn't fail) without a database, same convention as
 * `correct.db.test.ts`.
 */
const DATABASE_URL = process.env.DATABASE_URL

describe.skipIf(!DATABASE_URL)('seedDemoWorkspace against real Postgres', () => {
  let client: ReturnType<typeof postgres>
  let db: ReturnType<typeof drizzle<typeof schema>>
  let ids: { current: string; q1: string; q2: string }

  beforeAll(async () => {
    client = postgres(DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })

    const { current, q1, q2 } = await seedDemoWorkspace(db)
    ids = { current: current.id, q1: q1.id, q2: q2.id }
  })

  afterAll(async () => {
    for (const id of Object.values(ids)) {
      await db.delete(sessions).where(eq(sessions.id, id))
    }
    await client?.end()
  })

  it('creates three sessions, correctly ordered by createdAt', async () => {
    const rows = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, ids.q1))
    expect(rows).toHaveLength(1)

    const [q1, q2, current] = await Promise.all(
      [ids.q1, ids.q2, ids.current].map(async (id) => {
        const [row] = await db.select().from(sessions).where(eq(sessions.id, id))
        return row!
      }),
    )

    expect(+new Date(q1.createdAt)).toBeLessThan(+new Date(q2.createdAt))
    expect(+new Date(q2.createdAt)).toBeLessThan(+new Date(current.createdAt))
  })

  it("Meridian's Q2 correction round-trips: original superseded, corrected live, same sequence", async () => {
    const rows = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, ids.q2))

    const meridianDecides = rows.filter(
      (r) => r.vendorId === BLOCKED_VENDOR_ID && r.phase === 'decide',
    )
    expect(meridianDecides).toHaveLength(2)

    const original = meridianDecides.find((r) => r.actor === 'agent')!
    const corrected = meridianDecides.find((r) => r.actor === 'human')!

    expect(original.status).toBe('blocked')
    expect(original.supersededBy).toBe(corrected.id)
    expect(corrected.forkedFrom).toBe(original.id)
    expect(corrected.sequence).toBe(original.sequence)
    expect(corrected.supersededBy).toBeNull()

    // The corrected chain completed — act and observe exist and are live.
    const meridianContinuation = rows.filter(
      (r) => r.vendorId === BLOCKED_VENDOR_ID && (r.phase === 'act' || r.phase === 'observe'),
    )
    expect(meridianContinuation.map((r) => r.phase).sort()).toEqual(['act', 'observe'])
    expect(meridianContinuation.every((r) => r.supersededBy === null)).toBe(true)
  })

  it('no closed run promises a re-review for a date after the live run happened', async () => {
    // The unit tests pin Q1 against Q2, whose date is fixed. The live run's
    // isn't — it's seeded at `now()` — so this is the only place the Q2 → live
    // half of that chronology can be checked. It's what the vendor-history
    // panel puts side by side.
    const [live] = await db.select().from(sessions).where(eq(sessions.id, ids.current))
    const closed = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, ids.q2))

    const promised = closed
      .filter((r) => r.phase === 'observe')
      .map((r) => (r.output as { followUp?: { due?: unknown } })?.followUp?.due)
      .filter((due): due is string => typeof due === 'string')

    expect(promised.length).toBeGreaterThan(0)
    for (const due of promised) {
      expect(+new Date(due), due).toBeLessThanOrEqual(+new Date(live!.createdAt))
    }
  })

  it("Q3 (current) is untouched — Meridian is freshly blocked, not the Q2 correction replayed", async () => {
    const rows = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, ids.current))

    expect(rows).toHaveLength(18)
    const meridian = rows.filter((r) => r.vendorId === BLOCKED_VENDOR_ID)
    expect(meridian.map((r) => r.phase)).toEqual(['perceive', 'decide'])
    expect(meridian.find((r) => r.phase === 'decide')!.status).toBe('blocked')
  })
})
