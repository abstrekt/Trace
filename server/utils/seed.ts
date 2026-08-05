import { eq } from 'drizzle-orm'
import { buildSessionEvents } from '../../fixtures/orchestrator'
import { meridianQ2Correction, q1Vendors, q2Vendors } from '../../fixtures/history'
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

  await tx.insert(agentEvents).values(buildSessionEvents(session.id))

  return session as Session
}

/**
 * Creates a session pre-parked at the blocked state, with all five vendors
 * seeded from the fixtures.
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
  /** Only Meridian's Q2 run needs this — a pre-resolved fork/supersede. */
  meridianCorrection?: typeof meridianQ2Correction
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

const Q1_DATE = new Date('2026-02-16T09:00:00Z')
const Q2_DATE = new Date('2026-06-10T09:00:00Z')

/**
 * Seeds the full demo workspace: two closed historical audit runs plus
 * today's live one (`seedCurrentRun`, unchanged in content from the original
 * single-session demo). One transaction, so a reviewer never sees a partial
 * workspace.
 */
export async function seedDemoWorkspace(
  db: Db,
): Promise<{ current: Session; q1: Session; q2: Session }> {
  return await db.transaction(async (tx) => {
    const current = await seedCurrentRun(tx)
    const q1 = await seedHistoricalRun(tx, { createdAt: Q1_DATE, vendorList: q1Vendors })
    const q2 = await seedHistoricalRun(tx, {
      createdAt: Q2_DATE,
      vendorList: q2Vendors,
      meridianCorrection: meridianQ2Correction,
    })
    return { current, q1, q2 }
  })
}
