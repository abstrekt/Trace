import type { Ref } from "vue";
import type { TraceEvent } from "~~/shared/types/events";
import { activePath, perceivedRecord } from "~~/shared/utils/events";
import type { View } from "~/composables/usePageUrlSync";

/**
 * Which vendor and which step `index.vue` has open, and where the graph
 * should look — the URL/view-switching half lives in `usePageUrlSync`.
 * `syncUrl`/`setView` are passed in from there (and, for `setView`, wrapped
 * by the caller to add the graph-focus side effect) so neither composable
 * needs to import the other's internals.
 */
export function usePageSelection(props: {
  events: Ref<TraceEvent[]>;
  blockedEvent: Ref<TraceEvent | null | undefined>;
  detailOpen: Ref<boolean>;
  syncUrl: (vendorId: string | null) => void;
  setView: (next: View) => void;
}) {
  const selectedVendorId = ref<string | null>(null);
  const selectedEvent = ref<TraceEvent | null>(null);

  function ensureDetailOpen() {
    if (!props.detailOpen.value) props.detailOpen.value = true;
  }

  /** A vendor row. Clears the step so the detail panel re-derives its default
   *  for whoever was just chosen. */
  function selectVendor(vendorId: string) {
    selectedVendorId.value = vendorId;
    selectedEvent.value = null;
    ensureDetailOpen();
    props.syncUrl(selectedVendorId.value);
  }

  const graphFocusNodeId = ref<string | null>(null);
  const graphFocusVendorRequest = ref<{ vendorId: string; seq: number } | null>(
    null,
  );
  let focusSeq = 0;

  function focusVendorLane(vendorId: string) {
    focusSeq++;
    graphFocusVendorRequest.value = { vendorId, seq: focusSeq };
  }

  /** A generalisation match → that vendor's lane, framed and selected. The
   *  operator decides what to do with it; nothing is applied on their behalf. */
  function openVendorLane(vendorId: string) {
    selectVendor(vendorId);
    focusVendorLane(vendorId);
  }

  function clearSelection() {
    selectedVendorId.value = null;
    selectedEvent.value = null;
    props.syncUrl(selectedVendorId.value);
  }

  /** A graph node or an audit row. Moves the vendor selection with the step, so
   *  switching back to the table lands on the row you were reading. */
  function selectStep(event: TraceEvent) {
    selectedEvent.value = event;
    if (selectedVendorId.value !== event.vendorId) {
      selectedVendorId.value = event.vendorId;
      props.syncUrl(selectedVendorId.value);
    }
    ensureDetailOpen();
  }

  /** Activity row → graph with that step framed and selected. */
  function openActivityInGraph(event: TraceEvent) {
    selectedEvent.value = event;
    if (selectedVendorId.value !== event.vendorId) {
      selectedVendorId.value = event.vendorId;
    }
    graphFocusNodeId.value = event.id;
    ensureDetailOpen();
    props.setView("graph");
  }

  /**
   * "Debug this run" — the same destination as the Graph toggle, with the row's
   * vendor selected and its lane framed. It is the graph rather than a view of
   * its own because a debugger's job is to show the step *in* the run: the lanes
   * either side are what make a superseded branch or a stalled neighbour legible
   * at all.
   */
  function debugVendor(vendorId: string) {
    selectedVendorId.value = vendorId;
    selectedEvent.value = null;
    ensureDetailOpen();
    props.setView("graph");
  }

  const vendorEvents = computed(() =>
    selectedVendorId.value
      ? props.events.value.filter((e) => e.vendorId === selectedVendorId.value)
      : [],
  );

  /**
   * What the step panel shows when no step has been clicked.
   *
   * Once a vendor is chosen the detail follows *that vendor's* chain in every
   * view — blocked first, then the decision, then whatever ran — so the panel,
   * the URL and the lane the graph pans to never name three different vendors.
   * The head of the review queue is only the fallback for having nothing
   * selected at all.
   */
  const defaultEvent = computed(() => {
    const chain = activePath(vendorEvents.value);
    return (
      chain.find((e) => e.status === "blocked") ??
      chain.find((e) => e.phase === "decide") ??
      chain[0] ??
      props.blockedEvent.value ??
      null
    );
  });

  const detailEvent = computed(() => selectedEvent.value ?? defaultEvent.value);
  const detailRecord = computed(() =>
    detailEvent.value
      ? perceivedRecord(props.events.value, detailEvent.value.vendorId)
      : null,
  );
  const effectiveSelectedId = computed(() => detailEvent.value?.id ?? null);

  // Selection tracks a live reference into `events`, so a refresh (a
  // correction landing, a poll) has to re-resolve it — otherwise the panel
  // keeps showing the pre-refresh object after its id stops matching anything
  // current.
  watch(props.events, (list) => {
    if (!selectedEvent.value) return;
    selectedEvent.value =
      list.find((e) => e.id === selectedEvent.value!.id) ?? null;
  });

  return {
    selectedVendorId,
    selectedEvent,
    defaultEvent,
    detailEvent,
    detailRecord,
    effectiveSelectedId,
    selectVendor,
    selectStep,
    openVendorLane,
    clearSelection,
    debugVendor,
    openActivityInGraph,
    graphFocusNodeId,
    graphFocusVendorRequest,
    focusVendorLane,
  };
}
