import postgres from "postgres";

const DEFAULT_DATABASE_URL = "postgresql://trace:trace@localhost:5432/trace";
const RETRY_INTERVAL_MS = 1_000;
const TIMEOUT_MS = 30_000;

const databaseUrl = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;

const deadline = Date.now() + TIMEOUT_MS;
let attempt = 0;

while (Date.now() < deadline) {
  attempt++;
  const client = postgres(databaseUrl, { max: 1, connect_timeout: 2 });

  try {
    await client`SELECT 1`;
    await client.end();
    console.log(`Postgres ready (attempt ${attempt})`);
    process.exit(0);
  } catch {
    await client.end({ timeout: 0 }).catch(() => {});
    const remaining = Math.ceil((deadline - Date.now()) / 1_000);
    console.log(`Waiting for Postgres... (${remaining}s left)`);
    await new Promise((resolve) => setTimeout(resolve, RETRY_INTERVAL_MS));
  }
}

console.error(
  `Postgres did not become ready within ${TIMEOUT_MS / 1_000}s.\n` +
    "Check that Docker is running and try `pnpm db:up`.",
);
process.exit(1);
