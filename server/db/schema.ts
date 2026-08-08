import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { TraceEvent } from "../../shared/types/events";

/**
 * Event-sourced schema for Trace.
 *
 * Nothing here is ever deleted or overwritten. A correction inserts new rows
 * and sets `supersededBy` on the original — so the graph and the audit trail
 * read off the same table and cannot drift.
 *
 * See docs/03-architecture.md#data-model.
 */

// No `status` column on sessions: it's derived from the events by
// `deriveSessionStatus`. Storing it would be a second source of truth capable
// of disagreeing with the log — the same objection that ruled out an
// `is_active` flag on events.

export const eventPhase = pgEnum("phase", [
  "perceive",
  "decide",
  "act",
  "observe",
]);

export const eventStatus = pgEnum("event_status", [
  "pending",
  "running",
  "done",
  "blocked",
]);

export const eventActor = pgEnum("actor", ["agent", "human"]);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const agentEvents = pgTable(
  "agent_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    vendorId: text("vendor_id").notNull(),
    phase: eventPhase("phase").notNull(),
    /** Order within the vendor's branch. */
    sequence: integer("sequence").notNull(),
    status: eventStatus("status").notNull().default("pending"),
    /** Evidence/data going into this phase. */
    input: jsonb("input"),
    /** Reasoning or result produced by this phase. */
    output: jsonb("output"),
    actor: eventActor("actor").notNull().default("agent"),
    /** Which branch of history this event belongs to. */
    branchId: uuid("branch_id").notNull(),
    /** For a corrected event, the original event it replaces. */
    forkedFrom: uuid("forked_from").references(
      (): AnyPgColumn => agentEvents.id,
    ),
    /**
     * For a compensating action, the act whose effect it reverses.
     *
     * Its own column rather than a field inside `output`, and deliberately
     * distinct from `forkedFrom`: `forkedFrom` means "this replaced that, and
     * that is no longer true", while `compensates` means "that is still true,
     * and this reverses it in the world". The compensated act stays live — an
     * audit record claiming access was never cut, when it was, is the failure
     * this column exists to prevent.
     */
    compensates: uuid("compensates").references(
      (): AnyPgColumn => agentEvents.id,
    ),
    /** Set on the original event once a correction supersedes it. */
    supersededBy: uuid("superseded_by").references(
      (): AnyPgColumn => agentEvents.id,
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("agent_events_session_idx").on(table.sessionId),
    index("agent_events_branch_idx").on(table.branchId),
    index("agent_events_vendor_seq_idx").on(
      table.sessionId,
      table.vendorId,
      table.sequence,
    ),
  ],
);

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
export type AgentEvent = typeof agentEvents.$inferSelect;
export type NewAgentEvent = typeof agentEvents.$inferInsert;

/**
 * Drift guard. `shared/types/events.ts` hand-writes `TraceEvent` so that
 * shared code never imports drizzle-orm (which would leak it into the client
 * bundle). This assertion fails the build if the table and that interface
 * stop agreeing, instead of letting them rot apart silently.
 */
type AssertAssignable<T extends U, U> = T;
export type _AgentEventMatchesTraceEvent = AssertAssignable<
  AgentEvent,
  TraceEvent
>;
