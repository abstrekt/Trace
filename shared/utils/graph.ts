import type { EventPhase, TraceEvent } from '../types/events'
import { activePath } from './events'

/**
 * Turns an event log into graph nodes and edges.
 *
 * Pure and framework-agnostic — Vue Flow just renders what this returns, so
 * layout can be unit-tested without mounting a canvas.
 */

export const COLUMN_WIDTH = 220

/**
 * Card heights, fixed rather than measured.
 *
 * These used to be whatever the content happened to produce — a sweep of the
 * canvas found phase cards at 34, 38, 42, 60, 62 and 94px. Since every card in
 * a lane shared a top edge, their bottoms were ragged, which is most of what
 * made a row stop reading as a row. `PhaseNode` and `PendingPhaseNode` now pin
 * these two heights in CSS (`h-16` / `h-24`) and centre their content inside,
 * so the numbers here are true by construction instead of by measurement luck.
 *
 * A gated decide is the one card that earns extra room: it carries the
 * confidence and the reasoning teaser that make the gate legible without a
 * click.
 */
export const CARD_HEIGHT = 64
export const GATED_CARD_HEIGHT = 96

/** Clear space between a lane's cards and the rules either side of them. */
export const LANE_PADDING = 24

/** A lane's base height: the tallest card it can hold, plus padding on both
 *  sides, so every row divides the canvas at the same rhythm. */
export const ROW_HEIGHT = GATED_CARD_HEIGHT + LANE_PADDING * 2

/**
 * Vertical offset per superseded generation, stacked above the live row.
 *
 * Card plus a gap wide enough for the `Corrected` chip its supersedes edge
 * carries — that edge runs straight down between the two, so the space between
 * generations is something the label has to fit inside rather than slack.
 */
export const GENERATION_OFFSET = CARD_HEIGHT + 28

/**
 * Vertical offset per extra pass of the loop, stacked *below* the live row —
 * the mirror of `GENERATION_OFFSET`, which stacks superseded history above it.
 *
 * A compensating correction genuinely runs Perceive → Decide → Act → Observe a
 * second time, so the lane has two rows of cards rather than one long smear.
 * Above the row is what was replaced; below it is what happened next.
 */
export const CYCLE_OFFSET = CARD_HEIGHT + 28

/**
 * Which column a card sits in.
 *
 * The column is a property of the **phase**, not of the sequence. Those agreed
 * for as long as every vendor ran the loop exactly once, and `x` was computed
 * from `sequence` — until a compensating correction appended a second pass at
 * sequences 5–7 and put three cards to the right of a four-column header band.
 * `sequence` orders a chain that may now run the loop more than once; the
 * column names which step of the loop a card is.
 *
 * Note this is the formula the pending placeholders below already used, so
 * this makes two halves of one module agree rather than introducing anything.
 */
export function columnFor(phase: EventPhase): number {
  return PHASE_SEQUENCE.indexOf(phase)
}

/**
 * How many times the live path has been round the loop before this event.
 *
 * Cycle 0 is the original run; each compensation adds one. Counted by
 * completed `observe` steps rather than by sequence arithmetic, so it holds
 * however the numbering falls.
 */
export function cycleIndex(live: TraceEvent[], event: TraceEvent): number {
  let cycle = 0
  for (const candidate of live) {
    if (candidate.id === event.id) return cycle
    if (candidate.phase === 'observe') cycle += 1
  }
  return cycle
}

/** Total passes of the loop on a vendor's live path — at least one. */
export function cycleCount(live: TraceEvent[]): number {
  const observes = live.filter((e) => e.phase === 'observe').length
  const last = live[live.length - 1]
  // A trailing observe closes its own cycle rather than opening a new one.
  return Math.max(1, last?.phase === 'observe' ? observes : observes + 1)
}

/**
 * How far a card drops to sit on its row's centre line.
 *
 * Vue Flow positions from a node's top-left, so cards of different heights
 * sharing a `y` hang from a common ceiling. Offsetting each by half the
 * difference against the tallest card in the row centres them all on one axis
 * instead — which is what makes a lane read as a single row of steps rather
 * than a ragged shelf.
 */
export function cardCentreOffset(height: number): number {
  return (GATED_CARD_HEIGHT - height) / 2
}

/** A blocked decision renders taller — see `GATED_CARD_HEIGHT`. */
export function cardHeightFor(event: TraceEvent, superseded: boolean): number {
  return !superseded && event.phase === 'decide' && event.status === 'blocked'
    ? GATED_CARD_HEIGHT
    : CARD_HEIGHT
}

