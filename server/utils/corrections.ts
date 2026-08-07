import { and, eq, isNull } from "drizzle-orm";
import { continuationFor } from "../../fixtures/vendors";
import type { TraceEvent } from "../../shared/types/events";
import type { ChallengeMessage } from "../../shared/utils/challenge";
import {
  correctionContext,
  planCorrection,
  type CorrectionRefusal,
} from "../../shared/utils/replay";
import { agentEvents } from "../db/schema";
import type { AgentEvent } from "../db/schema";

/**
 * Executes a correction plan against the database.
 *
 * Takes the db instance as a parameter and returns a result rather than
 * throwing HTTP errors, so it stays free of h3/Nitro globals and can be called
 * directly from tests. The route handler maps refusals onto status codes.
 */

export type CorrectionFailure = CorrectionRefusal | { reason: "concurrent" };

export type ApplyResult =
  | { ok: true; created: AgentEvent[] }
  | { ok: false; failure: CorrectionFailure };

interface CorrectionInput {
  recommendation: string;
  reasoning: string;
  disputedCriterion?: string;
  /** Documents from the perceived record the operator relied on. */
  evidenceRefs?: string[];
  /** The challenge conversation this correction came out of, if any. */
  challengeTranscript?: ChallengeMessage[];
}

// Minimal shape of what we need from a Drizzle instance, so callers can pass
// either the app's db or a test-owned connection.
type Db = {
  transaction: <T>(fn: (tx: any) => Promise<T>) => Promise<T>;
};

export async function applyCorrection(
  db: Db,
  sessionId: string,
  eventId: string,
  correction: CorrectionInput,
  branchId: string = crypto.randomUUID(),
): Promise<ApplyResult> {
  return await db
    .transaction(async (tx) => {
      const existing = (await tx
        .select()
        .from(agentEvents)
        .where(eq(agentEvents.sessionId, sessionId))) as TraceEvent[];

      // Continuation is scoped to the target's own vendor. If the target doesn't
      // exist, planCorrection refuses below — the empty array is never used.
      const target = existing.find((e) => e.id === eventId);

      // Derived here as well as inside the planner because the continuation has
      // to be built *before* planning, and it needs to know whether it is
      // writing a first action or reversing one that already ran. One exported
      // derivation serves both; two would drift.
      const context = target ? correctionContext(existing, target) : null;

      const result = planCorrection(existing, eventId, correction, {
        branchId,
        continuation: target
          ? continuationFor(target.vendorId, correction.recommendation, {
              // The follow-up names the cause the operator actually pointed at,
              // rather than guessing one.
              disputedCriterion: correction.disputedCriterion,
              // Present only when an act already executed — the continuation
              // then reverses it rather than acting for the first time.
              priorAct: context?.priorAct ?? undefined,
            })
          : [],
      });

      if (!result.ok) {
        return { ok: false as const, failure: result.refusal };
      }

      const created: AgentEvent[] = [];

      for (const step of result.plan.steps) {
        const [inserted] = await tx
          .insert(agentEvents)
          .values(step.event)
          .returning();
        if (!inserted) throw new Error("Correction insert returned no row");
        created.push(inserted);

        if (step.supersedes) {
          // Guarded on isNull so two concurrent corrections can't both win —
          // the loser matches zero rows and the whole transaction rolls back.
          const superseded = await tx
            .update(agentEvents)
            .set({ supersededBy: inserted.id })
            .where(
              and(
                eq(agentEvents.id, step.supersedes),
                isNull(agentEvents.supersededBy),
              ),
            )
            .returning();

          if (superseded.length === 0) {
            throw new ConcurrentCorrectionError();
          }
        }
      }

      return { ok: true as const, created };
    })
    .catch((error: unknown) => {
      if (error instanceof ConcurrentCorrectionError) {
        return {
          ok: false as const,
          failure: { reason: "concurrent" as const },
        };
      }
      throw error;
    });
}

/** Thrown to force a rollback, then converted to a failure result. */
export class ConcurrentCorrectionError extends Error {
  constructor() {
    super("Event was superseded by a concurrent correction");
    this.name = "ConcurrentCorrectionError";
  }
}
