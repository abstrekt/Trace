import { describe, expect, it } from "vitest";
import type { TraceEvent } from "../../shared/types/events";
import {
  COLUMN_WIDTH,
  CARD_HEIGHT,
  CARD_WIDTH,
  cardHeightFor,
  edgeSpan,
  GATED_CARD_HEIGHT,
  GENERATION_OFFSET,
  CYCLE_OFFSET,
  LANE_PADDING,
  PHASE_SEQUENCE,
  ROW_HEIGHT,
  buildGraph,
  laneOffsets,
} from "../../shared/utils/graph";
import {
  graphNavTarget,
  layoutDrifted,
  orderGraphNodes,
} from "../../shared/utils/graphNav";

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

/** Stops after decide — incomplete, so its lane needs attention. */
const chain = (vendorId: string): TraceEvent[] => [
  evt({ id: `${vendorId}-p`, phase: "perceive", sequence: 1, vendorId }),
  evt({ id: `${vendorId}-d`, phase: "decide", sequence: 2, vendorId }),
];

/** All four phases, all `done` — a resolved vendor with nothing left to review. */
const cleanChain = (vendorId: string): TraceEvent[] =>
  PHASE_SEQUENCE.map((phase, i) =>
    evt({ id: `${vendorId}-${phase}`, phase, sequence: i + 1, vendorId }),
  );

/** v1 corrected once: original decide superseded by a human one. */
const corrected: TraceEvent[] = [
  evt({ id: "p", phase: "perceive", sequence: 1 }),
  evt({
    id: "d1",
    phase: "decide",
    sequence: 2,
    status: "blocked",
    supersededBy: "d2",
  }),
  evt({
    id: "d2",
    phase: "decide",
    sequence: 2,
    actor: "human",
    branchId: "b2",
    forkedFrom: "d1",
  }),
  evt({ id: "a", phase: "act", sequence: 3, branchId: "b2" }),
];

/** Where a vendor's lane sits, per the layout itself — lanes vary in height,
 *  so a test that multiplied ROW_HEIGHT would be asserting the old model. */
function laneY(events: TraceEvent[], vendorId: string) {
  return laneOffsets(events).find((l) => l.vendorId === vendorId)!.y;
}

/**
 * The line every card in a lane is centred on.
 *
 * Cards no longer share a `y` — they're different heights and hang from a
 * common *centre* rather than a common ceiling, so asserting equal tops would
 * be asserting the old model.
 */
function rowCentre(events: TraceEvent[], vendorId: string) {
  return laneY(events, vendorId) + GATED_CARD_HEIGHT / 2;
}

describe("buildGraph — layout", () => {
  it("gives each vendor its own row", () => {
    const events = [...chain("v1"), ...chain("v2")];
    const { nodes, vendorIds } = buildGraph(events);

    expect(vendorIds).toEqual(["v1", "v2"]);
    for (const vendorId of vendorIds) {
      expect(
        nodes
          .filter((n) => n.data.event.vendorId === vendorId)
          .every(
            (n) =>
              n.position.y +
                cardHeightFor(n.data.event, n.data.superseded) / 2 ===
              rowCentre(events, vendorId),
          ),
      ).toBe(true);
    }
    // Distinct bands, not stacked on each other.
    expect(laneY(events, "v1")).not.toBe(laneY(events, "v2"));
  });

  it("places phases left to right by sequence", () => {
    const { nodes } = buildGraph(chain("v1"));
    expect(nodes.map((n) => n.position.x)).toEqual([0, COLUMN_WIDTH]);
  });

  it("connects consecutive steps along the live path", () => {
    const { edges } = buildGraph(chain("v1"));
    const flow = edges.filter((e) => e.kind === "flow");
    expect(flow).toHaveLength(1);
    expect(flow[0]).toMatchObject({
      source: "v1-p",
      target: "v1-d",
      kind: "flow",
    });
  });

  it("does not connect across vendors", () => {
    const { edges } = buildGraph([...chain("v1"), ...chain("v2")]);
    // Every id — event or placeholder — carries its vendor, so a stray
    // cross-vendor edge shows up as a prefix mismatch.
    const vendorOf = (id: string) => id.match(/v\d/)![0];

    for (const edge of edges) {
      expect(vendorOf(edge.source)).toBe(vendorOf(edge.target));
    }
  });
});

