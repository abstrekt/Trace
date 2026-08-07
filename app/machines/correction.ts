import { assign, fromPromise, setup } from 'xstate'
import type {
  ChallengeMessage,
  SuggestedCorrection,
} from '~~/shared/utils/challenge'

/**
 * The correction interaction.
 *
 * This is where a statechart earns its place: submitting a correction has four
 * genuinely different failure outcomes, each already distinguished server-side
 * and each needing different words on screen. Modelling them as states makes
 * "which of these can we be in" explicit instead of a pile of booleans.
 *
 * The challenge thread adds a second reason. `discussing` is a *conversation*
 * that can fail turn-by-turn without losing itself: a rate limit or a timeout
 * has to leave the thread intact and retryable, which is a different shape from
 * the submit failures below, where the whole attempt is over. Nesting `asking`
 * inside `discussing` is what makes "this turn failed" and "this correction
 * failed" impossible to confuse.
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
  /** The challenge conversation, oldest first. Empty when the operator went
   *  straight to the form. */
  thread: ChallengeMessage[]
  /** The agent's most recent proposal, or null when it is holding its ground. */
  suggestion: SuggestedCorrection | null
  /** Why the last turn failed. Cleared when the next one is sent. */
  threadError: string
}

export type CorrectionEvent =
  | { type: 'EDIT'; eventId: string }
  | { type: 'DISCUSS'; eventId: string }
  | { type: 'MESSAGE'; content: string }
  | { type: 'ACCEPT_PROPOSAL' }
  | { type: 'SKIP_TO_FORM' }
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

/** A failed turn keeps the thread; only the wording differs by cause. */
export function classifyTurn(error: unknown): string {
  const status = (error as { statusCode?: number })?.statusCode
  const message = (error as { statusMessage?: string })?.statusMessage
  if (status === 503) {
    return (
      message ??
      'The challenge thread needs a model API key. Correcting the decision directly still works.'
    )
  }
  if (status === 429) return message ?? 'Rate limited by the model provider. Try again shortly.'
  if (status === 504) return message ?? 'The agent took too long to answer. Try again.'
  return message ?? 'The agent could not be reached. Try again.'
}

export interface CorrectionServices {
  submit: (input: {
    sessionId: string
    eventId: string
    reasoning: string
    recommendation: string
    disputedCriterion: string
    evidenceRefs: string[]
    challengeTranscript: ChallengeMessage[]
  }) => Promise<unknown>
  ask: (input: {
    sessionId: string
    eventId: string
    messages: ChallengeMessage[]
  }) => Promise<{ reply: string; suggestedCorrection: SuggestedCorrection | null }>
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
            challengeTranscript: input.thread,
          })
        },
      ),
      ask: fromPromise(
        async ({
          input,
        }: {
          input: { sessionId: string; eventId: string | null; thread: ChallengeMessage[] }
        }) => {
          if (!input.eventId) throw new Error('No event selected')
          return await services.ask({
            sessionId: input.sessionId,
            eventId: input.eventId,
            messages: input.thread,
          })
        },
      ),
      refresh: fromPromise(async () => await services.refresh()),
    },
    guards: {
      hasReasoning: ({ context }) => context.reasoning.trim().length > 0,
      hasThread: ({ context }) => context.thread.length > 0,
      hasSuggestion: ({ context }) => context.suggestion !== null,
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
      thread: [],
      suggestion: null,
      threadError: '',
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
              thread: [],
              suggestion: null,
              threadError: '',
            }),
          },
          DISCUSS: {
            target: 'discussing',
            actions: assign({
              eventId: ({ event }) => event.eventId,
              reasoning: '',
              disputedCriterion: '',
              evidenceRefs: [],
              message: '',
              thread: [],
              suggestion: null,
              threadError: '',
            }),
          },
        },
      },

      /**
       * Arguing with the decision. The conversation is scratch work — nothing
       * reaches the event log until the operator submits through `editing`, so
       * a thread that goes nowhere leaves no trace on the record.
       */
      discussing: {
        initial: 'ready',
        states: {
          ready: {
            on: {
              MESSAGE: {
                target: 'asking',
                actions: assign({
                  thread: ({ context, event }) => [
                    ...context.thread,
                    { role: 'operator' as const, content: event.content },
                  ],
                  threadError: '',
                  // Dropped the moment a new question is asked: a proposal made
                  // against an earlier turn shouldn't sit there looking current.
                  suggestion: null,
                }),
              },
            },
          },
          asking: {
            invoke: {
              src: 'ask',
              input: ({ context }) => ({
                sessionId: context.sessionId,
                eventId: context.eventId,
                thread: context.thread,
              }),
              onDone: {
                target: 'ready',
                actions: assign({
                  thread: ({ context, event }) => [
                    ...context.thread,
                    { role: 'agent' as const, content: event.output.reply },
                  ],
                  suggestion: ({ event }) => event.output.suggestedCorrection,
                }),
              },
              // Back to `ready`, not to a failure state: the thread is intact
              // and the operator can rephrase or retry. Only the banner changes.
              onError: {
                target: 'ready',
                actions: assign({
                  threadError: ({ event }) => classifyTurn(event.error),
                }),
              },
            },
          },
        },
        on: {
          // Carries the agent's proposal into the form as a starting point.
          // Every field stays editable — the operator signs this, not the agent.
          ACCEPT_PROPOSAL: {
            target: 'editing',
            guard: 'hasSuggestion',
            actions: assign({
              reasoning: ({ context }) => context.suggestion?.reasoning ?? '',
              recommendation: ({ context }) =>
                context.suggestion?.recommendation ?? 'retain',
              disputedCriterion: ({ context }) => context.suggestion?.disputedCriterion ?? '',
              evidenceRefs: ({ context }) => context.suggestion?.evidenceRefs ?? [],
            }),
          },
          // Always available: the conversation is an aid, never a required step.
          SKIP_TO_FORM: 'editing',
          CANCEL: {
            target: 'idle',
            actions: assign({
              eventId: null,
              thread: [],
              suggestion: null,
              threadError: '',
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
          CANCEL: [
            // Backing out of the form after a conversation returns to the
            // conversation. Dropping a four-turn thread on a mis-click would
            // make the operator pay for changing their mind.
            { target: 'discussing', guard: 'hasThread' },
            {
              target: 'idle',
              actions: assign({
                eventId: null,
                reasoning: '',
                disputedCriterion: '',
                evidenceRefs: [],
              }),
            },
          ],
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
              thread: [],
              suggestion: null,
              threadError: '',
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
