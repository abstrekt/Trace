import type { Ref } from 'vue'
import type { TraceEvent } from '~~/shared/types/events'

/**
 * Reactive wrapper over the pure `buildGraph`.
 *
 * All layout logic lives in `shared/utils/graph.ts` so it can be unit-tested
 * without mounting a canvas; this only makes it reactive.
 */
export function useExecutionGraph(events: Ref<TraceEvent[]>) {
  const showHistory = ref(false)

  const graph = computed(() =>
    buildGraph(events.value, { showHistory: showHistory.value }),
  )

  const nodes = computed(() => graph.value.nodes)
  const pendingNodes = computed(() => graph.value.pendingNodes)
  const edges = computed(() => graph.value.edges)
  const vendorIds = computed(() => graph.value.vendorIds)

  const supersededCount = computed(
    () => events.value.filter((e) => e.supersededBy !== null).length,
  )

  return { nodes, pendingNodes, edges, vendorIds, showHistory, supersededCount }
}