describe("buildGraph — un-run phases", () => {
  it("places a dimmed placeholder in every phase the chain never reached", () => {
    const { pendingNodes } = buildGraph(chain("v1"));

    expect(pendingNodes.map((n) => n.data.phase)).toEqual(["act", "observe"]);
    expect(pendingNodes.map((n) => n.position.x)).toEqual([
      2 * COLUMN_WIDTH,
      3 * COLUMN_WIDTH,
    ]);
    expect(pendingNodes.every((n) => n.data.vendorId === "v1")).toBe(true);
  });

  it("adds none for a chain that ran to completion", () => {
    expect(buildGraph(cleanChain("v1")).pendingNodes).toEqual([]);
  });

  it("chains placeholders on from the last step that ran", () => {
    const { edges } = buildGraph(chain("v1"));
    const pending = edges.filter((e) => e.kind === "pending");

    expect(pending.map((e) => [e.source, e.target])).toEqual([
      ["v1-d", "pending-v1-act"],
      ["pending-v1-act", "pending-v1-observe"],
    ]);
  });

  it("marks placeholders gated when the chain stopped at a review gate", () => {
    const blocked = [
      evt({ id: "v1-p", phase: "perceive", sequence: 1 }),
      evt({ id: "v1-d", phase: "decide", sequence: 2, status: "blocked" }),
    ];

    expect(buildGraph(blocked).pendingNodes.every((n) => n.data.gated)).toBe(
      true,
    );
    // Still mid-flight, not waiting on a human.
    expect(
      buildGraph(chain("v1")).pendingNodes.every((n) => n.data.gated),
    ).toBe(false);
  });

  it("keeps placeholders on their vendor’s own row", () => {
    const events = [...chain("v1"), ...chain("v2")];
    const { pendingNodes } = buildGraph(events);

    for (const vendorId of ["v1", "v2"]) {
      expect(
        pendingNodes
          .filter((n) => n.data.vendorId === vendorId)
          .every(
            (n) =>
              n.position.y + CARD_HEIGHT / 2 === rowCentre(events, vendorId),
          ),
      ).toBe(true);
    }
  });
});

describe("buildGraph — lanes", () => {
  it("renders a complete chain as four phase nodes", () => {
    const { nodes, pendingNodes } = buildGraph(cleanChain("v1"));

    expect(nodes).toHaveLength(4);
    expect(nodes.map((n) => n.data.event.phase)).toEqual(PHASE_SEQUENCE);
    expect(pendingNodes).toEqual([]);
  });

  it("gives every lane full row height", () => {
    const { lanes } = buildGraph(cleanChain("v1"));

    expect(lanes[0]!.height).toBe(ROW_HEIGHT);
  });

  it("puts lanes that need attention above resolved ones", () => {
    const events = [...cleanChain("clean"), ...chain("open")];
    const { lanes } = buildGraph(events);

    expect(lanes.map((l) => l.vendorId)).toEqual(["open", "clean"]);
    expect(lanes[0]!.y).toBeLessThan(lanes[1]!.y);
  });

  it("gives a corrected lane room for the generations stacked above it", () => {
    const [lane] = laneOffsets(corrected);

    expect(lane!.generations).toBe(1);
    expect(lane!.height).toBe(ROW_HEIGHT + GENERATION_OFFSET);
    // The live row sits below its own history, so the stack has somewhere to
    // go — and below the lane's own top padding, which is what keeps the
    // topmost generation clear of the rule above it.
    expect(lane!.y).toBe(LANE_PADDING + GENERATION_OFFSET);
  });
});

