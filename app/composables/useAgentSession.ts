import type { TraceEvent } from "~~/shared/types/events";

/**
 * Loads a session's events and exposes everything derived from them.
 *
 * Status is computed here rather than read from a column — the events are the
 * only source of truth.
 */
export function useAgentSession(sessionId: string) {
  // `immediate: false` when there is no session to load. `/api/demo-session`
  // failing leaves the id empty, and firing anyway requested `/api/sessions/`
  // — a path with no handler — so a database outage surfaced as two failures,
  // the second of them meaningless.
  const { data, refresh, pending, error } = useFetch(
    `/api/sessions/${sessionId}`,
    {
      immediate: Boolean(sessionId),
    },
  );

  const events = computed(
    () => (data.value?.events ?? []) as unknown as TraceEvent[],
  );
  const status = computed(() => deriveSessionStatus(events.value));
  const vendors = computed(() => vendorProgress(events.value));

  /** The head of the review queue — what the detail panel falls back to. */
  const blockedEvent = computed(() =>
    activePath(events.value).find((e) => e.status === "blocked"),
  );

  return { events, status, vendors, blockedEvent, refresh, pending, error };
}
