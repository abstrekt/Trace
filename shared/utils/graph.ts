import type { EventPhase, TraceEvent } from "../types/events";
import { activePath } from "./events";

/**
 * Turns an event log into graph nodes and edges.
 *
 * Pure and framework-agnostic — Vue Flow just renders what this returns, so
 * layout can be unit-tested without mounting a canvas.
 */

export const COLUMN_WIDTH = 220;

/**
 * Card heights, fixed rather than measured.
 *
 * These used to be whatever the content happened to produce — a sweep of the
 * canvas found phase cards at 34, 38, 42, 60, 62 and 94px. Since every card in
 * a lane shared a top edge, their bottoms were ragged, which is most of what
 * made a row stop reading as a row. `PhaseNode` and `PendingPhaseNode` now pin
 * these two heights in CSS (`h-16` / `h-24`) and centre their content inside,
 * so the numbers here are true by construction instead of by measurement luck.
 *
 * A gated decide is the one card that earns extra room: it carries the
 * confidence and the reasoning teaser that make the gate legible without a
 * click.
 */
export const CARD_HEIGHT = 64;
export const GATED_CARD_HEIGHT = 96;

/**
 * Card width, pinned the same way the heights above are — `w-45` in both
 * `PhaseNode` and `PendingPhaseNode`.
 *
 * Here so the gap between two cards is derivable without measuring the DOM. A
 * flow edge runs from one card's right edge to the next card's left, and both
 * sit on the same row axis, so its length is exactly the columns it spans less
 * one card. That is what lets the trail hold a constant speed.
 */
export const CARD_WIDTH = 180;

/** Clear space between a lane's cards and the rules either side of them. */
export const LANE_PADDING = 24;

/** A lane's base height: the tallest card it can hold, plus padding on both
 *  sides, so every row divides the canvas at the same rhythm. */
export const ROW_HEIGHT = GATED_CARD_HEIGHT + LANE_PADDING * 2;

/**
 * Vertical offset per superseded generation, stacked above the live row.
 *
 * Card plus a gap wide enough for the `Corrected` chip its supersedes edge
 * carries — that edge runs straight down between the two, so the space between
 * generations is something the label has to fit inside rather than slack.
 */
export const GENERATION_OFFSET = CARD_HEIGHT + 28;

/**
 * Vertical offset per extra pass of the loop, stacked *below* the live row —
 * the mirror of `GENERATION_OFFSET`, which stacks superseded history above it.
 *
 * A compensating correction genuinely runs Perceive → Decide → Act → Observe a
 * second time, so the lane has two rows of cards rather than one long smear.
 * Above the row is what was replaced; below it is what happened next.
 */
export const CYCLE_OFFSET = CARD_HEIGHT + 28;

/**
 * Which column a card sits in.
 *
 * The column is a property of the **phase**, not of the sequence. Those agreed
 * for as long as every vendor ran the loop exactly once, and `x` was computed
 * from `sequence` — until a compensating correction appended a second pass at
 * sequences 5–7 and put three cards to the right of a four-column header band.
 * `sequence` orders a chain that may now run the loop more than once; the
 * column names which step of the loop a card is.
 *
 * Note this is the formula the pending placeholders below already used, so
 * this makes two halves of one module agree rather than introducing anything.
 */
export function columnFor(phase: EventPhase): number {
  return PHASE_SEQUENCE.indexOf(phase);
}

/**
 * How long the edge between two phases is, in canvas pixels.
 *
 * Cards centre on their row's axis whatever their height, so an edge within a
 * row is horizontal and its bezier's length is its chord — the columns it
 * crosses, less the card it starts inside. A `perceive → act` edge spanning the
 * column a superseded decision left empty is 260px; the ordinary one-column hop
 * is 40px. Giving both the same slice of the sweep is what made the trail cross
 * the long one six times faster.
 *
 * `rows` is for the one edge that leaves its row: the fork from a shared
 * perceive down to the decision that replaced the one it fed.
 */
export function edgeSpan(from: EventPhase, to: EventPhase, rows = 0): number {
  const across = (columnFor(to) - columnFor(from)) * COLUMN_WIDTH - CARD_WIDTH;
  return Math.max(1, Math.hypot(across, rows * CYCLE_OFFSET));
}