export interface GraphNode {
  id: string
  type: 'phase'
  position: { x: number; y: number }
  data: {
    event: TraceEvent
    superseded: boolean
    /** 0 = live, 1 = one correction back, and so on. */
    generation: number
    /** Which pass of the loop this card belongs to. 0 for a single run. */
    cycle: number
  }
}

/**
 * A phase the chain hasn't reached yet, drawn dimmed in its column.
 *
 * Without these, a run that stopped at its review gate renders as two cards
 * and two empty columns — indistinguishable from a graph that failed to load.
 * The placeholder says "not yet run", which is the whole point of a gate.
 */
export interface PendingNode {
  id: string
  type: 'pending'
  position: { x: number; y: number }
  data: {
    vendorId: string
    phase: EventPhase
    /** True when the chain is parked at a review gate rather than mid-flight. */
    gated: boolean
  }
}

/**
 * One vendor's horizontal band. Lanes differ in height when superseded
 * generations stack above the live row, so `y` accumulates rather than being
 * `row * ROW_HEIGHT`.
 */
export interface Lane {
  vendorId: string
  y: number
  height: number
  /** Superseded generations above the live row; drives the extra height. */
  generations: number
  /** Passes of the loop on the live path; extra ones stack below the row. */
  cycles: number
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  /**
   * `flow` follows execution; `supersedes` links an old event to its
   * replacement; `compensates` links a reversing act back to the act whose
   * effect it undoes; `pending` leads into a phase that hasn't run.
   */
  kind: 'flow' | 'supersedes' | 'compensates' | 'pending'
  animated?: boolean
}

export interface BuildGraphOptions {
  /**
   * Include superseded generations. **On by default** — a correction's branch
   * is the one thing this canvas shows that a table cannot, and defaulting it
   * off meant the graph's whole justification sat behind a checkbox.
   */
  showHistory?: boolean
}

export interface Graph {
  nodes: GraphNode[]
  /** Placeholders for phases the chain hasn't reached — never selectable. */
  pendingNodes: PendingNode[]
  edges: GraphEdge[]
  vendorIds: string[]
  lanes: Lane[]
}

/** True when a lane still has something worth looking at before the rest. */
export function vendorNeedsAttention(events: TraceEvent[], vendorId: string): boolean {
  const live = activePath(events, vendorId)
  const superseded = events.some((e) => e.vendorId === vendorId && e.supersededBy !== null)
  const clean =
    live.length === PHASE_SEQUENCE.length &&
    live.every((e) => e.status === 'done') &&
    !superseded
  return !clean
}

/**
 * Lane order and vertical offsets, without building any nodes.
 *
 * Split out so layout is assertable on its own, and so a caller can ask where
 * a vendor sits without paying for the whole graph.
 */
export function laneOffsets(
  events: TraceEvent[],
  { showHistory = true }: BuildGraphOptions = {},
): Lane[] {
  const vendorIds = [...new Set(events.map((e) => e.vendorId))]

  const draft = vendorIds.map((vendorId) => {
    const live = activePath(events, vendorId)
    const superseded = events.some((e) => e.vendorId === vendorId && e.supersededBy !== null)
    const generations = showHistory && superseded ? countGenerations(events, live) : 0

    return {
      vendorId,
      generations,
      cycles: cycleCount(live),
      attention: vendorNeedsAttention(events, vendorId),
    }
  })

  // Deviation first: a lane needing a human, or carrying a correction, is why
  // anyone opened this screen. Within each group, registry order stands — the
  // same order every other surface uses.
  const ordered = [
    ...draft.filter((l) => l.attention),
    ...draft.filter((l) => !l.attention),
  ]

  let y = 0
  return ordered.map((lane) => {
    const height =
      ROW_HEIGHT +
      lane.generations * GENERATION_OFFSET +
      (lane.cycles - 1) * CYCLE_OFFSET
    const positioned: Lane = {
      vendorId: lane.vendorId,
      // Top of cycle 0's content box: past the lane's own top padding, and
      // past whatever superseded generations stack above it. Extra cycles grow
      // downward from here, so `lane.y` keeps meaning what it did and the
      // components reading it need no change.
      y: y + LANE_PADDING + lane.generations * GENERATION_OFFSET,
      height,
      generations: lane.generations,
      cycles: lane.cycles,
    }
    y += height
    return positioned
  })
}

/** Longest `forkedFrom` ancestry behind any node on the live path. */
function countGenerations(events: TraceEvent[], live: TraceEvent[]): number {
  const byId = new Map(events.map((e) => [e.id, e]))
  let deepest = 0

  for (const anchor of live) {
    let current = anchor
    let depth = 0
    while (current.forkedFrom) {
      const previous = byId.get(current.forkedFrom)
      if (!previous) break
      depth += 1
      current = previous
    }
    deepest = Math.max(deepest, depth)
  }

  return deepest
}

