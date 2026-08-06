<script setup lang="ts">
import { Background } from '@vue-flow/background'
import { VueFlow, useVueFlow } from '@vue-flow/core'
import type { EventPhase } from '~~/shared/types/events'
import type { TraceEvent } from '~~/shared/types/events'
import type { GraphEdge, GraphNode, Lane, PendingNode } from '~~/shared/utils/graph'
import { COLUMN_WIDTH, GENERATION_OFFSET } from '~~/shared/utils/graph'
import { activePath } from '~~/shared/utils/events'
import { vendorById } from '~~/fixtures/vendors'

const props = withDefaults(
  defineProps<{
    nodes: GraphNode[]
    /** Placeholders for un-run phases. Rendered, but never selectable. */
    pendingNodes?: PendingNode[]
    edges: GraphEdge[]
    vendorIds: string[]
    /** Lane bands — where each vendor sits and how tall it is. */
    lanes?: Lane[]
    selectedId: string | null
    /** One-time pan/zoom to this node on load — not refired on manual selection. */
    focusNodeId?: string | null
    /** TaskPanel worklist — pans to the vendor's full lane on each click. */
    focusVendorRequest?: { vendorId: string; seq: number } | null
    /**
     * Fit all nodes into view on load.
     *
     * Deliberately **off** for a whole run. Fifteen lanes into a ~300px panel
     * needs a zoom around 0.15, which fits everything and renders none of it
     * legibly — and now that attention lanes sort to the top, the first screen
     * already holds the vendors worth looking at. Worth it for a single vendor
     * with history, where the stack is small and lands off-frame otherwise.
     */
    fitView?: boolean
    /** Session events — powers GraphControls focus-attention. */
    events?: TraceEvent[]
    /** Full controls on session page; zoom-only on vendor page graph fallback. */
    controlsVariant?: 'full' | 'zoom-only'
  }>(),
  {
    fitView: true,
    pendingNodes: () => [],
    lanes: () => [],
    controlsVariant: 'full',
  },
)

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const DEFAULT_ZOOM = 0.9

/**
 * Left gutter the lane labels sit in. They're pinned to the panel edge in
 * screen space — a frozen first column — so the canvas has to start clear of
 * them, or the first Perceive card lands underneath its own vendor's name.
 */
const LABEL_GUTTER = 170
const DEFAULT_VIEWPORT = { x: LABEL_GUTTER, y: 16, zoom: DEFAULT_ZOOM }

const graphPanelRef = ref<HTMLElement | null>(null)

const { onFocusIn, onFocusOut } = useGraphKeyboardNav({
  nodes: computed(() => props.nodes),
  selectedId: computed(() => props.selectedId),
  onSelectId(id) {
    const node = props.nodes.find((n) => n.id === id)
    if (node) emit('select', node.data.event)
  },
  containerRef: graphPanelRef,
})

const attentionNodeIds = computed(() => {
  if (!props.events?.length) return []
  const blockedVendorIds = new Set(
    [...new Set(props.events.map((e) => e.vendorId))].filter((vendorId) =>
      activePath(props.events!, vendorId).some((e) => e.status === 'blocked'),
    ),
  )
  return props.nodes
    .filter((n) => blockedVendorIds.has(n.data.event.vendorId))
    .map((n) => n.id)
})

const PHASE_HEADERS: { phase: EventPhase; label: string }[] = [
  { phase: 'perceive', label: 'Perceive' },
  { phase: 'decide', label: 'Decide' },
  { phase: 'act', label: 'Act' },
  { phase: 'observe', label: 'Observe' },
]

const flowNodes = computed(() => [
  ...props.nodes.map((n) => ({
    id: n.id,
    type: 'phase',
    position: n.position,
    data: n.data,
    selectable: true,
  })),
  ...props.pendingNodes.map((n) => ({
    id: n.id,
    type: 'pending',
    position: n.position,
    data: n.data,
    selectable: false,
    focusable: false,
    draggable: false,
  })),
])

const selectedVendorId = computed(() => {
  const node = props.nodes.find((n) => n.id === props.selectedId)
  return node?.data.event.vendorId ?? null
})

/** Animate flow edges only when the target step is actively running. */
function vendorIdForNodeId(id: string): string | null {
  const node = props.nodes.find((n) => n.id === id)
  if (node) return node.data.event.vendorId
  const pending = props.pendingNodes.find((n) => n.id === id)
  return pending?.data.vendorId ?? null
}

