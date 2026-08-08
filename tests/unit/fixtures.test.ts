import { describe, expect, it } from "vitest";
import { buildSessionEvents } from "../../fixtures/orchestrator";
import type { CriterionResult, TraceEvent } from "../../shared/types/events";
import {
  BLOCKED_VENDOR_ID,
  BLOCKED_VENDOR_IDS,
  continuationFor,
  CRITERIA,
  DPA_CRITERION,
  retainFollowUp,
  REVIEW_THRESHOLD,
  SOC2_CRITERION,
  vendorById,
  vendors,
} from "../../fixtures/vendors";

const SESSION = "session-under-test";

describe("vendor fixtures", () => {
  it("gives every vendor a unique id", () => {
    expect(new Set(vendors.map((v) => v.id)).size).toBe(vendors.length);
  });

  it("blocks exactly the declared vendors", () => {
    const blocked = vendors.filter((v) =>
      v.chain.some((e) => e.phase === "decide" && e.status === "blocked"),
    );

    expect(blocked.map((v) => v.id).sort()).toEqual(
      [...BLOCKED_VENDOR_IDS].sort(),
    );
  });

  it("stops every blocked vendor at the review gate — act and observe never ran", () => {
    for (const id of BLOCKED_VENDOR_IDS) {
      const blocked = vendorById(id)!;
      expect(
        blocked.chain.map((e) => e.phase),
        id,
      ).toEqual(["perceive", "decide"]);
    }
  });

  it("runs every other vendor through the full loop", () => {
    for (const vendor of vendors.filter(
      (v) => !BLOCKED_VENDOR_IDS.includes(v.id),
    )) {
      expect(
        vendor.chain.map((e) => e.phase),
        vendor.id,
      ).toEqual(["perceive", "decide", "act", "observe"]);
      expect(
        vendor.chain.every((e) => e.status === "done"),
        vendor.id,
      ).toBe(true);
    }
  });

  it("numbers each vendor’s chain contiguously from 1", () => {
    for (const vendor of vendors) {
      const sequences = vendor.chain.map((e) => e.sequence);
      expect(sequences, vendor.id).toEqual(sequences.map((_, i) => i + 1));
    }
  });

  it("never revokes without an unmet criterion, nor retains with one", () => {
    // The per-criterion verdicts have to agree with the recommendation they
    // sit next to; a revoke justified by nothing unmet would be incoherent.
    for (const vendor of vendors) {
      const decide = vendor.chain.find((e) => e.phase === "decide")!;
      const { recommendation, criteriaResults } = decide.output as {
        recommendation: string;
        criteriaResults: CriterionResult[];
      };
      const unmet = criteriaResults.filter((r) => r.status === "unmet").length;

      if (recommendation === "revoke")
        expect(unmet, vendor.id).toBeGreaterThan(0);
      else expect(unmet, vendor.id).toBe(0);
    }
  });

  it("only pauses a decision the agent was unsure about", () => {
    // The gate engages on confidence — not on which way the decision went,
    // and not on whether a check failed. Orillion's correct revoke completed
    // while Meridian's low-confidence revoke stopped; Ledgerline stopped with
    // every criterion met.
    for (const vendor of vendors) {
      const decide = vendor.chain.find((e) => e.phase === "decide")!;
      const { confidence } = decide.output as { confidence: number };

      if (decide.status === "blocked")
        expect(confidence, vendor.id).toBeLessThan(REVIEW_THRESHOLD);
      else
        expect(confidence, vendor.id).toBeGreaterThanOrEqual(REVIEW_THRESHOLD);
    }
  });
});

describe("retainFollowUp", () => {
  it("never claims a SOC 2 renewal for a vendor whose SOC 2 is not expired", () => {
    // The defect this replaces: a single hardcoded "pending SOC 2 renewal"
    // string was written onto every retained override, contradicting three of
    // the four gated vendors' own document records.
    for (const vendor of vendors) {
      const soc2 = vendor.documents.find((d) => d.type === "soc2-type-ii");

      for (const criterion of [...CRITERIA, undefined]) {
        const { summary } = retainFollowUp(vendor, criterion);
        if (/renewal/i.test(summary)) {
          expect(
            soc2?.status,
            `${vendor.id} / ${criterion ?? "no criterion"}`,
          ).toBe("expired");
        }
      }
    }
  });

  it("names each gated vendor’s own cause", () => {
    const cause = (id: string, criterion: string) =>
      retainFollowUp(vendorById(id)!, criterion).summary;

    // Lapsed SOC 2, renewal genuinely under way.
    expect(cause(BLOCKED_VENDOR_ID, SOC2_CRITERION)).toMatch(
      /renewal is in progress/,
    );
    // SOC 2 current to 2027 — what the report covers is the question.
    expect(cause("ledgerline-analytics", SOC2_CRITERION)).toMatch(
      /current through/,
    );
    // The registry returned nothing; "never signed" and "not fetched" look alike.
    expect(cause("solstice-crm", DPA_CRITERION)).toMatch(/absent, not expired/);
    // A classification error, diagnosed ahead of any criterion verdict.
    expect(cause("ferrous-distribution", SOC2_CRITERION)).toMatch(/Re-tiering/);
  });

  it("gives the four gated vendors four different follow-ups", () => {
    const disputes: Array<[string, string]> = [
      [BLOCKED_VENDOR_ID, SOC2_CRITERION],
      ["ledgerline-analytics", SOC2_CRITERION],
      ["solstice-crm", DPA_CRITERION],
      ["ferrous-distribution", SOC2_CRITERION],
    ];

    const summaries = disputes.map(
      ([id, criterion]) => retainFollowUp(vendorById(id)!, criterion).summary,
    );

    expect(new Set(summaries).size).toBe(disputes.length);
  });

  it("names no cause when the operator disputed nothing identifiable", () => {
    // Silence is the honest default — inventing a reason is the bug.
    const { summary } = retainFollowUp(vendorById("calyx-analytics")!);
    expect(summary).not.toMatch(/SOC 2|DPA|re-tier/i);
  });
});

