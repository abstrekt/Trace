<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { GraphNode, PendingNode } from '~~/shared/utils/graph'
import { layoutDrifted } from '~~/shared/utils/graphNav'

const props = withDefaults(
  defineProps<{
    nodes: GraphNode[]
    pendingNodes?: PendingNode[]
    selectedId: string | null
    /** Live nodes on vendors parked at the review gate — for "focus attention". */
    attentionNodeIds?: string[]
    variant?: 'full' | 'zoom-only'
    fullscreen?: boolean
  }>(),
  {
    pendingNodes: () => [],
    attentionNodeIds: () => [],
    variant: 'full',
    fullscreen: false,
  },
)

const emit = defineEmits<{ 'toggle-fullscreen': [] }>()

const { nodes, zoomIn, zoomOut, fitView, setNodes } = useVueFlow()

const layoutById = computed(() => {
  const map = new Map<string, { x: number; y: number }>()
  for (const n of props.nodes) map.set(n.id, n.position)
  for (const n of props.pendingNodes) map.set(n.id, n.position)
  return map
})

const layoutDirty = computed(() => layoutDrifted(nodes.value, layoutById.value))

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
}
</script>

<template>
  <!--
    No positioning of its own any more. This used to be an overlay pinned
    `top-2 right-2` over the canvas, which put a six-button toolbar
    permanently on top of whichever lane sat at the top of the view.
    `ExecutionGraph` now teleports it into the phase-header bar, so placement
    belongs to the parent.
  -->
  <div
    class="flex items-center gap-0.5 rounded-[--ui-radius] border border-default bg-default p-0.5"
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

    <div v-if="layoutDirty" class="absolute bottom-3 right-2 pointer-events-auto">
      <UButton
        size="sm"
        variant="subtle"
        color="primary"
        icon="i-lucide-rotate-ccw"
        data-testid="reset-layout-cta"
        aria-label="Reset layout"
        @click="resetGraph"
      >
        Reset layout
      </UButton>
  </div>
</template>
