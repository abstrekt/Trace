import {
  boundedThread,
  RECOMMENDATIONS,
} from "../../../../../../shared/utils/challenge";
import { useDb } from "../../../../../db";
import { verifyAgentTurn } from "../../../../../utils/challengeSigning";
import {
  applyCorrection,
  type CorrectionFailure,
} from "../../../../../utils/corrections";

interface CorrectionBody {
  reasoning?: unknown;
  recommendation?: unknown;
  disputedCriterion?: unknown;
  evidenceRefs?: unknown;
  challengeTranscript?: unknown;
}

/**
 * Fork-and-supersede: the mechanic the whole product rests on.
 *
 * Lineage rules live in `planCorrection`, database orchestration in
 * `applyCorrection`. This handler validates input and maps failures onto
 * status codes — nothing else.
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

  const body = await readBody<CorrectionBody>(event);
  const reasoning =
    typeof body?.reasoning === "string" ? body.reasoning.trim() : "";
  if (!reasoning) {
    throw createError({
      statusCode: 400,
      statusMessage: "A correction must include reasoning",
    });
  }
  // Checked against the same list that bounds the *model's* suggestion, and
  // for the same reason. Anything other than `retain` is treated as a revoke
  // downstream (`continuationFor`), so an unrecognised value would write a
  // decision saying one thing above an action that did another — a record that
  // contradicts itself is worse than a rejected request. The UI only ever
  // sends these two; this closes the direct-API path.
  const recommendation =
    typeof body?.recommendation === "string" && body.recommendation.trim()
      ? body.recommendation.trim()
      : "retain";
  if (
    !RECOMMENDATIONS.includes(
      recommendation as (typeof RECOMMENDATIONS)[number],
    )
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: `A correction must recommend ${RECOMMENDATIONS.join(" or ")} (got "${recommendation}")`,
    });
  }
  const disputedCriterion =
    typeof body?.disputedCriterion === "string" && body.disputedCriterion.trim()
      ? body.disputedCriterion.trim()
      : undefined;

  // Filtered rather than rejected on a bad member: a citation is supporting
  // context, and dropping an unusable ref is preferable to failing a
  // correction the operator has already written their reasoning for. Whether
  // a ref resolves to a real document is a rendering concern — the panel
  // looks it up in the perceived record and shows nothing if it misses.
  const evidenceRefs = Array.isArray(body?.evidenceRefs)
    ? body.evidenceRefs
        .filter(
          (ref): ref is string =>
            typeof ref === "string" && ref.trim().length > 0,
        )
        .map((ref) => ref.trim())
    : undefined;

  // Same validator the challenge route uses, so a transcript reaching the
  // record can't be a shape the conversation could never have produced.
  //
  // Shape alone isn't provenance, though: nothing above confirms an "agent"
  // turn is text a live model actually produced, rather than whatever the
  // client chose to submit — a forged concession would pass every check so
  // far and land on the record as if the compliance agent said it. Dropped
  // here rather than rejecting the request outright, same as an unresolvable
  // evidence citation in `groundSuggestion`: the operator's own reasoning and
  // recommendation are what they're accountable for, and still save even if
  // a turn in their pasted transcript can't be trusted.
  const { challengeSignSecret } = useRuntimeConfig();
  const transcript = boundedThread(body?.challengeTranscript).filter(
    (message) =>
      message.role !== "agent" ||
      verifyAgentTurn(
        message.content,
        { eventId },
        message.signature,
        challengeSignSecret,
      ),
  );

  const result = await applyCorrection(useDb(), sessionId, eventId, {
    recommendation,
    reasoning,
    disputedCriterion,
    evidenceRefs,
    challengeTranscript: transcript.length ? transcript : undefined,
  });

  if (!result.ok) {
    throw failureToError(result.failure);
  }

  return {
    corrected: result.created[0],
    created: result.created,
    branchId: result.created[0]?.branchId,
  };
});

function failureToError(failure: CorrectionFailure) {
  switch (failure.reason) {
    case "not-found":
      return createError({
        statusCode: 404,
        statusMessage: "Event not found in this session",
      });
    case "not-decide":
      return createError({
        statusCode: 400,
        statusMessage: `Only decide events can be corrected (got "${failure.phase}")`,
      });
    case "already-superseded":
      return createError({
        statusCode: 409,
        statusMessage: "This event has already been superseded by a correction",
      });
    case "not-a-criterion":
      return createError({
        statusCode: 400,
        statusMessage: `"${failure.criterion}" is not one of the criteria this decision was assessed against`,
      });
    case "concurrent":
      return createError({
        statusCode: 409,
        statusMessage: "This event was superseded by a concurrent correction",
      });
  }
}
