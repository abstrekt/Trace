import { desc, sql } from "drizzle-orm";
import { useDb } from "../db";
import { sessions } from "../db/schema";
import { isChallengeConfigured } from "../utils/challengeModel";
import { seedCurrentRun } from "../utils/seed";

/**
 * Arbitrary constant, scoped to seeding. Any concurrent request that reaches
 * the seed path takes this same lock, so "is the workspace empty" and "seed
 * it" happen as one indivisible step.
 */
const SEED_LOCK_KEY = 8317;

/**
 * The demo's entry point: returns the newest session, seeding one if the
 * database is empty.
 *
 * Primary seeding happens at deploy time (`vercel.json` runs `db:seed` after
 * build). This path is the fallback when the database is still empty — e.g.
 * build-time seed failed — and still satisfies FR12: a reviewer lands on a real
 * blocked session rather than an empty workspace.
 *
 * Deliberately *not* `/api/sessions/current`: a static segment there collides
 * with `/api/sessions/:id`, and while Nitro resolves it at runtime, the typed
 * `$fetch` for a dynamic id then unions both routes' return shapes.
 */
export default defineEventHandler(async () => {
  const db = useDb();

  // Rides along on the call the page already makes rather than costing a
  // second request. It's a property of the deployment, not the session, but
  // this is the "what am I working with" endpoint and the alternative is an
  // extra round trip to learn whether one button should be enabled.
  const challengeEnabled = isChallengeConfigured();

  // Unlocked fast path. Once seeded — which is every request after the first
  // — this is a plain read, so the steady state costs nothing.
  const [latest] = await db
    .select()
    .from(sessions)
    .orderBy(desc(sessions.createdAt))
    .limit(1);

  // No status here — it's derived from events, and the index only needs a
  // session to link into.
  if (latest) {
    return { id: latest.id, seeded: false, challengeEnabled };
  }

  // Empty database: re-check under an advisory lock. Without it, two cold
  // requests can both read zero sessions and both seed, leaving a reviewer
  // with two runs over the same vendors. Nothing in the schema rejects that
  // duplicate: multiple runs over the same vendors is a legitimate shape, so
  // the database cannot tell a doubled seed from a second quarter.
  //
  // A transaction-scoped lock releases on commit *or* rollback, so a failed
  // seed can't strand it and leave the endpoint deadlocked for good.
  return await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SEED_LOCK_KEY})`);

    // The loser of the race arrives here after the winner committed, and
    // takes this branch instead of seeding a second workspace.
    const [existing] = await tx
      .select()
      .from(sessions)
      .orderBy(desc(sessions.createdAt))
      .limit(1);

    if (existing) {
      return { id: existing.id, seeded: false, challengeEnabled };
    }

    // Seeded inside this transaction rather than through `seedSession`, so
    // the advisory lock above still covers the write.
    const current = await seedCurrentRun(tx);
    return { id: current.id, seeded: true, challengeEnabled };
  });
});
