import { useMachine } from '@xstate/vue'
import { $fetch } from 'ofetch'
import { createCorrectionMachine } from '~/machines/correction'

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
    submit: ({ sessionId: id, eventId, reasoning, recommendation, disputedCriterion }) =>
      $fetch(`/api/sessions/${id}/events/${eventId}/correct`, {
        method: 'POST',
        body: { reasoning, recommendation, disputedCriterion: disputedCriterion || undefined },
      }),
    refresh: onApplied,
  })

  const { snapshot, send } = useMachine(machine, { input: { sessionId } })

  const state = computed(() => snapshot.value.value as string)
  const context = computed(() => snapshot.value.context)

  const isEditing = computed(() => state.value === 'editing')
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

  return {
    state,
    context,
    isEditing,
    isSubmitting,
    failure,
    canRetry,
    edit: (eventId: string) => send({ type: 'EDIT', eventId }),
    change: (reasoning: string, disputedCriterion?: string) =>
      send({ type: 'CHANGE', reasoning, disputedCriterion }),
    submit: () => send({ type: 'SUBMIT' }),
    cancel: () => send({ type: 'CANCEL' }),
    retry: () => send({ type: 'RETRY' }),
    dismiss: () => send({ type: 'DISMISS' }),
  }
}
