<script setup lang="ts">
import { BaseEdge, getBezierPath, type EdgeProps } from '@vue-flow/core'

defineOptions({ inheritAttrs: false })

const props = defineProps<EdgeProps>()

/** One sweep of the whole chain, Perceive → Observe. */
const LANE_TRAIL_DURATION = 2.5

/**
 * Highlight length, as a fraction of a single edge.
 *
 * A fraction, not a pixel count, because the trail path declares its own
 * `pathLength` below: SVG rescales every dash calculation to that declared
 * length, so `0.35` is 35% of a 40px gap and 35% of a 400px one. Before that,
 * the dash was 10 user units against a ~40px edge on a 100-unit repeat — a
 * quarter-edge blip with a gap two and a half times longer than the path it
 * ran on, and a crossing time half again longer than the slot the stagger
 * budgeted for it.
 */
const TRAIL_DASH = 0.35

const edgePath = computed(() => getBezierPath(props))

const variant = computed(() => (props.data?.variant as 'flow' | 'pending') ?? 'flow')
const trailIndex = computed(() => (props.data?.trailIndex as number) ?? 0)
const trailCount = computed(() => Math.max(1, (props.data?.trailCount as number) ?? 1))
const gated = computed(() => props.data?.gated === true)

/**
 * The relay.
 *
 * Each edge declares itself `1 / trailCount` units long, against a dash
 * pattern one unit long. The offset then sweeps a constant `-1` per cycle —
 * one whole period — which means it crosses a single edge in exactly
 * `LANE_TRAIL_DURATION / trailCount`, and a delay of `index × segment` hands
 * the highlight from each edge to the next at the node between them. The chain
 * lights once per cycle instead of several times over.
 *
 * Expressing the period through `pathLength` rather than through the keyframe
 * is what keeps the endpoint a literal. A keyframe ending at
 * `calc(-1 * var(--trail-period))` reads as valid and even reports a running
 * animation, but an untyped custom property gives the browser no type to
 * interpolate between, so `stroke-dashoffset` silently pins to its start value
 * and nothing moves.
 */
const pathUnits = computed(() => 1 / trailCount.value)

const trailStyle = computed(() => {
  const dash = TRAIL_DASH * pathUnits.value
  return {
    strokeDasharray: `${dash} ${1 - dash}`,
    animationDuration: `${LANE_TRAIL_DURATION}s`,
    animationDelay: `${trailIndex.value * (LANE_TRAIL_DURATION / trailCount.value)}s`,
  }
})

const baseStyle = computed(() => {
  if (variant.value === 'pending') {
    return gated.value
      ? { stroke: 'var(--ui-primary)', strokeDasharray: '2 4', strokeWidth: 1.5 }
      : { stroke: 'var(--ui-border)', strokeDasharray: '2 4', strokeWidth: 1.5, opacity: 0.6 }
  }
  return { stroke: 'var(--ui-border)', strokeWidth: 1.5 }
})

/**
 * An un-run step that isn't the review gate is dimmed; everything else — a
 * step that ran, and the gated Act the chain is waiting on — carries the
 * primary. There is no separate gated class: it would only restate the base.
 */
const trailClass = computed(() => ({
  'lane-trail-edge': true,
  'lane-trail-edge--pending': variant.value === 'pending' && !gated.value,
}))
</script>

<template>
  <BaseEdge :path="edgePath[0]" :style="baseStyle" />
  <path
    :d="edgePath[0]"
    :pathLength="pathUnits"
    fill="none"
    stroke-width="2"
    stroke-linecap="round"
    pointer-events="none"
    :class="trailClass"
    :style="trailStyle"
  />
</template>
