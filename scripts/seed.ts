import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../server/db/schema";
import { agentEvents, sessions } from "../server/db/schema";
import { seedSession } from "../server/utils/seed";
import { deriveSessionStatus } from "../shared/utils/session";

/**
 * Resets the database to the canonical demo run.
 *
 * Truncates first, so running it twice leaves exactly one session rather
 * than accumulating duplicates — that's what makes the demo repeatable.
 *
 * Production runs this during the Vercel build (`vercel.json` buildCommand)
 * after `drizzle-kit push` — every `vercel deploy --prod` wipes and reseeds
 * Neon to the canonical blocked state. `/api/demo-session` still seeds on an
 * empty database as a fallback if the build step fails. Locally: `pnpm db:seed`
 * or `pnpm setup`.
 */
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env and run `pnpm db:up`.",
  );
  process.exit(1);
}

const client = postgres(DATABASE_URL, { max: 1 });
const db = drizzle(client, { schema });

try {
  // agent_events cascades from sessions, but delete explicitly so the intent
  // is obvious and the order doesn't depend on the FK config.
  await db.delete(agentEvents);
  await db.delete(sessions);

  const current = await seedSession(db);

  const events = await db.select().from(agentEvents);
  const blocked = events.filter(
    (e) => e.phase === "decide" && e.status === "blocked",
  );

  console.log(`Seeded session ${current.id}`);
  console.log(`  status:  ${deriveSessionStatus(events as never)}`);
  console.log(`  events:  ${events.length}`);
  console.log(
    `  blocked: ${blocked.length} (${blocked.map((e) => e.vendorId).join(", ")})`,
  );
} catch (error) {
  console.error("Seed failed:", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
