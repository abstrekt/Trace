import { and, eq, isNull } from 'drizzle-orm'
import { useDb } from '../../../../../db'
import { agentEvents } from '../../../../../db/schema'

interface CorrectionBody {
  reasoning?: unknown
  recommendation?: unknown
}

/**
 * Fork-and-supersede: the mechanic the whole product rests on.
 *
 * Never mutates or deletes the original event's content. Inserts a corrected
 * event carrying `forkedFrom`, then sets `supersededBy` on the original —
 * the only field ever written to an event after insert.
 *
 * Both writes run in one transaction so history can never be left half-forked.
 */
export default defineEventHandler(async (event) => {
  const sessionId = getRouterParam(event, 'id')
  const eventId = getRouterParam(event, 'eventId')

  if (!sessionId || !eventId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing session or event id' })
  }

  const body = await readBody<CorrectionBody>(event)
  const reasoning = typeof body?.reasoning === 'string' ? body.reasoning.trim() : ''
  if (!reasoning) {
    throw createError({
      statusCode: 400,
      statusMessage: 'A correction must include reasoning',
    })
  }
  const recommendation =
    typeof body?.recommendation === 'string' && body.recommendation.trim()
      ? body.recommendation.trim()
      : 'retain'

  const db = useDb()

  return await db.transaction(async (tx) => {
    const [original] = await tx
      .select()
      .from(agentEvents)
      .where(and(eq(agentEvents.id, eventId), eq(agentEvents.sessionId, sessionId)))

    if (!original) {
      throw createError({ statusCode: 404, statusMessage: 'Event not found in this session' })
    }

    if (original.phase !== 'decide') {
      throw createError({
        statusCode: 400,
        statusMessage: `Only decide events can be corrected (got "${original.phase}")`,
      })
    }

    if (original.supersededBy) {
      throw createError({
        statusCode: 409,
        statusMessage: 'This event has already been superseded by a correction',
      })
    }

    // The corrected event keeps the original's sequence so ordering stays
    // stable across the fork, but starts a new branch.
    const [corrected] = await tx
      .insert(agentEvents)
      .values({
        sessionId: original.sessionId,
        vendorId: original.vendorId,
        phase: original.phase,
        sequence: original.sequence,
        status: 'done',
        input: original.input,
        output: { recommendation, reasoning, correctedFrom: original.id },
        actor: 'human',
        branchId: crypto.randomUUID(),
        forkedFrom: original.id,
      })
      .returning()

    if (!corrected) {
      throw createError({ statusCode: 500, statusMessage: 'Correction insert failed' })
    }

    // Guarded on `isNull` so two concurrent corrections can't both win.
    const superseded = await tx
      .update(agentEvents)
      .set({ supersededBy: corrected.id })
      .where(and(eq(agentEvents.id, original.id), isNull(agentEvents.supersededBy)))
      .returning()

    if (superseded.length === 0) {
      throw createError({
        statusCode: 409,
        statusMessage: 'This event was superseded by a concurrent correction',
      })
    }

    return { corrected, supersededEventId: original.id }
  })
})
