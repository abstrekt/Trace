import { useDb } from '../../../../../db'
import {
  applyCorrection,
  type CorrectionFailure,
} from '../../../../../utils/corrections'

interface CorrectionBody {
  reasoning?: unknown
  recommendation?: unknown
  disputedCriterion?: unknown
}

/**
 * Fork-and-supersede: the mechanic the whole product rests on.
 *
 * Lineage rules live in `planCorrection`, database orchestration in
 * `applyCorrection`. This handler validates input and maps failures onto
 * status codes — nothing else.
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
  const disputedCriterion =
    typeof body?.disputedCriterion === 'string' && body.disputedCriterion.trim()
      ? body.disputedCriterion.trim()
      : undefined

  const result = await applyCorrection(useDb(), sessionId, eventId, {
    recommendation,
    reasoning,
    disputedCriterion,
  })

  if (!result.ok) {
    throw failureToError(result.failure)
  }

  return {
    corrected: result.created[0],
    created: result.created,
    branchId: result.created[0]?.branchId,
  }
})

function failureToError(failure: CorrectionFailure) {
  switch (failure.reason) {
    case 'not-found':
      return createError({
        statusCode: 404,
        statusMessage: 'Event not found in this session',
      })
    case 'not-decide':
      return createError({
        statusCode: 400,
        statusMessage: `Only decide events can be corrected (got "${failure.phase}")`,
      })
    case 'already-superseded':
      return createError({
        statusCode: 409,
        statusMessage: 'This event has already been superseded by a correction',
      })
    case 'concurrent':
      return createError({
        statusCode: 409,
        statusMessage: 'This event was superseded by a concurrent correction',
      })
  }
}
