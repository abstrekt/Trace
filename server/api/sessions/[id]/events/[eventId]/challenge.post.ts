import { eq } from "drizzle-orm";
import type {
  CriterionResult,
  TraceEvent,
} from "../../../../../../shared/types/events";
import { boundedThread } from "../../../../../../shared/utils/challenge";
import { perceivedRecord } from "../../../../../../shared/utils/events";
import { useDb } from "../../../../../db";
import { agentEvents } from "../../../../../db/schema";
import { signAgentTurn } from "../../../../../utils/challengeSigning";
import {
  askAgent,
  type ChallengeFailure,
} from "../../../../../utils/challengeModel";

/**
 * One turn of an operator arguing with a decision.
 *
 * Stateless: the client owns the thread and posts it whole, so nothing is
 * written until the operator submits an actual correction through
 * `correct.post.ts`. A conversation that goes nowhere leaves no trace, which is
 * the right default for a record whose value comes from everything on it
 * having mattered.
 *
 * The context bundle is read from the *event log* rather than the fixture
 * definition — same rule `perceivedRecord` already states. The agent must
 * argue from the evidence it actually had, not from what the vendor's file
 * says today.
 */
export default defineEventHandler(async (event) => {
  const sessionId = getRouterParam(event, "id");
  const eventId = getRouterParam(event, "eventId");

  if (!sessionId || !eventId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Missing session or event id",
    });
  }

  const body = await readBody<{ messages?: unknown }>(event);
  const thread = boundedThread(body?.messages);

  if (thread.length === 0 || thread[thread.length - 1]!.role !== "operator") {
    throw createError({
      statusCode: 400,
      statusMessage: "A challenge must end with an operator message",
    });
  }

  const events = (await useDb()
    .select()
    .from(agentEvents)
    .where(eq(agentEvents.sessionId, sessionId))) as TraceEvent[];

  const target = events.find((e) => e.id === eventId);
  if (!target) {
    throw createError({
      statusCode: 404,
      statusMessage: "Event not found in this session",
    });
  }
  if (target.phase !== "decide") {
    throw createError({
      statusCode: 400,
      statusMessage: `Only decide events can be challenged (got "${target.phase}")`,
    });
  }
  if (target.supersededBy !== null) {
    throw createError({
      statusCode: 409,
      statusMessage: "This event has already been superseded by a correction",
    });
  }
  // A correction is the operator's, not the agent's. Arguing with it would put
  // the model in the position of defending words it never wrote — the prompt
  // opens "you are the compliance agent that produced the decision below", and
  // a corrected decide carries no confidence and no per-criterion verdicts for
  // it to reason from either. Correcting it again is the supported move.
  if (target.actor === "human") {
    throw createError({
      statusCode: 400,
      statusMessage:
        "This decision is an operator correction, not the agent’s — there is nothing for it to defend. Correct it again instead.",
    });
  }

  const record = perceivedRecord(events, target.vendorId);
  const input = (target.input ?? {}) as {
    policy?: string;
    criteria?: string[];
  };
  const output = (target.output ?? {}) as {
    recommendation?: string;
    confidence?: number;
    reasoning?: string;
    criteriaResults?: CriterionResult[];
  };

  const result = await askAgent(
    {
      vendorName: record?.name ?? target.vendorId,
      tier: record?.tier,
      accessScope: record?.accessScope,
      documents: record?.documents ?? [],
      policy: input.policy ?? "unspecified policy",
      criteria: input.criteria ?? [],
      recommendation: output.recommendation ?? "unknown",
      confidence: output.confidence,
      reasoning: output.reasoning ?? "",
      criteriaResults: output.criteriaResults ?? [],
    },
    thread,
  );

  if (!result.ok) {
    throw failureToError(result.failure);
  }

  return {
    reply: result.reply,
    suggestedCorrection: result.suggestedCorrection,
    // Proof this reply came from this call, for this event — checked before
    // `correct.post.ts` will let an "agent" turn into a stored transcript.
    // See `challengeSigning.ts` for why the challenge route itself, which
    // stays stateless, is where a turn is worth trusting.
    signature: signAgentTurn(
      result.reply,
      { eventId },
      useRuntimeConfig().challengeSignSecret,
    ),
  };
});

function failureToError(failure: ChallengeFailure) {
  switch (failure.reason) {
    case "not-configured":
      return createError({
        statusCode: 503,
        statusMessage:
          "The challenge thread needs a model API key. Set GROQ_API_KEY to enable it — correcting the decision directly still works.",
      });
    case "rate-limited":
      return createError({
        statusCode: 429,
        statusMessage: failure.retryAfter
          ? `Rate limited by the model provider. Try again in ${failure.retryAfter}s.`
          : "Rate limited by the model provider. Try again shortly.",
      });
    case "timeout":
      return createError({
        statusCode: 504,
        statusMessage: "The agent took too long to answer. Try again.",
      });
    case "truncated":
      return createError({
        statusCode: 502,
        statusMessage:
          "The agent’s answer was cut off before it finished. Try again.",
      });
    case "upstream":
      return createError({
        statusCode: 502,
        statusMessage: "The agent could not be reached. Try again.",
      });
  }
}
