import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let client: ReturnType<typeof postgres> | undefined;
let db: ReturnType<typeof drizzle<typeof schema>> | undefined;

/**
 * Lazily-initialised Drizzle instance.
 *
 * Created on first use rather than at module load so the connection string is
 * read from runtime config at request time — required for serverless deploys
 * where env vars aren't available during the build.
 */
export function useDb() {
  if (db) return db;

  const connectionString = useRuntimeConfig().databaseUrl;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and start Postgres with `pnpm db:up`.",
    );
  }

  client = postgres(connectionString, { max: 1 });
  db = drizzle(client, { schema });
  return db;
}

export { schema };
