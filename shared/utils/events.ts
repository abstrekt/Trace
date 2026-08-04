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
