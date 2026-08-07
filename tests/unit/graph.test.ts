import { describe, expect, it } from 'vitest'
import type { TraceEvent } from '../../shared/types/events'
import {
  COLUMN_WIDTH,
  CARD_HEIGHT,
  cardHeightFor,
  GATED_CARD_HEIGHT,
  GENERATION_OFFSET,
  CYCLE_OFFSET,
  LANE_PADDING,
  PHASE_SEQUENCE,
  ROW_HEIGHT,
  buildGraph,
  laneOffsets,
} from '../../shared/utils/graph'
import { graphNavTarget, layoutDrifted, orderGraphNodes } from '../../shared/utils/graphNav'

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
    compensates: null,
    supersededBy: null,
    createdAt: new Date('2026-08-05T10:00:00Z'),
    ...o,
  }
}

/** Stops after decide — incomplete, so its lane needs attention. */
const chain = (vendorId: string): TraceEvent[] => [
  evt({ id: `${vendorId}-p`, phase: 'perceive', sequence: 1, vendorId }),
  evt({ id: `${vendorId}-d`, phase: 'decide', sequence: 2, vendorId }),
]

/** All four phases, all `done` — a resolved vendor with nothing left to review. */
const cleanChain = (vendorId: string): TraceEvent[] =>
  PHASE_SEQUENCE.map((phase, i) =>
    evt({ id: `${vendorId}-${phase}`, phase, sequence: i + 1, vendorId }),
  )

/** v1 corrected once: original decide superseded by a human one. */
const corrected: TraceEvent[] = [
  evt({ id: 'p', phase: 'perceive', sequence: 1 }),
  evt({ id: 'd1', phase: 'decide', sequence: 2, status: 'blocked', supersededBy: 'd2' }),
  evt({ id: 'd2', phase: 'decide', sequence: 2, actor: 'human', branchId: 'b2', forkedFrom: 'd1' }),
  evt({ id: 'a', phase: 'act', sequence: 3, branchId: 'b2' }),
]

/** Where a vendor's lane sits, per the layout itself — lanes vary in height,
 *  so a test that multiplied ROW_HEIGHT would be asserting the old model. */
function laneY(events: TraceEvent[], vendorId: string) {
  return laneOffsets(events).find((l) => l.vendorId === vendorId)!.y
}

/**
 * The line every card in a lane is centred on.
 *
 * Cards no longer share a `y` — they're different heights and hang from a
 * common *centre* rather than a common ceiling, so asserting equal tops would
 * be asserting the old model.
 */
function rowCentre(events: TraceEvent[], vendorId: string) {
  return laneY(events, vendorId) + GATED_CARD_HEIGHT / 2
}

describe('buildGraph — layout', () => {
  it('gives each vendor its own row', () => {
    const events = [...chain('v1'), ...chain('v2')]
    const { nodes, vendorIds } = buildGraph(events)

    expect(vendorIds).toEqual(['v1', 'v2'])
    for (const vendorId of vendorIds) {
      expect(
        nodes
          .filter((n) => n.data.event.vendorId === vendorId)
          .every(
            (n) =>
              n.position.y + cardHeightFor(n.data.event, n.data.superseded) / 2
              === rowCentre(events, vendorId),
          ),
      ).toBe(true)
    }
    // Distinct bands, not stacked on each other.
    expect(laneY(events, 'v1')).not.toBe(laneY(events, 'v2'))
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
    expect(buildGraph(cleanChain('v1')).pendingNodes).toEqual([])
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
    const events = [...chain('v1'), ...chain('v2')]
    const { pendingNodes } = buildGraph(events)

    for (const vendorId of ['v1', 'v2']) {
      expect(
        pendingNodes
          .filter((n) => n.data.vendorId === vendorId)
          .every((n) => n.position.y + CARD_HEIGHT / 2 === rowCentre(events, vendorId)),
      ).toBe(true)
    }
  })
})

describe('buildGraph — lanes', () => {
  it('renders a complete chain as four phase nodes', () => {
    const { nodes, pendingNodes } = buildGraph(cleanChain('v1'))

    expect(nodes).toHaveLength(4)
    expect(nodes.map((n) => n.data.event.phase)).toEqual(PHASE_SEQUENCE)
    expect(pendingNodes).toEqual([])
  })

  it('gives every lane full row height', () => {
    const { lanes } = buildGraph(cleanChain('v1'))

    expect(lanes[0]!.height).toBe(ROW_HEIGHT)
  })

  it('puts lanes that need attention above resolved ones', () => {
    const events = [...cleanChain('clean'), ...chain('open')]
    const { lanes } = buildGraph(events)

    expect(lanes.map((l) => l.vendorId)).toEqual(['open', 'clean'])
    expect(lanes[0]!.y).toBeLessThan(lanes[1]!.y)
  })

  it('gives a corrected lane room for the generations stacked above it', () => {
    const [lane] = laneOffsets(corrected)

    expect(lane!.generations).toBe(1)
    expect(lane!.height).toBe(ROW_HEIGHT + GENERATION_OFFSET)
    // The live row sits below its own history, so the stack has somewhere to
    // go — and below the lane's own top padding, which is what keeps the
    // topmost generation clear of the rule above it.
    expect(lane!.y).toBe(LANE_PADDING + GENERATION_OFFSET)
  })
})

