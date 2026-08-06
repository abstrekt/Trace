<script setup lang="ts">
import { BaseEdge, getBezierPath, type EdgeProps } from '@vue-flow/core'

const props = defineProps<EdgeProps>()

const LANE_TRAIL_DURATION = 2.5

const edgePath = computed(() => getBezierPath(props))

const variant = computed(() => (props.data?.variant as 'flow' | 'pending') ?? 'flow')
const trailIndex = computed(() => (props.data?.trailIndex as number) ?? 0)
const trailCount = computed(() => (props.data?.trailCount as number) ?? 1)
const gated = computed(() => props.data?.gated === true)

const segmentDuration = computed(() => LANE_TRAIL_DURATION / trailCount.value)

const trailStyle = computed(() => ({
  animationDelay: `${trailIndex.value * segmentDuration.value}s`,
}))

const baseStyle = computed(() => {
  if (variant.value === 'pending') {
    return gated.value
      ? { stroke: 'var(--ui-primary)', strokeDasharray: '2 4', strokeWidth: 1.5 }
      : { stroke: 'var(--ui-border)', strokeDasharray: '2 4', strokeWidth: 1.5, opacity: 0.6 }
  }
  return { stroke: 'var(--ui-border)', strokeWidth: 1.5 }
})

const trailClass = computed(() => [
  'lane-trail-edge',
  variant.value === 'pending' && !gated.value ? 'lane-trail-edge--pending' : '',
  variant.value === 'pending' && gated.value ? 'lane-trail-edge--gated' : '',
])
</script>

<script lang="ts">
export default { inheritAttrs: false }
</script>

<template>
  <BaseEdge :path="edgePath[0]" :style="baseStyle" />
  <path
    :d="edgePath[0]"
    fill="none"
    stroke-width="2"
    stroke-linecap="round"
    pointer-events="none"
    :class="trailClass"
    :style="trailStyle"
  />
</template>
