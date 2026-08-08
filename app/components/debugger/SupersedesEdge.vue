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
 * Rendered as a chip, not bare text: the label now sits in the gap between a
 * generation and the step that replaced it, directly over the canvas's dot
 * grid, where unbacked 10px type is unreadable.
 */

const { viewport } = useVueFlow();

/** Matches the corner radius `ExecutionGraph` gives every other edge. */
const edgePath = computed(() =>
  getSmoothStepPath({ ...props, borderRadius: 12 }),
);
const showLabel = computed(() => viewport.value.zoom >= 0.6);

/**
 * Pinned to the gap directly below the generation, not to the path's midpoint.
 *
 * The two agree when a correction replaces its target in place, which was the
 * only case when this was written. A correction to a decision whose act already
 * ran lands a row *further* down — the loop runs again — and the midpoint of
 * that longer hop falls exactly on the live row it passes through, dropping the
 * chip on top of that row's own flow edge. Half the gap below the source is the
 * same spot in the one-row case and still clear of everything in the two-row
 * one.
 */
const labelY = computed(
  () => props.sourceY + (GENERATION_OFFSET - CARD_HEIGHT) / 2,
);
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
        transform: `translate(-50%, -50%) translate(${sourceX}px, ${labelY}px)`,
      }"
      class="rounded-[--ui-radius] bg-muted px-1 text-xs leading-tight text-muted"
    >
      Corrected
    </div>
  </EdgeLabelRenderer>
</template>
