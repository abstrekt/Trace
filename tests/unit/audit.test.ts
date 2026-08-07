import { describe, expect, it } from "vitest";
import type { TraceEvent } from "../../shared/types/events";
import {
  auditEntrySummary,
  auditTimeSpan,
  filterAuditEntries,
  isHumanAction,
  isSupersededEntry,
} from "../../shared/utils/audit";
import { formatLocalTime } from "../../shared/utils/labels";

function evt(
  overrides: Partial<TraceEvent> &
    Pick<TraceEvent, "id" | "phase" | "sequence">,
): TraceEvent {
  return {
    sessionId: "session-1",
    vendorId: "vendor-1",
    status: "done",
    input: null,
    output: null,
    actor: "agent",
    branchId: "branch-a",
    forkedFrom: null,
    compensates: null,
    supersededBy: null,
    createdAt: new Date("2026-08-05T10:00:00Z"),
    ...overrides,
  };
}

const perceive = evt({
  id: "p1",
  phase: "perceive",
  sequence: 1,
  output: {
    summary: "Retrieved 3 compliance documents for Acme.",
    record: { accessScope: ["customer-pii", "billing-exports"] },
  },
});

const decide = evt({
  id: "d1",
  phase: "decide",
  sequence: 2,
  output: { recommendation: "revoke", reasoning: "SOC 2 expired" },
});

const humanCorrection = evt({
  id: "d2",
  phase: "decide",
  sequence: 2,
  actor: "human",
  forkedFrom: "d1",
  output: {
    recommendation: "retain",
    disputedCriterion: "SOC 2 Type II report",
  },
});

describe("auditEntrySummary", () => {
  it("uses perceive summary when present", () => {
    expect(auditEntrySummary(perceive)).toBe(
      "Retrieved 3 compliance documents for Acme.",
    );
  });

  it("renders decide as a recommendation sentence with scopes from perceive", () => {
    expect(auditEntrySummary(decide, [perceive, decide])).toBe(
      "Revoke access to customer PII and billing exports",
    );
  });

  it("describes human corrections with disputed criterion", () => {
    expect(auditEntrySummary(humanCorrection)).toBe(
      "Operator corrected decision — SOC 2 Type II report",
    );
  });

  it("uses act and observe output summaries", () => {
    expect(
      auditEntrySummary(
        evt({
          id: "a1",
          phase: "act",
          sequence: 3,
          output: { summary: "Access unchanged. No scopes revoked." },
        }),
      ),
    ).toBe("Access unchanged. No scopes revoked.");

    expect(
      auditEntrySummary(
        evt({
          id: "o1",
          phase: "observe",
          sequence: 4,
          output: { summary: "Vendor retained with monitoring." },
        }),
      ),
    ).toBe("Vendor retained with monitoring.");
  });
});

describe("filterAuditEntries", () => {
  const entries = [
    perceive,
    decide,
    humanCorrection,
    evt({ id: "d0", phase: "decide", sequence: 2, supersededBy: "d2" }),
  ];

  it("filters human actions", () => {
    expect(
      filterAuditEntries(entries, { activityFilter: "human" }).map((e) => e.id),
    ).toEqual(["d2"]);
  });

  it("filters superseded entries", () => {
    expect(
      filterAuditEntries(entries, { activityFilter: "superseded" }).map(
        (e) => e.id,
      ),
    ).toEqual(["d0"]);
  });

  it("composes vendor and activity filters", () => {
    const otherVendor = evt({
      id: "d3",
      phase: "decide",
      sequence: 2,
      vendorId: "vendor-2",
      actor: "human",
      forkedFrom: "x1",
    });
    const mixed = [...entries, otherVendor];
    expect(
      filterAuditEntries(mixed, {
        activityFilter: "human",
        vendorId: "vendor-2",
      }).map((e) => e.id),
    ).toEqual(["d3"]);
  });
});

describe("audit helpers", () => {
  it("classifies human actions and superseded rows", () => {
    expect(isHumanAction(humanCorrection)).toBe(true);
    expect(isHumanAction(decide)).toBe(false);
    expect(
      isSupersededEntry(
        evt({ id: "x", phase: "decide", sequence: 2, supersededBy: "y" }),
      ),
    ).toBe(true);
  });

  it("formats a time span across entries", () => {
    const entries = [
      evt({
        id: "a",
        phase: "perceive",
        sequence: 1,
        createdAt: "2026-08-05T12:04:00Z",
      }),
      evt({
        id: "b",
        phase: "decide",
        sequence: 2,
        createdAt: "2026-08-05T12:18:00Z",
      }),
    ];
    expect(auditTimeSpan(entries)).toBe("12:04–12:18 UTC");
  });

  it("formats activity timestamps as local clock with timezone label", () => {
    const originalTz = process.env.TZ;
    process.env.TZ = "Asia/Kolkata";
    try {
      expect(formatLocalTime("2026-08-05T12:04:00Z")).toBe("5:34pm (IST)");
    } finally {
      process.env.TZ = originalTz;
    }
  });
});
