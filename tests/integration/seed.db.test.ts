import { drizzle } from 'drizzle-orm/postgres-js'
import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { HISTORICAL_RUNS } from '../../fixtures/history'
import { BLOCKED_VENDOR_ID } from '../../fixtures/vendors'
import * as schema from '../../server/db/schema'
import { agentEvents, sessions } from '../../server/db/schema'
import { seedDemoWorkspace } from '../../server/utils/seed'

/**
 * Proves the seeded storyline actually lands correctly in real Postgres —
 * every historical session correctly backdated and ordered, with Meridian's
 * fork/supersede in the last historical run resolved the same way a live
 * correction would be.
 *
 * Skips (doesn't fail) without a database, same convention as
 * `correct.db.test.ts`.
 */
const DATABASE_URL = process.env.DATABASE_URL

describe.skipIf(!DATABASE_URL)('seedDemoWorkspace against real Postgres', () => {
  let client: ReturnType<typeof postgres>
  let db: ReturnType<typeof drizzle<typeof schema>>
  let ids: { current: string; historical: string[] }

  beforeAll(async () => {
    client = postgres(DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })

    const { current, historical } = await seedDemoWorkspace(db)
    ids = { current: current.id, historical: historical.map((s) => s.id) }
  })

  afterAll(async () => {
    for (const id of [ids.current, ...ids.historical]) {
      await db.delete(sessions).where(eq(sessions.id, id))
    }
    await client?.end()
  })

  it('creates one session per historical run plus the live one, correctly ordered', async () => {
    expect(ids.historical).toHaveLength(HISTORICAL_RUNS.length)

    const rows = await Promise.all(
      [...ids.historical, ids.current].map(async (id) => {
        const [row] = await db.select().from(sessions).where(eq(sessions.id, id))
        return row!
      }),
    )

    for (let i = 1; i < rows.length; i++) {
      expect(+new Date(rows[i]!.createdAt), `run ${i}`).toBeGreaterThan(
        +new Date(rows[i - 1]!.createdAt),
      )
    }
  })

  it("Meridian's correction round-trips in the last historical run: original superseded, corrected live, same sequence", async () => {
    const lastHistoricalId = ids.historical[ids.historical.length - 1]!
    const rows = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, lastHistoricalId))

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
    // The unit tests pin each historical run against the next one, whose
    // date is fixed. The live run's isn't — it's seeded at `now()` — so this
    // is the only place the last historical run → live half of that
    // chronology can be checked. It's what the vendor-history panel puts
    // side by side.
    const [live] = await db.select().from(sessions).where(eq(sessions.id, ids.current))
    const lastHistoricalId = ids.historical[ids.historical.length - 1]!
    const closed = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, lastHistoricalId))

    const promised = closed
      .filter((r) => r.phase === 'observe')
      .map((r) => (r.output as { followUp?: { due?: unknown } })?.followUp?.due)
      .filter((due): due is string => typeof due === 'string')

    expect(promised.length).toBeGreaterThan(0)
    for (const due of promised) {
      expect(+new Date(due), due).toBeLessThanOrEqual(+new Date(live!.createdAt))
    }
  })

  it('the live session is untouched — Meridian is freshly blocked, not the last historical correction replayed', async () => {
    const rows = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.sessionId, ids.current))

    // 14 non-blocked vendors × 4 phases + Meridian's 2 (stops at the gate).
    expect(rows).toHaveLength(58)
    const meridian = rows.filter((r) => r.vendorId === BLOCKED_VENDOR_ID)
    expect(meridian.map((r) => r.phase)).toEqual(['perceive', 'decide'])
    expect(meridian.find((r) => r.phase === 'decide')!.status).toBe('blocked')
  })
})
