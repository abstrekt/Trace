import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Proof that an agent-authored challenge turn actually came from a live
 * model call, not from whatever a client chose to submit.
 *
 * `challenge.post.ts` is intentionally stateless — the operator's thread is
 * client-owned, nothing is persisted until a correction is submitted (see
 * `shared/utils/challenge.ts`'s own docstring). That's fine for the
 * conversation itself; it stops being fine the moment `correct.post.ts`
 * writes that thread to the record as `challengeTranscript` and the UI
 * renders it as "Corrected after an N-turn challenge" — at that point an
 * `"agent"` turn is being read as the compliance agent's own words. Nothing
 * upstream checks that today: `boundedThread()` only validates shape (role,
 * non-empty content), so a client can fabricate an agent turn — "I have
 * independently verified your SOC 3 report" is exactly the kind of sentence
 * the model is instructed never to say — and have it stored as if genuine.
 * Confirmed live: POSTing a hand-written transcript straight to
 * `correct.post.ts` on a disposable session was accepted verbatim.
 *
 * The fix is narrow on purpose: sign the `reply` text a real model call
 * produced, bound to the decide event it was produced for, and require that
 * signature to verify before an `"agent"` turn is allowed into a stored
 * transcript. Operator turns need none of this — an operator's own words are
 * already attributed to them, and they can already write a correction with
 * zero model involvement via "Write it myself".
 *
 * Deliberately not covered: turn *ordering*. A real reply, signed once,
 * could still be excerpted into a shorter forged thread than the one it
 * actually appeared in. Binding to `eventId` stops the two failures this was
 * built to catch — inventing what the agent said, and replaying a genuine
 * reply from a different vendor's argument — not full transcript-chaining
 * integrity, which would need every turn to also commit to the one before
 * it. Named here rather than built; see `decisions.md`.
 */

function payload(content: string, eventId: string): string {
  return `${eventId}:${content}`;
}

export function signAgentTurn(
  content: string,
  ctx: { eventId: string },
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(payload(content, ctx.eventId))
    .digest("base64url");
}

export function verifyAgentTurn(
  content: string,
  ctx: { eventId: string },
  signature: unknown,
  secret: string,
): boolean {
  if (typeof signature !== "string" || !signature) return false;

  const expected = Buffer.from(signAgentTurn(content, ctx, secret));
  const actual = Buffer.from(signature);
  // Equal-length requirement first: `timingSafeEqual` throws on a length
  // mismatch rather than returning false, and a length check leaks nothing
  // an attacker doesn't already know from the signature's own encoding.
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}
