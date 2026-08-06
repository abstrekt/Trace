<script setup lang="ts">
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useVueFlow,
  type EdgeProps,
} from '@vue-flow/core'

const props = defineProps<EdgeProps>()

const { viewport } = useVueFlow()

const edgePath = computed(() => getBezierPath(props))
const showLabel = computed(() => viewport.value.zoom >= 0.6)
</script>

<script lang="ts">
export default { inheritAttrs: false }
</script>

<template>
  <BaseEdge :path="edgePath[0]" :style="style" />
  <EdgeLabelRenderer v-if="showLabel">
    <div
      :style="{
        pointerEvents: 'none',
        position: 'absolute',
        transform: `translate(-50%, -50%) translate(${edgePath[1]}px, ${edgePath[2]}px)`,
      }"
      class="text-[10px] text-muted"
    >
      Corrected
    </div>
  </EdgeLabelRenderer>
</template>