describe("buildGraph — superseded history", () => {
  // Shown by default, not hidden: a correction's branch is the one thing this
  // canvas renders that the worklist table cannot.
  it("includes superseded events by default", () => {
    const { nodes } = buildGraph(corrected);
    expect(nodes.map((n) => n.id).sort()).toEqual(["a", "d1", "d2", "p"]);
    expect(nodes.some((n) => n.data.superseded)).toBe(true);
  });

  it("hides them when history is turned off", () => {
    const { nodes } = buildGraph(corrected, { showHistory: false });
    expect(nodes.map((n) => n.id).sort()).toEqual(["a", "d2", "p"]);
    expect(nodes.every((n) => !n.data.superseded)).toBe(true);
  });

  it("reclaims the stacked height when history is turned off", () => {
    expect(laneOffsets(corrected, { showHistory: false })[0]!.height).toBe(
      ROW_HEIGHT,
    );
  });

  it("stacks a superseded generation above the live row", () => {
    const { nodes } = buildGraph(corrected);
    const old = nodes.find((n) => n.id === "d1")!;
    const live = nodes.find((n) => n.id === "d2")!;

    expect(old.data.superseded).toBe(true);
    expect(old.data.generation).toBe(1);
    expect(old.position.y).toBe(live.position.y - GENERATION_OFFSET);
    // Same column — it's the same step, an earlier version of it.
    expect(old.position.x).toBe(live.position.x);
  });

  it("links a superseded event to what replaced it", () => {
    const { edges } = buildGraph(corrected);
    const link = edges.find((e) => e.kind === "supersedes");
    expect(link).toMatchObject({ source: "d1", target: "d2" });
  });

  it("draws no second edge into a correction that replaced its target in place", () => {
    // The fork rule inherits the incoming edge of a superseded step. Here the
    // superseded step is stacked above the row with no incoming flow edge to
    // inherit, and its replacement already carries `p → d2` from the live path,
    // so the rule has to fire on nothing rather than duplicate that edge.
    const into = buildGraph(corrected).edges.filter(
      (e) => e.kind === "flow" && e.target === "d2",
    );

    expect(into.map((e) => e.source)).toEqual(["p"]);
  });

  it("stacks multiple generations without overlapping", () => {
    const twice: TraceEvent[] = [
      evt({ id: "p", phase: "perceive", sequence: 1 }),
      evt({ id: "d1", phase: "decide", sequence: 2, supersededBy: "d2" }),
      evt({
        id: "d2",
        phase: "decide",
        sequence: 2,
        supersededBy: "d3",
        forkedFrom: "d1",
      }),
      evt({ id: "d3", phase: "decide", sequence: 2, forkedFrom: "d2" }),
    ];

    const { nodes } = buildGraph(twice);
    const ys = nodes
      .filter((n) => n.data.event.phase === "decide")
      .map((n) => n.position.y);

    expect(new Set(ys).size).toBe(3);
    // Generation counts forward from the root (d1, the original decision) —
    // stable regardless of how many further corrections land — not backward
    // from whichever generation happens to be live right now.
    expect(nodes.find((n) => n.id === "d1")!.data.generation).toBe(1);
    expect(nodes.find((n) => n.id === "d2")!.data.generation).toBe(2);
  });
});

describe("graphNav — keyboard traversal", () => {
  it("walks nodes in y-then-x order", () => {
    const events = [...chain("v1"), ...chain("v2")];
    const { nodes } = buildGraph(events);
    const ordered = orderGraphNodes(nodes);

    expect(ordered[0]!.data.event.vendorId).toBe("v1");
    expect(ordered[ordered.length - 1]!.data.event.vendorId).toBe("v2");
    expect(graphNavTarget(nodes, ordered[0]!.id, "next")).toBe(ordered[1]!.id);
    expect(graphNavTarget(nodes, ordered[1]!.id, "prev")).toBe(ordered[0]!.id);
  });

  it("home and end stay within the current vendor lane", () => {
    const events = [...chain("v1"), ...chain("v2")];
    const { nodes } = buildGraph(events);
    const v2Decide = nodes.find((n) => n.id === "v2-d")!;

    expect(graphNavTarget(nodes, v2Decide.id, "home")).toBe("v2-p");
    expect(graphNavTarget(nodes, v2Decide.id, "end")).toBe("v2-d");
  });
});

describe("layoutDrifted", () => {
  const baseline = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 220, y: 0 }],
  ]);

  it("returns false when every live node matches its baseline position", () => {
    const live = [
      { id: "a", position: { x: 0, y: 0 } },
      { id: "b", position: { x: 220, y: 0 } },
    ];
    expect(layoutDrifted(live, baseline)).toBe(false);
  });

  it("returns true when a live node has moved", () => {
    const live = [
      { id: "a", position: { x: 40, y: 0 } },
      { id: "b", position: { x: 220, y: 0 } },
    ];
    expect(layoutDrifted(live, baseline)).toBe(true);
  });

  it("ignores live nodes that are not in the baseline", () => {
    const live = [
      { id: "a", position: { x: 0, y: 0 } },
      { id: "orphan", position: { x: 999, y: 999 } },
    ];
    expect(layoutDrifted(live, baseline)).toBe(false);
  });
});

