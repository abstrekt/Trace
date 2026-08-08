import { describe, expect, it } from "vitest";
import type {
  ContinuationTemplate,
  TraceEvent,
} from "../../shared/types/events";
import { activePath, auditTrail } from "../../shared/utils/events";
import { correctionContext, planCorrection } from "../../shared/utils/replay";

const SESSION = "session-1";
const BRANCH_A = "branch-a";
const NEW_BRANCH = "branch-b";

function evt(
  overrides: Partial<TraceEvent> &
    Pick<TraceEvent, "id" | "phase" | "sequence">,
): TraceEvent {
  return {
    sessionId: SESSION,
    vendorId: "vendor-1",
    status: "done",
    input: null,
    output: null,
    actor: "agent",
    branchId: BRANCH_A,
    forkedFrom: null,
    compensates: null,
    supersededBy: null,
    createdAt: new Date("2026-08-05T10:00:00Z"),
    ...overrides,
  };
}

/** Session parked at the review gate: act/observe have not run. */
const blockedChain: TraceEvent[] = [
  evt({ id: "p1", phase: "perceive", sequence: 1 }),
  evt({
    id: "d1",
    phase: "decide",
    sequence: 2,
    status: "blocked",
    output: { recommendation: "revoke", reasoning: "SOC 2 expired" },
  }),
];

/** A vendor whose chain already ran to completion. */
const completedChain: TraceEvent[] = [
  ...blockedChain.map((e) =>
    e.id === "d1" ? { ...e, status: "done" as const } : e,
  ),
  evt({ id: "a1", phase: "act", sequence: 3 }),
  evt({ id: "o1", phase: "observe", sequence: 4 }),
];

const continuation: ContinuationTemplate[] = [
  {
    phase: "act",
    status: "done",
    input: null,
    output: { action: "access-retained" },
  },
  {
    phase: "observe",
    status: "done",
    input: null,
    output: { summary: "retained" },
  },
];

const correction = {
  recommendation: "retain",
  reasoning: "DPA + attestation cover it",
};

function plan(events: TraceEvent[], targetId = "d1") {
  const result = planCorrection(events, targetId, correction, {
    branchId: NEW_BRANCH,
    continuation,
  });
  if (!result.ok)
    throw new Error(`expected plan, got refusal: ${result.refusal.reason}`);
  return result.plan;
}

/** Applies a plan the way the database would, so `activePath` can be asked
 *  what the record looks like afterwards. */
function applyPlan(
  events: TraceEvent[],
  plan: {
    steps: {
      event: Omit<TraceEvent, "id" | "supersededBy" | "createdAt">;
      supersedes: string | null;
    }[];
  },
): TraceEvent[] {
  const inserted = plan.steps.map((step, index) => ({
    ...step.event,
    id: `new-${index}`,
    supersededBy: null,
    createdAt: new Date("2026-08-07T10:00:00Z"),
  })) as TraceEvent[];

  const supersededBy = new Map(
    plan.steps.flatMap((step, index) =>
      step.supersedes ? [[step.supersedes, `new-${index}`] as const] : [],
    ),
  );

  return [
    ...events.map((e) =>
      supersededBy.has(e.id)
        ? { ...e, supersededBy: supersededBy.get(e.id)! }
        : e,
    ),
    ...inserted,
  ];
}