/** Column order of the Perceive → Decide → Act → Observe cycle. */
export const PHASE_SEQUENCE: EventPhase[] = ['perceive', 'decide', 'act', 'observe']

export function buildGraph(events: TraceEvent[], options: BuildGraphOptions = {}): Graph {
  const { showHistory = true } = options
  const lanes = laneOffsets(events, { showHistory })
  const nodes: GraphNode[] = []
  const pendingNodes: PendingNode[] = []
  const edges: GraphEdge[] = []

  lanes.forEach((lane) => {
    const { vendorId, y } = lane
    const live = activePath(events, vendorId)

    for (const event of live) {
      nodes.push({
        id: event.id,
        type: 'phase',
        position: {
          x: columnFor(event.phase) * COLUMN_WIDTH,
          y:
            y +
            cycleIndex(live, event) * CYCLE_OFFSET +
            cardCentreOffset(cardHeightFor(event, false)),
        },
        data: { event, superseded: false, generation: 0, cycle: cycleIndex(live, event) },
      })
    }

    // Execution order along the live path — *within* a pass of the loop.
    //
    // Not across one. Columns only ever advance while a pass runs, so a target
    // that doesn't sit to the right of its source is the loop starting again —
    // and in this system the loop only ever starts again because a person
    // reached in. `flow` means execution caused the next step, and nothing the
    // first pass observed caused the operator to overrule it: the corrected
    // decision's antecedents are the decision it supersedes and the human who
    // wrote it, which the `supersedes` edge and the card's own `Operator` mark
    // already carry. Drawing it anyway asserted a loop that closed by itself.
    for (let i = 1; i < live.length; i++) {
      const from = live[i - 1]!
      const to = live[i]!
      if (columnFor(to.phase) <= columnFor(from.phase)) continue

      edges.push({
        id: `flow-${from.id}-${to.id}`,
        source: from.id,
        target: to.id,
        kind: 'flow',
      })
    }

    // A reversal, drawn back to the act it reverses.
    //
    // This edge is what keeps the lane honest. Superseding the decision leaves
    // the original act on the live path with no decision in front of it, so
    // the flow edges above read `perceive → act` — as if the perception caused
    // the revocation. The answer isn't to un-supersede a decision that no
    // longer stands; it's to draw the thing that actually explains the act's
    // fate, so "why was access cut, and what happened to it?" is answerable
    // from the canvas without opening anything.
    for (const event of live) {
      if (!event.compensates) continue
      edges.push({
        id: `compensates-${event.id}-${event.compensates}`,
        source: event.id,
        target: event.compensates,
        kind: 'compensates',
      })
    }

    // Phases the chain never reached, drawn dimmed so a gate reads as a
    // stopping point rather than a graph that failed to load.
    const last = live[live.length - 1]
    if (last) {
      let previousId = last.id

      const lastCycle = cycleIndex(live, last)

      for (const phase of PHASE_SEQUENCE.slice(columnFor(last.phase) + 1)) {
        const id = `pending-${vendorId}-${phase}`
        pendingNodes.push({
          id,
          type: 'pending',
          position: {
            x: columnFor(phase) * COLUMN_WIDTH,
            y: y + lastCycle * CYCLE_OFFSET + cardCentreOffset(CARD_HEIGHT),
          },
          data: { vendorId, phase, gated: last.status === 'blocked' },
        })
        edges.push({
          id: `pending-${previousId}-${id}`,
          source: previousId,
          target: id,
          kind: 'pending',
        })
        previousId = id
      }
    }

    if (!showHistory) return

    // Walk each live node's ancestry back through `forkedFrom`, stacking each
    // superseded generation above the row it replaced.
    const byId = new Map(events.map((e) => [e.id, e]))

    for (const anchor of live) {
      let current = anchor
      let generation = 0

      while (current.forkedFrom) {
        const previous = byId.get(current.forkedFrom)
        if (!previous) break

        generation += 1
        nodes.push({
          id: previous.id,
          type: 'phase',
          position: {
            x: columnFor(previous.phase) * COLUMN_WIDTH,
            y: y - generation * GENERATION_OFFSET + cardCentreOffset(CARD_HEIGHT),
          },
          data: { event: previous, superseded: true, generation, cycle: 0 },
        })

        edges.push({
          id: `supersedes-${previous.id}-${current.id}`,
          source: previous.id,
          target: current.id,
          kind: 'supersedes',
        })

        current = previous
      }
    }
  })

  return {
    nodes,
    pendingNodes,
    edges,
    vendorIds: lanes.map((l) => l.vendorId),
    lanes,
  }
}
