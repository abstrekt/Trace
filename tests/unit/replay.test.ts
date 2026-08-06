import { describe, expect, it } from 'vitest'
import type { ContinuationTemplate, TraceEvent } from '../../shared/types/events'
import { activePath, auditTrail } from '../../shared/utils/events'
import { planCorrection } from '../../shared/utils/replay'

const SESSION = 'session-1'
const BRANCH_A = 'branch-a'
const NEW_BRANCH = 'branch-b'

function evt(overrides: Partial<TraceEvent> & Pick<TraceEvent, 'id' | 'phase' | 'sequence'>): TraceEvent {
  return {
    sessionId: SESSION,
    vendorId: 'vendor-1',
    status: 'done',
    input: null,
    output: null,
    actor: 'agent',
    branchId: BRANCH_A,
    forkedFrom: null,
    supersededBy: null,
    createdAt: new Date('2026-08-05T10:00:00Z'),
    ...overrides,
  }
}

/** Session parked at the review gate: act/observe have not run. */
const blockedChain: TraceEvent[] = [
  evt({ id: 'p1', phase: 'perceive', sequence: 1 }),
  evt({
    id: 'd1',
    phase: 'decide',
    sequence: 2,
    status: 'blocked',
    output: { recommendation: 'revoke', reasoning: 'SOC 2 expired' },
  }),
]

/** A vendor whose chain already ran to completion. */
const completedChain: TraceEvent[] = [
  ...blockedChain.map((e) => (e.id === 'd1' ? { ...e, status: 'done' as const } : e)),
  evt({ id: 'a1', phase: 'act', sequence: 3 }),
  evt({ id: 'o1', phase: 'observe', sequence: 4 }),
]

const continuation: ContinuationTemplate[] = [
  { phase: 'act', status: 'done', input: null, output: { action: 'access-retained' } },
  { phase: 'observe', status: 'done', input: null, output: { summary: 'retained' } },
]

const correction = { recommendation: 'retain', reasoning: 'DPA + attestation cover it' }

function plan(events: TraceEvent[], targetId = 'd1') {
  const result = planCorrection(events, targetId, correction, {
    branchId: NEW_BRANCH,
    continuation,
  })
  if (!result.ok) throw new Error(`expected plan, got refusal: ${result.refusal.reason}`)
  return result.plan
}

describe('planCorrection — forking', () => {
  it('supersedes the target with a human-authored decide that reuses its sequence', () => {
    const [first] = plan(blockedChain).steps

    expect(first!.supersedes).toBe('d1')
    expect(first!.event.phase).toBe('decide')
    expect(first!.event.actor).toBe('human')
    expect(first!.event.sequence).toBe(2)
    expect(first!.event.forkedFrom).toBe('d1')
    expect(first!.event.branchId).toBe(NEW_BRANCH)
    expect(first!.event.output).toMatchObject({
      recommendation: 'retain',
      correctedFrom: 'd1',
    })
  })

  it('carries the original input forward — a correction changes reasoning, not evidence', () => {
    const withInput = blockedChain.map((e) =>
      e.id === 'd1' ? { ...e, input: { policy: 'processor-tier' } } : e,
    )
    const [first] = plan(withInput).steps
    expect(first!.event.input).toEqual({ policy: 'processor-tier' })
  })

  it('carries disputedCriterion into the corrected output when the caller supplies one', () => {
    const result = planCorrection(
      blockedChain,
      'd1',
      { ...correction, disputedCriterion: 'Signed DPA required' },
      { branchId: NEW_BRANCH, continuation },
    )
    if (!result.ok) throw new Error('expected plan')
    expect(result.plan.steps[0]!.event.output).toMatchObject({
      disputedCriterion: 'Signed DPA required',
    })
  })

  it('leaves disputedCriterion undefined when the caller omits it', () => {
    const [first] = plan(blockedChain).steps
    expect((first!.event.output as Record<string, unknown>).disputedCriterion).toBeUndefined()
  })

  it('carries the operator\'s cited documents into the corrected output', () => {
    const result = planCorrection(
      blockedChain,
      'd1',
      { ...correction, evidenceRefs: ['security-attestation', 'dpa'] },
      { branchId: NEW_BRANCH, continuation },
    )
    if (!result.ok) throw new Error('expected plan')
    expect(result.plan.steps[0]!.event.output).toMatchObject({
      evidenceRefs: ['security-attestation', 'dpa'],
    })
  })

  // "Cited nothing" and "this field didn't exist" must not read differently
  // on an audit record, so an empty list is dropped rather than stored.
  it('omits evidenceRefs entirely when the operator cites nothing', () => {
    const [omitted] = plan(blockedChain).steps
    expect((omitted!.event.output as Record<string, unknown>).evidenceRefs).toBeUndefined()

    const empty = planCorrection(
      blockedChain,
      'd1',
      { ...correction, evidenceRefs: [] },
      { branchId: NEW_BRANCH, continuation },
    )
    if (!empty.ok) throw new Error('expected plan')
    expect(
      (empty.plan.steps[0]!.event.output as Record<string, unknown>).evidenceRefs,
    ).toBeUndefined()
  })

  it('puts every new event on the one new branch', () => {
    const branches = new Set(plan(blockedChain).steps.map((s) => s.event.branchId))
    expect([...branches]).toEqual([NEW_BRANCH])
  })
})

