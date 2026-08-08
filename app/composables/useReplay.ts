import { useMachine } from "@xstate/vue";
import { $fetch } from "ofetch";
import { createCorrectionMachine } from "~/machines/correction";
import { apiMessage } from "~~/shared/utils/correctionErrors";
import type {
  ChallengeMessage,
  Recommendation,
  SuggestedCorrection,
} from "~~/shared/utils/challenge";

/**
 * A near-instant correction reads as suspicious rather than as an agent
 * actually re-evaluating something. This floors the perceived latency
 * without ever exceeding it — see `withMinDelay` below.
 */
const MIN_SUBMIT_DELAY_MS = 800;

/** Resolves after `ms`; never rejects. */
function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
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
  return Promise.all([promise, delay(ms)]).then(([result]) => result);
}

/** What `correct.post.ts` returns, narrowed to what the wording depends on. */
interface CorrectionResponse {
  created?: { phase: string; compensates: string | null }[];
}

/**
 * What the correction actually did, read off what it wrote.
 *
 * Three genuinely different outcomes, and the old copy — "replay started from
 * your checkpoint" — was only true for the first. A correction to a decision
 * whose action already ran doesn't replay anything, and one that changes only
 * the reasoning doesn't run anything at all.
 */
function describeCorrection(result: CorrectionResponse | null): string {
  const created = result?.created ?? [];
  if (created.some((step) => step.compensates)) {
    return "A compensating action was appended. What already ran stays on the record.";
  }
  if (created.length <= 1) {
    return "The reasoning is updated. The action already taken still stands, so nothing was re-run.";
  }
  return "The run continued from your checkpoint.";
}

/**
 * Drives the correction flow.
 *
 * The machine owns which state we're in; this exposes the handful of booleans
 * and actions a component actually needs.
 *
 * It is also where every API outcome becomes a toast. The service boundary is
 * the one place that sees both the request and its result, so success copy can
 * describe what actually happened rather than what was attempted — and a
 * failure is announced once, from one place, instead of each caller inventing
 * its own wording.
 */
