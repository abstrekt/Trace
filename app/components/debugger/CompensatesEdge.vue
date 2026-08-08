<script setup lang="ts">
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useVueFlow,
  type EdgeProps,
} from "@vue-flow/core";

const props = defineProps<EdgeProps>();

/**
 * A reversal, drawn from the compensating act back up to the act it undoes.
 *
 * Mirrors `SupersedesEdge` deliberately — same chip treatment over the dot
 * grid, same zoom threshold — because the two are the canvas's only two
 * lineage edges and reading as a pair is the point. What they mean is
 * opposite: `Corrected` says the thing above is no longer true, `Reverses`
 * says the thing above happened and this undoes its effect.
 */

const { viewport } = useVueFlow();

/** Matches the corner radius `ExecutionGraph` gives every other edge. */
const edgePath = computed(() =>
  getSmoothStepPath({ ...props, borderRadius: 12 }),
);
const showLabel = computed(() => viewport.value.zoom >= 0.6);
</script>

<script lang="ts">
export default { inheritAttrs: false };
</script>

<template>
  <BaseEdge :path="edgePath[0]" :style="style" :marker-end="markerEnd" />
  <EdgeLabelRenderer v-if="showLabel">
    <div
      :style="{
        pointerEvents: 'none',
        position: 'absolute',
        transform: `translate(-50%, -50%) translate(${edgePath[1]}px, ${edgePath[2]}px)`,
      }"
      class="rounded-[--ui-radius] bg-muted px-1 text-xs leading-tight text-muted"
    >
      Reverses
    </div>
  </EdgeLabelRenderer>
</template>
