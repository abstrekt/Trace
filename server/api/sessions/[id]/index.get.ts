import { asc, eq } from "drizzle-orm";
import { useDb } from "../../../db";
import { agentEvents, sessions } from "../../../db/schema";

/**
 * Session plus its full event list — superseded events included.
 *
 * Returning everything (not just the active path) is deliberate: the audit
 * trail needs superseded events, and deriving the active path client-side from
 * `supersededBy === null` keeps one source of truth for both views.
 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: "Missing session id" });
  }

  const db = useDb();

  const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: "Session not found" });
  }

  const events = await db
    .select()
    .from(agentEvents)
    .where(eq(agentEvents.sessionId, id))
    .orderBy(asc(agentEvents.sequence), asc(agentEvents.createdAt));

  return { session, events };
});