describe("planCorrection — forking", () => {
  it("supersedes the target with a human-authored decide that reuses its sequence", () => {
    const [first] = plan(blockedChain).steps;

    expect(first!.supersedes).toBe("d1");
    expect(first!.event.phase).toBe("decide");
    expect(first!.event.actor).toBe("human");
    expect(first!.event.sequence).toBe(2);
    expect(first!.event.forkedFrom).toBe("d1");
    expect(first!.event.branchId).toBe(NEW_BRANCH);
    expect(first!.event.output).toMatchObject({
      recommendation: "retain",
      correctedFrom: "d1",
    });
  });

  it("carries the original input forward — a correction changes reasoning, not evidence", () => {
    const withInput = blockedChain.map((e) =>
      e.id === "d1" ? { ...e, input: { policy: "processor-tier" } } : e,
    );
    const [first] = plan(withInput).steps;
    expect(first!.event.input).toEqual({ policy: "processor-tier" });
  });

  it("carries disputedCriterion into the corrected output when the caller supplies one", () => {
    const result = planCorrection(
      blockedChain,
      "d1",
      { ...correction, disputedCriterion: "Signed DPA required" },
      { branchId: NEW_BRANCH, continuation },
    );
    if (!result.ok) throw new Error("expected plan");
    expect(result.plan.steps[0]!.event.output).toMatchObject({
      disputedCriterion: "Signed DPA required",
    });
  });

  it("leaves disputedCriterion undefined when the caller omits it", () => {
    const [first] = plan(blockedChain).steps;
    expect(
      (first!.event.output as Record<string, unknown>).disputedCriterion,
    ).toBeUndefined();
  });

  it("carries the operator's cited documents into the corrected output", () => {
    const result = planCorrection(
      blockedChain,
      "d1",
      { ...correction, evidenceRefs: ["security-attestation", "dpa"] },
      { branchId: NEW_BRANCH, continuation },
    );
    if (!result.ok) throw new Error("expected plan");
    expect(result.plan.steps[0]!.event.output).toMatchObject({
      evidenceRefs: ["security-attestation", "dpa"],
    });
  });

  // "Cited nothing" and "this field didn't exist" must not read differently
  // on an audit record, so an empty list is dropped rather than stored.
  it("omits evidenceRefs entirely when the operator cites nothing", () => {
    const [omitted] = plan(blockedChain).steps;
    expect(
      (omitted!.event.output as Record<string, unknown>).evidenceRefs,
    ).toBeUndefined();

    const empty = planCorrection(
      blockedChain,
      "d1",
      { ...correction, evidenceRefs: [] },
      { branchId: NEW_BRANCH, continuation },
    );
    if (!empty.ok) throw new Error("expected plan");
    expect(
      (empty.plan.steps[0]!.event.output as Record<string, unknown>)
        .evidenceRefs,
    ).toBeUndefined();
  });

  it("puts every new event on the one new branch", () => {
    const branches = new Set(
      plan(blockedChain).steps.map((s) => s.event.branchId),
    );
    expect([...branches]).toEqual([NEW_BRANCH]);
  });
});

describe("correctionContext — which shape a correction takes", () => {
  const target = (events: TraceEvent[], id = "d1") =>
    events.find((e) => e.id === id)!;

  it("replays when the vendor is parked at the gate", () => {
    const context = correctionContext(blockedChain, target(blockedChain));

    expect(context.mode).toBe("replay");
    expect(context.priorAct).toBeNull();
  });

  it("compensates once an act has executed", () => {
    const context = correctionContext(completedChain, target(completedChain));

    expect(context.mode).toBe("compensate");
    expect(context.priorAct?.id).toBe("a1");
  });

  it("another vendor’s executed act does not drag this one into compensation", () => {
    // FR8 at the mode boundary: the cheapest way to break branch isolation
    // would be to pick the wrong vendor's act as the thing to reverse.
    const twoVendors: TraceEvent[] = [
      ...blockedChain,
      evt({ id: "ax", phase: "act", sequence: 3, vendorId: "vendor-2" }),
    ];

    expect(correctionContext(twoVendors, target(twoVendors)).mode).toBe(
      "replay",
    );
  });

  it("a superseded act does not count as having executed", () => {
    const supersededAct = completedChain.map((e) =>
      e.id === "a1" ? { ...e, supersededBy: "gone" } : e,
    );
    const withoutObserve = supersededAct.filter((e) => e.id !== "o1");

    expect(correctionContext(withoutObserve, target(withoutObserve)).mode).toBe(
      "replay",
    );
  });
});

