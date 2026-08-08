<script setup lang="ts">
import { Background } from "@vue-flow/background";
import { MarkerType, VueFlow, useVueFlow } from "@vue-flow/core";
import type { EventPhase } from "~~/shared/types/events";
import type { TraceEvent } from "~~/shared/types/events";
import type {
  GraphEdge,
  GraphNode,
  Lane,
  PendingNode,
} from "~~/shared/utils/graph";
import {
  COLUMN_WIDTH,
  columnFor,
  edgeSpan,
  GENERATION_OFFSET,
  LANE_PADDING,
} from "~~/shared/utils/graph";
import { activePath } from "~~/shared/utils/events";
import { vendorById } from "~~/fixtures/vendors";

const props = withDefaults(
  defineProps<{
    nodes: GraphNode[];
    /** Placeholders for un-run phases. Rendered, but never selectable. */
    pendingNodes?: PendingNode[];
    edges: GraphEdge[];
    vendorIds: string[];
    /** Lane bands — where each vendor sits and how tall it is. */
    lanes?: Lane[];
    selectedId: string | null;
    /** One-time pan/zoom to this node on load — not refired on manual selection. */
    focusNodeId?: string | null;
    /** Worklist selection — pans to the vendor's full lane on each click. */
    focusVendorRequest?: { vendorId: string; seq: number } | null;
    /**
     * Fit all nodes into view on load.
     *
     * Deliberately **off** for a whole run. Fifteen lanes into a ~300px panel
     * needs a zoom around 0.15, which fits everything and renders none of it
     * legibly — and now that attention lanes sort to the top, the first screen
     * already holds the vendors worth looking at. Worth it for a single vendor
     * with history, where the stack is small and lands off-frame otherwise.
     */
    fitView?: boolean;
    /** Session events — powers GraphControls focus-attention. */
    events?: TraceEvent[];
  }>(),
  {
    fitView: true,
    pendingNodes: () => [],
    lanes: () => [],
  },
);

const emit = defineEmits<{ select: [event: TraceEvent]; reset: [] }>();

/**
 * Nothing to draw.
 *
 * The worklist has always answered a filter that matches nothing with a
 * sentence and a way out; the canvas answered it with a blank dot grid, which
 * is indistinguishable from the render failure the pending placeholders exist
 * to rule out. Same filter model drives both, so they should fail the same way.
 */
const isEmpty = computed(
  () => props.nodes.length === 0 && props.pendingNodes.length === 0,
);

/**
 * Cards render at the size they were authored at.
 *
 * This was 0.9, which is a 10% reduction applied to type that is already the
 * smallest on the page — `text-xs` at 0.9 is under 11px, and the centre column
 * is where the graph is *usually* read, not the fullscreen overlay. At 1 the
 * card is its own 180×64, `truncate` cuts a few characters later, and the two
 * gated lines are legible without leaning in.
 *
 * It costs horizontal reach: four columns plus the label gutter want ~1050px
 * of panel, so Observe sits off the right edge of a narrow centre column until
 * you pan or go fullscreen. That was already true at 0.9 (~960px), and reading
 * the cards you can see beats fitting in one more you can't.
 */
const DEFAULT_ZOOM = 1;

/**
 * Left gutter the lane labels sit in. They're pinned to the panel edge in
 * screen space — a frozen first column — so the canvas has to start clear of
 * them, or the first Perceive card lands underneath its own vendor's name.
 */
const LABEL_GUTTER = 170;
const DEFAULT_VIEWPORT = { x: LABEL_GUTTER, y: 16, zoom: DEFAULT_ZOOM };

const graphPanelRef = ref<HTMLElement | null>(null);

const { onFocusIn, onFocusOut } = useGraphKeyboardNav({
  nodes: computed(() => props.nodes),
  selectedId: computed(() => props.selectedId),
  onSelectId(id) {
    const node = props.nodes.find((n) => n.id === id);
    if (node) emit("select", node.data.event);
  },
  containerRef: graphPanelRef,
});

const attentionNodeIds = computed(() => {
  if (!props.events?.length) return [];
  const blockedVendorIds = new Set(
    [...new Set(props.events.map((e) => e.vendorId))].filter((vendorId) =>
      activePath(props.events!, vendorId).some((e) => e.status === "blocked"),
    ),
  );
  return props.nodes
    .filter((n) => blockedVendorIds.has(n.data.event.vendorId))
    .map((n) => n.id);
});

const PHASE_HEADERS: { phase: EventPhase; label: string }[] = [
  { phase: "perceive", label: "Perceive" },
  { phase: "decide", label: "Decide" },
  { phase: "act", label: "Act" },
  { phase: "observe", label: "Observe" },
];

