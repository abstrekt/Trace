import type { Ref } from 'vue'
import type { TraceEvent } from '~~/shared/types/events'

/**
 * Reactive wrapper over the pure `buildGraph`.
 *
 * All layout logic lives in `shared/utils/graph.ts` so it can be unit-tested
 * without mounting a canvas; this only makes it reactive and owns whether
 * superseded history is drawn.
 */
export function useExecutionGraph(events: Ref<TraceEvent[]>) {
  // On, not off. A correction's branch is the one thing this canvas shows that
  // the worklist table cannot; defaulting it hidden put the graph's whole
  // justification behind a checkbox.
  const showHistory = ref(true)

  const graph = computed(() =>
    buildGraph(events.value, {
      showHistory: showHistory.value,
    }),
  )

  const nodes = computed(() => graph.value.nodes)
  const pendingNodes = computed(() => graph.value.pendingNodes)
  const edges = computed(() => graph.value.edges)
  const vendorIds = computed(() => graph.value.vendorIds)
  const lanes = computed(() => graph.value.lanes)

  const supersededCount = computed(
    () => events.value.filter((e) => e.supersededBy !== null).length,
  )

  return {
    nodes,
    pendingNodes,
    edges,
    vendorIds,
    lanes,
    showHistory,
    supersededCount,
  }
}
