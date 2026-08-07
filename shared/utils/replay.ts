import type {
  ContinuationTemplate,
  CorrectionPlan,
  PlanStep,
  TraceEvent,
} from '../types/events'
import type { ChallengeMessage } from './challenge'
import { activePath } from './events'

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
  | { reason: 'not-found' }
  | { reason: 'not-decide'; phase: string }
  | { reason: 'already-superseded'; supersededBy: string }

export type PlanResult =
  | { ok: true; plan: CorrectionPlan }
  | { ok: false; refusal: CorrectionRefusal }

export interface CorrectionInput {
  recommendation: string
  reasoning: string
  /** Which of the original decision's `input.criteria` the operator disputes. */
  disputedCriterion?: string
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
  evidenceRefs?: string[]
  /**
   * The challenge conversation that produced this correction, if there was one.
   *
   * Stored on the corrected decide rather than as its own events: it is
   * provenance for one decision, not a phase of execution, and giving it
   * event rows would put chat turns in the graph and the phase sequence. It
   * answers "how did the operator arrive at this?" — which a reviewer of a
   * compliance record will ask, and which reasoning prose alone can't show.
   */
  challengeTranscript?: ChallengeMessage[]
}

export interface PlanOptions {
  /** Branch the corrected chain is written to. Caller supplies it. */
  branchId: string
  /** Phases that follow the corrected decision, in order. */
  continuation: ContinuationTemplate[]
}

export function planCorrection(
  events: TraceEvent[],
  targetEventId: string,
  correction: CorrectionInput,
  { branchId, continuation }: PlanOptions,
): PlanResult {
  const target = events.find((e) => e.id === targetEventId)

  if (!target) {
    return { ok: false, refusal: { reason: 'not-found' } }
  }
  if (target.phase !== 'decide') {
    return { ok: false, refusal: { reason: 'not-decide', phase: target.phase } }
  }
  if (target.supersededBy !== null) {
    return {
      ok: false,
      refusal: { reason: 'already-superseded', supersededBy: target.supersededBy },
    }
  }

  // Scoped to the target's vendor — a correction never touches another
  // vendor's chain (FR8).
  const vendorActive = activePath(events, target.vendorId)

  // Anything still live downstream of the corrected decision is replaced.
  // When the session is blocked at the review gate this is empty: `act` and
  // `observe` genuinely haven't run, so they're created rather than replaced.
  const downstream = vendorActive.filter((e) => e.sequence > target.sequence)

  const steps: PlanStep[] = [
    {
      event: {
        sessionId: target.sessionId,
        vendorId: target.vendorId,
        phase: 'decide',
        // Reused, so a correction doesn't renumber history.
        sequence: target.sequence,
        status: 'done',
        input: target.input,
        output: {
          recommendation: correction.recommendation,
          reasoning: correction.reasoning,
          disputedCriterion: correction.disputedCriterion,
          // Omitted rather than stored empty when the operator cited nothing —
          // "cited no documents" and "this field didn't exist" should not read
          // differently on an audit record.
          evidenceRefs: correction.evidenceRefs?.length ? correction.evidenceRefs : undefined,
          challengeTranscript: correction.challengeTranscript?.length
            ? correction.challengeTranscript
            : undefined,
          correctedFrom: target.id,
        },
        actor: 'human',
        branchId,
        forkedFrom: target.id,
      },
      supersedes: target.id,
    },
  ]

  continuation.forEach((template, index) => {
    // Pair each continuation phase with the live event it replaces, if any.
    const replaced = downstream.find((e) => e.phase === template.phase) ?? null

    steps.push({
      event: {
        sessionId: target.sessionId,
        vendorId: target.vendorId,
        phase: template.phase,
        sequence: target.sequence + index + 1,
        status: template.status,
        input: template.input,
        output: template.output,
        actor: 'agent',
        branchId,
        forkedFrom: replaced?.id ?? null,
      },
      supersedes: replaced?.id ?? null,
    })
  })

  // Any live downstream event with no replacement would otherwise be orphaned:
  // still active, but descended from a decision that no longer stands.
  const replacedIds = new Set(
    steps.map((s) => s.supersedes).filter((id): id is string => id !== null),
  )
  const orphaned = downstream.filter((e) => !replacedIds.has(e.id))
  if (orphaned.length > 0) {
    throw new Error(
      `Correction would orphan ${orphaned.length} downstream event(s): ` +
        `${orphaned.map((e) => e.phase).join(', ')}. ` +
        'The continuation template must cover every live downstream phase.',
    )
  }

  return { ok: true, plan: { steps } }
}
