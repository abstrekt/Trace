<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { GraphNode } from '~~/shared/utils/graph'

const props = withDefaults(
  defineProps<{
    nodes: GraphNode[]
    selectedId: string | null
    /** Live nodes on vendors parked at the review gate — for "focus attention". */
    attentionNodeIds?: string[]
    variant?: 'full' | 'zoom-only'
    defaultViewport?: { x: number; y: number; zoom: number }
  }>(),
  {
    attentionNodeIds: () => [],
    variant: 'full',
    defaultViewport: () => ({ x: 170, y: 16, zoom: 0.9 }),
  },
)

const { zoomIn, zoomOut, fitView, setViewport } = useVueFlow()

async function focusAttention() {
  if (props.attentionNodeIds.length === 0) return
  await fitView({ nodes: props.attentionNodeIds, padding: 0.3, duration: 200 })
}

async function focusSelected() {
  if (!props.selectedId) return
  await fitView({ nodes: [props.selectedId], padding: 0.4, duration: 200 })
}

function resetView() {
  setViewport(props.defaultViewport)
}
</script>

<template>
  <div
    class="absolute top-2 right-2 z-10 flex items-center gap-0.5 rounded-[--ui-radius] border border-default bg-default/95 p-0.5 pointer-events-auto shadow-sm"
    role="toolbar"
    aria-label="Graph view controls"
  >
    <UButton
      icon="i-lucide-minus"
      variant="ghost"
      size="xs"
      aria-label="Zoom out"
      @click="zoomOut()"
    />
    <UButton
      icon="i-lucide-plus"
      variant="ghost"
      size="xs"
      aria-label="Zoom in"
      @click="zoomIn()"
    />
    <UButton
      icon="i-lucide-maximize-2"
      variant="ghost"
      size="xs"
      aria-label="Reset view"
      @click="resetView"
    />
    <template v-if="variant === 'full'">
      <div class="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
      <UButton
        icon="i-lucide-circle-alert"
        variant="ghost"
        size="xs"
        :disabled="attentionNodeIds.length === 0"
        aria-label="Focus attention vendors"
        @click="focusAttention"
      />
      <UButton
        icon="i-lucide-crosshair"
        variant="ghost"
        size="xs"
        :disabled="!selectedId"
        aria-label="Focus selected step"
        @click="focusSelected"
      />
    </template>
  </div>
</template>
