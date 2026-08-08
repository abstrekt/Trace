import type { EvidenceDocument } from "./events";

/**
 * Grounding rules for what a model is allowed to hand back from a challenge.
 *
 * Pure and provider-agnostic on purpose. Everything about *which* model runs
 * the conversation lives in `server/utils/challengeModel.ts`; this module is
 * the boundary that decides what its answer is permitted to become.
 *
 * The rule that matters: a suggestion may only cite documents that are in the
 * agent's own perceived record, and may only dispute a criterion the policy
 * actually states. A model that invents a document the operator then cites
 * would put a fabricated citation onto a compliance record — the same class of
 * failure as a follow-up that names the wrong remediation, and this product
 * has no business claiming an audit trail is trustworthy if it can happen.
 *
 * **This is necessary, not sufficient.** It catches fabricated *citations*. It
 * cannot catch a model that is talked into a wrong conclusion while citing
 * nothing at all — see `decisions.md` on why the model choice carries that
 * half. Treat this as the floor, not the guarantee.
 */

export type ChallengeRole = "operator" | "agent";

export interface ChallengeMessage {
  role: ChallengeRole;
  content: string;
  /** ISO instant — set when the turn lands; omitted on older stored transcripts. */
  createdAt?: string;
  /** Agent turns only — proof a live model produced this text for this
   *  event. Verified server-side (`server/utils/challengeSigning.ts`) before
   *  an agent turn is allowed into a stored `challengeTranscript`. Never set
   *  on an operator turn: an operator's own words need no such proof. */
  signature?: string;
}

/** What the agent proposes the operator submit. Never applied automatically. */
export interface SuggestedCorrection {
  recommendation: Recommendation;
  reasoning: string;
  disputedCriterion?: string;
  evidenceRefs?: string[];
}

export interface GroundingContext {
  /** The policy's own criteria wording, verbatim. */
  criteria: string[];
  /** Documents the agent actually perceived for this vendor. */
  documents: EvidenceDocument[];
}

/** The only directions a decision can take. */
export const RECOMMENDATIONS = ["retain", "revoke"] as const;

/**
 * The same two directions as a type, derived from the constant rather than
 * retyped beside it. Everything that carries an outcome — the model's
 * suggestion, the correction machine's context, the form's radio group — reads
 * this, so a third direction would be one edit here and a compile error at
 * every surface that has to handle it.
 */
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export function isRecommendation(value: unknown): value is Recommendation {
  return (RECOMMENDATIONS as readonly unknown[]).includes(value);
}

function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Reduces a model's raw suggestion to what the evidence supports, or null.
 *
 * Two different failure responses, deliberately:
 *
 * - **Null** when the suggestion can't stand at all — no usable direction, or
 *   no reasoning. There is nothing to pre-fill a form with, and inventing a
 *   default would put words in the operator's mouth on an audit record.
 * - **Field dropped** when one part is unusable but the rest holds. An
 *   unresolvable citation is removed and the suggestion survives, because the
 *   operator still has to read, edit and submit it — a missing chip costs them
 *   a moment, a fabricated one costs the record its credibility.
 */
export function groundSuggestion(
  raw: unknown,
  { criteria, documents }: GroundingContext,
): SuggestedCorrection | null {
  if (!raw || typeof raw !== "object") return null;

  const candidate = raw as Record<string, unknown>;

  const recommendation = trimmed(candidate.recommendation);
  if (!isRecommendation(recommendation)) return null;

  const reasoning = trimmed(candidate.reasoning);
  if (!reasoning) return null;

  // Exact match against the policy's wording. A near-miss is dropped rather
  // than fuzzy-matched: "corrects: <criterion>" is rendered verbatim beside
  // the decision, so a paraphrase would misquote the policy on the record.
  const disputed = trimmed(candidate.disputedCriterion);
  const disputedCriterion = criteria.includes(disputed) ? disputed : undefined;

  const onFile = new Set(documents.map((doc) => doc.type));
  const evidenceRefs = Array.isArray(candidate.evidenceRefs)
    ? candidate.evidenceRefs
        .map(trimmed)
        .filter((ref) => ref.length > 0 && onFile.has(ref))
    : [];

  return {
    recommendation,
    reasoning,
    disputedCriterion,
    // Omitted rather than stored empty, matching how a human correction records
    // "cited nothing" — the two should not read differently on an audit record.
    evidenceRefs: evidenceRefs.length ? evidenceRefs : undefined,
  };
}

/**
 * Caps how much of a thread is replayed to the model and stored on the record.
 *
 * A challenge that has run this long has stopped being a challenge; the
 * operator should submit or walk away. Bounded here rather than in the UI so
 * the request body can't be driven past it by a crafted client.
 */
export const MAX_CHALLENGE_TURNS = 12;

export function isChallengeMessage(value: unknown): value is ChallengeMessage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    candidate.createdAt !== undefined &&
    typeof candidate.createdAt !== "string"
  )
    return false;
  if (
    candidate.signature !== undefined &&
    typeof candidate.signature !== "string"
  )
    return false;
  return (
    (candidate.role === "operator" || candidate.role === "agent") &&
    typeof candidate.content === "string" &&
    candidate.content.trim().length > 0
  );
}

function normalizeMessage(m: ChallengeMessage): ChallengeMessage {
  const message: ChallengeMessage = {
    role: m.role,
    content: m.content.trim(),
  };
  if (
    m.createdAt &&
    typeof m.createdAt === "string" &&
    !Number.isNaN(Date.parse(m.createdAt))
  ) {
    message.createdAt = m.createdAt;
  }
  // Shape-carried only — whether it actually verifies is a server-side
  // question this module doesn't answer; see `challengeSigning.ts`.
  if (m.signature && typeof m.signature === "string") {
    message.signature = m.signature;
  }
  return message;
}

/** Keeps the most recent turns, so a long thread truncates from the front. */
export function boundedThread(messages: unknown): ChallengeMessage[] {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(isChallengeMessage)
    .map(normalizeMessage)
    .slice(-MAX_CHALLENGE_TURNS);
}