describe("planCorrection — continuation", () => {
  it("creates act and observe fresh when they never ran", () => {
    const steps = plan(blockedChain).steps;

    expect(steps.map((s) => s.event.phase)).toEqual([
      "decide",
      "act",
      "observe",
    ]);
    // Nothing to replace — they are genuinely new, not corrections.
    expect(steps[1]!.supersedes).toBeNull();
    expect(steps[1]!.event.forkedFrom).toBeNull();
    expect(steps[2]!.supersedes).toBeNull();
  });

  it("numbers continuation phases after the corrected decision", () => {
    expect(plan(blockedChain).steps.map((s) => s.event.sequence)).toEqual([
      2, 3, 4,
    ]);
  });

  it("does not supersede an act that already executed — it compensates it", () => {
    // Inverted deliberately. This used to assert the act and observe were
    // superseded, which made the audit record claim the revocation never
    // happened. They are true statements about the world and stay live; the
    // decision alone is superseded, because that is the part that no longer
    // stands.
    const steps = plan(completedChain).steps;

    expect(steps.map((s) => s.supersedes)).toEqual(["d1", null, null]);
    expect(steps[1]!.event.compensates).toBe("a1");
    // Not `a1`. `forkedFrom` drives buildGraph's superseded-generation walk, so
    // pointing it at a still-live event would render that event twice under
    // one id.
    expect(steps[1]!.event.forkedFrom).toBeNull();
  });

  it("appends after the live tail rather than colliding with it", () => {
    const steps = plan(completedChain).steps;
    const planned = steps.map((s) => s.event.sequence);
    const live = activePath(completedChain, "vendor-1").map((e) => e.sequence);

    expect(planned).toEqual([5, 6, 7]);
    expect(planned.filter((s) => live.includes(s))).toEqual([]);
  });

  // The operator changed the reasoning, not the outcome, so `continuationFor`
  // returns nothing to run. Appending the decision after the observe that
  // closed the run made `cycleIndex` read it as a second pass, which
  // `buildGraph` then completed with "not yet run" placeholders for an act and
  // an observe that never come.
  describe("when the correction changes no outcome", () => {
    /** An act with a real effect, so `actAgrees` can recognise it — unlike the
     *  shared fixture's, which carries no output at all. */
    const retained: TraceEvent[] = completedChain.map((e) =>
      e.id === "a1" ? { ...e, output: { action: "access-retained" } } : e,
    );

    function noOpPlan() {
      const result = planCorrection(retained, "d1", correction, {
        branchId: NEW_BRANCH,
        continuation: [],
      });
      if (!result.ok)
        throw new Error(`expected plan, got ${result.refusal.reason}`);
      return result.plan;
    }

    it("plans the decision alone, in the place of the one it replaces", () => {
      const steps = noOpPlan().steps;

      expect(steps).toHaveLength(1);
      expect(steps[0]!.event.sequence).toBe(2);
      expect(steps[0]!.supersedes).toBe("d1");
      expect(steps[0]!.event.compensates).toBeNull();
    });

    it("leaves the live path reading perceive → decide → act → observe", () => {
      const applied = applyPlan(retained, noOpPlan());

      expect(activePath(applied, "vendor-1").map((e) => e.phase)).toEqual([
        "perceive",
        "decide",
        "act",
        "observe",
      ]);
    });
  });

  it("only the act compensates — the observe records, it does not reverse", () => {
    const steps = plan(completedChain).steps;
    expect(steps[2]!.event.compensates).toBeNull();
  });

  it("reverses the latest live act, not one already superseded", () => {
    // A vendor corrected twice: the second compensation must reverse the
    // restoration, not re-reverse the original revocation. What matters is the
    // world's current state.
    const withPriorCorrection: TraceEvent[] = [
      ...completedChain.map((e) =>
        e.id === "a1" ? { ...e, supersededBy: "a2" } : e,
      ),
      evt({ id: "a2", phase: "act", sequence: 3, branchId: "branch-x" }),
    ];

    const actStep = plan(withPriorCorrection).steps.find(
      (s) => s.event.phase === "act",
    );

    expect(actStep!.event.compensates).toBe("a2");
  });

  it("leaves the executed act and observe live after the plan is applied", () => {
    const applied = applyPlan(completedChain, plan(completedChain));
    const liveIds = activePath(applied, "vendor-1").map((e) => e.id);

    expect(liveIds).toContain("a1");
    expect(liveIds).toContain("o1");
  });

  it("a compensated vendor’s live path holds two acts and two observes", () => {
    // The shape, pinned so nobody "fixes" it later: the loop genuinely ran
    // twice, and the record says so.
    const applied = applyPlan(completedChain, plan(completedChain));
    const phases = activePath(applied, "vendor-1").map((e) => e.phase);

    expect(phases.filter((p) => p === "act")).toHaveLength(2);
    expect(phases.filter((p) => p === "observe")).toHaveLength(2);
    expect(phases.filter((p) => p === "decide")).toHaveLength(1);
  });
});

