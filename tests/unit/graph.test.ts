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
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({ source: 'v1-p', target: 'v1-d', kind: 'flow' })
  })

  it('does not connect across vendors', () => {
    const { edges } = buildGraph([...chain('v1'), ...chain('v2')])
    for (const edge of edges) {
      expect(edge.source.slice(0, 2)).toBe(edge.target.slice(0, 2))
    }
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