describe("buildGraph — a compensated lane", () => {
  /**
   * The shape a post-Act correction produces: the decision superseded, the
   * executed act and its observe still live, and a second pass appended after
   * them at sequences 5–7.
   */
  const compensated: TraceEvent[] = [
    evt({ id: "p1", phase: "perceive", sequence: 1 }),
    evt({ id: "d1", phase: "decide", sequence: 2, supersededBy: "d2" }),
    evt({
      id: "a1",
      phase: "act",
      sequence: 3,
      output: { action: "access-revoked" },
    }),
    evt({ id: "o1", phase: "observe", sequence: 4 }),
    evt({
      id: "d2",
      phase: "decide",
      sequence: 5,
      actor: "human",
      forkedFrom: "d1",
    }),
    evt({
      id: "a2",
      phase: "act",
      sequence: 6,
      compensates: "a1",
      output: { action: "access-restored" },
    }),
    evt({ id: "o2", phase: "observe", sequence: 7 }),
  ];

  const graph = () => buildGraph(compensated);
  const nodeById = (id: string) => graph().nodes.find((n) => n.id === id)!;

  /**
   * d2 replaced by d3, itself the product of a second compensating
   * correction (a3 reverses a2). Shared by the "forks to every generation"
   * test and the connectivity regression test below it — both need a vendor
   * corrected twice to exercise generations past the first.
   */
  const twice: TraceEvent[] = [
    ...compensated.map((e) =>
      e.id === "d2" ? { ...e, supersededBy: "d3" } : e,
    ),
    evt({
      id: "d3",
      phase: "decide",
      sequence: 8,
      actor: "human",
      forkedFrom: "d2",
    }),
    evt({
      id: "a3",
      phase: "act",
      sequence: 9,
      compensates: "a2",
      output: { action: "access-revoked" },
    }),
    evt({ id: "o3", phase: "observe", sequence: 10 }),
  ];

  it("puts the second pass in the same four columns, not a fifth and sixth", () => {
    // The defect this replaces: `x` came from `sequence`, so sequences 5–7
    // rendered three unlabelled cards to the right of the "Observe" header.
    expect(nodeById("d2").position.x).toBe(nodeById("d1").position.x);
    expect(nodeById("a2").position.x).toBe(nodeById("a1").position.x);
    expect(nodeById("o2").position.x).toBe(nodeById("o1").position.x);
    expect(nodeById("a2").position.x).toBe(COLUMN_WIDTH * 2);

    const maxColumn = Math.max(...graph().nodes.map((n) => n.position.x));
    expect(maxColumn).toBe(COLUMN_WIDTH * (PHASE_SEQUENCE.length - 1));
  });

  it("draws the second pass below the first", () => {
    expect(nodeById("a2").position.y).toBeGreaterThan(
      nodeById("a1").position.y,
    );
    expect(nodeById("a2").data.cycle).toBe(1);
    expect(nodeById("a1").data.cycle).toBe(0);
  });

  it("keeps the supersedes edge vertical", () => {
    // GENERATION_OFFSET's whole rationale is that this edge runs straight down
    // with room for its `Corrected` chip. Sequence-derived columns made it a
    // three-column diagonal.
    expect(nodeById("d1").position.x).toBe(nodeById("d2").position.x);
  });

  it("emits no duplicate node ids", () => {
    // The trap this guards: if the compensating act carried `forkedFrom: a1`,
    // the ancestry walk would push the still-live `a1` a second time under the
    // same id — a Vue Flow key collision and a lane that renders its own
    // history twice.
    const ids = graph().nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("links the reversal back to the act it reverses", () => {
    const edge = graph().edges.find((e) => e.kind === "compensates");

    expect(edge).toBeDefined();
    expect(edge!.source).toBe("a2");
    expect(edge!.target).toBe("a1");
  });

  it("grows the lane by exactly one extra pass, and nothing above it", () => {
    // The superseded decision stands in its own row's empty Decide column
    // rather than above the lane, so there is no generation to make room for.
    const [lane] = laneOffsets(compensated);

    expect(lane!.cycles).toBe(2);
    expect(lane!.generations).toBe(0);
    expect(lane!.height).toBe(ROW_HEIGHT + CYCLE_OFFSET);
  });

  it("puts the superseded decision back in the row it ran in", () => {
    expect(nodeById("d1").position.y).toBe(nodeById("a1").position.y);
    expect(nodeById("d1").position.x).toBe(COLUMN_WIDTH);
    expect(nodeById("d1").data.superseded).toBe(true);
    expect(nodeById("d1").data.generation).toBe(1);
    // And the correction is still a row below it, so `Corrected` runs down.
    expect(nodeById("d2").position.y).toBeGreaterThan(
      nodeById("d1").position.y,
    );
  });

  it("leaves an uncompensated lane on a single pass", () => {
    const [lane] = laneOffsets(cleanChain("v1"));
    expect(lane!.cycles).toBe(1);
    expect(lane!.height).toBe(ROW_HEIGHT);
  });

  it("draws no pending placeholders — the loop finished twice", () => {
    expect(graph().pendingNodes).toEqual([]);
  });

  it("routes the first pass through the decision it superseded, and forks to the correction", () => {
    // Three claims. `p1 → a1` is gone: the perception did not cause the
    // revocation, the decision standing in that column did. `p1 → d2` is drawn:
    // correcting a decision whose act ran is a new run of the loop from that
    // checkpoint, on the same perceived record — upstream shared, not copied.
    // And `o1 → d2` never appears: the loop did not come round by itself.
    const flow = graph()
      .edges.filter((e) => e.kind === "flow")
      .map((e) => [e.source, e.target]);

    expect(flow).toEqual([
      ["p1", "d1"],
      ["d1", "a1"],
      ["a1", "o1"],
      ["d2", "a2"],
      ["a2", "o2"],
      ["p1", "d2"],
    ]);
  });

  it("measures the fork as the diagonal it is", () => {
    expect(edgeSpan("perceive", "decide", 1)).toBeGreaterThan(
      edgeSpan("perceive", "decide"),
    );
  });

  describe("with superseded history hidden", () => {
    const hidden = () => buildGraph(compensated, { showHistory: false });

    it("keeps the fork — both its ends are live", () => {
      const flow = hidden()
        .edges.filter((e) => e.kind === "flow")
        .map((e) => [e.source, e.target]);

      expect(flow).toContainEqual(["p1", "d2"]);
    });

    it("does not rejoin perceive to the act the hidden decision caused", () => {
      const flow = hidden()
        .edges.filter((e) => e.kind === "flow")
        .map((e) => [e.source, e.target]);

      expect(flow).not.toContainEqual(["p1", "a1"]);
      expect(flow.some(([, target]) => target === "d1")).toBe(false);
    });

    it("still draws the act that ran and the path that reverses it", () => {
      // The toggle hides superseded events. These two are not superseded — the
      // revocation happened, and an action has to keep its reversal path.
      const { nodes, edges } = hidden();

      expect(nodes.map((n) => n.id)).toEqual(
        expect.arrayContaining(["a1", "o1"]),
      );
      expect(edges.find((e) => e.kind === "compensates")).toMatchObject({
        source: "a2",
        target: "a1",
      });
    });
  });

  it("forks to every generation of a vendor corrected twice", () => {
    // d2 replaced by d3, each pass reversing the last. Every decision was
    // made on the one perceive, so every decision hangs off it.
    const into = buildGraph(twice)
      .edges.filter((e) => e.kind === "flow" && e.source === "p1")
      .map((e) => e.target);

    expect(into).toEqual(expect.arrayContaining(["d1", "d2", "d3"]));
  });

  it("connects a stacked-in-row superseded decision to its own act, for every generation", () => {
    // d1's own D→A edge always worked (p1 and a1 stay adjacent in `live` no
    // matter how many corrections land). d2's is the regression case: once
    // d2 is itself superseded by d3, it drops out of `live`, and the pair
    // that now straddles its vacated slot is o1→a2 — column-decreasing, so
    // the cross-cycle guard used to eat it before the `between` lookup ever
    // ran, leaving d2 with no path to a2 at all.
    const flow = buildGraph(twice)
      .edges.filter((e) => e.kind === "flow")
      .map(({ source, target }) => [source, target]);

    expect(flow).toContainEqual(["d1", "a1"]);
    expect(flow).toContainEqual(["d2", "a2"]);
    expect(flow).toContainEqual(["d3", "a3"]);
  });

  it("measures the edge across an emptied column as the longer one it is", () => {
    // What the trail divides its sweep by. An equal share each ran the comet
    // over this edge six times faster than over an ordinary hop.
    expect(edgeSpan("perceive", "act")).toBe(2 * COLUMN_WIDTH - CARD_WIDTH);
    expect(edgeSpan("act", "observe")).toBe(COLUMN_WIDTH - CARD_WIDTH);
    expect(edgeSpan("perceive", "act")).toBeGreaterThan(
      edgeSpan("act", "observe") * 5,
    );
  });

  it("leads into the corrected decision from its evidence and from what it replaces", () => {
    // Two claims, two edges: it was decided on the same perceived record, and
    // it stands in place of the decision above it.
    const into = graph()
      .edges.filter((e) => e.target === "d2")
      .map((e) => [e.kind, e.source]);

    expect(into).toHaveLength(2);
    expect(into).toContainEqual(["flow", "p1"]);
    expect(into).toContainEqual(["supersedes", "d1"]);
  });
});
