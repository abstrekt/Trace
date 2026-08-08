/**
 * Plain event types, shared between the Vue app and Nitro.
 *
 * Deliberately hand-written rather than re-exporting Drizzle's inferred types:
 * importing `drizzle-orm` here would pull it into the client bundle. A
 * compile-time assertion in `server/db/schema.ts` keeps the two in step — if
 * the table and this interface diverge, the build breaks.
 */

export type EventPhase = "perceive" | "decide" | "act" | "observe";
export type EventStatus = "pending" | "running" | "done" | "blocked";
export type EventActor = "agent" | "human";

/**
 * Derived, never stored. No `awaiting_review`: our event statuses can't
 * distinguish "paused and correct" from "paused and wrong" — both are
 * `blocked`, and the confidence gate decides which. Carrying a value nothing
 * can produce would misdescribe the model.
 */
export type SessionStatus = "planning" | "running" | "blocked" | "done";

export interface TraceEvent {
  id: string;
  sessionId: string;
  vendorId: string;
  phase: EventPhase;
  /** Order within the vendor's chain. Not unique — a correction reuses it. */
  sequence: number;
  status: EventStatus;
  input: unknown;
  output: unknown;
  actor: EventActor;
  branchId: string;
  /** For a corrected event, the original it replaces. */
  forkedFrom: string | null;
  /**
   * For a compensating action, the act whose effect it reverses.
   *
   * Distinct from `forkedFrom` on purpose. `forkedFrom` means "this replaced
   * that, and that is no longer true"; `compensates` means "that is still
   * true, and this reverses its effect in the world". The compensated act
   * stays live, because it happened.
   */
  compensates: string | null;
  /** Set on the original once a correction supersedes it. */
  supersededBy: string | null;
  createdAt: Date | string;
}

/** An event the planner wants created. No `id` — the database assigns it. */
export interface PlannedEvent {
  sessionId: string;
  vendorId: string;
  phase: EventPhase;
  sequence: number;
  status: EventStatus;
  input: unknown;
  output: unknown;
  actor: EventActor;
  branchId: string;
  forkedFrom: string | null;
  compensates: string | null;
}

/**
 * One step of a correction: insert `event`, then point `supersedes` at it.
 *
 * This shape is the product's core guarantee made structural. There is no
 * field here for "change an existing event's content" — so a correction
 * cannot mutate history, for any input, not just the ones tests cover.
 */
export interface PlanStep {
  event: PlannedEvent;
  /** Id of the event this replaces, or null if it's genuinely new. */
  supersedes: string | null;
}

export interface CorrectionPlan {
  steps: PlanStep[];
}

/**
 * How a decision fared against one line of its policy.
 *
 * Three states, not a boolean: a low-risk vendor doesn't *fail* the SOC 2
 * requirement, it isn't subject to it, and collapsing that into `false` would
 * read as an exception where none exists.
 */
export type CriterionStatus = "met" | "unmet" | "not-applicable";

export interface CriterionResult {
  /** Verbatim from the policy's `criteria`, so the two can't drift. */
  criterion: string;
  status: CriterionStatus;
  /** The evidence behind the verdict — same grounding as `reasoning`. */
  note: string;
}

/** Content for the phases that follow a corrected decision. */
export interface ContinuationTemplate {
  phase: EventPhase;
  status: EventStatus;
  input: unknown;
  output: unknown;
}