const flowNodes = computed(() => [
  ...props.nodes.map((n) => ({
    id: n.id,
    type: "phase",
    position: n.position,
    data: n.data,
    selectable: true,
    // Lift the selected card so its outer outline isn't clipped by neighbors.
    zIndex: n.id === props.selectedId ? 10 : 0,
  })),
  ...props.pendingNodes.map((n) => ({
    id: n.id,
    type: "pending",
    position: n.position,
    data: n.data,
    selectable: false,
    focusable: false,
    draggable: false,
  })),
]);

const selectedVendorId = computed(() => {
  const node = props.nodes.find((n) => n.id === props.selectedId);
  return node?.data.event.vendorId ?? null;
});

/** Node lookup, built once per node change rather than per consumer. */
const nodeById = computed(() => new Map(props.nodes.map((n) => [n.id, n])));

interface LaneTrailMeta {
  /** Where this edge's slice of the sweep begins, as a fraction of it. */
  trailStart: number;
  /** How much of the sweep this edge takes — its share of the chain's length. */
  trailSpan: number;
  variant: "flow" | "pending";
}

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
 * Walked backwards from the vendor's newest step through incoming `flow` edges,
 * then reversed, then extended forwards through any pending placeholders. On a
 * clean vendor that is the whole chain. On a corrected one it is only the branch
 * that survived: the marker runs `perceive → decide (Operator) → act → observe`
 * and leaves the superseded pass alone.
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
  if (!vendorId || !props.events?.length) return map;

  const live = activePath(props.events, vendorId);
  const chain: { edge: GraphEdge; span: number }[] = [];

  const seen = new Set<string>();
  let current = live[live.length - 1]?.id;
  while (current && !seen.has(current)) {
    seen.add(current);
    const incoming = props.edges.find(
      (e) => e.kind === "flow" && e.target === current,
    );
    if (!incoming) break;
    chain.unshift({ edge: incoming, span: spanOf(incoming) });
    current = incoming.source;
  }

  const vendorPending = props.pendingNodes
    .filter((n) => n.data.vendorId === vendorId)
    .sort((a, b) => columnFor(a.data.phase) - columnFor(b.data.phase));

  let previous = live[live.length - 1];
  if (previous) {
    let previousPhase = previous.phase;
    let previousId: string = previous.id;
    for (const pending of vendorPending) {
      const edge = props.edges.find(
        (e) => e.id === `pending-${previousId}-${pending.id}`,
      );
      if (edge) {
        chain.push({ edge, span: edgeSpan(previousPhase, pending.data.phase) });
        previousPhase = pending.data.phase;
        previousId = pending.id;
      }
    }
  }

  const total = chain.reduce((sum, link) => sum + link.span, 0);
  if (total === 0) return map;

  let travelled = 0;
  for (const { edge, span } of chain) {
    map.set(edge.id, {
      trailStart: travelled / total,
      trailSpan: span / total,
      variant: edge.kind === "pending" ? "pending" : "flow",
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
  props.edges.map((e) => {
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

/** Keyboard path to every node — the canvas itself isn't tab-navigable. */
const orderedNodes = computed(() =>
  [...props.nodes].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
  ),
);

/** Un-run phases, listed after the steps that did run, in the same order. */
const orderedPending = computed(() =>
  [...props.pendingNodes].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
  ),
);

/**
 * Column headers, row rules and vendor labels are drawn over the canvas
 * rather than inside its transformed pane, so they have to track the live
 * viewport themselves. They used to assume `DEFAULT_ZOOM` — which holds only
 * until `fitView` picks its own zoom to fit five vendors, after which the
 * labels drifted far enough to sit against the wrong vendor's row. Reading
 * the real transform keeps them pinned to what they name, at any zoom or pan.
 */
const { viewport } = useVueFlow();

function phaseHeaderStyle(column: number) {
  return {
    left: `${viewport.value.x + column * COLUMN_WIDTH * viewport.value.zoom}px`,
  };
}

/**
 * Lane bands, not fixed rows — a lane carrying two superseded generations is
 * taller than a single-card row, so the rule and the label have to read the
 * lane's own geometry rather than multiply a constant.
 */
function laneTop(lane: Lane) {
  const contentTop =
    lane.y - lane.generations * GENERATION_OFFSET - LANE_PADDING;
  return viewport.value.y + contentTop * viewport.value.zoom;
}

function rowRuleStyle(lane: Lane) {
  return { top: `${laneTop(lane) + lane.height * viewport.value.zoom}px` };
}

function vendorLabelStyle(lane: Lane) {
  return {
    top: `${laneTop(lane) + 4}px`,
    left: "8px",
    maxWidth: `${LABEL_GUTTER - 24}px`,
  };
}

function laneHighlightStyle(lane: Lane) {
  return {
    top: `${laneTop(lane)}px`,
    height: `${lane.height * viewport.value.zoom}px`,
  };
}

/** Match the worklist: live decide for the lane, preferring a blocked gate. */
function selectVendorLane(vendorId: string) {
  const vendorNodes = props.nodes.filter(
    (n) => n.data.event.vendorId === vendorId,
  );
  const liveDecides = vendorNodes.filter(
    (n) => n.data.event.phase === "decide" && !n.data.superseded,
  );
  const blocked = liveDecides.find((n) => n.data.event.status === "blocked");
  const decide = blocked ?? liveDecides[0];
  if (decide) emit("select", decide.data.event);
}

/** Display name, not the slug — `ledgerline-analytics` is an identifier, and
 *  every other surface in the app maps it. */
function vendorName(vendorId: string) {
  return vendorById(vendorId)?.name ?? vendorId;
}

const fullscreen = defineModel<boolean>("fullscreen", { default: false });

function toggleFullscreen() {
  fullscreen.value = !fullscreen.value;
}

function onFullscreenKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && fullscreen.value) {
    event.preventDefault();
    fullscreen.value = false;
  }
}

onMounted(() => window.addEventListener("keydown", onFullscreenKeydown));
onUnmounted(() => window.removeEventListener("keydown", onFullscreenKeydown));
</script>

<template>
  <div class="h-full flex flex-col">
    <!--
      The phase headers are a real bar above the canvas, not an overlay on it.
      As an overlay they hid whatever sat in the top ~36px — most visibly the
      oldest superseded generation, since those stack upward. Owning their own
      strip means nothing can slide under them. They still track `viewport.x`,
      so they stay over their columns through a horizontal pan.
    -->
    <div
      class="relative h-10 shrink-0 overflow-hidden border-b border-default bg-default hidden md:block"
    >
      <div
        v-for="(header, i) in PHASE_HEADERS"
        :key="header.phase"
        class="absolute top-3 flex items-center gap-1 text-xs font-medium text-muted uppercase tracking-wide whitespace-nowrap"
        :style="phaseHeaderStyle(i)"
        aria-hidden="true"
      >
        <!--
          The icon takes the phase hue, the label stays muted. This header is
          the only place the four hues are named, so it's what turns a tinted
          rail into something readable rather than decorative — and inking the
          glyph alone keeps the strip from becoming four coloured words.
        -->
        <UIcon
          :name="PHASE_ICON[header.phase]"
          class="size-3 shrink-0"
          :class="PHASE_TONE[header.phase]"
        />
        {{ header.label }}
      </div>
    </div>

    <div
      ref="graphPanelRef"
      class="relative flex-1 min-h-0 bg-canvas"
      tabindex="-1"
      @focusin="onFocusIn"
      @focusout="onFocusOut"
    >
      <!-- Lane band + row rules sit *behind* Vue Flow — when this overlay was
         after the canvas, the solid selection fill painted over the phase cards
         in the selected row and washed them out entirely. -->
      <div
        v-if="vendorIds.length > 1"
        class="absolute inset-0 z-0 pointer-events-none hidden md:block overflow-hidden"
        aria-hidden="true"
      >
        <div
          v-for="lane in lanes"
          v-show="lane.vendorId === selectedVendorId"
          :key="`highlight-${lane.vendorId}`"
          class="absolute left-0 right-0 graph-lane-selected"
          :style="laneHighlightStyle(lane)"
        />
        <div
          v-for="lane in lanes"
          :key="lane.vendorId"
          class="absolute left-0 right-0 border-b border-default"
          :style="rowRuleStyle(lane)"
        />
      </div>

      <!-- Same answer the worklist gives, in the same words. -->
      <div
        v-if="isEmpty"
        class="absolute inset-0 z-10 flex items-center justify-center p-6"
        data-testid="graph-empty"
      >
        <div class="max-w-64 space-y-2 text-center">
          <UIcon
            name="i-lucide-search-x"
            class="size-5 text-muted"
            aria-hidden="true"
          />
          <p class="text-sm text-muted">No vendors match these filters.</p>
          <UButton
            size="xs"
            variant="subtle"
            color="neutral"
            data-testid="graph-empty-clear-filters"
            @click="emit('reset')"
          >
            Clear filters
          </UButton>
        </div>
      </div>

      <ClientOnly v-else>
        <VueFlow
          :nodes="flowNodes"
          :edges="flowEdges"
          :default-viewport="DEFAULT_VIEWPORT"
          :nodes-connectable="false"
          :min-zoom="0.5"
          :max-zoom="1.5"
          :fit-view-on-init="fitView"
          class="relative z-10 h-full"
          @node-click="({ node }) => emit('select', node.data.event)"
        >
          <!--
          Pitch unchanged (`Graph de-cluttered` left it alone deliberately);
          only the ink is. The dot now comes from a token so it can sit at the
          same remove from the canvas in both colour modes — Vue Flow's default
          `#81818a` was a mid-grey chosen for neither of ours, and on the darker
          ground the grid now sits on it read as static rather than as texture.
        -->
          <Background :gap="20" :size="1.2" color="var(--graph-dot)" />
          <DebuggerGraphFocus
            :node-id="focusNodeId"
            :vendor-focus-request="focusVendorRequest"
            :nodes="nodes"
            :pending-nodes="pendingNodes"
            :min-viewport-x="LABEL_GUTTER"
          />

          <template #node-phase="nodeProps">
            <DebuggerPhaseNode
              :data="nodeProps.data"
              :selected="nodeProps.id === selectedId"
            />
          </template>

          <template #node-pending="nodeProps">
            <DebuggerPendingPhaseNode :data="nodeProps.data" />
          </template>

          <template #edge-lane-trail="edgeProps">
            <DebuggerLaneTrailEdge v-bind="edgeProps" />
          </template>

          <template #edge-compensates="edgeProps">
            <DebuggerCompensatesEdge v-bind="edgeProps" />
          </template>
          <template #edge-supersedes="edgeProps">
            <DebuggerSupersedesEdge v-bind="edgeProps" />
          </template>

          <DebuggerGraphControls
            :nodes="nodes"
            :pending-nodes="pendingNodes"
            :selected-id="selectedId"
            :attention-node-ids="attentionNodeIds"
            :fullscreen="fullscreen"
            @toggle-fullscreen="toggleFullscreen"
          />
        </VueFlow>

        <template #fallback>
          <ul class="p-4 space-y-1 text-sm">
            <li v-for="n in orderedNodes" :key="n.id">
              {{ vendorName(n.data.event.vendorId) }} ·
              {{ n.data.event.phase }} —
              {{ n.data.event.status }}
              <span v-if="n.data.superseded">(superseded)</span>
            </li>
            <li v-for="n in orderedPending" :key="n.id" class="text-muted">
              {{ vendorName(n.data.vendorId) }} · {{ n.data.phase }} — not yet
              run
            </li>
          </ul>
        </template>
      </ClientOnly>

      <a
        v-if="!isEmpty"
        href="#node-detail"
        class="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded focus:bg-primary focus:px-3 focus:py-1.5 focus:text-sm focus:text-inverted"
      >
        Skip the {{ orderedNodes.length + orderedPending.length }}-step graph
        list, go to selected step detail
      </a>

      <!--
        The keyboard and screen-reader path through the canvas. It names
        vendors the way every visual surface does — it used to read out
        `ledgerline-analytics`, which is a storage key, so the non-visual path
        was strictly the worse one.
      -->
      <div class="sr-only">
        <h3>Execution graph, {{ vendorIds.length }} vendors</h3>
        <p v-if="isEmpty">No vendors match these filters.</p>
        <ul v-else>
          <li v-for="n in orderedNodes" :key="n.id">
            <button type="button" @click="emit('select', n.data.event)">
              {{ vendorName(n.data.event.vendorId) }}, {{ n.data.event.phase }},
              {{ n.data.event.status }}
              <template v-if="n.data.superseded">, superseded</template>
            </button>
          </li>
          <!-- No button: there's no event behind an un-run phase to open. -->
          <li v-for="n in orderedPending" :key="n.id">
            {{ vendorName(n.data.vendorId) }}, {{ n.data.phase }}, not yet run
          </li>
        </ul>
      </div>

      <!--
      Always on, not `xl:` only — below that breakpoint this was fifteen
      identical unlabelled bands. The chip's own background keeps the name off
      the dot grid, the way the cards now are.
    -->
      <div
        v-if="vendorIds.length > 1"
        class="absolute inset-0 z-20 pointer-events-none hidden md:block overflow-hidden"
      >
        <UTooltip
          v-for="lane in lanes"
          :key="lane.vendorId"
          :text="vendorName(lane.vendorId)"
        >
          <button
            type="button"
            class="absolute truncate rounded border px-1.5 py-0.5 text-xs whitespace-nowrap pointer-events-auto cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="
              lane.vendorId === selectedVendorId
                ? 'graph-vendor-label-selected font-semibold'
                : 'border-transparent bg-default font-medium text-muted hover:bg-elevated'
            "
            :style="vendorLabelStyle(lane)"
            :aria-label="`Select ${vendorName(lane.vendorId)}`"
            @click="selectVendorLane(lane.vendorId)"
          >
            {{ vendorName(lane.vendorId) }}
          </button>
        </UTooltip>
      </div>
    </div>
  </div>
</template>