describe('buildGraph — superseded history', () => {
  // Shown by default, not hidden: a correction's branch is the one thing this
  // canvas renders that the worklist table cannot.
  it('includes superseded events by default', () => {
    const { nodes } = buildGraph(corrected)
    expect(nodes.map((n) => n.id).sort()).toEqual(['a', 'd1', 'd2', 'p'])
    expect(nodes.some((n) => n.data.superseded)).toBe(true)
  })

  it('hides them when history is turned off', () => {
    const { nodes } = buildGraph(corrected, { showHistory: false })
    expect(nodes.map((n) => n.id).sort()).toEqual(['a', 'd2', 'p'])
    expect(nodes.every((n) => !n.data.superseded)).toBe(true)
  })

  it('reclaims the stacked height when history is turned off', () => {
    expect(laneOffsets(corrected, { showHistory: false })[0]!.height).toBe(ROW_HEIGHT)
  })

  it('stacks a superseded generation above the live row', () => {
    const { nodes } = buildGraph(corrected)
    const old = nodes.find((n) => n.id === 'd1')!
    const live = nodes.find((n) => n.id === 'd2')!

    expect(old.data.superseded).toBe(true)
    expect(old.data.generation).toBe(1)
    expect(old.position.y).toBe(live.position.y - GENERATION_OFFSET)
    // Same column — it's the same step, an earlier version of it.
    expect(old.position.x).toBe(live.position.x)
  })

  it('links a superseded event to what replaced it', () => {
    const { edges } = buildGraph(corrected)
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

    const { nodes } = buildGraph(twice)
    const ys = nodes.filter((n) => n.data.event.phase === 'decide').map((n) => n.position.y)

    expect(new Set(ys).size).toBe(3)
    expect(nodes.find((n) => n.id === 'd1')!.data.generation).toBe(2)
    expect(nodes.find((n) => n.id === 'd2')!.data.generation).toBe(1)
  })
})

describe('graphNav — keyboard traversal', () => {
  it('walks nodes in y-then-x order', () => {
    const events = [...chain('v1'), ...chain('v2')]
    const { nodes } = buildGraph(events)
    const ordered = orderGraphNodes(nodes)

    expect(ordered[0]!.data.event.vendorId).toBe('v1')
    expect(ordered[ordered.length - 1]!.data.event.vendorId).toBe('v2')
    expect(graphNavTarget(nodes, ordered[0]!.id, 'next')).toBe(ordered[1]!.id)
    expect(graphNavTarget(nodes, ordered[1]!.id, 'prev')).toBe(ordered[0]!.id)
  })

  it('home and end stay within the current vendor lane', () => {
    const events = [...chain('v1'), ...chain('v2')]
    const { nodes } = buildGraph(events)
    const v2Decide = nodes.find((n) => n.id === 'v2-d')!

    expect(graphNavTarget(nodes, v2Decide.id, 'home')).toBe('v2-p')
    expect(graphNavTarget(nodes, v2Decide.id, 'end')).toBe('v2-d')
  })
})

describe('layoutDrifted', () => {
  const baseline = new Map([
    ['a', { x: 0, y: 0 }],
    ['b', { x: 220, y: 0 }],
  ])

  it('returns false when every live node matches its baseline position', () => {
    const live = [
      { id: 'a', position: { x: 0, y: 0 } },
      { id: 'b', position: { x: 220, y: 0 } },
    ]
    expect(layoutDrifted(live, baseline)).toBe(false)
  })

  it('returns true when a live node has moved', () => {
    const live = [
      { id: 'a', position: { x: 40, y: 0 } },
      { id: 'b', position: { x: 220, y: 0 } },
    ]
    expect(layoutDrifted(live, baseline)).toBe(true)
  })

  it('ignores live nodes that are not in the baseline', () => {
    const live = [
      { id: 'a', position: { x: 0, y: 0 } },
      { id: 'orphan', position: { x: 999, y: 999 } },
    ]
    expect(layoutDrifted(live, baseline)).toBe(false)
  })
})

