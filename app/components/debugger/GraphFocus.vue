<script setup lang="ts">
import { useVueFlow } from "@vue-flow/core";
import type { GraphNode, PendingNode } from "~~/shared/utils/graph";

const props = withDefaults(
  defineProps<{
    nodeId?: string | null;
    vendorFocusRequest?: { vendorId: string; seq: number } | null;
    nodes?: GraphNode[];
    pendingNodes?: PendingNode[];
    /**
     * Left gutter the pinned vendor labels occupy, in screen px. `fitView`
     * centres a lane in the whole panel, which slides its Perceive card under
     * those labels — the overlap you see after any auto-focus. Nothing may pan
     * further left than this.
     */
    minViewportX?: number;
  }>(),
  {
    nodeId: null,
    vendorFocusRequest: null,
    nodes: () => [],
    pendingNodes: () => [],
    minViewportX: 0,
  },
);

const { fitView, getViewport, setViewport, onNodesInitialized, findNode } =
  useVueFlow();

const lastFocusedId = ref<string | null>(null);
const lastVendorFocusSeq = ref(0);

/**
 * VueFlow can only fit a node it has already measured, and `nextTick` is not
 * that guarantee on a cold canvas.
 *
 * The requests most worth honouring are exactly the ones that arrive too
 * early: switching the centre column to the graph with a vendor already
 * selected sets the request *before* this canvas mounts. Neither handler
 * records its request as spent until the pane is ready, so re-running on
 * `ready` replays whatever was asked for in the meantime.
 */
const ready = ref(false);
onNodesInitialized(() => {
  ready.value = true;
});

function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

/**
 * `fitView` only frames a node it has already measured, and dimensions land
 * through VueFlow's own ResizeObserver cycle — a beat later than the `nextTick`
 * the callers below already wait on. That gap is invisible for the initial
 * load (`ready` doesn't flip until `onNodesInitialized` has measured
 * everything), but a node born mid-session — a correction's forked decide
 * card — hasn't been through that cycle yet, so `fitView` ran against a
 * zero-size node and panned nowhere. Poll a few frames for real dimensions,
 * bounded so a node that somehow never measures doesn't hang the focus.
 */
async function waitForMeasured(id: string, maxFrames = 5) {
  for (let i = 0; i < maxFrames; i++) {
    if (findNode(id)?.dimensions?.width) return;
    await nextFrame();
  }
}

/** Keeps the canvas clear of the frozen label column after a fit. */
async function clampViewport() {
  const vp = getViewport();
  if (vp.x >= props.minViewportX) return;
  await setViewport({ ...vp, x: props.minViewportX }, { duration: 150 });
}

async function focusNode(id: string | null) {
  if (!ready.value || !id || id === lastFocusedId.value) return;
  lastFocusedId.value = id;
  await nextTick();
  await waitForMeasured(id);
  await fitView({ nodes: [id], padding: 0.4, duration: 200 });
  await clampViewport();
}

async function focusVendor(request: { vendorId: string; seq: number } | null) {
  if (!ready.value || !request || request.seq === lastVendorFocusSeq.value)
    return;
  lastVendorFocusSeq.value = request.seq;

  const { vendorId } = request;
  const nodeIds = [
    ...props.nodes
      .filter((n) => n.data.event.vendorId === vendorId)
      .map((n) => n.id),
    ...props.pendingNodes
      .filter((n) => n.data.vendorId === vendorId)
      .map((n) => n.id),
  ];
  if (nodeIds.length === 0) return;

  await nextTick();
  await Promise.all(nodeIds.map((id) => waitForMeasured(id)));
  await fitView({ nodes: nodeIds, padding: 0.3, duration: 200 });
  await clampViewport();
}

watch([ready, () => props.nodeId], () => focusNode(props.nodeId), {
  immediate: true,
});

watch(
  [ready, () => props.vendorFocusRequest?.seq],
  () => focusVendor(props.vendorFocusRequest),
  { immediate: true },
);
</script>

<template />