/**
 * How many times the live path has been round the loop before this event.
 *
 * Cycle 0 is the original run; each compensation adds one. Counted by
 * completed `observe` steps rather than by sequence arithmetic, so it holds
 * however the numbering falls.
 */
export function cycleIndex(live: TraceEvent[], event: TraceEvent): number {
  let cycle = 0;
  for (const candidate of live) {
    if (candidate.id === event.id) return cycle;
    if (candidate.phase === "observe") cycle += 1;
  }
  return cycle;
}

/** Total passes of the loop on a vendor's live path — at least one. */
export function cycleCount(live: TraceEvent[]): number {
  const observes = live.filter((e) => e.phase === "observe").length;
  const last = live[live.length - 1];
  // A trailing observe closes its own cycle rather than opening a new one.
  return Math.max(1, last?.phase === "observe" ? observes : observes + 1);
}

/**
 * How far a card drops to sit on its row's centre line.
 *
 * Vue Flow positions from a node's top-left, so cards of different heights
 * sharing a `y` hang from a common ceiling. Offsetting each by half the
 * difference against the tallest card in the row centres them all on one axis
 * instead — which is what makes a lane read as a single row of steps rather
 * than a ragged shelf.
 */
export function cardCentreOffset(height: number): number {
  return (GATED_CARD_HEIGHT - height) / 2;
}

/** A blocked decision renders taller — see `GATED_CARD_HEIGHT`. */
export function cardHeightFor(event: TraceEvent, superseded: boolean): number {
  return !superseded && event.phase === "decide" && event.status === "blocked"
    ? GATED_CARD_HEIGHT
    : CARD_HEIGHT;
}

export interface GraphNode {
  id: string;
  type: "phase";
  position: { x: number; y: number };
  data: {
    event: TraceEvent;
    superseded: boolean;
    /**
     * 0 = live. Otherwise this step's position in its correction chain,
     * counted from the original decision (1) — stable regardless of how
     * many further corrections happen after it.
     */
    generation: number;
    /** Which pass of the loop this card belongs to. 0 for a single run. */
    cycle: number;
    /**
     * Whether a real edge terminates at this card's left/right connector —
     * computed from `edges` once they're final, not guessed from the card's
     * phase. A superseded card stacked above its row (no horizontal edge at
     * all, only the vertical `supersedes` one) is the case a phase-position
     * guess gets wrong: it isn't chain-entry/exit, so it looks connected when
     * it isn't. `supersedes`/`compensates` edges route vertically and are
     * hidden by CSS regardless, so only `flow`/`pending` count here.
     */
    hasIncoming: boolean;
    hasOutgoing: boolean;
  };
}

/**
 * A phase the chain hasn't reached yet, drawn dimmed in its column.
 *
 * Without these, a run that stopped at its review gate renders as two cards
 * and two empty columns — indistinguishable from a graph that failed to load.
 * The placeholder says "not yet run", which is the whole point of a gate.
 */
export interface PendingNode {
  id: string;
  type: "pending";
  position: { x: number; y: number };
  data: {
    vendorId: string;
    phase: EventPhase;
    /** True when the chain is parked at a review gate rather than mid-flight. */
    gated: boolean;
  };
}

/**
 * One vendor's horizontal band. Lanes differ in height when superseded
 * generations stack above the live row, so `y` accumulates rather than being
 * `row * ROW_HEIGHT`.
 */
export interface Lane {
  vendorId: string;
  y: number;
  height: number;
  /** Superseded generations above the live row; drives the extra height. */
  generations: number;
  /** Passes of the loop on the live path; extra ones stack below the row. */
  cycles: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  /**
   * `flow` follows execution; `supersedes` links an old event to its
   * replacement; `compensates` links a reversing act back to the act whose
   * effect it undoes; `pending` leads into a phase that hasn't run.
   */
  kind: "flow" | "supersedes" | "compensates" | "pending";
  animated?: boolean;
}

export interface BuildGraphOptions {
  /**
   * Include superseded generations. **On by default** — a correction's branch
   * is the one thing this canvas shows that a table cannot, and defaulting it
   * off meant the graph's whole justification sat behind a checkbox.
   */
  showHistory?: boolean;
}

