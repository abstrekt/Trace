import { buildSessionEvents } from "../../fixtures/orchestrator";
import { agentEvents, sessions } from "../db/schema";
import type { Session } from "../db/schema";

type Db = {
  transaction: <T>(fn: (tx: any) => Promise<T>) => Promise<T>;
};

/**
 * Seeds the demo's single audit run inside a caller-supplied transaction.
 *
 * Exported so `/api/demo-session` can seed under the same advisory-lock
 * transaction it already opens, rather than nesting one.
 */
export async function seedCurrentRun(tx: any): Promise<Session> {
  const [session] = await tx.insert(sessions).values({}).returning();
  if (!session) {
    throw new Error("Session insert returned no row");
  }

  // Staggered a second apart. All events in a run would otherwise share one
  // `createdAt`, leaving ties for the database to break however it likes —
  // and with several vendors stopped at the same gate, which decision the
  // session leads with would vary run to run. Stepping through
  // `buildSessionEvents` in order pins the whole session to the vendor
  // register's order.
  const events = buildSessionEvents(session.id).map((event, i) => ({
    ...event,
    createdAt: new Date(session.createdAt.getTime() + i * 1000),
  }));
  await tx.insert(agentEvents).values(events);

  return session as Session;
}

/**
 * Creates a session pre-parked at the blocked state, with all fifteen
 * vendors seeded from the fixtures.
 *
 * Takes the db instance as a parameter so the API route, the standalone seed
 * script, and tests can all share one implementation.
 */
export async function seedSession(db: Db): Promise<Session> {
  return await db.transaction(async (tx) => seedCurrentRun(tx));
}
