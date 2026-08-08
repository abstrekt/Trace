<script setup lang="ts">
import { BaseEdge, getSmoothStepPath, type EdgeProps } from "@vue-flow/core";

defineOptions({ inheritAttrs: false });

const props = defineProps<EdgeProps>();

/** Matches the `pathOptions.borderRadius` the unselected edges are built with
 *  in `ExecutionGraph` — selecting a lane must not re-route it. */
const EDGE_CORNER_RADIUS = 12;

/** One sweep of the whole chain, Perceive → Observe. */
const LANE_TRAIL_DURATION = 2.5;

/** Fixed comet length in screen pixels — independent of edge geometry. */
const TRAIL_COMET_PX = 14;

/** Fallback until `getTotalLength()` measures the bezier. */
const DEFAULT_GEO_LENGTH = 40;

const edgePath = computed(() =>
  getSmoothStepPath({ ...props, borderRadius: EDGE_CORNER_RADIUS }),
);

/** Where this edge's slice of the sweep starts, as a fraction of the sweep. */
const trailStart = computed(() => (props.data?.trailStart as number) ?? 0);

/** How much of the sweep it takes — its share of the chain's total length. */
const trailSpan = computed(() =>
  Math.min(1, Math.max(0.01, (props.data?.trailSpan as number) ?? 1)),
);

const measurePath = ref<SVGPathElement | null>(null);
const geoLength = ref(DEFAULT_GEO_LENGTH);

watch(
  () => edgePath.value[0],
  async () => {
    await nextTick();
    const len = measurePath.value?.getTotalLength();
    if (len && len > 0) geoLength.value = len;
  },
  { immediate: true },
);

/**
 * Dash as a fraction of `pathLength=1` so the comet is always `TRAIL_COMET_PX`
 * pixels long on any edge — short horizontal hops and the long stepped routes
 * between rows alike. Measured off the rendered path, so the switch from bezier
 * to smooth-step routing needed nothing here.
 */
const dashFraction = computed(() =>
  Math.min(0.95, TRAIL_COMET_PX / geoLength.value),
);

/**
 * The comet is drawn from this many strokes, head to tail.
 *
 * Three read as three dashes — the steps band, because each is a dash long and
 * they only abut. Eight at half-overlap still left a visible seam between
 * strokes — a shorter comet has less room to hide the same eight steps in, so
 * this doubled to sixteen at a tighter overlap: twice the layers over roughly
 * the same total tail length halves the colour jump between neighbours.
 */
const TRAIL_LAYERS = 16;

/** Fraction of a dash each layer sits behind the one ahead of it. Below 1 the
 *  strokes overlap, and overlapping is what stops the ramp banding — tight
 *  enough here that consecutive layers overlap by more than two thirds. */
const TRAIL_OVERLAP = 0.3;

/**
 * Falloff curve. `1` would be a straight ramp; above it the head keeps its
 * weight and the tail thins out faster, which is what a trail actually does.
 */
const TRAIL_FALLOFF = 1.4;

/**
 * The colour the trail falls off *from*. Always the live-flow blue — this
 * edge only ever renders for a step that has actually run; the trail stops
 * before the dashed `pending` edges ahead of it (see `laneTrailMeta` in
 * `ExecutionGraph.vue`), so there's no "pending" variant left to draw.
 */
const trailColour = "var(--ui-primary)";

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
 *
 * **Timing.** Every edge runs the *whole* sweep as its period and is lit for
 * only its own slice of it. The dash pattern is `1 / trailSpan` path-lengths
 * long, so the comet spends exactly that slice crossing this edge and the rest
 * of the cycle past its end, and the offset travels the whole pattern in
 * `LANE_TRAIL_DURATION`. Because the slice is the edge's share of the chain's
 * *length*, the marker moves at one speed from Perceive to Observe.
 *
 * It used to run `segment` as the period with a positive delay of
 * `trailIndex * segment`. Both halves misfired: identical periods offset by
 * whole multiples of themselves are *in phase*, so after the first sweep every
 * edge in the lane pulsed at once rather than one comet travelling down the
 * chain — and a positive delay leaves each edge showing its from-state until it
 * starts, which parked a stationary comet at the head of every edge for up to a
 * full sweep. Negative delays put the chain mid-animation from the first frame.
 */
function layerStyle(index: number) {
  const t = index / (TRAIL_LAYERS - 1);
  const dash = dashFraction.value;
  const span = trailSpan.value;
  /** Seconds this edge is lit — and, since the comet crosses it exactly once,
   *  the time it takes to travel one path length. */
  const crossing = LANE_TRAIL_DURATION * span;

  // Behind the head by a fraction of a dash. `dash * crossing` is the time to
  // travel the comet's own `TRAIL_COMET_PX`, so with a constant speed this lag
  // is the same number of pixels on every edge, however long it is.
  const lag = index * dash * TRAIL_OVERLAP * crossing;
  const strength = (1 - t) ** TRAIL_FALLOFF;
  const pattern = 1 / span;

  return {
    stroke: `color-mix(in srgb, ${trailColour} ${(strength * 100).toFixed(1)}%, transparent)`,
    strokeWidth: 2 - 1.1 * t,
    strokeDasharray: `${dash} ${Math.max(dash, pattern - dash)}`,
    animationDuration: `${LANE_TRAIL_DURATION}s`,
    animationDelay: `${-(1 - trailStart.value) * LANE_TRAIL_DURATION + lag}s`,
    "--lane-trail-span": `${-pattern}`,
  };
}

// The line the comet travels along, matched to every unselected edge around
// it. The comet itself stays `--ui-primary` — the cobalt this blue is drawn
// from — so it still reads as brighter than the path it's crossing.
const baseStyle = { stroke: "var(--graph-edge)", strokeWidth: 1.5 };
</script>

<template>
  <BaseEdge :path="edgePath[0]" :style="baseStyle" :marker-end="markerEnd" />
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
