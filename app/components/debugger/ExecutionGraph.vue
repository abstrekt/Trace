<script setup lang="ts">
import { Background } from '@vue-flow/background'
import { VueFlow, useVueFlow } from '@vue-flow/core'
import type { EventPhase } from '~~/shared/types/events'
import type { TraceEvent } from '~~/shared/types/events'
import type { GraphEdge, GraphNode, PendingNode } from '~~/shared/utils/graph'
import { COLUMN_WIDTH, ROW_HEIGHT } from '~~/shared/utils/graph'

const props = withDefaults(
  defineProps<{
    nodes: GraphNode[]
    /** Placeholders for un-run phases. Rendered, but never selectable. */
    pendingNodes?: PendingNode[]
    edges: GraphEdge[]
    vendorIds: string[]
    selectedId: string | null
    /** One-time pan/zoom to this node on load — not refired on manual selection. */
    focusNodeId?: string | null
    /**
     * Fit all nodes into view on load. Worth it for a whole run, which is
     * taller than its panel. A single vendor is one short row, so fitting it
     * just centres four cards in a sea of empty canvas — off by default there,
     * which leaves them at a readable zoom right under their column headers.
     */
    fitView?: boolean
  }>(),
  { fitView: true, pendingNodes: () => [] },
)

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const DEFAULT_ZOOM = 0.9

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
  })),
])

/** Animate flow edges only when the target step is actively running. */
const flowEdges = computed(() => {
  const nodeById = new Map(props.nodes.map((n) => [n.id, n]))

  return props.edges.map((e) => {
    const target = nodeById.get(e.target)
    const targetRunning = target?.data.event.status === 'running'
    const animated = e.kind === 'flow' && targetRunning

    return {
      id: e.id,
      source: e.source,
      target: e.target,
      animated,
      style:
        e.kind === 'supersedes'
          ? { strokeDasharray: '4 4', stroke: 'var(--ui-text-dimmed)' }
          : e.kind === 'pending'
            ? { strokeDasharray: '2 4', stroke: 'var(--ui-border)', opacity: 0.6 }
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

function rowRuleStyle(row: number) {
  // Sits just above the next row's cards, the way it always has.
  return { top: `${viewport.value.y - 16 + (row + 1) * ROW_HEIGHT * viewport.value.zoom}px` }
}

function vendorLabelStyle(row: number) {
  return { top: `${viewport.value.y + row * ROW_HEIGHT * viewport.value.zoom}px`, left: '8px' }
}
</script>

<template>
  <div class="relative h-full">
    <ClientOnly>
      <VueFlow
        :nodes="flowNodes"
        :edges="flowEdges"
        :default-viewport="{ x: 40, y: 56, zoom: DEFAULT_ZOOM }"
        :min-zoom="0.4"
        :max-zoom="1.5"
        :fit-view-on-init="fitView"
        class="h-full"
        @node-click="({ node }) => node.data.event && emit('select', node.data.event)"
      >
        <Background :gap="20" />
        <DebuggerGraphFocus v-if="focusNodeId" :node-id="focusNodeId" />

        <template #node-phase="nodeProps">
          <DebuggerPhaseNode
            :data="nodeProps.data"
            :selected="nodeProps.id === selectedId"
          />
        </template>

        <template #node-pending="nodeProps">
          <DebuggerPendingPhaseNode :data="nodeProps.data" />
        </template>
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

    <div
      class="absolute left-0 top-0 right-0 pointer-events-none hidden md:block z-[1]"
      aria-hidden="true"
    >
      <div
        v-for="(header, i) in PHASE_HEADERS"
        :key="header.phase"
        class="absolute top-3 flex items-center gap-1 text-[11px] font-medium text-muted uppercase tracking-wide"
        :style="phaseHeaderStyle(i)"
      >
        <UIcon :name="PHASE_ICON[header.phase]" class="size-3 shrink-0" />
        {{ header.label }}
      </div>
    </div>

    <!-- Row rules and vendor labels separate one vendor's chain from the next.
         With a single vendor there's nothing to separate it from, and the page
         header already names it — both would just be noise. -->
    <div
      v-if="vendorIds.length > 1"
      class="absolute inset-0 pointer-events-none hidden md:block"
      aria-hidden="true"
    >
      <div
        v-for="(_, i) in vendorIds"
        :key="i"
        class="absolute left-0 right-0 border-b border-default/50"
        :style="rowRuleStyle(i)"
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

    <div v-if="vendorIds.length > 1" class="absolute left-0 top-0 pointer-events-none hidden xl:block">
      <div
        v-for="(vendorId, i) in vendorIds"
        :key="vendorId"
        class="absolute text-[11px] font-mono text-muted whitespace-nowrap"
        :style="vendorLabelStyle(i)"
      >
        {{ vendorId }}
      </div>
    </div>
  </div>
</template>
