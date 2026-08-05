<script setup lang="ts">
import { Background } from '@vue-flow/background'
import { VueFlow } from '@vue-flow/core'
import type { TraceEvent } from '~~/shared/types/events'
import type { GraphEdge, GraphNode } from '~~/shared/utils/graph'
import { ROW_HEIGHT } from '~~/shared/utils/graph'

const props = defineProps<{
  nodes: GraphNode[]
  edges: GraphEdge[]
  vendorIds: string[]
  selectedId: string | null
}>()

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const flowNodes = computed(() =>
  props.nodes.map((n) => ({
    id: n.id,
    type: 'phase',
    position: n.position,
    data: n.data,
    selectable: true,
  })),
)

/**
 * Both edge kinds animate, but differently, so "this is running" (flow)
 * doesn't read as the same signal as "this was replaced" (supersedes):
 * flow gets a slow, solid marching line; supersedes stays dashed and grey.
 */
const flowEdges = computed(() =>
  props.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    animated: true,
    style:
      e.kind === 'supersedes'
        ? { strokeDasharray: '4 4', stroke: '#a1a1aa' }
        : { strokeDasharray: '6 3', animationDuration: '2.5s' },
  })),
)

/** Keyboard path to every node — the canvas itself isn't tab-navigable. */
const orderedNodes = computed(() =>
  [...props.nodes].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
  ),
)
</script>

<template>
  <div class="relative h-full">
    <!-- Vue Flow measures the DOM, so it can't render on the server. -->
    <ClientOnly>
      <VueFlow
        :nodes="flowNodes"
        :edges="flowEdges"
        :default-viewport="{ x: 40, y: 40, zoom: 0.85 }"
        :min-zoom="0.4"
        :max-zoom="1.5"
        fit-view-on-init
        class="h-full"
        @node-click="({ node }) => emit('select', node.data.event)"
      >
        <Background :gap="20" />

        <template #node-phase="nodeProps">
          <DebuggerPhaseNode
            :data="nodeProps.data"
            :selected="nodeProps.id === selectedId"
          />
        </template>
      </VueFlow>

      <!-- Server render and no-JS fallback: the same information, as a list. -->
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

    <!--
      Vue Flow's canvas is pointer-driven. This gives keyboard users an
      equivalent route to every node, including superseded ones.
    -->
    <!--
      Standalone, not nested in the sr-only nav below: a link inside a
      sr-only container stays clipped even on focus, so this needs its own
      focus-visible affordance to actually appear for keyboard users.
    -->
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

    <!-- Vendor labels, aligned to their rows. -->
    <div class="absolute left-0 top-0 pointer-events-none hidden md:block">
      <div
        v-for="(vendorId, i) in vendorIds"
        :key="vendorId"
        class="absolute text-[11px] font-mono text-muted whitespace-nowrap"
        :style="{ top: `${40 + i * ROW_HEIGHT * 0.85}px`, left: '8px' }"
      >
        {{ vendorId }}
      </div>
    </div>
  </div>
</template>
