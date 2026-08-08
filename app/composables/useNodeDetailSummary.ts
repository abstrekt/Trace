import type { Ref } from "vue";
import type { CriterionResult, TraceEvent } from "~~/shared/types/events";
import type { ChallengeMessage } from "~~/shared/utils/challenge";
import type { PerceivedRecord } from "~~/shared/utils/events";
import { generalizeCorrection } from "~~/shared/utils/generalize";
import { columnFor, PHASE_SEQUENCE } from "~~/shared/utils/graph";
import type { NodeTone } from "~/composables/useStatusTone";

/**
 * Pure display derivations for `NodeDetail.vue` — everything read off
 * `event`/`record`/`events` with no local UI state of its own. The
 * correction-form state (editing/discussing, evidence toggles, submit) stays
 * in the component: it's wired to `replay`'s state-machine transitions for
 * one call site, not a second reader of this data.
 */
export function useNodeDetailSummary(props: {
  event: Ref<TraceEvent | null>;
  record: Ref<PerceivedRecord | null | undefined>;
  events: Ref<TraceEvent[] | undefined>;
  challengeEnabled: Ref<boolean | undefined>;
}) {
  const { nodeTone, confidenceTone } = useStatusTone();

  /**
   * Any decide not already replaced by a later correction can be corrected —
   * including one an operator wrote, since a correction can itself be wrong.
   */
  const correctable = computed(
    () =>
      props.event.value?.phase === "decide" && !props.event.value.supersededBy,
  );

  /**
   * ...but only the agent's own decisions can be *argued with*. Asking it to
   * defend an operator's correction would have it speak as the author of words
   * it never wrote, from a record that carries no confidence and no
   * per-criterion verdicts. The route refuses this too.
   */
  const challengeable = computed(
    () => correctable.value && props.event.value?.actor === "agent",
  );

  const needsReview = computed(
    () => correctable.value && props.event.value?.status === "blocked",
  );

  /** Whether the entry point opens a conversation or goes straight to the form. */
  const canDiscuss = computed(
    () => !!props.challengeEnabled.value && challengeable.value,
  );

  const output = computed(
    () => (props.event.value?.output ?? {}) as Record<string, unknown>,
  );
  const input = computed(
    () => (props.event.value?.input ?? {}) as Record<string, unknown>,
  );

  const rawEventData = computed(() => {
    const value = props.event.value?.input;
    if (value == null) return "";
    if (typeof value === "string") return value;
    return JSON.stringify(value, null, 2);
  });

  const stepStatus = computed((): NodeTone => {
    if (!props.event.value) return "pending";
    if (props.event.value.supersededBy) return "superseded";
    return props.event.value.status;
  });

  const stepStatusTone = computed(() =>
    nodeTone(
      props.event.value?.status ?? "pending",
      !!props.event.value?.supersededBy,
    ),
  );

  const vendorName = computed(
    () => props.record.value?.name ?? props.event.value?.vendorId ?? "",
  );
  const documents = computed(() => props.record.value?.documents ?? []);

  /** The decision, with the access it applies to — not a bare verb. */
  const decisionHeadline = computed(() => {
    const recommendation = output.value.recommendation;
    if (typeof recommendation !== "string") return null;
    return recommendationSentence(
      recommendation,
      props.record.value?.accessScope ?? [],
    );
  });

  /**
   * The one-line answer this step produced — the decision on a decide step, the
   * summary on every other phase. It used to be stated up to three times (banner,
   * heading, then again above the rationale); it's stated once, here, and the
   * header owns it.
   */
  const headline = computed(() => {
    if (decisionHeadline.value) return decisionHeadline.value;
    const summary = output.value.summary;
    if (typeof summary === "string") return summary;
    return props.event.value ? nodeTone(props.event.value.status).label : "";
  });

  /**
   * The documents this decision actually cited, resolved against the record the
   * agent perceived. `evidenceRefs` and `documents[].type` share a key, so the
   * provenance link is already in the data — it just wasn't being followed.
   */
  const criteriaResults = computed(() => {
    const results = output.value.criteriaResults;
    return Array.isArray(results) ? (results as CriterionResult[]) : [];
  });

  const citations = computed(() => {
    const refs = output.value.evidenceRefs;
    if (!Array.isArray(refs)) return [];
    return refs.filter((ref): ref is string => typeof ref === "string");
  });

  /**
   * Where else in this run the operator's correction applies.
   *
   * Shown on the corrected decision rather than as a toast when it lands: it is
   * a property of the correction, not a one-time notification, and a reviewer
   * opening this step a week later should see the same thing the operator did.
   */
  const generalization = computed(() => {
    const event = props.event.value;
    const events = props.events.value;
    if (!event || event.actor !== "human" || !events) return null;
    const disputed = output.value.disputedCriterion;
    return generalizeCorrection(
      events,
      event.vendorId,
      typeof disputed === "string" ? disputed : undefined,
    );
  });

  /**
   * The conversation this correction came out of, if there was one.
   *
   * Reasoning prose says *what* the operator concluded; this says how they got
   * there — including what the agent argued back before it conceded. On a record
   * someone may read a quarter later, that's the difference between a decision
   * and a defensible one.
   */
  const challengeTranscript = computed(() => {
    const transcript = output.value.challengeTranscript;
    if (!Array.isArray(transcript)) return [];
    return transcript.filter(
      (turn): turn is ChallengeMessage =>
        !!turn &&
        typeof turn === "object" &&
        typeof (turn as ChallengeMessage).content === "string",
    );
  });

  /** Empty-thread prompts — contextual to the open decide step. */
  const challengeStarters = computed(() => {
    const items: string[] = [];
    const failed = criteriaResults.value.find((r) => r.status === "unmet");
    if (failed?.criterion) {
      items.push(`Why did you mark "${failed.criterion}" as unmet?`);
    } else {
      const criteria = (input.value.criteria as string[] | undefined) ?? [];
      if (criteria[0]) {
        items.push(`How did you evaluate: ${criteria[0]}`);
      }
    }
    if (citations.value[0]) {
      items.push(
        `Why wasn't ${documentLabel(citations.value[0])} weighed more heavily?`,
      );
    }
    items.push("Why wasn't this evidence weighed?");
    return [...new Set(items)].slice(0, 3);
  });

  /**
   * "Step 2 of 4" — the phase's column position, not a count of how many times
   * the loop has run. Used to read `Step {{ event.sequence }} of 4`, which was
   * true only while a vendor ran the loop exactly once: a compensating
   * correction appends a second pass, and that rendered as "Step 7 of 4".
   */
  const stepLabel = computed(() => {
    if (!props.event.value) return "";
    const step = columnFor(props.event.value.phase) + 1;
    return `Step ${step} of ${PHASE_SEQUENCE.length}`;
  });

  /** What an act did, in a phrase — for naming it before it gets reversed. */
  function actSummary(event: TraceEvent): string {
    const action = (event.output as { action?: unknown } | null)?.action;
    if (action === "access-revoked") return "Access was revoked";
    if (action === "access-restored") return "Access was restored";
    return "Access was left unchanged";
  }

  /** The act this one reverses, when the operator is looking at a compensation. */
  const reverses = computed(() => {
    const event = props.event.value;
    const events = props.events.value;
    if (!event?.compensates || !events) return null;
    return events.find((e) => e.id === event.compensates) ?? null;
  });

  /** True when correcting this decision would reverse something already done. */
  const priorAct = computed(() => {
    const event = props.event.value;
    const events = props.events.value;
    if (!event || event.phase !== "decide" || !events) return null;
    return correctionContext(events, event).priorAct;
  });

  const confidenceValue = computed(() => {
    const value = output.value.confidence;
    return typeof value === "number" ? value : null;
  });

  const confidenceBadge = computed(() =>
    confidenceValue.value !== null
      ? confidenceTone(confidenceValue.value)
      : null,
  );

  return {
    correctable,
    challengeable,
    needsReview,
    canDiscuss,
    output,
    input,
    rawEventData,
    stepStatus,
    stepStatusTone,
    vendorName,
    documents,
    decisionHeadline,
    headline,
    criteriaResults,
    citations,
    generalization,
    challengeTranscript,
    challengeStarters,
    stepLabel,
    actSummary,
    reverses,
    priorAct,
    confidenceValue,
    confidenceBadge,
  };
}