export function useReplay(
  sessionId: string,
  onApplied: () => Promise<unknown>,
) {
  const api = useApiToast();

  /** The last correction's outcome in one sentence, for the live region. */
  const lastOutcome = ref("");

  const machine = createCorrectionMachine({
    // Plain `ofetch` rather than Nuxt's auto-imported `$fetch`: the typed-route
    // variant blows its inference recursion limit on a path with two
    // interpolations. Nothing is lost — the service boundary is typed by the
    // machine, and errors still carry `statusCode` for `classify`.
    submit: async ({
      sessionId: id,
      eventId,
      reasoning,
      recommendation,
      disputedCriterion,
      evidenceRefs,
      challengeTranscript,
    }) => {
      try {
        const result = await withMinDelay(
          $fetch<CorrectionResponse>(
            `/api/sessions/${id}/events/${eventId}/correct`,
            {
              method: "POST",
              body: {
                reasoning,
                recommendation,
                disputedCriterion: disputedCriterion || undefined,
                evidenceRefs: evidenceRefs.length ? evidenceRefs : undefined,
                challengeTranscript: challengeTranscript.length
                  ? challengeTranscript
                  : undefined,
              },
            },
          ),
          MIN_SUBMIT_DELAY_MS,
        );
        lastOutcome.value = describeCorrection(result);
        api.success("Correction applied", lastOutcome.value);
        return result;
      } catch (error) {
        api.failure(correctionFailureCopy(error));
        throw error;
      }
    },
    // No minimum delay here, unlike `submit`. A correction is the agent
    // re-running work and should feel like it; a reply in a conversation is
    // someone answering you, and padding that just reads as lag.
    ask: async ({ sessionId: id, eventId, messages }) => {
      try {
        const result = await $fetch<{
          reply: string;
          suggestedCorrection: SuggestedCorrection | null;
          signature: string;
        }>(`/api/sessions/${id}/events/${eventId}/challenge`, {
          method: "POST",
          body: { messages },
        });
        // Only the concession is toasted. The reply itself is already on
        // screen and announced by the thread's live region — repeating it
        // would state the same turn twice — but a proposal appears below a
        // scrolled log, and it is the thing the operator is waiting for.
        if (result.suggestedCorrection) {
          api.success(
            "The agent proposed a correction",
            "Every field stays yours to edit before you submit it.",
          );
        }
        return result;
      } catch (error) {
        api.failure(challengeFailureCopy(error));
        throw error;
      }
    },
    // The correction is already committed by the time this runs; a failure
    // here means the view is stale, not that anything was lost. Said as a
    // warning for that reason.
    refresh: async () => {
      try {
        return await onApplied();
      } catch (error) {
        api.warning(
          "Correction saved, but the view is stale",
          apiMessage(error) || "Reload the page to see it.",
        );
        throw error;
      }
    },
  });

  const { snapshot, send } = useMachine(machine, { input: { sessionId } });

  /** Top-level state name. `discussing` is nested, so the raw value is an
   *  object there — flattened so every existing string comparison still holds. */
  const state = computed(() => {
    const value = snapshot.value.value;
    return typeof value === "string" ? value : Object.keys(value)[0]!;
  });
  const context = computed(() => snapshot.value.context);

  const isEditing = computed(() => state.value === "editing");
  const isDiscussing = computed(() => state.value === "discussing");
  const isAsking = computed(() =>
    snapshot.value.matches({ discussing: "asking" }),
  );
  const isSubmitting = computed(() =>
    ["submitting", "applied", "refreshing"].includes(state.value),
  );
  const failure = computed(() =>
    ["rejected", "conflict", "notFound", "failed", "stale"].includes(
      state.value,
    )
      ? { kind: state.value, message: context.value.message }
      : null,
  );
  /** Neither a conflict nor a stale view can be resolved by resubmitting: one
   *  was already superseded, the other already landed. */
  const canRetry = computed(() => ["rejected", "failed"].includes(state.value));

  const thread = computed<ChallengeMessage[]>(() => context.value.thread);
  const suggestion = computed(() => context.value.suggestion);
  const threadError = computed(() => context.value.threadError);

  return {
    state,
    context,
    lastOutcome,
    isEditing,
    isDiscussing,
    isAsking,
    isSubmitting,
    failure,
    canRetry,
    thread,
    suggestion,
    threadError,
    // Both take the decision's current outcome, so the form opens on what
    // already stands rather than on a default the operator never chose.
    edit: (eventId: string, recommendation: Recommendation) =>
      send({ type: "EDIT", eventId, recommendation }),
    discuss: (eventId: string, recommendation: Recommendation) =>
      send({ type: "DISCUSS", eventId, recommendation }),
    setRecommendation: (recommendation: Recommendation) =>
      send({ type: "SET_RECOMMENDATION", recommendation }),
    message: (content: string) => send({ type: "MESSAGE", content }),
    acceptProposal: () => send({ type: "ACCEPT_PROPOSAL" }),
    skipToForm: () => send({ type: "SKIP_TO_FORM" }),
    // Positional and partial: each call site passes the fields it owns, and
    // the machine merges the rest from context — the criterion select, the
    // textarea and the citation chips all fire CHANGE without clobbering
    // each other.
    change: (
      reasoning: string,
      disputedCriterion?: string,
      evidenceRefs?: string[],
    ) => send({ type: "CHANGE", reasoning, disputedCriterion, evidenceRefs }),
    submit: () => send({ type: "SUBMIT" }),
    cancel: () => send({ type: "CANCEL" }),
    reset: () => send({ type: "RESET" }),
    retry: () => send({ type: "RETRY" }),
    dismiss: () => send({ type: "DISMISS" }),
  };
}
