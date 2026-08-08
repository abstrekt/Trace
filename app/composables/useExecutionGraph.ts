import type { Ref } from "vue";
import type { TraceEvent } from "~~/shared/types/events";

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
  const showHistory = ref(true);

  const graph = computed(() =>
    buildGraph(events.value, {
      showHistory: showHistory.value,
    }),
  );

  const nodes = computed(() => graph.value.nodes);
  const pendingNodes = computed(() => graph.value.pendingNodes);
  const edges = computed(() => graph.value.edges);
  const vendorIds = computed(() => graph.value.vendorIds);
  const lanes = computed(() => graph.value.lanes);

  const supersededCount = computed(
    () => events.value.filter((e) => e.supersededBy !== null).length,
  );

  // A run with no history has nothing to hide, so its toggle is hidden too —
  // and a toggle nobody can see must not be able to hold "off". Reseeding
  // during a session is the way that happens: the count drops to zero, the
  // control goes away, and the next correction's branch would be missing with
  // no visible reason why.
  watch(supersededCount, (count) => {
    if (count === 0) showHistory.value = true;
  });

  return {
    nodes,
    pendingNodes,
    edges,
    vendorIds,
    lanes,
    showHistory,
    supersededCount,
  };
}
