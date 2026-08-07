<script setup lang="ts">
import { BaseEdge, getBezierPath, type EdgeProps } from '@vue-flow/core'

defineOptions({ inheritAttrs: false })

const props = defineProps<EdgeProps>()

/** One sweep of the whole chain, Perceive → Observe. */
const LANE_TRAIL_DURATION = 2.5

/** Fixed comet length in screen pixels — independent of edge geometry. */
const TRAIL_COMET_PX = 24

/** Fallback until `getTotalLength()` measures the bezier. */
const DEFAULT_GEO_LENGTH = 40

const edgePath = computed(() => getBezierPath(props))

const variant = computed(() => (props.data?.variant as 'flow' | 'pending') ?? 'flow')
const trailIndex = computed(() => (props.data?.trailIndex as number) ?? 0)
const trailCount = computed(() => Math.max(1, (props.data?.trailCount as number) ?? 1))

const measurePath = ref<SVGPathElement | null>(null)
const geoLength = ref(DEFAULT_GEO_LENGTH)

watch(
  () => edgePath.value[0],
  async () => {
    await nextTick()
    const len = measurePath.value?.getTotalLength()
    if (len && len > 0) geoLength.value = len
  },
  { immediate: true },
)

/**
 * Dash as a fraction of `pathLength=1` so the comet is always `TRAIL_COMET_PX`
 * pixels long on any edge — short horizontal gaps and long cycle diagonals alike.
 */
const dashFraction = computed(() =>
  Math.min(0.95, TRAIL_COMET_PX / geoLength.value),
)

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
  variant.value === 'pending'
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
  const dash = dashFraction.value
  const segment = LANE_TRAIL_DURATION / trailCount.value

  const lag = index * dash * TRAIL_OVERLAP * segment
  const strength = (1 - t) ** TRAIL_FALLOFF

  return {
    stroke: `color-mix(in srgb, ${trailColour.value} ${(strength * 100).toFixed(1)}%, transparent)`,
    strokeWidth: 2 - 1.1 * t,
    strokeDasharray: `${dash} ${1 - dash}`,
    animationDuration: `${segment}s`,
    animationDelay: `${trailIndex.value * segment + lag}s`,
  }
}

const baseStyle = computed(() => {
  if (variant.value === 'pending') {
    return {
      stroke: 'var(--ui-border-accented)',
      strokeDasharray: '2 4',
      strokeWidth: 1.5,
    }
  }
  return { stroke: 'var(--ui-border-accented)', strokeWidth: 1.5 }
})

</script>

<template>
  <BaseEdge :path="edgePath[0]" :style="baseStyle" />
  <!-- Hidden path for geometry measurement — same `d` as the animated strokes. -->
  <path
    ref="measurePath"
    :d="edgePath[0]"
    fill="none"
    stroke="none"
    pointer-events="none"
    aria-hidden="true"
    class="absolute opacity-0"
  />
  <!-- Tail first, so the brightest layer composites over the ones behind it. -->
  <path
    v-for="n in TRAIL_LAYERS"
    :key="n"
    :d="edgePath[0]"
    pathLength="1"
    fill="none"
    stroke-linecap="round"
    pointer-events="none"
    class="lane-trail-edge"
    :style="layerStyle(TRAIL_LAYERS - n)"
  />
</template>
