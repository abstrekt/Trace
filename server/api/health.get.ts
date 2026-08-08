import { sql } from "drizzle-orm";
import { useDb } from "../db";

/**
 * Proves the app can actually reach Postgres — not just that the server booted.
 */
export default defineEventHandler(async () => {
  try {
    await useDb().execute(sql`select 1`);
    return { status: "ok", database: "connected" as const };
  } catch (error) {
    return {
      status: "degraded",
      database: "unreachable" as const,
      message: error instanceof Error ? error.message : String(error),
    };
  }
});
