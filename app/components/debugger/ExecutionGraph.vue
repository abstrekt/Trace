<script setup lang="ts">
import { Background } from '@vue-flow/background'
import { VueFlow } from '@vue-flow/core'
import type { EventPhase } from '~~/shared/types/events'
import type { TraceEvent } from '~~/shared/types/events'
import type { GraphEdge, GraphNode } from '~~/shared/utils/graph'
import { COLUMN_WIDTH, ROW_HEIGHT } from '~~/shared/utils/graph'

const props = defineProps<{
  nodes: GraphNode[]
  edges: GraphEdge[]
  vendorIds: string[]
  selectedId: string | null
  /** One-time pan/zoom to this node on load — not refired on manual selection. */
  focusNodeId?: string | null
}>()

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const DEFAULT_ZOOM = 0.9

const PHASE_HEADERS: { phase: EventPhase; label: string }[] = [
  { phase: 'perceive', label: 'Perceive' },
  { phase: 'decide', label: 'Decide' },
  { phase: 'act', label: 'Act' },
  { phase: 'observe', label: 'Observe' },
]

const flowNodes = computed(() =>
  props.nodes.map((n) => ({
    id: n.id,
    type: 'phase',
    position: n.position,
    data: n.data,
    selectable: true,
  })),
)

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
        fit-view-on-init
        class="h-full"
        @node-click="({ node }) => emit('select', node.data.event)"
      >
        <Background :gap="20" />
        <DebuggerGraphFocus v-if="focusNodeId" :node-id="focusNodeId" />

        <template #node-phase="nodeProps">
          <DebuggerPhaseNode
            :data="nodeProps.data"
            :selected="nodeProps.id === selectedId"
          />
        </template>
      </VueFlow>

      <template #fallback>
        <ul class="p-4 space-y-1 text-sm">
          <li v-for="n in orderedNodes" :key="n.id">
            {{ n.data.event.vendorId }} · {{ n.data.event.phase }} —
            {{ n.data.event.status }}
            <span v-if="n.data.superseded">(superseded)</span>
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
        class="absolute flex items-center gap-1 text-[11px] font-medium text-muted uppercase tracking-wide"
        :style="{ left: `${40 + i * COLUMN_WIDTH * DEFAULT_ZOOM}px`, top: '12px' }"
      >
        <UIcon :name="PHASE_ICON[header.phase]" class="size-3 shrink-0" />
        {{ header.label }}
      </div>
    </div>

    <div class="absolute inset-0 pointer-events-none hidden md:block" aria-hidden="true">
      <div
        v-for="(_, i) in vendorIds"
        :key="i"
        class="absolute left-0 right-0 border-b border-default/50"
        :style="{ top: `${40 + (i + 1) * ROW_HEIGHT * DEFAULT_ZOOM}px` }"
      />
    </div>

    <a
      href="#node-detail"
      class="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded focus:bg-primary focus:px-3 focus:py-1.5 focus:text-sm focus:text-inverted"
    >
      Skip the {{ orderedNodes.length }}-step graph list, go to selected step detail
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
      </ul>
    </div>

    <div class="absolute left-0 top-0 pointer-events-none hidden xl:block">
      <div
        v-for="(vendorId, i) in vendorIds"
        :key="vendorId"
        class="absolute text-[11px] font-mono text-muted whitespace-nowrap"
        :style="{ top: `${56 + i * ROW_HEIGHT * DEFAULT_ZOOM}px`, left: '8px' }"
      >
        {{ vendorId }}
      </div>
    </div>
  </div>
</template>