describe("planCorrection — branch isolation (FR8)", () => {
  it("never touches another vendor’s events", () => {
    const twoVendors: TraceEvent[] = [
      ...completedChain,
      evt({ id: "p2", phase: "perceive", sequence: 1, vendorId: "vendor-2" }),
      evt({ id: "d2", phase: "decide", sequence: 2, vendorId: "vendor-2" }),
      evt({ id: "a2", phase: "act", sequence: 3, vendorId: "vendor-2" }),
    ];

    const steps = plan(twoVendors).steps;

    expect(steps.every((s) => s.event.vendorId === "vendor-1")).toBe(true);
    expect(steps.map((s) => s.supersedes)).not.toContain("d2");
    expect(steps.map((s) => s.supersedes)).not.toContain("a2");
  });

  it("does not renumber around a same-sequence event belonging to another vendor", () => {
    const twoVendors: TraceEvent[] = [
      ...blockedChain,
      evt({ id: "x9", phase: "observe", sequence: 9, vendorId: "vendor-2" }),
    ];
    expect(plan(twoVendors).steps.map((s) => s.event.sequence)).toEqual([
      2, 3, 4,
    ]);
  });
});

describe("planCorrection — refusals", () => {
  it("refuses an unknown event", () => {
    const result = planCorrection(blockedChain, "nope", correction, {
      branchId: NEW_BRANCH,
      continuation,
    });
    expect(result).toEqual({ ok: false, refusal: { reason: "not-found" } });
  });

  it("refuses a non-decide event", () => {
    const result = planCorrection(blockedChain, "p1", correction, {
      branchId: NEW_BRANCH,
      continuation,
    });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.refusal).toEqual({
        reason: "not-decide",
        phase: "perceive",
      });
  });

  it("refuses to fork an already-superseded event", () => {
    const superseded = blockedChain.map((e) =>
      e.id === "d1" ? { ...e, supersededBy: "d2" } : e,
    );
    const result = planCorrection(superseded, "d1", correction, {
      branchId: NEW_BRANCH,
      continuation,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.refusal).toEqual({
        reason: "already-superseded",
        supersededBy: "d2",
      });
    }
  });

  // The criterion is quoted verbatim on the record as "corrects: …", picks
  // which follow-up the continuation writes, and is what generalisation
  // matches on. The model's suggestion is already held to the policy's exact
  // wording; a correction posted straight to the API was the way round it.
  it("refuses a disputed criterion the decision was never assessed against", () => {
    const assessed = blockedChain.map((e) =>
      e.id === "d1"
        ? { ...e, input: { policy: "p", criteria: ["Signed DPA required"] } }
        : e,
    );
    const result = planCorrection(
      assessed,
      "d1",
      { ...correction, disputedCriterion: "Invented criterion" },
      { branchId: NEW_BRANCH, continuation },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.refusal).toEqual({
        reason: "not-a-criterion",
        criterion: "Invented criterion",
      });
    }
  });

  it("accepts a disputed criterion the decision does state", () => {
    const assessed = blockedChain.map((e) =>
      e.id === "d1"
        ? { ...e, input: { policy: "p", criteria: ["Signed DPA required"] } }
        : e,
    );
    const result = planCorrection(
      assessed,
      "d1",
      { ...correction, disputedCriterion: "Signed DPA required" },
      { branchId: NEW_BRANCH, continuation },
    );
    expect(result.ok).toBe(true);
  });

  it("allows a live act to stay live when a later step compensates it", () => {
    // Inverted: an act-only continuation used to orphan the observe. Now the
    // act is compensated and the observe legitimately records something that
    // really happened, so neither is orphaned.
    expect(() =>
      planCorrection(completedChain, "d1", correction, {
        branchId: NEW_BRANCH,
        continuation: [continuation[0]!],
      }),
    ).not.toThrow();
  });

  it("still refuses when a live act is left uncompensated", () => {
    // Two live acts, one compensating step: the second act is descended from a
    // decision that no longer stands, and nothing reverses it.
    const twoActs: TraceEvent[] = [
      ...completedChain,
      evt({ id: "a1b", phase: "act", sequence: 5 }),
      evt({ id: "o1b", phase: "observe", sequence: 6 }),
    ];

    expect(() =>
      planCorrection(twoActs, "d1", correction, {
        branchId: NEW_BRANCH,
        continuation: [continuation[0]!],
      }),
    ).toThrow(/orphan/i);
  });

  it("still refuses when the continuation covers nothing at all", () => {
    expect(() =>
      planCorrection(completedChain, "d1", correction, {
        branchId: NEW_BRANCH,
        continuation: [],
      }),
    ).toThrow(/orphan/i);
  });

  it("an observe is only excused by a compensated act before it", () => {
    // A stray live observe with no act ahead of it has nothing reversing it.
    const observeOnly: TraceEvent[] = [
      ...blockedChain.map((e) =>
        e.id === "d1" ? { ...e, status: "done" as const } : e,
      ),
      evt({ id: "o9", phase: "observe", sequence: 3 }),
    ];

    expect(() =>
      planCorrection(observeOnly, "d1", correction, {
        branchId: NEW_BRANCH,
        continuation: [],
      }),
    ).toThrow(/orphan/i);
  });
});