export interface Graph {
  nodes: GraphNode[];
  /** Placeholders for phases the chain hasn't reached — never selectable. */
  pendingNodes: PendingNode[];
  edges: GraphEdge[];
  vendorIds: string[];
  lanes: Lane[];
}

/** True when a lane still has something worth looking at before the rest. */
export function vendorNeedsAttention(
  events: TraceEvent[],
  vendorId: string,
): boolean {
  const live = activePath(events, vendorId);
  const superseded = events.some(
    (e) => e.vendorId === vendorId && e.supersededBy !== null,
  );
  const clean =
    live.length === PHASE_SEQUENCE.length &&
    live.every((e) => e.status === "done") &&
    !superseded;
  return !clean;
}

/**
 * Lane order and vertical offsets, without building any nodes.
 *
 * Split out so layout is assertable on its own, and so a caller can ask where
 * a vendor sits without paying for the whole graph.
 */
export function laneOffsets(
  events: TraceEvent[],
  { showHistory = true }: BuildGraphOptions = {},
): Lane[] {
  const vendorIds = [...new Set(events.map((e) => e.vendorId))];

  const draft = vendorIds.map((vendorId) => {
    const live = activePath(events, vendorId);
    const superseded = events.some(
      (e) => e.vendorId === vendorId && e.supersededBy !== null,
    );
    const generations =
      showHistory && superseded ? countGenerations(events, live) : 0;

    return {
      vendorId,
      generations,
      cycles: cycleCount(live),
      attention: vendorNeedsAttention(events, vendorId),
    };
  });

  // Deviation first: a lane needing a human, or carrying a correction, is why
  // anyone opened this screen. Within each group, registry order stands — the
  // same order every other surface uses.
  const ordered = [
    ...draft.filter((l) => l.attention),
    ...draft.filter((l) => !l.attention),
  ];

  let y = 0;
  return ordered.map((lane) => {
    const height =
      ROW_HEIGHT +
      lane.generations * GENERATION_OFFSET +
      (lane.cycles - 1) * CYCLE_OFFSET;
    const positioned: Lane = {
      vendorId: lane.vendorId,
      // Top of cycle 0's content box: past the lane's own top padding, and
      // past whatever superseded generations stack above it. Extra cycles grow
      // downward from here, so `lane.y` keeps meaning what it did and the
      // components reading it need no change.
      y: y + LANE_PADDING + lane.generations * GENERATION_OFFSET,
      height,
      generations: lane.generations,
      cycles: lane.cycles,
    };
    y += height;
    return positioned;
  });
}

/**
 * Which pass an event off the live path belonged to.
 *
 * `cycleIndex` counts observes ahead of an event *in* the live path, which a
 * superseded one isn't, so it needs asking by sequence instead.
 */
function cycleForSequence(live: TraceEvent[], sequence: number): number {
  return live.filter((e) => e.phase === "observe" && e.sequence < sequence)
    .length;
}

function slotKey(cycle: number, column: number): string {
  return `${cycle}:${column}`;
}

export interface SupersededPlacement {
  event: TraceEvent;
  /**
   * This step's position in its correction chain, counted from the original
   * decision (1). Stable once assigned — a later correction extends the
   * count for the *next* generation, it never renumbers this one, which is
   * what lets "Gen N" mean the same thing on every render no matter how many
   * further corrections happen after this card was superseded.
   */
  generation: number;
  /** Which pass of the loop it ran in. */
  cycle: number;
  /** Column, i.e. which phase. */
  column: number;
  /**
   * 0 when it sits in its own row, in the column it always occupied. 1+ when
   * a live step holds that column and this has to stack above it.
   */
  stack: number;
}

/**
 * Where each superseded step is drawn.
 *
 * Stacking every generation above the live row was right while a correction
 * replaced its target *in place* — the two compete for one slot, so history
 * goes above. It is wrong when the correction opens a second pass: the row it
 * came from is then missing its decision, the live path runs `perceive → act`
 * straight past the empty column, and the lane reads as though the perception
 * caused the action on its own.
 *
 * So a superseded step takes its own column back whenever nothing live is
 * standing in it, and only stacks when something is.
 */