describe('planCorrection — continuation', () => {
  it('creates act and observe fresh when they never ran', () => {
    const steps = plan(blockedChain).steps

    expect(steps.map((s) => s.event.phase)).toEqual(['decide', 'act', 'observe'])
    // Nothing to replace — they are genuinely new, not corrections.
    expect(steps[1]!.supersedes).toBeNull()
    expect(steps[1]!.event.forkedFrom).toBeNull()
    expect(steps[2]!.supersedes).toBeNull()
  })

  it('numbers continuation phases after the corrected decision', () => {
    expect(plan(blockedChain).steps.map((s) => s.event.sequence)).toEqual([2, 3, 4])
  })

  it('supersedes act and observe when they had already run', () => {
    const steps = plan(completedChain).steps

    expect(steps.map((s) => s.supersedes)).toEqual(['d1', 'a1', 'o1'])
    expect(steps[1]!.event.forkedFrom).toBe('a1')
    expect(steps[2]!.event.forkedFrom).toBe('o1')
  })

  it('ignores already-superseded downstream events when deciding what to replace', () => {
    const withPriorCorrection: TraceEvent[] = [
      ...completedChain.map((e) =>
        e.id === 'a1' ? { ...e, supersededBy: 'a2' } : e,
      ),
      evt({ id: 'a2', phase: 'act', sequence: 3, branchId: 'branch-x' }),
    ]

    const steps = plan(withPriorCorrection).steps
    const actStep = steps.find((s) => s.event.phase === 'act')

    // Replaces the live act, not the one already superseded.
    expect(actStep!.supersedes).toBe('a2')
  })
})

describe('planCorrection — branch isolation (FR8)', () => {
  it('never touches another vendor’s events', () => {
    const twoVendors: TraceEvent[] = [
      ...completedChain,
      evt({ id: 'p2', phase: 'perceive', sequence: 1, vendorId: 'vendor-2' }),
      evt({ id: 'd2', phase: 'decide', sequence: 2, vendorId: 'vendor-2' }),
      evt({ id: 'a2', phase: 'act', sequence: 3, vendorId: 'vendor-2' }),
    ]

    const steps = plan(twoVendors).steps

    expect(steps.every((s) => s.event.vendorId === 'vendor-1')).toBe(true)
    expect(steps.map((s) => s.supersedes)).not.toContain('d2')
    expect(steps.map((s) => s.supersedes)).not.toContain('a2')
  })

  it('does not renumber around a same-sequence event belonging to another vendor', () => {
    const twoVendors: TraceEvent[] = [
      ...blockedChain,
      evt({ id: 'x9', phase: 'observe', sequence: 9, vendorId: 'vendor-2' }),
    ]
    expect(plan(twoVendors).steps.map((s) => s.event.sequence)).toEqual([2, 3, 4])
  })
})

