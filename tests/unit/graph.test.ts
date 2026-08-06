import { describe, expect, it } from 'vitest'
import type { TraceEvent } from '../../shared/types/events'
import {
  COLUMN_WIDTH,
  GENERATION_OFFSET,
  ROW_HEIGHT,
  buildGraph,
} from '../../shared/utils/graph'

function evt(o: Partial<TraceEvent> & Pick<TraceEvent, 'id' | 'phase' | 'sequence'>): TraceEvent {
  return {
    sessionId: 's1',
    vendorId: 'v1',
    status: 'done',
    input: null,
    output: null,
    actor: 'agent',
    branchId: 'b1',
    forkedFrom: null,
    supersededBy: null,
    createdAt: new Date('2026-08-05T10:00:00Z'),
    ...o,
  }
}

const chain = (vendorId: string): TraceEvent[] => [
  evt({ id: `${vendorId}-p`, phase: 'perceive', sequence: 1, vendorId }),
  evt({ id: `${vendorId}-d`, phase: 'decide', sequence: 2, vendorId }),
]

/** v1 corrected once: original decide superseded by a human one. */
const corrected: TraceEvent[] = [
  evt({ id: 'p', phase: 'perceive', sequence: 1 }),
  evt({ id: 'd1', phase: 'decide', sequence: 2, status: 'blocked', supersededBy: 'd2' }),
  evt({ id: 'd2', phase: 'decide', sequence: 2, actor: 'human', branchId: 'b2', forkedFrom: 'd1' }),
  evt({ id: 'a', phase: 'act', sequence: 3, branchId: 'b2' }),
]

describe('buildGraph — layout', () => {
  it('gives each vendor its own row', () => {
    const { nodes, vendorIds } = buildGraph([...chain('v1'), ...chain('v2')])

    expect(vendorIds).toEqual(['v1', 'v2'])
    expect(nodes.filter((n) => n.data.event.vendorId === 'v1').every((n) => n.position.y === 0)).toBe(true)
    expect(
      nodes.filter((n) => n.data.event.vendorId === 'v2').every((n) => n.position.y === ROW_HEIGHT),
    ).toBe(true)
  })

  it('places phases left to right by sequence', () => {
    const { nodes } = buildGraph(chain('v1'))
    expect(nodes.map((n) => n.position.x)).toEqual([0, COLUMN_WIDTH])
  })

  it('connects consecutive steps along the live path', () => {
    const { edges } = buildGraph(chain('v1'))
    const flow = edges.filter((e) => e.kind === 'flow')
    expect(flow).toHaveLength(1)
    expect(flow[0]).toMatchObject({ source: 'v1-p', target: 'v1-d', kind: 'flow' })
  })

  it('does not connect across vendors', () => {
    const { edges } = buildGraph([...chain('v1'), ...chain('v2')])
    // Every id — event or placeholder — carries its vendor, so a stray
    // cross-vendor edge shows up as a prefix mismatch.
    const vendorOf = (id: string) => id.match(/v\d/)![0]

    for (const edge of edges) {
      expect(vendorOf(edge.source)).toBe(vendorOf(edge.target))
    }
  })
})

describe('buildGraph — un-run phases', () => {
  it('places a dimmed placeholder in every phase the chain never reached', () => {
    const { pendingNodes } = buildGraph(chain('v1'))

    expect(pendingNodes.map((n) => n.data.phase)).toEqual(['act', 'observe'])
    expect(pendingNodes.map((n) => n.position.x)).toEqual([2 * COLUMN_WIDTH, 3 * COLUMN_WIDTH])
    expect(pendingNodes.every((n) => n.data.vendorId === 'v1')).toBe(true)
  })

  it('adds none for a chain that ran to completion', () => {
    const full = [
      ...chain('v1'),
      evt({ id: 'v1-a', phase: 'act', sequence: 3 }),
      evt({ id: 'v1-o', phase: 'observe', sequence: 4 }),
    ]

    expect(buildGraph(full).pendingNodes).toEqual([])
  })

  it('chains placeholders on from the last step that ran', () => {
    const { edges } = buildGraph(chain('v1'))
    const pending = edges.filter((e) => e.kind === 'pending')

    expect(pending.map((e) => [e.source, e.target])).toEqual([
      ['v1-d', 'pending-v1-act'],
      ['pending-v1-act', 'pending-v1-observe'],
    ])
  })

  it('marks placeholders gated when the chain stopped at a review gate', () => {
    const blocked = [
      evt({ id: 'v1-p', phase: 'perceive', sequence: 1 }),
      evt({ id: 'v1-d', phase: 'decide', sequence: 2, status: 'blocked' }),
    ]

    expect(buildGraph(blocked).pendingNodes.every((n) => n.data.gated)).toBe(true)
    // Still mid-flight, not waiting on a human.
    expect(buildGraph(chain('v1')).pendingNodes.every((n) => n.data.gated)).toBe(false)
  })

  it('keeps placeholders on their vendor’s own row', () => {
    const { pendingNodes } = buildGraph([...chain('v1'), ...chain('v2')])

    expect(pendingNodes.filter((n) => n.data.vendorId === 'v1').every((n) => n.position.y === 0))
      .toBe(true)
    expect(
      pendingNodes
        .filter((n) => n.data.vendorId === 'v2')
        .every((n) => n.position.y === ROW_HEIGHT),
    ).toBe(true)
  })
})

describe('buildGraph — superseded history', () => {
  it('hides superseded events by default', () => {
    const { nodes } = buildGraph(corrected)
    expect(nodes.map((n) => n.id).sort()).toEqual(['a', 'd2', 'p'])
    expect(nodes.every((n) => !n.data.superseded)).toBe(true)
  })

  it('includes them when history is shown', () => {
    const { nodes } = buildGraph(corrected, { showHistory: true })
    expect(nodes.map((n) => n.id).sort()).toEqual(['a', 'd1', 'd2', 'p'])
  })

  it('stacks a superseded generation above the live row', () => {
    const { nodes } = buildGraph(corrected, { showHistory: true })
    const old = nodes.find((n) => n.id === 'd1')!
    const live = nodes.find((n) => n.id === 'd2')!

    expect(old.data.superseded).toBe(true)
    expect(old.data.generation).toBe(1)
    expect(old.position.y).toBe(live.position.y - GENERATION_OFFSET)
    // Same column — it's the same step, an earlier version of it.
    expect(old.position.x).toBe(live.position.x)
  })

  it('links a superseded event to what replaced it', () => {
    const { edges } = buildGraph(corrected, { showHistory: true })
    const link = edges.find((e) => e.kind === 'supersedes')
    expect(link).toMatchObject({ source: 'd1', target: 'd2' })
  })

  it('stacks multiple generations without overlapping', () => {
    const twice: TraceEvent[] = [
      evt({ id: 'p', phase: 'perceive', sequence: 1 }),
      evt({ id: 'd1', phase: 'decide', sequence: 2, supersededBy: 'd2' }),
      evt({ id: 'd2', phase: 'decide', sequence: 2, supersededBy: 'd3', forkedFrom: 'd1' }),
      evt({ id: 'd3', phase: 'decide', sequence: 2, forkedFrom: 'd2' }),
    ]

    const { nodes } = buildGraph(twice, { showHistory: true })
    const ys = nodes.filter((n) => n.data.event.phase === 'decide').map((n) => n.position.y)

    expect(new Set(ys).size).toBe(3)
    expect(nodes.find((n) => n.id === 'd1')!.data.generation).toBe(2)
    expect(nodes.find((n) => n.id === 'd2')!.data.generation).toBe(1)
  })
})
