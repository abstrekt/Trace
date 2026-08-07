import type { TraceEvent } from '../types/events'

/**
 * Reconstruction helpers. One implementation, used by both the API and the UI,
 * so "what happened" and "what's current" can't drift into two answers.
 *
 * See docs/03-architecture.md#reconstruction-rule.
 */

/**
 * Every event that hasn't been superseded, in execution order.
 *
 * Supersession — not `branchId` — is what makes an event current. Upstream
 * events are shared across branches rather than copied, so a corrected chain
 * naturally reads as [perceive, corrected decide, act, observe] without any
 * branch stitching.
 */
export function activePath(events: TraceEvent[], vendorId?: string): TraceEvent[] {
  return events
    .filter((e) => e.supersededBy === null)
    .filter((e) => (vendorId ? e.vendorId === vendorId : true))
    .sort((a, b) => a.sequence - b.sequence)
}

/** Everything that ever happened, oldest first, superseded entries included. */
export function auditTrail(events: TraceEvent[], vendorId?: string): TraceEvent[] {
  return events
    .filter((e) => (vendorId ? e.vendorId === vendorId : true))
    .sort((a, b) => {
      const at = new Date(a.createdAt).getTime()
      const bt = new Date(b.createdAt).getTime()
      return at === bt ? a.sequence - b.sequence : at - bt
    })
}

/** Events grouped by branch, for showing lineage side by side. */
export function branchesFor(
  events: TraceEvent[],
  vendorId: string,
): Map<string, TraceEvent[]> {
  const branches = new Map<string, TraceEvent[]>()
  for (const event of events) {
    if (event.vendorId !== vendorId) continue
    const existing = branches.get(event.branchId)
    if (existing) existing.push(event)
    else branches.set(event.branchId, [event])
  }
  for (const chain of branches.values()) {
    chain.sort((a, b) => a.sequence - b.sequence)
  }
  return branches
}

export function isSuperseded(event: TraceEvent): boolean {
  return event.supersededBy !== null
}

export interface EvidenceDocument {
  type: string
  status: string
  [key: string]: unknown
}

export interface PerceivedRecord {
  vendorId?: string
  name?: string
  tier?: string
  accessScope?: string[]
  documents?: EvidenceDocument[]
}

/**
 * What the agent actually had in front of it for this vendor, read back off
 * its own perceive step.
 *
 * Deliberately not the fixture definition: a run from two quarters ago has to
 * show the record as it stood *then*, and Meridian's SOC 2 was current then
 * and isn't now. Reading the event log keeps a historical decision legible
 * against the evidence it was actually made on.
 */
export function perceivedRecord(
  events: TraceEvent[],
  vendorId: string,
): PerceivedRecord | null {
  const perceive = activePath(events, vendorId).find((e) => e.phase === 'perceive')
  const output = perceive?.output as { record?: PerceivedRecord } | null | undefined
  return output?.record ?? null
}

/**
 * What an executed act actually did, expressed as a recommendation.
 *
 * Lives here rather than beside the lineage planner because both the planner
 * and the fixtures need it, and `fixtures/` importing the planner is a
 * layering inversion — fixtures are data, the planner is logic that consumes
 * them. It also broke the production bundle, which is how the inversion got
 * noticed.
 */
export function actEffect(event: TraceEvent): string | null {
  const action = (event.output as { action?: unknown } | null)?.action
  if (action === 'access-revoked') return 'revoke'
  if (action === 'access-retained' || action === 'access-restored') return 'retain'
  return null
}
