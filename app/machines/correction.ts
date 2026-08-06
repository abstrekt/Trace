import { assign, fromPromise, setup } from 'xstate'

/**
 * The correction interaction.
 *
 * This is where a statechart earns its place: submitting a correction has four
 * genuinely different failure outcomes, each already distinguished server-side
 * and each needing different words on screen. Modelling them as states makes
 * "which of these can we be in" explicit instead of a pile of booleans.
 *
 * Session status is *not* modelled here — it's derived from the events.
 */

export type CorrectionFailure = 'rejected' | 'conflict' | 'notFound' | 'failed'

export interface CorrectionContext {
  sessionId: string
  eventId: string | null
  reasoning: string
  recommendation: string
  /** Which of the original decision's criteria the operator disputes. */
  disputedCriterion: string
  /** Documents from the perceived record the operator is citing. */
  evidenceRefs: string[]
  message: string
}

export type CorrectionEvent =
  | { type: 'EDIT'; eventId: string }
  | {
      type: 'CHANGE'
      reasoning: string
      disputedCriterion?: string
      evidenceRefs?: string[]
    }
  | { type: 'SUBMIT' }
  | { type: 'CANCEL' }
  | { type: 'RETRY' }
  | { type: 'DISMISS' }

/** Maps a Nitro error onto the branch that explains it. */
export function classify(error: unknown): { failure: CorrectionFailure; message: string } {
  const status = (error as { statusCode?: number })?.statusCode
  const message =
    (error as { statusMessage?: string })?.statusMessage ??
    (error as { message?: string })?.message ??
    'Correction failed'

  if (status === 400) return { failure: 'rejected', message }
  if (status === 409) return { failure: 'conflict', message }
  if (status === 404) return { failure: 'notFound', message }
  return { failure: 'failed', message }
}

export interface CorrectionServices {
  submit: (input: {
    sessionId: string
    eventId: string
    reasoning: string
    recommendation: string
    disputedCriterion: string
    evidenceRefs: string[]
  }) => Promise<unknown>
  refresh: () => Promise<unknown>
}

export function createCorrectionMachine(services: CorrectionServices) {
  return setup({
    types: {
      context: {} as CorrectionContext,
      events: {} as CorrectionEvent,
      input: {} as { sessionId: string },
    },
    actors: {
      submit: fromPromise(
        async ({ input }: { input: Omit<CorrectionContext, 'message'> }) => {
          if (!input.eventId) throw new Error('No event selected')
          return await services.submit({
            sessionId: input.sessionId,
            eventId: input.eventId,
            reasoning: input.reasoning,
            recommendation: input.recommendation,
            disputedCriterion: input.disputedCriterion,
            evidenceRefs: input.evidenceRefs,
          })
        },
      ),
      refresh: fromPromise(async () => await services.refresh()),
    },
    guards: {
      hasReasoning: ({ context }) => context.reasoning.trim().length > 0,
    },
  }).createMachine({
    id: 'correction',
    initial: 'idle',
    context: ({ input }) => ({
      sessionId: input.sessionId,
      eventId: null,
      reasoning: '',
      recommendation: 'retain',
      disputedCriterion: '',
      evidenceRefs: [],
      message: '',
    }),
    states: {
      idle: {
        on: {
          EDIT: {
            target: 'editing',
            actions: assign({
              eventId: ({ event }) => event.eventId,
              reasoning: '',
              disputedCriterion: '',
              evidenceRefs: [],
              message: '',
            }),
          },
        },
      },

      editing: {
        on: {
          CHANGE: {
            actions: assign({
              reasoning: ({ event }) => event.reasoning,
              disputedCriterion: ({ event, context }) =>
                event.disputedCriterion ?? context.disputedCriterion,
              evidenceRefs: ({ event, context }) =>
                event.evidenceRefs ?? context.evidenceRefs,
            }),
          },
          SUBMIT: { target: 'submitting', guard: 'hasReasoning' },
          CANCEL: {
            target: 'idle',
            actions: assign({
              eventId: null,
              reasoning: '',
              disputedCriterion: '',
              evidenceRefs: [],
            }),
          },
        },
      },

      submitting: {
        invoke: {
          src: 'submit',
          input: ({ context }) => context,
          onDone: 'applied',
          onError: [
            {
              target: 'rejected',
              guard: ({ event }) => classify(event.error).failure === 'rejected',
              actions: assign({ message: ({ event }) => classify(event.error).message }),
            },
            {
              target: 'conflict',
              guard: ({ event }) => classify(event.error).failure === 'conflict',
              actions: assign({ message: ({ event }) => classify(event.error).message }),
            },
            {
              target: 'notFound',
              guard: ({ event }) => classify(event.error).failure === 'notFound',
              actions: assign({ message: ({ event }) => classify(event.error).message }),
            },
            {
              target: 'failed',
              actions: assign({ message: ({ event }) => classify(event.error).message }),
            },
          ],
        },
      },

      // The correction landed; pull the new events before returning to idle so
      // the graph never shows a stale chain.
      applied: { always: 'refreshing' },

      refreshing: {
        invoke: {
          src: 'refresh',
          onDone: {
            target: 'idle',
            actions: assign({
              eventId: null,
              reasoning: '',
              disputedCriterion: '',
              evidenceRefs: [],
              message: '',
            }),
          },
          onError: {
            target: 'failed',
            actions: assign({ message: 'Correction saved, but reloading failed.' }),
          },
        },
      },

      // Bad input — the reasoning can be fixed and resubmitted.
      rejected: { on: { RETRY: 'editing', DISMISS: 'idle' } },
      // Someone else corrected this first; retrying the same event is futile,
      // so the only way out is back to idle for a fresh look.
      conflict: { on: { DISMISS: 'idle' } },
      notFound: { on: { DISMISS: 'idle' } },
      failed: { on: { RETRY: 'editing', DISMISS: 'idle' } },
    },
  })
}