describe("append-only guarantee", () => {
  it("emits no step that could change an existing event", () => {
    for (const events of [blockedChain, completedChain]) {
      for (const step of plan(events).steps) {
        // A step can only insert, and optionally point an old event at the new
        // one. There is no field here capable of editing prior content.
        expect(Object.keys(step).sort()).toEqual(["event", "supersedes"]);
        expect("id" in step.event).toBe(false);
      }
    }
  });

  it("leaves the original events untouched in the caller’s array", () => {
    const snapshot = structuredClone(completedChain);
    plan(completedChain);
    expect(completedChain).toEqual(snapshot);
  });
});

describe("reconstruction helpers", () => {
  it("activePath excludes superseded events and orders by sequence", () => {
    const forked: TraceEvent[] = [
      ...blockedChain.map((e) =>
        e.id === "d1" ? { ...e, supersededBy: "d2" } : e,
      ),
      evt({
        id: "d2",
        phase: "decide",
        sequence: 2,
        actor: "human",
        branchId: NEW_BRANCH,
      }),
      evt({ id: "a2", phase: "act", sequence: 3, branchId: NEW_BRANCH }),
    ];

    expect(activePath(forked).map((e) => e.id)).toEqual(["p1", "d2", "a2"]);
  });

  it("activePath shares upstream events rather than duplicating them", () => {
    const forked: TraceEvent[] = [
      ...blockedChain.map((e) =>
        e.id === "d1" ? { ...e, supersededBy: "d2" } : e,
      ),
      evt({ id: "d2", phase: "decide", sequence: 2, branchId: NEW_BRANCH }),
    ];
    const perceives = activePath(forked).filter((e) => e.phase === "perceive");
    expect(perceives).toHaveLength(1);
    expect(perceives[0]!.branchId).toBe(BRANCH_A);
  });

  it("auditTrail keeps superseded events", () => {
    const forked: TraceEvent[] = [
      ...blockedChain.map((e) =>
        e.id === "d1" ? { ...e, supersededBy: "d2" } : e,
      ),
      evt({
        id: "d2",
        phase: "decide",
        sequence: 2,
        createdAt: new Date("2026-08-05T11:00:00Z"),
      }),
    ];

    expect(auditTrail(forked).map((e) => e.id)).toEqual(["p1", "d1", "d2"]);
  });

  it("scopes to one vendor when asked", () => {
    const twoVendors = [
      ...blockedChain,
      evt({ id: "z1", phase: "perceive", sequence: 1, vendorId: "vendor-2" }),
    ];
    expect(activePath(twoVendors, "vendor-2").map((e) => e.id)).toEqual(["z1"]);
  });
});
