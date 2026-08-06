<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import type { GraphNode, PendingNode } from '~~/shared/utils/graph'

const props = withDefaults(
  defineProps<{
    nodeId?: string | null
    vendorFocusRequest?: { vendorId: string; seq: number } | null
    nodes?: GraphNode[]
    pendingNodes?: PendingNode[]
  }>(),
  {
    nodeId: null,
    vendorFocusRequest: null,
    nodes: () => [],
    pendingNodes: () => [],
  },
)

const { fitView } = useVueFlow()
const lastFocusedId = ref<string | null>(null)
const lastVendorFocusSeq = ref(0)

watch(
  () => props.nodeId,
  async (id) => {
    if (!id || id === lastFocusedId.value) return
    lastFocusedId.value = id
    await nextTick()
    await fitView({ nodes: [id], padding: 0.4, duration: 200 })
  },
  { immediate: true },
)

watch(
  () => props.vendorFocusRequest?.seq,
  async (seq) => {
    const request = props.vendorFocusRequest
    if (!seq || !request || seq === lastVendorFocusSeq.value) return
    lastVendorFocusSeq.value = seq

    const { vendorId } = request
    const nodeIds = [
      ...props.nodes
        .filter((n) => n.data.event.vendorId === vendorId)
        .map((n) => n.id),
      ...props.pendingNodes
        .filter((n) => n.data.vendorId === vendorId)
        .map((n) => n.id),
    ]
    if (nodeIds.length === 0) return

    await nextTick()
    await fitView({ nodes: nodeIds, padding: 0.3, duration: 200 })
  },
)
</script>

<template />
