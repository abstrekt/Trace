import type { EventPhase, SessionStatus, TraceEvent } from '../types/events'
import { activePath } from './events'

const PDAO_PHASES: EventPhase[] = ['perceive', 'decide', 'act', 'observe']

/**
 * Session status, computed from the events rather than stored alongside them.
 *
 * Storing it would be a second source of truth capable of disagreeing with the
 * event log — the same objection that ruled out a denormalised `is_active`
 * flag. See docs/03-architecture.md#reconstruction-rule.
 */
export function deriveSessionStatus(events: TraceEvent[]): SessionStatus {
  if (events.length === 0) return 'planning'

  const live = activePath(events)

  // Anything paused for a human outranks everything else — it's the one state
  // that needs someone to act.
  if (live.some((e) => e.status === 'blocked')) return 'blocked'

  const vendorIds = [...new Set(events.map((e) => e.vendorId))]
  const everyVendorFinished = vendorIds.every((vendorId) =>
    activePath(events, vendorId).some((e) => e.phase === 'observe' && e.status === 'done'),
  )

  return everyVendorFinished ? 'done' : 'running'
}

/** Per-vendor progress, for the task panel. */
export function vendorProgress(events: TraceEvent[]) {
  const vendorIds = [...new Set(events.map((e) => e.vendorId))]

  return vendorIds.map((vendorId) => {
    const chain = activePath(events, vendorId)
    const blocked = chain.some((e) => e.status === 'blocked')
    const finished = chain.some((e) => e.phase === 'observe' && e.status === 'done')

    return {
      vendorId,
      phases: chain.length,
      status: blocked ? ('blocked' as const) : finished ? ('done' as const) : ('running' as const),
      decision: chain.find((e) => e.phase === 'decide'),
      phaseStatuses: PDAO_PHASES.map(
        (phase) => chain.find((e) => e.phase === phase)?.status ?? ('pending' as const),
      ),
    }
  })
}

export interface VendorRunSummary {
  sessionId: string
  sessionCreatedAt: string | Date
  status: 'blocked' | 'done' | 'running'
  decision: TraceEvent | undefined
}

/**
 * One vendor's outcome across every audit run it appears in, most-recent
 * first — the data behind the homepage's per-vendor history panel.
 *
 * Reuses `vendorProgress` as-is, one session's worth of rows at a time: this
 * is the same grouping logic that already scopes a task panel to one
 * session, just fed a wider input (rows spanning every session a vendor has
 * been reviewed in, not just one).
 */
export function vendorHistory(
  rows: Array<TraceEvent & { sessionCreatedAt: string | Date }>,
): VendorRunSummary[] {
  const bySession = new Map<string, Array<TraceEvent & { sessionCreatedAt: string | Date }>>()
  for (const row of rows) {
    const list = bySession.get(row.sessionId) ?? []
    list.push(row)
    bySession.set(row.sessionId, list)
  }

  return [...bySession.entries()]
    .map(([sessionId, sessionRows]) => {
      const [progress] = vendorProgress(sessionRows)
      return {
        sessionId,
        sessionCreatedAt: sessionRows[0]!.sessionCreatedAt,
        status: progress!.status,
        decision: progress!.decision,
      }
    })
    .sort((a, b) => +new Date(b.sessionCreatedAt) - +new Date(a.sessionCreatedAt))
}
