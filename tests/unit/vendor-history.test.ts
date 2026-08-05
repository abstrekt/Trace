import { describe, expect, it } from 'vitest'
import type { TraceEvent } from '../../shared/types/events'
import { vendorHistory } from '../../shared/utils/session'

function evt(
  overrides: Partial<TraceEvent> &
    Pick<TraceEvent, 'id' | 'phase' | 'sequence' | 'sessionId'> & { sessionCreatedAt: string },
): TraceEvent & { sessionCreatedAt: string } {
  return {
    vendorId: 'meridian-data-services',
    status: 'done',
    input: null,
    output: null,
    actor: 'agent',
    branchId: 'branch-a',
    forkedFrom: null,
    supersededBy: null,
    createdAt: overrides.sessionCreatedAt,
    ...overrides,
  }
}

describe('vendorHistory', () => {
  it('groups rows by session and sorts most-recent first', () => {
    const rows = [
      evt({ id: 'q1-decide', phase: 'decide', sequence: 2, sessionId: 'q1', sessionCreatedAt: '2026-02-16T00:00:00Z' }),
      evt({ id: 'q3-decide', phase: 'decide', sequence: 2, sessionId: 'q3', sessionCreatedAt: '2026-08-01T00:00:00Z', status: 'blocked' }),
      evt({ id: 'q2-decide', phase: 'decide', sequence: 2, sessionId: 'q2', sessionCreatedAt: '2026-06-10T00:00:00Z' }),
    ]

    const runs = vendorHistory(rows)

    expect(runs.map((r) => r.sessionId)).toEqual(['q3', 'q2', 'q1'])
  })

  it('a session with a superseded decide and a live corrected one reads as done, not blocked', () => {
    const rows = [
      evt({
        id: 'original',
        phase: 'decide',
        sequence: 2,
        sessionId: 'q2',
        sessionCreatedAt: '2026-06-10T00:00:00Z',
        status: 'blocked',
        supersededBy: 'corrected',
      }),
      evt({
        id: 'corrected',
        phase: 'decide',
        sequence: 2,
        sessionId: 'q2',
        sessionCreatedAt: '2026-06-10T00:00:00Z',
        status: 'done',
        actor: 'human',
        forkedFrom: 'original',
        output: { recommendation: 'retain' },
      }),
      evt({
        id: 'observe',
        phase: 'observe',
        sequence: 4,
        sessionId: 'q2',
        sessionCreatedAt: '2026-06-10T00:00:00Z',
      }),
    ]

    const [run] = vendorHistory(rows)

    expect(run!.status).toBe('done')
    expect(run!.decision!.id).toBe('corrected')
  })

  it('a live blocked session reads as blocked', () => {
    const rows = [
      evt({
        id: 'blocked-decide',
        phase: 'decide',
        sequence: 2,
        sessionId: 'q3',
        sessionCreatedAt: '2026-08-01T00:00:00Z',
        status: 'blocked',
      }),
    ]

    const [run] = vendorHistory(rows)

    expect(run!.status).toBe('blocked')
  })

  it('rows for another vendor accidentally included do not corrupt the grouping', () => {
    const rows = [
      evt({ id: 'a', phase: 'decide', sequence: 2, sessionId: 'q1', sessionCreatedAt: '2026-02-16T00:00:00Z' }),
      evt({
        id: 'b',
        phase: 'decide',
        sequence: 2,
        sessionId: 'q1',
        sessionCreatedAt: '2026-02-16T00:00:00Z',
        vendorId: 'orillion-cloud',
      }),
    ]

    const runs = vendorHistory(rows)

    // Still one run (one session), but vendorProgress inside would pick up
    // whichever vendor's rows happen to be grouped there — this documents
    // the existing contract (caller must pre-filter by vendorId), not a new
    // guarantee vendorHistory itself makes.
    expect(runs).toHaveLength(1)
  })
})
