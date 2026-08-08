import type {
  ContinuationTemplate,
  CorrectionPlan,
  PlanStep,
  TraceEvent,
} from "../types/events";
import type { ChallengeMessage } from "./challenge";
import { actEffect, activePath } from "./events";

/**
 * Pure planning for a correction. Decides *what should happen*; the route
 * handler is left with only *making it happen*.
 *
 * Everything nondeterministic — the new branch id, the content of the
 * continuation phases — is passed in, so the same inputs always produce the
 * same plan and the rules can be tested with plain arrays.
 *
 * See docs/03-architecture.md#replay--correction-mechanics.
 */

export type CorrectionRefusal =
  | { reason: "not-found" }
  | { reason: "not-decide"; phase: string }
  | { reason: "already-superseded"; supersededBy: string }
  | { reason: "not-a-criterion"; criterion: string };

export type PlanResult =
  | { ok: true; plan: CorrectionPlan }
  | { ok: false; refusal: CorrectionRefusal };

export interface CorrectionInput {
  recommendation: string;
  reasoning: string;
  /** Which of the original decision's `input.criteria` the operator disputes. */
  disputedCriterion?: string;
  /**
   * Documents from the perceived record the operator is relying on, keyed the
   * same way the agent's `output.evidenceRefs` are.
   *
   * Without this a human decision was the only node in the tree carrying no
   * provenance — the agent cites its evidence, the operator overriding it
   * could only describe theirs in prose. Same key space on purpose: the
   * detail panel's citation chips resolve both against `perceivedRecord`,
   * so an operator's citation is as clickable as the agent's.
   */
  evidenceRefs?: string[];
  /**
   * The challenge conversation that produced this correction, if there was one.
   *
   * Stored on the corrected decide rather than as its own events: it is
   * provenance for one decision, not a phase of execution, and giving it
   * event rows would put chat turns in the graph and the phase sequence. It
   * answers "how did the operator arrive at this?" — which a reviewer of a
   * compliance record will ask, and which reasoning prose alone can't show.
   */
  challengeTranscript?: ChallengeMessage[];
}

export interface PlanOptions {
  /** Branch the corrected chain is written to. Caller supplies it. */
  branchId: string;
  /** Phases that follow the corrected decision, in order. */
  continuation: ContinuationTemplate[];
}

/**
 * Which shape a correction takes.
 *
 * `replay` — the vendor is parked at the review gate. `act` and `observe`
 * genuinely never ran, so the correction supersedes only the decision and runs
 * the rest for the first time.
 *
 * `compensate` — the act already executed. The world changed. The decision is
 * superseded because it no longer stands; the act is not, because it happened.
 */
export type CorrectionMode = "replay" | "compensate";

export interface CorrectionContext {
  mode: CorrectionMode;
  /** Live events after the target, in sequence order. */
  downstream: TraceEvent[];
  /** The live act a compensation reverses. Null in `replay` mode. */
  priorAct: TraceEvent | null;
  /** Highest live sequence for this vendor — where a compensation appends. */
  maxLiveSequence: number;
}

/**
 * Where a correction lands, and what it has to answer for.
 *
 * Exported because `applyCorrection` builds the continuation *before* planning
 * and needs the same answer. Deriving it twice is how the two drift.
 */
export function correctionContext(
  events: TraceEvent[],
  target: TraceEvent,
): CorrectionContext {
  // Scoped to the target's vendor — a correction never touches another
  // vendor's chain (FR8).
  const vendorActive = activePath(events, target.vendorId);
  const downstream = vendorActive.filter((e) => e.sequence > target.sequence);

  // The *latest* live act, not the first. Correcting an already-compensated
  // vendor must reverse the restoration, not re-reverse the original
  // revocation — a compensation acts on the world's current state.
  const priorAct =
    [...downstream].reverse().find((e) => e.phase === "act") ?? null;

  return {
    mode: priorAct ? "compensate" : "replay",
    downstream,
    priorAct,
    maxLiveSequence: vendorActive.reduce(
      (max, e) => Math.max(max, e.sequence),
      0,
    ),
  };
}