export function supersededPlacements(
  events: TraceEvent[],
  live: TraceEvent[],
): SupersededPlacement[] {
  const byId = new Map(events.map((e) => [e.id, e]));
  const taken = new Set(
    live.map((e) => slotKey(cycleIndex(live, e), columnFor(e.phase))),
  );
  const placements: SupersededPlacement[] = [];

  for (const anchor of live) {
    let current = anchor;
    let stack = 0;
    const chain: Array<{
      event: TraceEvent;
      cycle: number;
      column: number;
      stack: number;
    }> = [];

    while (current.forkedFrom) {
      const previous = byId.get(current.forkedFrom);
      if (!previous) break;

      const cycle = cycleForSequence(live, previous.sequence);
      const column = columnFor(previous.phase);
      const key = slotKey(cycle, column);

      if (taken.has(key)) {
        stack += 1;
      } else {
        taken.add(key);
      }

      chain.push({ event: previous, cycle, column, stack });
      current = previous;
    }

    // `chain[0]` is one correction back from what's live now; the last entry
    // is the root. Counting from that end — not from the live tail the walk
    // started at — is what keeps a step's generation number fixed once
    // assigned, instead of shifting every time a further correction lands.
    chain.forEach(({ event, cycle, column, stack }, i) => {
      placements.push({
        event,
        generation: chain.length - i,
        cycle,
        column,
        stack,
      });
    });
  }

  return placements;
}

/** How many generations have to stack above the live row. */
function countGenerations(events: TraceEvent[], live: TraceEvent[]): number {
  return supersededPlacements(events, live).reduce(
    (deepest, placement) => Math.max(deepest, placement.stack),
    0,
  );
}

/** Column order of the Perceive → Decide → Act → Observe cycle. */
export const PHASE_SEQUENCE: EventPhase[] = [
  "perceive",
  "decide",
  "act",
  "observe",
];

