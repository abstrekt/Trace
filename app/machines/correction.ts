import { assign, fromPromise, setup } from "xstate";
import type {
  ChallengeMessage,
  Recommendation,
  SuggestedCorrection,
} from "~~/shared/utils/challenge";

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

export type CorrectionFailure = "rejected" | "conflict" | "notFound" | "failed";

export interface CorrectionContext {
  sessionId: string;
  eventId: string | null;
  reasoning: string;
  /**
   * The outcome being submitted.
   *
   * Seeded on entry from the decision being corrected, so an operator who
   * changes only the reasoning submits the outcome that already stood. It used
   * to be written by `ACCEPT_PROPOSAL` alone and cleared by nothing, which made
   * the form's outcome a hidden constant: a hand-written correction always said
   * `retain`, and a `revoke` accepted on one vendor was still in context when
   * the next vendor's form opened.
   */
  recommendation: Recommendation;
  /** Which of the original decision's criteria the operator disputes. */
  disputedCriterion: string;
  /** Documents from the perceived record the operator is citing. */
  evidenceRefs: string[];
  message: string;
  /** The challenge conversation, oldest first. Empty when the operator went
   *  straight to the form. */
  thread: ChallengeMessage[];
  /** The agent's most recent proposal, or null when it is holding its ground. */
  suggestion: SuggestedCorrection | null;
  /** Why the last turn failed. Cleared when the next one is sent. */
  threadError: string;
}

export type CorrectionEvent =
  /** Both carry the decision's *current* outcome — see the `recommendation`
   *  note on the context above. */
  | { type: "EDIT"; eventId: string; recommendation: Recommendation }
  | { type: "DISCUSS"; eventId: string; recommendation: Recommendation }
  | { type: "MESSAGE"; content: string }
  | { type: "ACCEPT_PROPOSAL" }
  | { type: "SKIP_TO_FORM" }
  | {
      type: "CHANGE";
      reasoning: string;
      disputedCriterion?: string;
      evidenceRefs?: string[];
    }
  /** Its own event rather than a fourth argument on `CHANGE`, whose three call
   *  sites all merge partial field updates against context. */
  | { type: "SET_RECOMMENDATION"; recommendation: Recommendation }
  | { type: "SUBMIT" }
  | { type: "CANCEL" }
  | { type: "RETRY" }
  | { type: "DISMISS" }
  | { type: "RESET" };

/** The HTTP status behind a failure, whichever field carried it. */
export function statusOf(error: unknown): number | undefined {
  const candidate = error as { statusCode?: unknown; status?: unknown };
  for (const value of [candidate?.statusCode, candidate?.status]) {
    if (typeof value === "number") return value;
  }
  return undefined;
}

/**
 * The server's own words for a failure, wherever they survived the trip.
 *
 * `ofetch` maps `error.statusMessage` onto the HTTP **reason phrase**, and
 * HTTP/2 has no reason phrase. Vercel serves HTTP/2, so in production every
 * `createError` message arrived as `''` — and `??` passes an empty string
 * through unchanged, which left the correction alert with a blank title and
 * the challenge thread, whose alert is `v-if="error"`, showing nothing at all.
 * Locally it worked, because the dev server is HTTP/1.1.
 *
 * The body still carries it. Read that first, and treat empty as absent.
 *
 * Deliberately does *not* fall back to `error.message`: on a `FetchError` that
 * is the synthetic `[POST] "/api/…": 502` string, which is worse than the
 * caller's own human sentence. Callers supply that fallback.
 */
