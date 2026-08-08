import type { SessionStatus, TraceEvent } from "../types/events";
import { activePath } from "./events";
import { PHASE_SEQUENCE } from "./graph";

/**
 * Session status, computed from the events rather than stored alongside them.
 *
 * Storing it would be a second source of truth capable of disagreeing with the
 * event log — the same objection that ruled out a denormalised `is_active`
 * flag. See docs/03-architecture.md#reconstruction-rule.
 */
export function deriveSessionStatus(events: TraceEvent[]): SessionStatus {
  if (events.length === 0) return "planning";

  const live = activePath(events);

  // Anything paused for a human outranks everything else — it's the one state
  // that needs someone to act.
  if (live.some((e) => e.status === "blocked")) return "blocked";

  const vendorIds = [...new Set(events.map((e) => e.vendorId))];
  const everyVendorFinished = vendorIds.every((vendorId) =>
    activePath(events, vendorId).some(
      (e) => e.phase === "observe" && e.status === "done",
    ),
  );

  return everyVendorFinished ? "done" : "running";
}

/** Per-vendor progress, for the worklist and the graph's lanes. */
export function vendorProgress(events: TraceEvent[]) {
  const vendorIds = [...new Set(events.map((e) => e.vendorId))];

  return vendorIds.map((vendorId) => {
    const chain = activePath(events, vendorId);
    const blocked = chain.some((e) => e.status === "blocked");
    const finished = chain.some(
      (e) => e.phase === "observe" && e.status === "done",
    );

    return {
      vendorId,
      phases: chain.length,
      status: blocked
        ? ("blocked" as const)
        : finished
          ? ("done" as const)
          : ("running" as const),
      decision: chain.find((e) => e.phase === "decide"),
      phaseStatuses: PHASE_SEQUENCE.map(
        (phase) =>
          chain.find((e) => e.phase === phase)?.status ?? ("pending" as const),
      ),
    };
  });
}
