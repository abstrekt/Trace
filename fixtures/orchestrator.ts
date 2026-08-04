import type { PlannedEvent } from '../shared/types/events'
import { vendors } from './vendors'

/**
 * Builds the full event set for a demo session.
 *
 * Each vendor's original run gets its own `branchId` — the chains are
 * independent, so corrections to one never renumber or re-branch another.
 *
 * Deterministic apart from branch id generation: given the same fixtures, the
 * output is identical every time. That's what makes the demo repeatable.
 */
export function buildSessionEvents(sessionId: string): PlannedEvent[] {
  return vendors.flatMap((vendor) => {
    const branchId = crypto.randomUUID()

    return vendor.chain.map((event) => ({
      sessionId,
      vendorId: vendor.id,
      phase: event.phase,
      sequence: event.sequence,
      status: event.status,
      input: event.input,
      output: event.output,
      actor: 'agent' as const,
      branchId,
      forkedFrom: null,
    }))
  })
}