/** Stagger indices for lane-trail animation along the selected vendor's chain. */
const laneTrailMeta = computed(() => {
  const vendorId = selectedVendorId.value
  if (!vendorId) return new Map<string, { trailIndex: number; trailCount: number; variant: 'flow' | 'pending'; gated?: boolean }>()

  const xById = new Map<string, number>()
  for (const n of props.nodes) {
    if (n.data.event.vendorId === vendorId) xById.set(n.id, n.position.x)
  }
  for (const n of props.pendingNodes) {
    if (n.data.vendorId === vendorId) xById.set(n.id, n.position.x)
  }

  const chainEdges = props.edges
    .filter((e) => e.kind === 'flow' || e.kind === 'pending')
    .filter((e) => vendorIdForNodeId(e.source) === vendorId)
    .sort((a, b) => (xById.get(a.source) ?? 0) - (xById.get(b.source) ?? 0))

  const map = new Map<string, { trailIndex: number; trailCount: number; variant: 'flow' | 'pending'; gated?: boolean }>()
  chainEdges.forEach((e, i) => {
    const pendingTarget = props.pendingNodes.find((n) => n.id === e.target)
    map.set(e.id, {
      trailIndex: i,
      trailCount: chainEdges.length,
      variant: e.kind === 'pending' ? 'pending' : 'flow',
      gated: pendingTarget?.data.gated === true && pendingTarget?.data.phase === 'act',
    })
  })
  return map
})

const flowEdges = computed(() => {
  const nodeById = new Map(props.nodes.map((n) => [n.id, n]))
  const pendingById = new Map(props.pendingNodes.map((n) => [n.id, n]))

  return props.edges.map((e) => {
    const trailMeta = laneTrailMeta.value.get(e.id)
    if (trailMeta) {
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'lane-trail',
        data: trailMeta,
      }
    }

    const target = nodeById.get(e.target)
    const targetRunning = target?.data.event.status === 'running'
    const animated = e.kind === 'flow' && targetRunning
    const pendingTarget = pendingById.get(e.target)
    const gatedActPending =
      e.kind === 'pending'
      && pendingTarget?.data.gated === true
      && pendingTarget?.data.phase === 'act'

    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: e.kind === 'supersedes' ? 'supersedes' : undefined,
      animated,
      style:
        e.kind === 'supersedes'
          ? { strokeDasharray: '4 4', stroke: 'var(--ui-text-dimmed)' }
          : e.kind === 'pending'
            ? gatedActPending
              ? { strokeDasharray: '2 4', stroke: 'var(--ui-primary)' }
              : { strokeDasharray: '2 4', stroke: 'var(--ui-border)', opacity: 0.6 }
            : animated
              ? { strokeDasharray: '6 3', animationDuration: '2.5s' }
              : { stroke: 'var(--ui-border)' },
    }
  })
})

/** Keyboard path to every node — the canvas itself isn't tab-navigable. */
const orderedNodes = computed(() =>
  [...props.nodes].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
  ),
)

/** Un-run phases, listed after the steps that did run, in the same order. */
const orderedPending = computed(() =>
  [...props.pendingNodes].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
  ),
)

/**
 * Column headers, row rules and vendor labels are drawn over the canvas
 * rather than inside its transformed pane, so they have to track the live
 * viewport themselves. They used to assume `DEFAULT_ZOOM` — which holds only
 * until `fitView` picks its own zoom to fit five vendors, after which the
 * labels drifted far enough to sit against the wrong vendor's row. Reading
 * the real transform keeps them pinned to what they name, at any zoom or pan.
 */
const { viewport } = useVueFlow()

function phaseHeaderStyle(column: number) {
  return { left: `${viewport.value.x + column * COLUMN_WIDTH * viewport.value.zoom}px` }
}

/**
 * Lane bands, not fixed rows — a lane carrying two superseded generations is
 * taller than a single-card row, so the rule and the label have to read the
 * lane's own geometry rather than multiply a constant.
 */
function laneTop(lane: Lane) {
  return viewport.value.y + (lane.y - lane.generations * GENERATION_OFFSET) * viewport.value.zoom
}

function rowRuleStyle(lane: Lane) {
  return { top: `${laneTop(lane) + lane.height * viewport.value.zoom}px` }
}

function vendorLabelStyle(lane: Lane) {
  return { top: `${laneTop(lane) + 4}px`, left: '8px', maxWidth: `${LABEL_GUTTER - 24}px` }
}

function laneHighlightStyle(lane: Lane) {
  return {
    top: `${laneTop(lane)}px`,
    height: `${lane.height * viewport.value.zoom}px`,
  }
}

/** Match TaskPanel: live decide for the lane, preferring a blocked gate. */
function selectVendorLane(vendorId: string) {
  const vendorNodes = props.nodes.filter((n) => n.data.event.vendorId === vendorId)
  const liveDecides = vendorNodes.filter(
    (n) => n.data.event.phase === 'decide' && !n.data.superseded,
  )
  const blocked = liveDecides.find((n) => n.data.event.status === 'blocked')
  const decide = blocked ?? liveDecides[0]
  if (decide) emit('select', decide.data.event)
}

/** Display name, not the slug — `ledgerline-analytics` is an identifier, and
 *  every other surface in the app maps it. */
function vendorName(vendorId: string) {
  return vendorById(vendorId)?.name ?? vendorId
}

const fullscreen = defineModel<boolean>('fullscreen', { default: false })

function toggleFullscreen() {
  fullscreen.value = !fullscreen.value
}

function onFullscreenKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && fullscreen.value) {
    event.preventDefault()
    fullscreen.value = false
  }
}

