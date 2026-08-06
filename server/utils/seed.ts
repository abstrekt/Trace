import { eq } from 'drizzle-orm'
import { buildSessionEvents } from '../../fixtures/orchestrator'
import { HISTORICAL_RUNS } from '../../fixtures/history'
import type { HistoricalRun } from '../../fixtures/history'
import { BLOCKED_VENDOR_ID } from '../../fixtures/vendors'
import type { VendorFixture } from '../../fixtures/vendors'
import { agentEvents, sessions } from '../db/schema'
import type { Session } from '../db/schema'

type Db = {
  transaction: <T>(fn: (tx: any) => Promise<T>) => Promise<T>
}

async function seedCurrentRun(tx: any): Promise<Session> {
  const [session] = await tx.insert(sessions).values({}).returning()
  if (!session) {
    throw new Error('Session insert returned no row')
  }

  // Staggered a second apart, as the historical seed already does. All events
  // in a run would otherwise share one `createdAt`, leaving ties for the
  // database to break however it likes — and with several vendors stopped at
  // the same gate, which decision the session leads with would vary run to
  // run. Stepping through `buildSessionEvents` in order pins the whole session
  // to the vendor register's order.
  const events = buildSessionEvents(session.id).map((event, i) => ({
    ...event,
    createdAt: new Date(session.createdAt.getTime() + i * 1000),
  }))
  await tx.insert(agentEvents).values(events)

  return session as Session
}

/**
 * Creates a session pre-parked at the blocked state, with all fifteen
 * vendors seeded from the fixtures.
 *
 * Takes the db instance as a parameter so the API route, the standalone seed
 * script, and tests can all share one implementation.
 */
export async function seedSession(db: Db): Promise<Session> {
  return await db.transaction(async (tx) => seedCurrentRun(tx))
}

interface HistoricalRunOptions {
  /** Backdated onto both the session row and its events, so the audit trail
   *  and vendor-history views read the right chronology. */
  createdAt: Date
  vendorList: VendorFixture[]
  /** Only the run where Meridian was blocked-then-corrected needs this — a
   *  pre-resolved fork/supersede. */
  meridianCorrection?: NonNullable<HistoricalRun['correction']>
}

/**
 * Seeds one closed historical audit run — a normal session, just backdated,
 * optionally including a hand-authored correction that already happened.
 *
 * Not routed through `planCorrection()`/`applyCorrection()`: those exist for
 * a *live* correction against real request input, and produce fixed
 * continuation text tuned for that flow. This is seed data — the shape
 * (insert new, mark superseded, never mutate) is the same product guarantee,
 * just applied directly since there's no live request to plan against.
 */
async function seedHistoricalRun(
  tx: any,
  { createdAt, vendorList, meridianCorrection }: HistoricalRunOptions,
): Promise<Session> {
  const [session] = await tx.insert(sessions).values({ createdAt }).returning()
  if (!session) {
    throw new Error('Session insert returned no row')
  }

  // Staggered a second apart per event so `createdAt` ordering — what the
  // audit trail and vendor-history views sort by — is unambiguous.
  let tick = 0
  const nextTimestamp = () => new Date(createdAt.getTime() + tick++ * 1000)

  if (vendorList.length > 0) {
    const events = buildSessionEvents(session.id, vendorList).map((event) => ({
      ...event,
      createdAt: nextTimestamp(),
    }))
    await tx.insert(agentEvents).values(events)
  }

  if (meridianCorrection) {
    const { perceive, originalDecide, correctedDecide, continuation } = meridianCorrection
    const originalBranch = crypto.randomUUID()
    const correctedBranch = crypto.randomUUID()

    await tx.insert(agentEvents).values({
      sessionId: session.id,
      vendorId: BLOCKED_VENDOR_ID,
      phase: perceive.phase,
      sequence: perceive.sequence,
      status: perceive.status,
      input: perceive.input,
      output: perceive.output,
      actor: 'agent',
      branchId: originalBranch,
      forkedFrom: null,
      createdAt: nextTimestamp(),
    })

    const [originalRow] = await tx
      .insert(agentEvents)
      .values({
        sessionId: session.id,
        vendorId: BLOCKED_VENDOR_ID,
        phase: originalDecide.phase,
        sequence: originalDecide.sequence,
        status: originalDecide.status,
        input: originalDecide.input,
        output: originalDecide.output,
        actor: 'agent',
        branchId: originalBranch,
        forkedFrom: null,
        createdAt: nextTimestamp(),
      })
      .returning()

    const [correctedRow] = await tx
      .insert(agentEvents)
      .values({
        sessionId: session.id,
        vendorId: BLOCKED_VENDOR_ID,
        phase: 'decide',
        // Reused, same as a live correction — history doesn't renumber.
        sequence: originalDecide.sequence,
        status: 'done',
        // A correction changes reasoning, not evidence.
        input: originalDecide.input,
        output: {
          recommendation: correctedDecide.recommendation,
          reasoning: correctedDecide.reasoning,
          disputedCriterion: correctedDecide.disputedCriterion,
          correctedFrom: originalRow!.id,
        },
        actor: 'human',
        branchId: correctedBranch,
        forkedFrom: originalRow!.id,
        createdAt: nextTimestamp(),
      })
      .returning()

    await tx
      .update(agentEvents)
      .set({ supersededBy: correctedRow!.id })
      .where(eq(agentEvents.id, originalRow!.id))

    for (const step of continuation) {
      await tx.insert(agentEvents).values({
        sessionId: session.id,
        vendorId: BLOCKED_VENDOR_ID,
        phase: step.phase,
        sequence: step.sequence,
        status: step.status,
        input: step.input,
        output: step.output,
        actor: 'agent',
        branchId: correctedBranch,
        forkedFrom: null,
        createdAt: nextTimestamp(),
      })
    }
  }

  return session as Session
}

/**
 * Seeds the full demo workspace: every closed historical audit run in
 * `HISTORICAL_RUNS` plus today's live one (`seedCurrentRun`, unchanged in
 * content from the original single-session demo). One transaction, so a
 * reviewer never sees a partial workspace.
 *
 * Loops the fixture array rather than naming each run individually — the
 * historical depth is a property of `fixtures/history.ts`, not of this
 * function, so adding or removing a quarter there is the only place that
 * needs to change.
 */
export async function seedDemoWorkspace(
  db: Db,
): Promise<{ current: Session; historical: Session[] }> {
  return await db.transaction(async (tx) => {
    const current = await seedCurrentRun(tx)
    const historical: Session[] = []
    for (const run of HISTORICAL_RUNS) {
      historical.push(
        await seedHistoricalRun(tx, {
          createdAt: run.date,
          vendorList: run.vendors,
          meridianCorrection: run.correction,
        }),
      )
    }
    return { current, historical }
  })
}
