import { describe, expect, it } from 'vitest'
import type { TraceEvent } from '../../shared/types/events'
import { buildAuditExport } from '../../shared/utils/auditExport'

function evt(overrides: Partial<TraceEvent> & Pick<TraceEvent, 'id'>): TraceEvent {
  return {
    sessionId: 'session-12345678',
    vendorId: 'vendor-1',
    phase: 'decide',
    sequence: 1,
    status: 'done',
    input: null,
    output: null,
    actor: 'agent',
    branchId: 'branch-a',
    forkedFrom: null,
    supersededBy: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('buildAuditExport', () => {
  it('names the file from the first 8 chars of the session id', () => {
    const { filename } = buildAuditExport([], 'abcdefgh-ijkl-mnop')
    expect(filename).toBe('trace-audit-abcdefgh.json')
  })

  it('produces valid, parseable JSON of exactly the entries passed in', () => {
    const entries = [evt({ id: 'e1' }), evt({ id: 'e2' })]
    const { json } = buildAuditExport(entries, 'session-12345678')

    const parsed = JSON.parse(json)
    expect(parsed).toHaveLength(2)
    expect(parsed.map((e: TraceEvent) => e.id)).toEqual(['e1', 'e2'])
  })

  it('does not re-filter — an already-filtered array passes through untouched', () => {
    const filtered = [evt({ id: 'e1', vendorId: 'only-vendor' })]
    const { json } = buildAuditExport(filtered, 'session-12345678')
    expect(JSON.parse(json)).toHaveLength(1)
  })
})
