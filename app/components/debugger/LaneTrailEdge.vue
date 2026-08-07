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
 * length, so `0.18` is 18% of a 40px gap and 18% of a 400px one. Eight of them
 * at half-overlap (see `TRAIL_LAYERS`) make the comet about four fifths of an
 * edge long, which leaves the head clear of its own tail at the ~40px gaps
 * this graph actually draws. Before that,
 * the dash was 10 user units against a ~40px edge on a 100-unit repeat — a
 * quarter-edge blip with a gap two and a half times longer than the path it
 * ran on, and a crossing time half again longer than the slot the stagger
 * budgeted for it.
 */
const TRAIL_DASH = 0.18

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

/**
 * The comet is drawn from this many strokes, head to tail.
 *
 * Three read as three dashes — the steps band, because each is a dash long and
 * they only abut. Eight at half-overlap put a colour step every half dash,
 * which at these edge lengths is a couple of pixels: the eye reads a ramp
 * rather than a stack.
 */
const TRAIL_LAYERS = 8

/** Fraction of a dash each layer sits behind the one ahead of it. Below 1 the
 *  strokes overlap, and overlapping is what stops the ramp banding. */
const TRAIL_OVERLAP = 0.5

/**
 * Falloff curve. `1` would be a straight ramp; above it the head keeps its
 * weight and the tail thins out faster, which is what a trail actually does.
 */
const TRAIL_FALLOFF = 1.4

/** The colour the trail falls off *from*. */
const trailColour = computed(() =>
  variant.value === 'pending' && !gated.value
    ? 'var(--ui-text-dimmed)'
    : 'var(--ui-primary)',
)

/**
 * One stroke of the comet. `index` is 0 at the head.
 *
 * The fade is real transparency, not a mix toward the canvas colour. Mixing
 * toward `--ui-bg-muted` keeps every layer a solid, checkable colour, but the
 * faintest of them then paint the canvas *over* the base edge and punch a hole
 * in the line the trail is supposed to be travelling along. `AGENTS.md`'s
 * objection to opacity is about fading AA-tuned colours through unverified
 * intermediate values; this is a decorative accent over an edge that stays
 * fully drawn underneath, and the alpha is fixed per layer rather than
 * animated. Overlapping translucent strokes also composite instead of
 * occluding, which is what turns eight steps into a ramp.
 */
function layerStyle(index: number) {
  const t = index / (TRAIL_LAYERS - 1)
  const dash = TRAIL_DASH * pathUnits.value
  const segment = LANE_TRAIL_DURATION / trailCount.value

  // A layer trails the one ahead of it by a fraction of its own length. The
  // offset covers one unit per `LANE_TRAIL_DURATION`, so a dash takes `dash ×
  // DURATION` to pass any point — lag in time, and the spacing holds at every
  // edge length without measuring one.
  const lag = index * dash * TRAIL_OVERLAP * LANE_TRAIL_DURATION
  const strength = (1 - t) ** TRAIL_FALLOFF

  return {
    stroke: `color-mix(in srgb, ${trailColour.value} ${(strength * 100).toFixed(1)}%, transparent)`,
    strokeWidth: 2 - 1.1 * t,
    strokeDasharray: `${dash} ${1 - dash}`,
    animationDuration: `${LANE_TRAIL_DURATION}s`,
    animationDelay: `${trailIndex.value * segment + lag}s`,
  }
}

const baseStyle = computed(() => {
  if (variant.value === 'pending') {
    return gated.value
      ? { stroke: 'var(--ui-primary)', strokeDasharray: '2 4', strokeWidth: 1.5 }
      : { stroke: 'var(--ui-border)', strokeDasharray: '2 4', strokeWidth: 1.5, opacity: 0.6 }
  }
  return { stroke: 'var(--ui-border)', strokeWidth: 1.5 }
})

</script>

<template>
  <BaseEdge :path="edgePath[0]" :style="baseStyle" />
  <!-- Tail first, so the brightest layer composites over the ones behind it. -->
  <path
    v-for="n in TRAIL_LAYERS"
    :key="n"
    :d="edgePath[0]"
    :pathLength="pathUnits"
    fill="none"
    stroke-linecap="round"
    pointer-events="none"
    class="lane-trail-edge"
    :style="layerStyle(TRAIL_LAYERS - n)"
  />
</template>
