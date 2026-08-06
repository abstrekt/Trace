import type { EventPhase, TraceEvent } from '../types/events'
import { activePath } from './events'

/**
 * Turns an event log into graph nodes and edges.
 *
 * Pure and framework-agnostic — Vue Flow just renders what this returns, so
 * layout can be unit-tested without mounting a canvas.
 */

export const COLUMN_WIDTH = 220
export const ROW_HEIGHT = 170
/** Vertical offset per superseded generation, stacked above the live row. */
export const GENERATION_OFFSET = 78

export interface GraphNode {
  id: string
  type: 'phase'
  position: { x: number; y: number }
  data: {
    event: TraceEvent
    superseded: boolean
    /** 0 = live, 1 = one correction back, and so on. */
    generation: number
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

export interface GraphEdge {
  id: string
  source: string
  target: string
  /**
   * `flow` follows execution; `supersedes` links an old event to its
   * replacement; `pending` leads into a phase that hasn't run.
   */
  kind: 'flow' | 'supersedes' | 'pending'
  animated?: boolean
}

export interface BuildGraphOptions {
  /** Include superseded generations. Off by default — the live path stays readable. */
  showHistory?: boolean
}

export interface Graph {
  nodes: GraphNode[]
  /** Placeholders for phases the chain hasn't reached — never selectable. */
  pendingNodes: PendingNode[]
  edges: GraphEdge[]
  vendorIds: string[]
}

/** Column order of the Perceive → Decide → Act → Observe cycle. */
export const PHASE_SEQUENCE: EventPhase[] = ['perceive', 'decide', 'act', 'observe']

export function buildGraph(
  events: TraceEvent[],
  { showHistory = false }: BuildGraphOptions = {},
): Graph {
  const vendorIds = [...new Set(events.map((e) => e.vendorId))]
  const nodes: GraphNode[] = []
  const pendingNodes: PendingNode[] = []
  const edges: GraphEdge[] = []

  vendorIds.forEach((vendorId, row) => {
    const y = row * ROW_HEIGHT
    const live = activePath(events, vendorId)

    for (const event of live) {
      nodes.push({
        id: event.id,
        type: 'phase',
        position: { x: (event.sequence - 1) * COLUMN_WIDTH, y },
        data: { event, superseded: false, generation: 0 },
      })
    }

    // Execution order along the live path.
    for (let i = 1; i < live.length; i++) {
      edges.push({
        id: `flow-${live[i - 1]!.id}-${live[i]!.id}`,
        source: live[i - 1]!.id,
        target: live[i]!.id,
        kind: 'flow',
      })
    }

    // Phases the chain never reached, drawn dimmed so a gate reads as a
    // stopping point rather than a graph that failed to load.
    const last = live[live.length - 1]
    if (last) {
      let previousId = last.id

      for (const phase of PHASE_SEQUENCE.slice(last.sequence)) {
        const id = `pending-${vendorId}-${phase}`
        pendingNodes.push({
          id,
          type: 'pending',
          position: { x: PHASE_SEQUENCE.indexOf(phase) * COLUMN_WIDTH, y },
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
            x: (previous.sequence - 1) * COLUMN_WIDTH,
            y: y - generation * GENERATION_OFFSET,
          },
          data: { event: previous, superseded: true, generation },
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

  return { nodes, pendingNodes, edges, vendorIds }
}