/** The corrected decision itself — identical in both modes but for sequence. */
function correctedDecide(
  target: TraceEvent,
  correction: CorrectionInput,
  branchId: string,
  sequence: number,
): PlanStep {
  return {
    event: {
      sessionId: target.sessionId,
      vendorId: target.vendorId,
      phase: "decide",
      sequence,
      status: "done",
      input: target.input,
      output: {
        recommendation: correction.recommendation,
        reasoning: correction.reasoning,
        disputedCriterion: correction.disputedCriterion,
        // Omitted rather than stored empty when the operator cited nothing —
        // "cited no documents" and "this field didn't exist" should not read
        // differently on an audit record.
        evidenceRefs: correction.evidenceRefs?.length
          ? correction.evidenceRefs
          : undefined,
        challengeTranscript: correction.challengeTranscript?.length
          ? correction.challengeTranscript
          : undefined,
        correctedFrom: target.id,
      },
      actor: "human",
      branchId,
      forkedFrom: target.id,
      compensates: null,
    },
    supersedes: target.id,
  };
}

/**
 * The vendor is parked at the gate; nothing has run downstream.
 *
 * The corrected decision reuses `target.sequence` so a correction doesn't
 * renumber history, and the continuation creates `act` and `observe` rather
 * than replacing them.
 */
function planReplay(
  target: TraceEvent,
  correction: CorrectionInput,
  { branchId, continuation }: PlanOptions,
  { downstream }: CorrectionContext,
): PlanStep[] {
  const steps = [
    correctedDecide(target, correction, branchId, target.sequence),
  ];

  continuation.forEach((template, index) => {
    const replaced = downstream.find((e) => e.phase === template.phase) ?? null;

    steps.push({
      event: {
        sessionId: target.sessionId,
        vendorId: target.vendorId,
        phase: template.phase,
        sequence: target.sequence + index + 1,
        status: template.status,
        input: template.input,
        output: template.output,
        actor: "agent",
        branchId,
        forkedFrom: replaced?.id ?? null,
        compensates: null,
      },
      supersedes: replaced?.id ?? null,
    });
  });

  return steps;
}

/**
 * The act already executed. Access really was cut.
 *
 * The decision is superseded — it no longer stands. Its `act` and `observe`
 * are not: they are true statements about what happened in the world, and
 * superseding them would make the audit record claim the revocation never
 * occurred. So the correction *appends* — a second pass of the loop, whose act
 * reverses the first one's effect and says so through `compensates`.
 *
 * Sequences run from the vendor's live tail rather than reusing
 * `target.sequence`, because the original act and observe still occupy the
 * numbers after it.
 *
 * Unless nothing follows. An empty continuation means the corrected decision
 * reaches the conclusion the executed act already carried out, so there is no
 * second pass to number — the operator changed the reasoning, not the outcome.
 * Appending anyway put the decision after the observe that closed the run,
 * which `cycleIndex` reads as a second pass of the loop and `buildGraph` then
 * completes with `not yet run` placeholders for an act and an observe that will
 * never happen. Taking the target's own sequence puts the decision back where
 * the one it replaces stood, which is the same rule `planReplay` states above.
 */
function planCompensation(
  target: TraceEvent,
  correction: CorrectionInput,
  { branchId, continuation }: PlanOptions,
  { priorAct, maxLiveSequence }: CorrectionContext,
): PlanStep[] {
  const base =
    continuation.length === 0 ? target.sequence : maxLiveSequence + 1;
  const steps = [correctedDecide(target, correction, branchId, base)];

  // Only the first act compensates. A continuation's observe records what the
  // reversal cost; it doesn't reverse anything itself.
  let compensationAssigned = false;

  continuation.forEach((template, index) => {
    const compensates =
      !compensationAssigned && template.phase === "act" && priorAct
        ? ((compensationAssigned = true), priorAct.id)
        : null;

    steps.push({
      event: {
        sessionId: target.sessionId,
        vendorId: target.vendorId,
        phase: template.phase,
        sequence: base + index + 1,
        status: template.status,
        input: template.input,
        output: template.output,
        actor: "agent",
        branchId,
        // Null, never `priorAct.id`. `forkedFrom` is what `buildGraph` walks to
        // draw superseded generations; pointing it at a still-*live* event
        // would push that event into the node list a second time under the same
        // id — a duplicate key, and a lane that renders its own history twice.
        // This is why `compensates` is its own pointer rather than a reuse.
        forkedFrom: null,
        compensates,
      },
      supersedes: null,
    });
  });

  return steps;
}

