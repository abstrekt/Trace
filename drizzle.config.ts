import { defineConfig } from "drizzle-kit";

/**
 * Single-environment demo deploy, so the schema is applied with `drizzle-kit
 * push` rather than a migration history — see
 * docs/03-architecture.md#deliberately-not-designed-yet.
 *
 * `out` is therefore where `pnpm db:generate` *would* write if anyone reached
 * for it; the directory doesn't exist because nothing has, and no migration
 * file is applied by any deploy path.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./server/db/schema.ts",
  out: "./server/db/migrations",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://trace:trace@localhost:5432/trace",
  },
});
