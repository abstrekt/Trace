import { MarkerType } from "@vue-flow/core";
import type { Ref } from "vue";
import type { TraceEvent } from "~~/shared/types/events";
import type { GraphEdge, GraphNode } from "~~/shared/utils/graph";
import { edgeSpan } from "~~/shared/utils/graph";
import { activePath } from "~~/shared/utils/events";

interface LaneTrailMeta {
  /** Where this edge's slice of the sweep begins, as a fraction of it. */
  trailStart: number;
  /** How much of the sweep this edge takes — its share of the chain's length. */
  trailSpan: number;
}

/**
 * Edge styling for the execution canvas — the lane-trail sweep and the
 * per-edge stroke/arrow/dash treatment by kind. Kept separate from
 * `ExecutionGraph.vue`'s node/layout concerns since it's a self-contained
 * "given nodes + edges + selection, style the edges" computation.
 */
export function useGraphEdgeStyling(props: {
  nodes: Ref<GraphNode[]>;
  edges: Ref<GraphEdge[]>;
  events: Ref<TraceEvent[] | undefined>;
  selectedId: Ref<string | null>;
}) {
  /** Node lookup, built once per node change rather than per consumer. */
  const nodeById = computed(
    () => new Map(props.nodes.value.map((n) => [n.id, n])),
  );

  const selectedVendorId = computed(() => {
    const node = props.nodes.value.find((n) => n.id === props.selectedId.value);
    return node?.data.event.vendorId ?? null;
  });

  /** How long an edge is on the canvas, from the two nodes it joins. */
  function spanOf(edge: GraphEdge): number {
    const source = nodeById.value.get(edge.source);
    const target = nodeById.value.get(edge.target);
    if (!source || !target) return 0;
    return edgeSpan(
      source.data.event.phase,
      target.data.event.phase,
      Math.abs(target.data.cycle - source.data.cycle),
    );
  }

  /**
   * Each edge's slice of one sweep along **the flow that stands**.
   *
   * Walked backwards from the vendor's newest step through incoming `flow`
   * edges, then reversed. On a clean vendor that is the whole chain. On a
   * corrected one it is only the branch that survived: the marker runs
   * `perceive → decide (Operator) → act → observe` and leaves the superseded
   * pass alone.
   *
   * Deliberately stops at the last step that actually ran — it doesn't extend
   * into the dashed `pending` edges ahead of it. Those phases haven't happened
   * yet, and a comet sweeping through them read as work already under way
   * rather than as the placeholder it is.
   *
   * Walking the live path pairwise instead — what this did — swept every edge in
   * the lane, so a corrected vendor's marker traced the run it had *replaced* as
   * well as the one that replaced it, and the animation stopped meaning "this is
   * where the work currently is". Walking back from the tail can only ever
   * produce one route, and it is the current one by construction.
   *
   * Sliced **by length, not by count**. An equal share each meant the comet took
   * as long to cross a 40px hop as a 260px one — six times the speed on the long
   * edge — so length shares make the marker travel at one speed and the sweep
   * still take `LANE_TRAIL_DURATION`.
   */
  const laneTrailMeta = computed(() => {
    const map = new Map<string, LaneTrailMeta>();
    const vendorId = selectedVendorId.value;
    const events = props.events.value;
    if (!vendorId || !events?.length) return map;

    const live = activePath(events, vendorId);
    const chain: { edge: GraphEdge; span: number }[] = [];

    const seen = new Set<string>();
    let current = live[live.length - 1]?.id;
    while (current && !seen.has(current)) {
      seen.add(current);
      const incoming = props.edges.value.find(
        (e) => e.kind === "flow" && e.target === current,
      );
      if (!incoming) break;
      chain.unshift({ edge: incoming, span: spanOf(incoming) });
      current = incoming.source;
    }

    const total = chain.reduce((sum, link) => sum + link.span, 0);
    if (total === 0) return map;

    let travelled = 0;
    for (const { edge, span } of chain) {
      map.set(edge.id, {
        trailStart: travelled / total,
        trailSpan: span / total,
      });
      travelled += span;
    }
    return map;
  });

  /**
   * Every edge, styled — and deliberately independent of `selectedId`.
   *
   * The trail used to be applied inside this map, which made a click on any node
   * rebuild all sixty edge objects with fresh identities and re-diff the whole
   * canvas. Selection is layered on separately in `flowEdges` below.
   */
  const baseFlowEdges = computed(() =>
    props.edges.value.map((e) => {
      const target = nodeById.value.get(e.target);
      const targetRunning = target?.data.event.status === "running";
      const animated = e.kind === "flow" && targetRunning;

      const supersedes = e.kind === "supersedes";
      const compensates = e.kind === "compensates";
      // Both lineage edges run vertically between rows rather than along the
      // phase columns — one up to what was replaced, one up to what was undone.
      const vertical = supersedes || compensates;

      // The two lineage strokes keep their own colours — `Reverses` amber,
      // `Corrected` dimmed. Everything else is the canvas's pale blue, which is
      // the point: those two are separated from the default chrome precisely
      // because they say something the flow edges don't.
      const stroke = compensates
        ? "var(--ui-warning)"
        : supersedes
          ? "var(--ui-text-dimmed)"
          : "var(--graph-edge)";

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        // Orthogonal with rounded corners, not a bezier.
        //
        // Every edge that stays in its row is now a dead-straight rule from one
        // card's terminal to the next's, and the two that change row — the fork
        // down to a corrected decision, the reversal back up to the act it
        // undoes — turn a right angle instead of bowing through the lane. A
        // bezier's belly is what made those two read as *drifting* somewhere
        // rather than routing to a specific card, and it's the single biggest
        // difference between this canvas and an n8n one.
        type: supersedes
          ? "supersedes"
          : compensates
            ? "compensates"
            : "smoothstep",
        pathOptions: { borderRadius: 12 },
        // A generation sits directly above the step that replaced it, so its
        // edge is vertical. A compensating act sits directly below the act it
        // reverses, so its edge runs the other way. Everything else runs along
        // the phase columns.
        sourceHandle: vertical ? (compensates ? "top" : "bottom") : "right",
        targetHandle: vertical ? (compensates ? "bottom" : "top") : "left",
        animated,
        // Direction, stated. Perceive→Decide→Act→Observe is left-to-right and
        // needs no arrow to be read, but the fork and the reversal don't run
        // with the grain, and an unarrowed line between two cards doesn't say
        // which one caused the other. Sized in stroke units, so it stays in
        // proportion to the 1.5px line rather than swallowing the terminal dot.
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 12,
          height: 12,
          color: stroke,
        },
        style:
          e.kind === "compensates"
            ? { strokeDasharray: "4 4", stroke, strokeWidth: 1.5 }
            : e.kind === "supersedes"
              ? { strokeDasharray: "4 4", stroke, strokeWidth: 1.5 }
              : e.kind === "pending"
                ? { strokeDasharray: "2 4", stroke, strokeWidth: 1.5 }
                : animated
                  ? {
                      strokeDasharray: "6 3",
                      stroke,
                      strokeWidth: 1.5,
                      animationDuration: "2.5s",
                    }
                  : { stroke, strokeWidth: 1.5 },
      };
    }),
  );

  /**
   * The selected lane's edges swapped for their animated variant.
   *
   * Every edge outside that lane is passed through by *reference*, so Vue Flow
   * only re-renders the three or four that actually changed. `animated` rides
   * along so selecting a mid-flight vendor doesn't drop the running-step dash —
   * which is exactly the vendor whose progress you're watching.
   */
  const flowEdges = computed(() => {
    const trail = laneTrailMeta.value;
    if (trail.size === 0) return baseFlowEdges.value;

    return baseFlowEdges.value.map((e) => {
      const meta = trail.get(e.id);
      if (!meta) return e;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: "lane-trail",
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
        animated: e.animated,
        // Carried across so the selected lane doesn't lose its arrowheads — the
        // trail replaces how an edge is *lit*, not what it says.
        markerEnd: e.markerEnd,
        data: { ...meta },
      };
    });
  });

  return { flowEdges, selectedVendorId };
}
