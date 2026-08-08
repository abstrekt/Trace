import type { PlannedEvent } from "../shared/types/events";
import { vendors } from "./vendors";
import type { VendorFixture } from "./vendors";

/**
 * Builds the full event set for a demo session.
 *
 * Each vendor's original run gets its own `branchId` — the chains are
 * independent, so corrections to one never renumber or re-branch another.
 *
 * Deterministic apart from branch id generation: given the same fixtures, the
 * output is identical every time. That's what makes the demo repeatable.
 */
export function buildSessionEvents(
  sessionId: string,
  vendorList: VendorFixture[] = vendors,
): PlannedEvent[] {
  return vendorList.flatMap((vendor) => {
    const branchId = crypto.randomUUID();

    return vendor.chain.map((event) => ({
      sessionId,
      vendorId: vendor.id,
      phase: event.phase,
      sequence: event.sequence,
      status: event.status,
      input: event.input,
      output: event.output,
      actor: "agent" as const,
      branchId,
      forkedFrom: null,
      // A seeded run reverses nothing; compensation only ever arises from a
      // correction to an act that already executed.
      compensates: null,
    }));
  });
}
