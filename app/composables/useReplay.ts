import { useMachine } from '@xstate/vue'
import { $fetch } from 'ofetch'
import { createCorrectionMachine } from '~/machines/correction'
import type { ChallengeMessage, SuggestedCorrection } from '~~/shared/utils/challenge'

/**
 * A near-instant correction reads as suspicious rather than as an agent
 * actually re-evaluating something. This floors the perceived latency
 * without ever exceeding it — see `withMinDelay` below.
 */
const MIN_SUBMIT_DELAY_MS = 800

/** Resolves after `ms`; never rejects. */
function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

/**
 * Waits for `promise` to settle, but never resolves sooner than `ms`.
 *
 * Deliberately not `await delay(ms)` then `await promise` — that would stack
 * the artificial delay on top of real network latency. Racing them via
 * `Promise.all` means the effective wait is `max(realLatency, ms)`, and a
 * rejection from `promise` propagates immediately rather than waiting out
 * the floor.
 */
function withMinDelay<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.all([promise, delay(ms)]).then(([result]) => result)
}

/**
 * Drives the correction flow.
 *
 * The machine owns which state we're in; this exposes the handful of booleans
 * and actions a component actually needs.
 */
export function useReplay(sessionId: string, onApplied: () => Promise<unknown>) {
  const machine = createCorrectionMachine({
    // Plain `ofetch` rather than Nuxt's auto-imported `$fetch`: the typed-route
    // variant blows its inference recursion limit on a path with two
    // interpolations. Nothing is lost — the service boundary is typed by the
    // machine, and errors still carry `statusCode` for `classify`.
    submit: ({
      sessionId: id,
      eventId,
      reasoning,
      recommendation,
      disputedCriterion,
      evidenceRefs,
      challengeTranscript,
    }) =>
      withMinDelay(
        $fetch(`/api/sessions/${id}/events/${eventId}/correct`, {
          method: 'POST',
          body: {
            reasoning,
            recommendation,
            disputedCriterion: disputedCriterion || undefined,
            evidenceRefs: evidenceRefs.length ? evidenceRefs : undefined,
            challengeTranscript: challengeTranscript.length
              ? challengeTranscript
              : undefined,
          },
        }),
        MIN_SUBMIT_DELAY_MS,
      ),
    // No minimum delay here, unlike `submit`. A correction is the agent
    // re-running work and should feel like it; a reply in a conversation is
    // someone answering you, and padding that just reads as lag.
    ask: ({ sessionId: id, eventId, messages }) =>
      $fetch<{ reply: string; suggestedCorrection: SuggestedCorrection | null }>(
        `/api/sessions/${id}/events/${eventId}/challenge`,
        { method: 'POST', body: { messages } },
      ),
    refresh: onApplied,
  })

  const { snapshot, send } = useMachine(machine, { input: { sessionId } })

  /** Top-level state name. `discussing` is nested, so the raw value is an
   *  object there — flattened so every existing string comparison still holds. */
  const state = computed(() => {
    const value = snapshot.value.value
    return typeof value === 'string' ? value : Object.keys(value)[0]!
  })
  const context = computed(() => snapshot.value.context)

  const isEditing = computed(() => state.value === 'editing')
  const isDiscussing = computed(() => state.value === 'discussing')
  const isAsking = computed(() => snapshot.value.matches({ discussing: 'asking' }))
  const isSubmitting = computed(() =>
    ['submitting', 'applied', 'refreshing'].includes(state.value),
  )
  const failure = computed(() =>
    ['rejected', 'conflict', 'notFound', 'failed'].includes(state.value)
      ? { kind: state.value, message: context.value.message }
      : null,
  )
  /** Conflicts can't be resolved by resubmitting the same event. */
  const canRetry = computed(() => ['rejected', 'failed'].includes(state.value))

  const thread = computed<ChallengeMessage[]>(() => context.value.thread)
  const suggestion = computed(() => context.value.suggestion)
  const threadError = computed(() => context.value.threadError)

  return {
    state,
    context,
    isEditing,
    isDiscussing,
    isAsking,
    isSubmitting,
    failure,
    canRetry,
    thread,
    suggestion,
    threadError,
    edit: (eventId: string) => send({ type: 'EDIT', eventId }),
    discuss: (eventId: string) => send({ type: 'DISCUSS', eventId }),
    message: (content: string) => send({ type: 'MESSAGE', content }),
    acceptProposal: () => send({ type: 'ACCEPT_PROPOSAL' }),
    skipToForm: () => send({ type: 'SKIP_TO_FORM' }),
    // Positional and partial: each call site passes the fields it owns, and
    // the machine merges the rest from context — the criterion select, the
    // textarea and the citation chips all fire CHANGE without clobbering
    // each other.
    change: (reasoning: string, disputedCriterion?: string, evidenceRefs?: string[]) =>
      send({ type: 'CHANGE', reasoning, disputedCriterion, evidenceRefs }),
    submit: () => send({ type: 'SUBMIT' }),
    cancel: () => send({ type: 'CANCEL' }),
    retry: () => send({ type: 'RETRY' }),
    dismiss: () => send({ type: 'DISMISS' }),
  }
}
