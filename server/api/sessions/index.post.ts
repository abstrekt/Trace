import { useDb } from "../../db";
import { seedSession } from "../../utils/seed";

/**
 * Creates a fresh session pre-parked at the blocked state, seeded with every
 * vendor in `fixtures/vendors.ts`.
 *
 * Unguarded by design — creating a session per call is the point. Nothing in
 * the UI calls it; ad-hoc calls accumulate runs, and `pnpm db:reset` clears
 * them. See docs/03-architecture.md#seeding.
 */
export default defineEventHandler(async () => {
  const session = await seedSession(useDb());
  return { id: session.id };
});
