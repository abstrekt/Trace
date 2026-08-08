import { describe, expect, it } from "vitest";
import type { TraceEvent } from "../../shared/types/events";
import {
  deriveSessionStatus,
  vendorProgress,
} from "../../shared/utils/session";

function evt(
  o: Partial<TraceEvent> & Pick<TraceEvent, "id" | "phase" | "sequence">,
): TraceEvent {
  return {
    sessionId: "s1",
    vendorId: "v1",
    status: "done",
    input: null,
    output: null,
    actor: "agent",
    branchId: "b1",
    forkedFrom: null,
    compensates: null,
    supersededBy: null,
    createdAt: new Date("2026-08-05T10:00:00Z"),
    ...o,
  };
}

const complete = (vendorId: string): TraceEvent[] => [
  evt({ id: `${vendorId}-p`, phase: "perceive", sequence: 1, vendorId }),
  evt({ id: `${vendorId}-d`, phase: "decide", sequence: 2, vendorId }),
  evt({ id: `${vendorId}-a`, phase: "act", sequence: 3, vendorId }),
  evt({ id: `${vendorId}-o`, phase: "observe", sequence: 4, vendorId }),
];

const blockedAtDecide = (vendorId: string): TraceEvent[] => [
  evt({ id: `${vendorId}-p`, phase: "perceive", sequence: 1, vendorId }),
  evt({
    id: `${vendorId}-d`,
    phase: "decide",
    sequence: 2,
    vendorId,
    status: "blocked",
  }),
];

describe("deriveSessionStatus", () => {
  it("is planning with no events", () => {
    expect(deriveSessionStatus([])).toBe("planning");
  });

  it("is blocked when any live event is blocked", () => {
    expect(
      deriveSessionStatus([...complete("v1"), ...blockedAtDecide("v2")]),
    ).toBe("blocked");
  });

  it("is done only when every vendor reached observe", () => {
    expect(deriveSessionStatus([...complete("v1"), ...complete("v2")])).toBe(
      "done",
    );
  });

  it("is running when a vendor is mid-flight but nothing is blocked", () => {
    const partial = [
      evt({ id: "v2-p", phase: "perceive", sequence: 1, vendorId: "v2" }),
      evt({ id: "v2-d", phase: "decide", sequence: 2, vendorId: "v2" }),
    ];
    expect(deriveSessionStatus([...complete("v1"), ...partial])).toBe(
      "running",
    );
  });

  it("ignores a superseded blocked event — correcting it unblocks the session", () => {
    const corrected: TraceEvent[] = [
      evt({ id: "v1-p", phase: "perceive", sequence: 1 }),
      evt({
        id: "v1-d",
        phase: "decide",
        sequence: 2,
        status: "blocked",
        supersededBy: "v1-d2",
      }),
      evt({
        id: "v1-d2",
        phase: "decide",
        sequence: 2,
        actor: "human",
        branchId: "b2",
      }),
      evt({ id: "v1-a", phase: "act", sequence: 3, branchId: "b2" }),
      evt({ id: "v1-o", phase: "observe", sequence: 4, branchId: "b2" }),
    ];
    expect(deriveSessionStatus(corrected)).toBe("done");
  });

  it("blocked outranks done — one unresolved vendor holds the session", () => {
    expect(
      deriveSessionStatus([
        ...complete("v1"),
        ...complete("v2"),
        ...blockedAtDecide("v3"),
      ]),
    ).toBe("blocked");
  });
});

describe("vendorProgress", () => {
  it("reports per-vendor status, step count, and phase statuses", () => {
    const progress = vendorProgress([
      ...complete("v1"),
      ...blockedAtDecide("v2"),
    ]);

    expect(progress).toHaveLength(2);
    expect(progress[0]).toMatchObject({
      vendorId: "v1",
      status: "done",
      phases: 4,
    });
    expect(progress[0]!.phaseStatuses).toEqual([
      "done",
      "done",
      "done",
      "done",
    ]);
    expect(progress[1]).toMatchObject({
      vendorId: "v2",
      status: "blocked",
      phases: 2,
    });
    expect(progress[1]!.phaseStatuses).toEqual([
      "done",
      "blocked",
      "pending",
      "pending",
    ]);
  });

  it("surfaces each vendor’s decision for linking", () => {
    const [vendor] = vendorProgress(complete("v1"));
    expect(vendor!.decision?.phase).toBe("decide");
  });
});