describe("continuationFor", () => {
  it("retaining leaves scopes intact; revoking removes them", () => {
    expect(
      (continuationFor(BLOCKED_VENDOR_ID, "retain")[0]!.output as any).action,
    ).toBe("access-retained");
    expect(
      (continuationFor(BLOCKED_VENDOR_ID, "revoke")[0]!.output as any).action,
    ).toBe("access-revoked");
  });

  it("threads the disputed criterion into the observe’s follow-up", () => {
    const observed = (criterion?: string) =>
      (
        continuationFor("solstice-crm", "retain", {
          disputedCriterion: criterion,
        })[1]!.output as any
      ).summary;

    expect(observed(DPA_CRITERION)).toMatch(/absent, not expired/);
    expect(observed()).not.toMatch(/absent, not expired/);
  });
});

describe("buildSessionEvents", () => {
  const events = buildSessionEvents(SESSION);

  it("gives each vendor its own branch", () => {
    const byVendor = new Map<string, Set<string>>();
    for (const e of events) {
      byVendor.set(
        e.vendorId,
        (byVendor.get(e.vendorId) ?? new Set()).add(e.branchId),
      );
    }

    // One branch per vendor...
    for (const [vendorId, branches] of byVendor) {
      expect(branches.size, vendorId).toBe(1);
    }
    // ...and no two vendors share one.
    const allBranches = [...byVendor.values()].flatMap((s) => [...s]);
    expect(new Set(allBranches).size).toBe(vendors.length);
  });

  it("seeds one blocked decide per declared vendor and no others", () => {
    const blocked = events.filter(
      (e) => e.phase === "decide" && e.status === "blocked",
    );
    expect(blocked.map((e) => e.vendorId).sort()).toEqual(
      [...BLOCKED_VENDOR_IDS].sort(),
    );
  });

  it("is deterministic — repeated builds differ only by branch id", () => {
    const strip = (list: typeof events) =>
      list.map(({ branchId, ...rest }) => rest);
    expect(strip(buildSessionEvents(SESSION))).toEqual(
      strip(buildSessionEvents(SESSION)),
    );
  });
});

describe("continuationFor — reversing an act that already ran", () => {
  const NOW = new Date("2026-08-10T12:00:00Z");

  /** An executed revocation, three days before "now". */
  const revoked = (scopes: string[] = ["customer-pii", "audit-logs"]) =>
    ({
      id: "a1",
      sessionId: "s1",
      vendorId: "orillion-cloud",
      phase: "act",
      sequence: 3,
      status: "done",
      input: null,
      output: { action: "access-revoked", scopes },
      actor: "agent",
      branchId: "b1",
      forkedFrom: null,
      compensates: null,
      supersededBy: null,
      createdAt: new Date("2026-08-07T12:00:00Z"),
    }) as TraceEvent;

  it("restores rather than retains — retained asserts a continuity that never existed", () => {
    const [act] = continuationFor("orillion-cloud", "retain", {
      priorAct: revoked(),
      now: NOW,
    });

    expect((act!.output as any).action).toBe("access-restored");
    expect((act!.output as any).summary).toMatch(/reverses the revocation/i);
  });

  it("names the scopes that were actually cut, not the vendor’s file today", () => {
    // A run from two quarters ago revoked whatever it revoked then. Reading
    // the fixture definition would restore something that was never taken.
    const [act] = continuationFor("orillion-cloud", "retain", {
      priorAct: revoked(["billing-exports"]),
      now: NOW,
    });

    expect((act!.output as any).scopes).toEqual(["billing-exports"]);
  });

  it("refuses to call the reversal undone, and states the notice as owed", () => {
    const [, observe] = continuationFor("orillion-cloud", "retain", {
      priorAct: revoked(),
      now: NOW,
    });
    const summary = (observe!.output as any).summary as string;

    expect(summary).toMatch(/is not undone/i);
    expect(summary).toMatch(/3 days/);
    expect(summary).toMatch(/owed/i);
    // Nothing in this system notifies anyone; claiming otherwise is the same
    // class of falsehood as a fabricated remediation.
    expect(summary).not.toMatch(/\bnotice sent\b|\bhas been notified\b/i);
    expect(summary).not.toMatch(/\bresolved\b|as if it never happened/i);
  });

  it("runs nothing when the operator changed the reasoning, not the outcome", () => {
    // The act already carried out what the corrected decision concludes, so a
    // new one would be a phantom action on the record.
    expect(
      continuationFor("orillion-cloud", "revoke", {
        priorAct: revoked(),
        now: NOW,
      }),
    ).toEqual([]);
  });
});