describe('buildGraph — a compensated lane', () => {
  /**
   * The shape a post-Act correction produces: the decision superseded, the
   * executed act and its observe still live, and a second pass appended after
   * them at sequences 5–7.
   */
  const compensated: TraceEvent[] = [
    evt({ id: 'p1', phase: 'perceive', sequence: 1 }),
    evt({ id: 'd1', phase: 'decide', sequence: 2, supersededBy: 'd2' }),
    evt({
      id: 'a1',
      phase: 'act',
      sequence: 3,
      output: { action: 'access-revoked' },
    }),
    evt({ id: 'o1', phase: 'observe', sequence: 4 }),
    evt({ id: 'd2', phase: 'decide', sequence: 5, actor: 'human', forkedFrom: 'd1' }),
    evt({
      id: 'a2',
      phase: 'act',
      sequence: 6,
      compensates: 'a1',
      output: { action: 'access-restored' },
    }),
    evt({ id: 'o2', phase: 'observe', sequence: 7 }),
  ]

  const graph = () => buildGraph(compensated)
  const nodeById = (id: string) => graph().nodes.find((n) => n.id === id)!

  it('puts the second pass in the same four columns, not a fifth and sixth', () => {
    // The defect this replaces: `x` came from `sequence`, so sequences 5–7
    // rendered three unlabelled cards to the right of the "Observe" header.
    expect(nodeById('d2').position.x).toBe(nodeById('d1').position.x)
    expect(nodeById('a2').position.x).toBe(nodeById('a1').position.x)
    expect(nodeById('o2').position.x).toBe(nodeById('o1').position.x)
    expect(nodeById('a2').position.x).toBe(COLUMN_WIDTH * 2)

    const maxColumn = Math.max(...graph().nodes.map((n) => n.position.x))
    expect(maxColumn).toBe(COLUMN_WIDTH * (PHASE_SEQUENCE.length - 1))
  })

  it('draws the second pass below the first', () => {
    expect(nodeById('a2').position.y).toBeGreaterThan(nodeById('a1').position.y)
    expect(nodeById('a2').data.cycle).toBe(1)
    expect(nodeById('a1').data.cycle).toBe(0)
  })

  it('keeps the supersedes edge vertical', () => {
    // GENERATION_OFFSET's whole rationale is that this edge runs straight down
    // with room for its `Corrected` chip. Sequence-derived columns made it a
    // three-column diagonal.
    expect(nodeById('d1').position.x).toBe(nodeById('d2').position.x)
  })

  it('emits no duplicate node ids', () => {
    // The trap this guards: if the compensating act carried `forkedFrom: a1`,
    // the ancestry walk would push the still-live `a1` a second time under the
    // same id — a Vue Flow key collision and a lane that renders its own
    // history twice.
    const ids = graph().nodes.map((n) => n.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('links the reversal back to the act it reverses', () => {
    const edge = graph().edges.find((e) => e.kind === 'compensates')

    expect(edge).toBeDefined()
    expect(edge!.source).toBe('a2')
    expect(edge!.target).toBe('a1')
  })

  it('grows the lane by exactly one extra pass', () => {
    const [lane] = laneOffsets(compensated)

    expect(lane!.cycles).toBe(2)
    expect(lane!.generations).toBe(1)
    expect(lane!.height).toBe(ROW_HEIGHT + GENERATION_OFFSET + CYCLE_OFFSET)
  })

  it('leaves an uncompensated lane on a single pass', () => {
    const [lane] = laneOffsets(cleanChain('v1'))
    expect(lane!.cycles).toBe(1)
    expect(lane!.height).toBe(ROW_HEIGHT)
  })

  it('draws no pending placeholders — the loop finished twice', () => {
    expect(graph().pendingNodes).toEqual([])
  })

  it('never runs a flow edge from one pass into the next', () => {
    // `o1 → d2` would say the loop came round on its own. It didn't — a person
    // overruled the decision, and what leads into `d2` is the decision it
    // supersedes. `p1 → a1` stays: it spans the column the superseded decision
    // left empty, but it still runs forwards inside one pass.
    const flow = graph()
      .edges.filter((e) => e.kind === 'flow')
      .map((e) => [e.source, e.target])

    expect(flow).toEqual([
      ['p1', 'a1'],
      ['a1', 'o1'],
      ['d2', 'a2'],
      ['a2', 'o2'],
    ])
  })

  it('leads into the corrected decision from the one it replaces', () => {
    const into = graph().edges.filter((e) => e.target === 'd2')

    expect(into.map((e) => [e.kind, e.source])).toEqual([['supersedes', 'd1']])
  })
})
