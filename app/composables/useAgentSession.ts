import type { TraceEvent } from '~~/shared/types/events'

/**
 * Loads a session's events and exposes everything derived from them.
 *
 * Status is computed here rather than read from a column — the events are the
 * only source of truth.
 */
export function useAgentSession(sessionId: string) {
  const { data, refresh, pending, error } = useFetch(`/api/sessions/${sessionId}`)

  const events = computed(() => (data.value?.events ?? []) as unknown as TraceEvent[])
  const status = computed(() => deriveSessionStatus(events.value))
  const vendors = computed(() => vendorProgress(events.value))

  /** Every decision waiting on a human, in graph order. */
  const blockedEvents = computed(() =>
    activePath(events.value).filter((e) => e.status === 'blocked'),
  )
  /** The head of that queue — what auto-select and the detail fallback want. */
  const blockedEvent = computed(() => blockedEvents.value[0])

  return { events, status, vendors, blockedEvent, blockedEvents, refresh, pending, error }
}
