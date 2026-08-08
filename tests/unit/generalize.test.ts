import { describe, expect, it } from "vitest";
import { buildSessionEvents } from "../../fixtures/orchestrator";
import {
  BLOCKED_VENDOR_IDS,
  DPA_CRITERION,
  SOC2_CRITERION,
  TAX_CRITERION,
} from "../../fixtures/vendors";
import type { TraceEvent } from "../../shared/types/events";
import { generalizeCorrection } from "../../shared/utils/generalize";

/**
 * Built from the real seeded run rather than hand-made events: the claim is
 * about what this dataset actually contains, and a synthetic fixture could
 * make the rule look like it works on data that never ships.
 */
function run(): TraceEvent[] {
  return buildSessionEvents("session-under-test").map((event, index) => ({
    ...event,
    id: `e${index}`,
    supersededBy: null,
    createdAt: new Date(Date.now() + index * 1000),
  }));
}

/** Marks a vendor's decide as already corrected by a human. */
function withCorrection(events: TraceEvent[], vendorId: string): TraceEvent[] {
  return events.map((e) =>
    e.vendorId === vendorId && e.phase === "decide"
      ? { ...e, actor: "human" as const }
      : e,
  );
}

describe("generalizeCorrection", () => {
  it("carries Solstice’s defect to the vendor it already executed against", () => {
    // The arc this exists for: the agent cannot tell an absent DPA from an
    // unreturned one. Solstice stopped at the gate for it; Orillion did not,
    // and its access was already cut.
    const result = generalizeCorrection(run(), "solstice-crm", DPA_CRITERION);

    expect(result).not.toBeNull();
    expect(result!.matches.map((m) => m.vendorId)).toEqual(["orillion-cloud"]);

    const [orillion] = result!.matches;
    expect(orillion!.executed).toBe(true);
    expect(orillion!.confidence).toBeGreaterThan(0.9);
  });

  it("never returns the vendor that was just corrected", () => {
    const result = generalizeCorrection(run(), "solstice-crm", DPA_CRITERION);
    expect(result!.matches.map((m) => m.vendorId)).not.toContain(
      "solstice-crm",
    );
  });

  it("skips vendors a human has already dealt with", () => {
    // Surfacing a vendor the operator already fixed is noise that trains them
    // to ignore the panel.
    const result = generalizeCorrection(
      withCorrection(run(), "orillion-cloud"),
      "solstice-crm",
      DPA_CRITERION,
    );

    expect(result!.matches).toEqual([]);
  });

  it("puts executed decisions before ones still at the gate", () => {
    // An executed decision already changed the world; one parked at the gate
    // has not. The first is what an operator should look at first.
    const events = run();
    const result = generalizeCorrection(events, "solstice-crm", DPA_CRITERION);
    const executedFlags = result!.matches.map((m) => m.executed);

    expect([...executedFlags].sort((a, b) => Number(b) - Number(a))).toEqual(
      executedFlags,
    );
  });

  it("only fires for the criterion the operator actually named", () => {
    // The operator's judgement is what generalises. Firing the DPA rule
    // because a DPA happens to be missing — when they disputed something else
    // entirely — would be the system deciding on its own what went wrong.
    expect(
      generalizeCorrection(run(), "solstice-crm", TAX_CRITERION),
    ).toBeNull();
    expect(generalizeCorrection(run(), "solstice-crm", undefined)).toBeNull();
  });

  it("stays silent when the corrected vendor has no defect to generalise", () => {
    // Northwind has a DPA on file, so there is nothing about an absent one to
    // carry anywhere.
    expect(
      generalizeCorrection(run(), "northwind-logistics", DPA_CRITERION),
    ).toBeNull();
  });

  it("reports a rule with no other cases rather than hiding it", () => {
    // "Checked, nothing else" is an answer. Hiding the panel would leave the
    // operator assuming the question was never asked.
    const result = generalizeCorrection(
      run(),
      "ferrous-distribution",
      SOC2_CRITERION,
    );

    expect(result).not.toBeNull();
    expect(result!.rule).toMatch(/tier field/i);
    expect(result!.matches).toEqual([]);
  });

  it("gives every gated vendor a rule that names its own defect", () => {
    // Each of the four stops for a structurally different reason; a shared
    // rule string would mean the generalisation is not actually reading them.
    const events = run();
    const rules = BLOCKED_VENDOR_IDS.map(
      (id) =>
        generalizeCorrection(events, id, SOC2_CRITERION)?.rule ??
        generalizeCorrection(events, id, DPA_CRITERION)?.rule,
    );

    expect(rules.every(Boolean)).toBe(true);
    expect(new Set(rules).size).toBe(BLOCKED_VENDOR_IDS.length);
  });
});