export function buildGraph(
  events: TraceEvent[],
  options: BuildGraphOptions = {},
): Graph {
  const { showHistory = true } = options;
  const lanes = laneOffsets(events, { showHistory });
  const nodes: GraphNode[] = [];
  const pendingNodes: PendingNode[] = [];
  const edges: GraphEdge[] = [];

  lanes.forEach((lane) => {
    const { vendorId, y } = lane;
    const live = activePath(events, vendorId);

    for (const event of live) {
      nodes.push({
        id: event.id,
        type: "phase",
        position: {
          x: columnFor(event.phase) * COLUMN_WIDTH,
          y:
            y +
            cycleIndex(live, event) * CYCLE_OFFSET +
            cardCentreOffset(cardHeightFor(event, false)),
        },
        data: {
          event,
          superseded: false,
          generation: 0,
          cycle: cycleIndex(live, event),
          // Set for real once every lane's edges are final — see below.
          hasIncoming: false,
          hasOutgoing: false,
        },
      });
    }

    // Computed whether or not history is drawn. Placement is layout maths about
    // where a card *would* sit; whether it is rendered is a separate question,
    // and only the second one is the toggle's business. Reading these under the
    // toggle meant turning history off changed what the *live* path claimed —
    // the fork vanished with it, and `perceive → act` came back.
    const placements = supersededPlacements(events, live);

    /** What fed a superseded step, for the fork to inherit when the edge into
     *  that step wasn't drawn because history is hidden. */
    const feeds = new Map<string, string>();

    // Superseded steps standing in their own row, by the slot they hold. These
    // are the ones the live path has to be routed *through* rather than past.
    const inRow = new Map<string, SupersededPlacement>();
    for (const placement of placements) {
      if (placement.stack === 0) {
        inRow.set(slotKey(placement.cycle, placement.column), placement);
      }
    }

    // Execution order along the live path — *within* a pass of the loop.
    //
    // Not across one. Columns only ever advance while a pass runs, so a target
    // that doesn't sit to the right of its source is the loop starting again —
    // and in this system the loop only ever starts again because a person
    // reached in. `flow` means execution caused the next step, and nothing the
    // first pass observed caused the operator to overrule it: the corrected
    // decision's antecedents are the decision it supersedes and the human who
    // wrote it, which the `supersedes` edge and the card's own `Operator` mark
    // already carry. Drawing it anyway asserted a loop that closed by itself.
    //
    // Where a superseded step is standing in the column between two live ones,
    // the edge goes *through* it. `perceive → act` is what the live path says,
    // and it is true, but on its own it reads as though the perception caused
    // the revocation — the decision that did is right there in the row, and
    // routing through it restores the account of that pass.
    for (let i = 1; i < live.length; i++) {
      const from = live[i - 1]!;
      const to = live[i]!;
      const fromColumn = columnFor(from.phase);
      const toColumn = columnFor(to.phase);
      if (toColumn <= fromColumn) continue;

      const cycle = cycleIndex(live, from);
      const between = [...inRow.values()].find(
        (p) =>
          p.cycle === cycle && p.column > fromColumn && p.column < toColumn,
      );

      // Recorded before anything is drawn, because the fork below needs it in
      // exactly the case where nothing is: what fed the superseded step still
      // feeds its replacement.
      if (between) feeds.set(between.event.id, from.id);

      // With history hidden there is nothing to route through and nothing true
      // to draw instead: the step that caused `to` is off-screen, so `from → to`
      // would re-assert the reading this rule exists to remove. The pair is left
      // unjoined, and the `Reverses` edge is what explains the act.
      if (between && !showHistory) continue;

      for (const [source, target] of between
        ? ([
            [from.id, between.event.id],
            [between.event.id, to.id],
          ] as const)
        : ([[from.id, to.id]] as const)) {
        edges.push({
          id: `flow-${source}-${target}`,
          source,
          target,
          kind: "flow",
        });
      }
    }

    // Reconnect a stacked-in-row superseded step to its own live successor,
    // for every generation a vendor has been corrected — not just the first.
    // The walk above pairs *consecutive entries of `live`*, which is the
    // right adjacency for one correction: the pair straddling the vacated
    // slot is `perceive → act`, column-increasing, so the `between` lookup
    // above finds the superseded decide and routes through it. It stops
    // being right the moment a second correction lands — the superseded
    // decide drops out of `live` too, and the pair that now straddles *its*
    // vacated slot is the previous pass's observe into this pass's act,
    // column-decreasing, so the guard above skips it before `between` ever
    // runs. Keying off cycle + column instead of position in `live` survives
    // that: whatever occupies the next column of *this same pass* is what
    // this step fed, live or in-row, regardless of how many more corrections
    // land after it.
    if (showHistory) {
      for (const placement of inRow.values()) {
        const successor = live.find(
          (e) =>
            cycleIndex(live, e) === placement.cycle &&
            columnFor(e.phase) === placement.column + 1,
        );
        if (!successor) continue;

        const id = `flow-${placement.event.id}-${successor.id}`;
        if (edges.some((e) => e.id === id)) continue; // walk above already drew it
        edges.push({
          id,
          source: placement.event.id,
          target: successor.id,
          kind: "flow",
        });
      }
    }

    // The fork.
    //
    // A corrected step inherits the incoming edge of the step it replaced,
    // because correcting a decision whose act already ran *is* a new run of the
    // loop from that checkpoint, taking the same perceived record as its input.
    // `docs/03-architecture.md` states it directly — upstream events are shared
    // across branches, never copied, so Perceive feeds both decisions because it
    // genuinely happened once — and the operator's own citations resolve against
    // that one perceive. Without this the corrected decision has nothing leading
    // into it but the `Corrected` chip, and the live perceive appears to run into
    // a superseded card.
    //
    // Self-limiting on purpose. A correction parked at the gate replaces its
    // target *in place*: the superseded step stacks above the row with no
    // incoming edge to inherit, and its replacement is already in the live chain
    // with that edge drawn. The rule fires on nothing there.
    //
    // Oldest first, because a vendor corrected twice in `compensate` mode leaves
    // a chain — d₂ replaced by d₅ replaced by d₈ — and each fork edge is what
    // the next one inherits. Newest-first stops the cascade after one hop.
    // Oldest is the *lowest* generation number (generation counts up from the
    // root), not the highest — the numbering runs the opposite direction from
    // the old backward-hop-count scheme this replaced.
    const drawn = new Set(edges.map((e) => e.id));
    const oldestFirst = [...inRow.values()].sort(
      (a, b) => a.generation - b.generation,
    );

    for (const placement of oldestFirst) {
      const replacement = placement.event.supersededBy;
      if (!replacement) continue;

      // `feeds` covers the hidden case, where the edge into the superseded step
      // was never drawn to be read back off.
      const sources = edges
        .filter((e) => e.kind === "flow" && e.target === placement.event.id)
        .map((e) => e.source);
      const fed = feeds.get(placement.event.id);
      if (!sources.length && fed) sources.push(fed);

      for (const source of sources) {
        const id = `flow-${source}-${replacement}`;
        if (drawn.has(id)) continue;
        drawn.add(id);
        edges.push({ id, source, target: replacement, kind: "flow" });
      }
    }

    // A reversal, drawn back to the act it reverses.
    //
    // This edge is what keeps the lane honest. Superseding the decision leaves
    // the original act on the live path with no decision in front of it, so
    // the flow edges above read `perceive → act` — as if the perception caused
    // the revocation. The answer isn't to un-supersede a decision that no
    // longer stands; it's to draw the thing that actually explains the act's
    // fate, so "why was access cut, and what happened to it?" is answerable
    // from the canvas without opening anything.
    for (const event of live) {
      if (!event.compensates) continue;
      edges.push({
        id: `compensates-${event.id}-${event.compensates}`,
        source: event.id,
        target: event.compensates,
        kind: "compensates",
      });
    }

    // Phases the chain never reached, drawn dimmed so a gate reads as a
    // stopping point rather than a graph that failed to load.
    const last = live[live.length - 1];
    if (last) {
      let previousId = last.id;

      const lastCycle = cycleIndex(live, last);

      for (const phase of PHASE_SEQUENCE.slice(columnFor(last.phase) + 1)) {
        const id = `pending-${vendorId}-${phase}`;
        pendingNodes.push({
          id,
          type: "pending",
          position: {
            x: columnFor(phase) * COLUMN_WIDTH,
            y: y + lastCycle * CYCLE_OFFSET + cardCentreOffset(CARD_HEIGHT),
          },
          data: { vendorId, phase, gated: last.status === "blocked" },
        });
        edges.push({
          id: `pending-${previousId}-${id}`,
          source: previousId,
          target: id,
          kind: "pending",
        });
        previousId = id;
      }
    }

    if (!showHistory) return;

    // Each superseded step, in its own row where that column is free and
    // stacked above the live row where it isn't — see `supersededPlacements`.
    for (const { event, generation, cycle, column, stack } of placements) {
      nodes.push({
        id: event.id,
        type: "phase",
        position: {
          x: column * COLUMN_WIDTH,
          y:
            stack === 0
              ? y + cycle * CYCLE_OFFSET + cardCentreOffset(CARD_HEIGHT)
              : y - stack * GENERATION_OFFSET + cardCentreOffset(CARD_HEIGHT),
        },
        data: {
          event,
          superseded: true,
          generation,
          cycle,
          hasIncoming: false,
          hasOutgoing: false,
        },
      });

      if (event.supersededBy) {
        edges.push({
          id: `supersedes-${event.id}-${event.supersededBy}`,
          source: event.id,
          target: event.supersededBy,
          kind: "supersedes",
        });
      }
    }
  });

  // A card's left/right handle draws only where a real edge plugs into it.
  // Nodes and edges are built as independent arrays above, so this is the one
  // pass with both finished at once. `flow` and `pending` are the only kinds
  // that ever run horizontally — `supersedes`/`compensates` route vertically
  // and are hidden by CSS regardless of connectivity.
  const horizontal = edges.filter(
    (e) => e.kind === "flow" || e.kind === "pending",
  );
  const hasIncoming = new Set(horizontal.map((e) => e.target));
  const hasOutgoing = new Set(horizontal.map((e) => e.source));
  for (const node of nodes) {
    node.data.hasIncoming = hasIncoming.has(node.id);
    node.data.hasOutgoing = hasOutgoing.has(node.id);
  }

  return {
    nodes,
    pendingNodes,
    edges,
    vendorIds: lanes.map((l) => l.vendorId),
    lanes,
  };
}