describe('planCorrection — refusals', () => {
  it('refuses an unknown event', () => {
    const result = planCorrection(blockedChain, 'nope', correction, {
      branchId: NEW_BRANCH,
      continuation,
    })
    expect(result).toEqual({ ok: false, refusal: { reason: 'not-found' } })
  })

  it('refuses a non-decide event', () => {
    const result = planCorrection(blockedChain, 'p1', correction, {
      branchId: NEW_BRANCH,
      continuation,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.refusal).toEqual({ reason: 'not-decide', phase: 'perceive' })
  })

  it('refuses to fork an already-superseded event', () => {
    const superseded = blockedChain.map((e) =>
      e.id === 'd1' ? { ...e, supersededBy: 'd2' } : e,
    )
    const result = planCorrection(superseded, 'd1', correction, {
      branchId: NEW_BRANCH,
      continuation,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.refusal).toEqual({ reason: 'already-superseded', supersededBy: 'd2' })
    }
  })

  it('refuses to leave a live downstream event orphaned', () => {
    // Continuation covers `act` but the chain also has a live `observe`.
    expect(() =>
      planCorrection(completedChain, 'd1', correction, {
        branchId: NEW_BRANCH,
        continuation: [continuation[0]!],
      }),
    ).toThrow(/orphan/i)
  })
})

describe('append-only guarantee', () => {
  it('emits no step that could change an existing event', () => {
    for (const events of [blockedChain, completedChain]) {
      for (const step of plan(events).steps) {
        // A step can only insert, and optionally point an old event at the new
        // one. There is no field here capable of editing prior content.
        expect(Object.keys(step).sort()).toEqual(['event', 'supersedes'])
        expect('id' in step.event).toBe(false)
      }
    }
  })

  it('leaves the original events untouched in the caller’s array', () => {
    const snapshot = structuredClone(completedChain)
    plan(completedChain)
    expect(completedChain).toEqual(snapshot)
  })
})

describe('reconstruction helpers', () => {
  it('activePath excludes superseded events and orders by sequence', () => {
    const forked: TraceEvent[] = [
      ...blockedChain.map((e) => (e.id === 'd1' ? { ...e, supersededBy: 'd2' } : e)),
      evt({ id: 'd2', phase: 'decide', sequence: 2, actor: 'human', branchId: NEW_BRANCH }),
      evt({ id: 'a2', phase: 'act', sequence: 3, branchId: NEW_BRANCH }),
    ]

    expect(activePath(forked).map((e) => e.id)).toEqual(['p1', 'd2', 'a2'])
  })

  it('activePath shares upstream events rather than duplicating them', () => {
    const forked: TraceEvent[] = [
      ...blockedChain.map((e) => (e.id === 'd1' ? { ...e, supersededBy: 'd2' } : e)),
      evt({ id: 'd2', phase: 'decide', sequence: 2, branchId: NEW_BRANCH }),
    ]
    const perceives = activePath(forked).filter((e) => e.phase === 'perceive')
    expect(perceives).toHaveLength(1)
    expect(perceives[0]!.branchId).toBe(BRANCH_A)
  })

  it('auditTrail keeps superseded events', () => {
    const forked: TraceEvent[] = [
      ...blockedChain.map((e) => (e.id === 'd1' ? { ...e, supersededBy: 'd2' } : e)),
      evt({
        id: 'd2',
        phase: 'decide',
        sequence: 2,
        createdAt: new Date('2026-08-05T11:00:00Z'),
      }),
    ]

    expect(auditTrail(forked).map((e) => e.id)).toEqual(['p1', 'd1', 'd2'])
  })

  it('scopes to one vendor when asked', () => {
    const twoVendors = [...blockedChain, evt({ id: 'z1', phase: 'perceive', sequence: 1, vendorId: 'vendor-2' })]
    expect(activePath(twoVendors, 'vendor-2').map((e) => e.id)).toEqual(['z1'])
  })
})