/** Whether an executed act already carried out what the correction concludes. */
function actAgrees(event: TraceEvent, recommendation: string): boolean {
  const effect = actEffect(event);
  return effect !== null && effect === recommendation;
}

/**
 * Nothing live may descend from a decision that no longer stands — unless the
 * plan accounts for it. Four legitimate outcomes:
 *
 *  1. superseded by a step — it was a derivation, and the derivation changed
 *  2. compensated by a step — it was a world effect, it happened, and a later
 *     act reverses it
 *  3. an act the corrected decision still agrees with — the operator changed
 *     the reasoning, not the outcome, so nothing needed reversing
 *  4. an `observe` recording an act excused by (2) or (3)
 *
 * Anything else is genuinely orphaned: still active, still claimed as current,
 * with no live decision behind it and nothing reversing it.
 */
function assertNothingOrphaned(
  steps: PlanStep[],
  { downstream }: CorrectionContext,
  correctedRecommendation: string,
): void {
  const superseded = new Set(
    steps.map((s) => s.supersedes).filter((id): id is string => id !== null),
  );
  const compensated = new Set(
    steps
      .map((s) => s.event.compensates)
      .filter((id): id is string => id !== null),
  );

  const orphaned: TraceEvent[] = [];
  let lastActStands = false;

  for (const event of downstream) {
    if (superseded.has(event.id)) continue;

    if (event.phase === "act") {
      // Outcome 3: the corrected decision reaches the same conclusion the act
      // already carried out. Nothing was reversed because nothing needed to
      // be — the operator changed the reasoning, not the action — so the act
      // still validly descends from the decision that now stands.
      lastActStands =
        compensated.has(event.id) || actAgrees(event, correctedRecommendation);
      if (lastActStands) continue;
    } else if (event.phase === "observe" && lastActStands) {
      continue;
    }

    orphaned.push(event);
  }

  if (orphaned.length > 0) {
    throw new Error(
      `Correction would orphan ${orphaned.length} downstream event(s): ` +
        `${orphaned.map((e) => e.phase).join(", ")}. ` +
        "Every live downstream phase must be superseded or compensated.",
    );
  }
}

export function planCorrection(
  events: TraceEvent[],
  targetEventId: string,
  correction: CorrectionInput,
  options: PlanOptions,
): PlanResult {
  const target = events.find((e) => e.id === targetEventId);

  if (!target) {
    return { ok: false, refusal: { reason: "not-found" } };
  }
  if (target.phase !== "decide") {
    return {
      ok: false,
      refusal: { reason: "not-decide", phase: target.phase },
    };
  }
  if (target.supersededBy !== null) {
    return {
      ok: false,
      refusal: {
        reason: "already-superseded",
        supersededBy: target.supersededBy,
      },
    };
  }

  // The criterion is rendered verbatim beside the decision as "corrects: …",
  // drives which follow-up the continuation writes, and is what the
  // generalisation rules match on. `groundSuggestion` already holds the model
  // to the policy's exact wording; a correction arriving straight from the API
  // was the one path that could put a criterion on the record which the policy
  // being applied never stated.
  const criteria = (target.input as { criteria?: unknown } | null)?.criteria;
  if (
    correction.disputedCriterion &&
    Array.isArray(criteria) &&
    !criteria.includes(correction.disputedCriterion)
  ) {
    return {
      ok: false,
      refusal: {
        reason: "not-a-criterion",
        criterion: correction.disputedCriterion,
      },
    };
  }

  const context = correctionContext(events, target);

  const steps =
    context.mode === "compensate"
      ? planCompensation(target, correction, options, context)
      : planReplay(target, correction, options, context);

  assertNothingOrphaned(steps, context, correction.recommendation);

  return { ok: true, plan: { steps } };
}
