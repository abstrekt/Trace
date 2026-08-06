<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { GraphNode, PendingNode } from '~~/shared/utils/graph'

const props = withDefaults(
  defineProps<{
    nodes: GraphNode[]
    pendingNodes?: PendingNode[]
    selectedId: string | null
    /** Live nodes on vendors parked at the review gate — for "focus attention". */
    attentionNodeIds?: string[]
    variant?: 'full' | 'zoom-only'
    defaultViewport?: { x: number; y: number; zoom: number }
    fullscreen?: boolean
  }>(),
  {
    pendingNodes: () => [],
    attentionNodeIds: () => [],
    variant: 'full',
    defaultViewport: () => ({ x: 170, y: 16, zoom: 0.9 }),
    fullscreen: false,
  },
)

const emit = defineEmits<{ 'toggle-fullscreen': [] }>()

const { zoomIn, zoomOut, fitView, setViewport, setNodes } = useVueFlow()

const layoutById = computed(() => {
  const map = new Map<string, { x: number; y: number }>()
  for (const n of props.nodes) map.set(n.id, n.position)
  for (const n of props.pendingNodes) map.set(n.id, n.position)
  return map
})

async function focusAttention() {
  if (props.attentionNodeIds.length === 0) return
  await fitView({ nodes: props.attentionNodeIds, padding: 0.3, duration: 200 })
}

async function focusSelected() {
  if (!props.selectedId) return
  await fitView({ nodes: [props.selectedId], padding: 0.4, duration: 200 })
}

function resetGraph() {
  const positions = layoutById.value
  setNodes((nodes) =>
    nodes.map((node) => {
      const pos = positions.get(node.id)
      return pos ? { ...node, position: { ...pos } } : node
    }),
  )
  setViewport(props.defaultViewport)
}
</script>

<template>
  <div
    class="absolute top-2 right-2 z-10 flex items-center gap-0.5 rounded-[--ui-radius] border border-default bg-default/95 p-0.5 pointer-events-auto shadow-sm"
    role="toolbar"
    aria-label="Graph view controls"
  >
    <UTooltip text="Zoom out">
      <UButton
        icon="i-lucide-minus"
        variant="ghost"
        size="xs"
        aria-label="Zoom out"
        @click="zoomOut()"
      />
    </UTooltip>
    <UTooltip text="Zoom in">
      <UButton
        icon="i-lucide-plus"
        variant="ghost"
        size="xs"
        aria-label="Zoom in"
        @click="zoomIn()"
      />
    </UTooltip>
    <UTooltip text="Reset layout and zoom">
      <UButton
        icon="i-lucide-rotate-ccw"
        variant="ghost"
        size="xs"
        aria-label="Reset layout and zoom"
        @click="resetGraph"
      />
    </UTooltip>
    <UTooltip :text="fullscreen ? 'Exit full screen' : 'Full screen'">
      <UButton
        :icon="fullscreen ? 'i-lucide-minimize' : 'i-lucide-maximize'"
        variant="ghost"
        size="xs"
        :aria-label="fullscreen ? 'Exit full screen' : 'Full screen'"
        :aria-pressed="fullscreen"
        @click="emit('toggle-fullscreen')"
      />
    </UTooltip>
    <template v-if="variant === 'full'">
      <div class="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
      <UTooltip text="Focus blocked vendors">
        <UButton
          icon="i-lucide-circle-alert"
          variant="ghost"
          size="xs"
          :disabled="attentionNodeIds.length === 0"
          aria-label="Focus blocked vendors"
          @click="focusAttention"
        />
      </UTooltip>
      <UTooltip text="Focus selected step">
        <UButton
          icon="i-lucide-crosshair"
          variant="ghost"
          size="xs"
          :disabled="!selectedId"
          aria-label="Focus selected step"
          @click="focusSelected"
        />
      </UTooltip>
    </template>
  </div>
</template>