onMounted(() => window.addEventListener('keydown', onFullscreenKeydown))
onUnmounted(() => window.removeEventListener('keydown', onFullscreenKeydown))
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
      class="relative h-9 shrink-0 overflow-hidden border-b border-default bg-default hidden md:block"
      aria-hidden="true"
    >
      <div
        v-for="(header, i) in PHASE_HEADERS"
        :key="header.phase"
        class="absolute top-2.5 flex items-center gap-1 text-xs font-medium text-muted uppercase tracking-wide whitespace-nowrap"
        :style="phaseHeaderStyle(i)"
      >
        <UIcon :name="PHASE_ICON[header.phase]" class="size-3 shrink-0" />
        {{ header.label }}
      </div>
    </div>

    <div
      ref="graphPanelRef"
      class="relative flex-1 min-h-0"
      tabindex="-1"
      @focusin="onFocusIn"
      @focusout="onFocusOut"
    >
    <ClientOnly>
      <VueFlow
        :nodes="flowNodes"
        :edges="flowEdges"
        :default-viewport="{ x: LABEL_GUTTER, y: 16, zoom: DEFAULT_ZOOM }"
        :min-zoom="0.3"
        :max-zoom="1.5"
        :fit-view-on-init="fitView"
        class="h-full"
        @node-click="({ node }) => emit('select', node.data.event)"
      >
        <Background :gap="20" />
        <DebuggerGraphFocus
          :node-id="focusNodeId"
          :vendor-focus-request="focusVendorRequest"
          :nodes="nodes"
          :pending-nodes="pendingNodes"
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

        <template #edge-supersedes="edgeProps">
          <DebuggerSupersedesEdge v-bind="edgeProps" />
        </template>

        <DebuggerGraphControls
          :nodes="nodes"
          :pending-nodes="pendingNodes"
          :selected-id="selectedId"
          :attention-node-ids="attentionNodeIds"
          :variant="controlsVariant"
          :default-viewport="DEFAULT_VIEWPORT"
          :fullscreen="fullscreen"
          @toggle-fullscreen="toggleFullscreen"
        />
      </VueFlow>

      <template #fallback>
        <ul class="p-4 space-y-1 text-sm">
          <li v-for="n in orderedNodes" :key="n.id">
            {{ n.data.event.vendorId }} · {{ n.data.event.phase }} —
            {{ n.data.event.status }}
            <span v-if="n.data.superseded">(superseded)</span>
          </li>
          <li v-for="n in orderedPending" :key="n.id" class="text-muted">
            {{ n.data.vendorId }} · {{ n.data.phase }} — not yet run
          </li>
        </ul>
      </template>
    </ClientOnly>

    <!-- Row rules and vendor labels separate one vendor's chain from the next.
         With a single vendor there's nothing to separate it from, and the page
         header already names it — both would just be noise. -->
    <div
      v-if="vendorIds.length > 1"
      class="absolute inset-0 pointer-events-none hidden md:block overflow-hidden"
      aria-hidden="true"
    >
      <div
        v-for="lane in lanes"
        v-show="lane.vendorId === selectedVendorId"
        :key="`highlight-${lane.vendorId}`"
        class="absolute left-0 right-0 bg-primary/5"
        :style="laneHighlightStyle(lane)"
      />
      <div
        v-for="lane in lanes"
        :key="lane.vendorId"
        class="absolute left-0 right-0 border-b border-default"
        :style="rowRuleStyle(lane)"
      />
    </div>

    <a
      href="#node-detail"
      class="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded focus:bg-primary focus:px-3 focus:py-1.5 focus:text-sm focus:text-inverted"
    >
      Skip the {{ orderedNodes.length + orderedPending.length }}-step graph list, go to
      selected step detail
    </a>

    <div class="sr-only">
      <h3>Execution graph, {{ vendorIds.length }} vendors</h3>
      <ul>
        <li v-for="n in orderedNodes" :key="n.id">
          <button type="button" @click="emit('select', n.data.event)">
            {{ n.data.event.vendorId }}, {{ n.data.event.phase }},
            {{ n.data.event.status }}
            <template v-if="n.data.superseded">, superseded</template>
          </button>
        </li>
        <!-- No button: there's no event behind an un-run phase to open. -->
        <li v-for="n in orderedPending" :key="n.id">
          {{ n.data.vendorId }}, {{ n.data.phase }}, not yet run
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
      class="absolute inset-0 pointer-events-none hidden md:block overflow-hidden"
    >
      <UTooltip
        v-for="lane in lanes"
        :key="lane.vendorId"
        :text="vendorName(lane.vendorId)"
      >
        <button
          type="button"
          class="absolute truncate rounded px-1.5 py-0.5 text-xs whitespace-nowrap pointer-events-auto cursor-pointer bg-default/90 hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="
            lane.vendorId === selectedVendorId
              ? 'bg-primary/10 font-semibold text-default'
              : 'bg-default/90 font-medium text-muted'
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