export function apiMessage(error: unknown): string {
  const candidate = error as {
    data?: { statusMessage?: unknown; message?: unknown };
    statusMessage?: unknown;
  };
  for (const value of [
    candidate?.data?.statusMessage,
    candidate?.data?.message,
    candidate?.statusMessage,
  ]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/** Maps a Nitro error onto the branch that explains it. */
export function classify(error: unknown): {
  failure: CorrectionFailure;
  message: string;
} {
  const status = statusOf(error);
  const server = apiMessage(error);

  if (status === 400) {
    return {
      failure: "rejected",
      message: server || "That correction was not accepted.",
    };
  }
  if (status === 409) {
    return {
      failure: "conflict",
      message: server || "This decision was already superseded.",
    };
  }
  if (status === 404) {
    return {
      failure: "notFound",
      message: server || "This step is no longer part of the run.",
    };
  }
  return {
    failure: "failed",
    message: server || "The correction could not be applied.",
  };
}

/** A failed turn keeps the thread; only the wording differs by cause. */
export function classifyTurn(error: unknown): string {
  const status = statusOf(error);
  const server = apiMessage(error);
  if (server) return server;

  if (status === 503) {
    return "The challenge thread needs a model API key. Correcting the decision directly still works.";
  }
  if (status === 429)
    return "Rate limited by the model provider. Try again shortly.";
  if (status === 504) return "The agent took too long to answer. Try again.";
  if (status === 502)
    return "The agent’s answer did not arrive intact. Try again.";
  return "The agent could not be reached. Try again.";
}

export interface CorrectionServices {
  submit: (input: {
    sessionId: string;
    eventId: string;
    reasoning: string;
    recommendation: Recommendation;
    disputedCriterion: string;
    evidenceRefs: string[];
    challengeTranscript: ChallengeMessage[];
  }) => Promise<unknown>;
  ask: (input: {
    sessionId: string;
    eventId: string;
    messages: ChallengeMessage[];
  }) => Promise<{
    reply: string;
    suggestedCorrection: SuggestedCorrection | null;
    signature: string;
  }>;
  refresh: () => Promise<unknown>;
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
        async ({ input }: { input: Omit<CorrectionContext, "message"> }) => {
          if (!input.eventId) throw new Error("No event selected");
          return await services.submit({
            sessionId: input.sessionId,
            eventId: input.eventId,
            reasoning: input.reasoning,
            recommendation: input.recommendation,
            disputedCriterion: input.disputedCriterion,
            evidenceRefs: input.evidenceRefs,
            challengeTranscript: input.thread,
          });
        },
      ),
      ask: fromPromise(
        async ({
          input,
        }: {
          input: {
            sessionId: string;
            eventId: string | null;
            thread: ChallengeMessage[];
          };
        }) => {
          if (!input.eventId) throw new Error("No event selected");
          return await services.ask({
            sessionId: input.sessionId,
            eventId: input.eventId,
            messages: input.thread,
          });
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
    id: "correction",
    initial: "idle",
    context: ({ input }) => ({
      sessionId: input.sessionId,
      eventId: null,
      reasoning: "",
      recommendation: "retain",
      disputedCriterion: "",
      evidenceRefs: [],
      message: "",
      thread: [],
      suggestion: null,
      threadError: "",
    }),
    states: {
      idle: {
        on: {
          EDIT: {
            target: "editing",
            actions: assign({
              eventId: ({ event }) => event.eventId,
              recommendation: ({ event }) => event.recommendation,
              reasoning: "",
              disputedCriterion: "",
              evidenceRefs: [],
              message: "",
              thread: [],
              suggestion: null,
              threadError: "",
            }),
          },
          DISCUSS: {
            target: "discussing",
            actions: assign({
              eventId: ({ event }) => event.eventId,
              recommendation: ({ event }) => event.recommendation,
              reasoning: "",
              disputedCriterion: "",
              evidenceRefs: [],
              message: "",
              thread: [],
              suggestion: null,
              threadError: "",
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
        initial: "ready",
        states: {
          ready: {
            on: {
              MESSAGE: {
                target: "asking",
                actions: assign({
                  thread: ({ context, event }) => [
                    ...context.thread,
                    {
                      role: "operator" as const,
                      content: event.content,
                      createdAt: new Date().toISOString(),
                    },
                  ],
                  threadError: "",
                  // Dropped the moment a new question is asked: a proposal made
                  // against an earlier turn shouldn't sit there looking current.
                  suggestion: null,
                }),
              },
            },
          },
          asking: {
            invoke: {
              src: "ask",
              input: ({ context }) => ({
                sessionId: context.sessionId,
                eventId: context.eventId,
                thread: context.thread,
              }),
              onDone: {
                target: "ready",
                actions: assign({
                  thread: ({ context, event }) => [
                    ...context.thread,
                    {
                      role: "agent" as const,
                      content: event.output.reply,
                      createdAt: new Date().toISOString(),
                      signature: event.output.signature,
                    },
                  ],
                  suggestion: ({ event }) => event.output.suggestedCorrection,
                }),
              },
              // Back to `ready`, not to a failure state: the thread is intact
              // and the operator can rephrase or retry. Only the banner changes.
              onError: {
                target: "ready",
                actions: assign({
                  threadError: ({ event }) => classifyTurn(event.error),
                }),
              },
            },
          },
        },
        on: {
          // The operator citing documents while still arguing, not yet
          // submitting — same shape as `editing`'s handler, since it's the
          // same context field either form writes. Carries forward untouched
          // into `editing` via SKIP_TO_FORM (which assigns nothing); a doc
          // picked here and then overridden by ACCEPT_PROPOSAL is
          // intentional — accepting the agent's proposal takes *its*
          // citations, not the operator's own in-progress ones.
          CHANGE: {
            actions: assign({
              reasoning: ({ event }) => event.reasoning,
              disputedCriterion: ({ event, context }) =>
                event.disputedCriterion ?? context.disputedCriterion,
              evidenceRefs: ({ event, context }) =>
                event.evidenceRefs ?? context.evidenceRefs,
            }),
          },
          // Carries the agent's proposal into the form as a starting point.
          // Every field stays editable — the operator signs this, not the agent.
          ACCEPT_PROPOSAL: {
            target: "editing",
            guard: "hasSuggestion",
            actions: assign({
              reasoning: ({ context }) => context.suggestion?.reasoning ?? "",
              recommendation: ({ context }) =>
                context.suggestion?.recommendation ?? "retain",
              disputedCriterion: ({ context }) =>
                context.suggestion?.disputedCriterion ?? "",
              evidenceRefs: ({ context }) =>
                context.suggestion?.evidenceRefs ?? [],
            }),
          },
          // Always available: the conversation is an aid, never a required step.
          SKIP_TO_FORM: "editing",
          CANCEL: {
            target: "idle",
            actions: assign({
              eventId: null,
              thread: [],
              suggestion: null,
              threadError: "",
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
          SET_RECOMMENDATION: {
            actions: assign({
              recommendation: ({ event }) => event.recommendation,
            }),
          },
          SUBMIT: { target: "submitting", guard: "hasReasoning" },
          CANCEL: [
            // Backing out of the form after a conversation returns to the
            // conversation. Dropping a four-turn thread on a mis-click would
            // make the operator pay for changing their mind.
            { target: "discussing", guard: "hasThread" },
            {
              target: "idle",
              actions: assign({
                eventId: null,
                reasoning: "",
                disputedCriterion: "",
                evidenceRefs: [],
              }),
            },
          ],
        },
      },

      submitting: {
        invoke: {
          src: "submit",
          input: ({ context }) => context,
          onDone: "applied",
          onError: [
            {
              target: "rejected",
              guard: ({ event }) =>
                classify(event.error).failure === "rejected",
              actions: assign({
                message: ({ event }) => classify(event.error).message,
              }),
            },
            {
              target: "conflict",
              guard: ({ event }) =>
                classify(event.error).failure === "conflict",
              actions: assign({
                message: ({ event }) => classify(event.error).message,
              }),
            },
            {
              target: "notFound",
              guard: ({ event }) =>
                classify(event.error).failure === "notFound",
              actions: assign({
                message: ({ event }) => classify(event.error).message,
              }),
            },
            {
              target: "failed",
              actions: assign({
                message: ({ event }) => classify(event.error).message,
              }),
            },
          ],
        },
      },

      // The correction landed; pull the new events before returning to idle so
      // the graph never shows a stale chain.
      applied: { always: "refreshing" },

      refreshing: {
        invoke: {
          src: "refresh",
          onDone: {
            target: "idle",
            actions: assign({
              eventId: null,
              reasoning: "",
              disputedCriterion: "",
              evidenceRefs: [],
              message: "",
              thread: [],
              suggestion: null,
              threadError: "",
            }),
          },
          // `stale`, not `failed`. The correction is already committed by the
          // time this runs, and `failed` offers RETRY back into the form —
          // which would resubmit a correction that landed and come back 409
          // "someone corrected this first", naming the operator's own change.
          // Nothing here can be retried; only the view is behind.
          onError: {
            target: "stale",
            actions: assign({
              message: "Correction saved, but the view could not be reloaded.",
            }),
          },
        },
      },

      // Bad input — the reasoning can be fixed and resubmitted.
      rejected: { on: { RETRY: "editing", DISMISS: "idle" } },
      // Someone else corrected this first; retrying the same event is futile,
      // so the only way out is back to idle for a fresh look.
      conflict: { on: { DISMISS: "idle" } },
      notFound: { on: { DISMISS: "idle" } },
      failed: { on: { RETRY: "editing", DISMISS: "idle" } },
      // Written, then not re-read. Dismiss and reload — never retry.
      stale: { on: { DISMISS: "idle" } },
    },
    on: {
      /** Selection moved to another step — abandon in-progress work without the
       *  two-step CANCEL that preserves a challenge thread on a mis-click. */
      RESET: {
        target: ".idle",
        actions: assign({
          eventId: null,
          reasoning: "",
          disputedCriterion: "",
          evidenceRefs: [],
          message: "",
          thread: [],
          suggestion: null,
          threadError: "",
        }),
      },
    },
  });
}
