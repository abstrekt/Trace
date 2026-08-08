import type { EventStatus, SessionStatus } from "~~/shared/types/events";
import { confidenceBand, recommendationLabel } from "~~/shared/utils/labels";

export type NodeTone = EventStatus | "superseded";

interface ToneEntry {
  /** Classes for a pill/badge treatment (bg + text + border) — status column only. */
  badge: string;
  /** Classes for plain icon+text (metrics, or status plain variant). */
  text: string;
  /**
   * Glyph colour where the status is drawn as a *mark* rather than as running
   * text — today, the graph node's corner run badge.
   *
   * Only set where it has to differ from `text`. It exists because `done` is
   * two different things depending on where it appears: muted as inline text,
   * so a lane of completed steps doesn't shout, and the worklist chip's green
   * as a badge, so the same outcome is the same colour on both surfaces.
   * Falls back to `text` when absent.
   */
  badgeText?: string;
  icon: string;
  label: string;
}

const NODE_TONES: Record<NodeTone, ToneEntry> = {
  pending: {
    badge: "paper-status-chip paper-status-neutral",
    text: "text-muted",
    icon: "i-lucide-circle-dashed",
    label: "Pending",
  },
  // No fixture or seed path ever assigns 'running' to a stored event — chains
  // are hand-authored fully-baked (`done`) or stopped at a gate (`blocked`).
  // Kept for schema completeness against a live agent, not exercised today.
  running: {
    badge: "paper-status-chip paper-status-running",
    text: "text-primary",
    icon: "i-lucide-loader-circle",
    label: "Running",
  },
  done: {
    badge: "paper-status-chip paper-status-done",
    text: "text-muted",
    // The worklist chip's own green, read from the same token, so a completed
    // step is the same mark whichever surface the operator is looking at.
    badgeText: "text-[var(--paper-status-done-text)]",
    icon: "i-lucide-circle-check",
    label: "Done",
  },
  blocked: {
    badge: "paper-status-chip paper-status-attention",
    text: "text-warning",
    icon: "i-lucide-triangle-alert",
    label: "Needs attention",
  },
  superseded: {
    badge: "paper-status-chip paper-status-neutral",
    text: "text-muted",
    icon: "i-lucide-rotate-ccw-clock",
    label: "Superseded",
  },
};

/**
 * Card chrome on the execution canvas.
 *
 * `rail` is the tinted band down a node's leading edge — the divider it draws
 * has to be the card's own border colour, so it lives here beside `border`
 * rather than being re-derived from `status` inside `PhaseNode`.
 */
const NODE_CHROME: Record<
  NodeTone,
  { border: string; rail: string; pulse?: boolean }
> = {
  // The neutral three read `--graph-node-border` — a pale blue — as an arbitrary
  // utility rather than a `.graph-node { border-color }` rule, because an
  // unlayered CSS rule would outrank Tailwind's layered `border-amber-500` and
  // take the gate's own colour with it. `blocked` and `running` are status, and
  // stay on their status tokens.
  pending: {
    border: "border-[var(--graph-node-border)]",
    rail: "border-[var(--graph-node-border)]",
  },
  running: { border: "border-primary", rail: "border-primary" },
  done: {
    border: "border-[var(--graph-node-border)]",
    rail: "border-[var(--graph-node-border)]",
  },
  blocked: {
    border: "border-amber-500 bg-amber-50 dark:bg-amber-950/40",
    rail: "border-amber-500 graph-node-rail-attention",
    pulse: true,
  },
  superseded: {
    border: "border-dashed border-[var(--graph-node-border)]",
    rail: "border-dashed border-[var(--graph-node-border)]",
  },
};

/**
 * The whole run's state, in the vocabulary `deriveSessionStatus` produces.
 *
 * Its own labels rather than the node ones: a *step* that is blocked "needs
 * attention", but a *session* that is blocked is blocked — it is the state of
 * the run, and reusing the step's wording would make the panel eyebrow read as
 * a second copy of the header's gate count instead of a different fact. Same
 * distinction `rowTone` draws for a vendor's whole chain, one level up.
 */
const SESSION_TONES: Record<SessionStatus, ToneEntry> = {
  planning: { ...NODE_TONES.pending, label: "Planning" },
  running: { ...NODE_TONES.running, label: "Running" },
  blocked: { ...NODE_TONES.blocked, label: "Blocked" },
  done: { ...NODE_TONES.done, label: "Complete" },
};

export function useStatusTone() {
  function nodeTone(status: EventStatus, superseded = false): ToneEntry {
    return NODE_TONES[superseded ? "superseded" : status];
  }

  /**
   * Worklist-row scope (table status column, status filter, vendor detail
   * header) — same tones as a node's, but `done` reads "Completed" here. A
   * node's `done` means one phase finished; a row's means the vendor's whole
   * chain did, and the two were reading identically before this.
   */
  function rowTone(status: "blocked" | "done" | "running"): ToneEntry {
    const entry = NODE_TONES[status];
    return status === "done" ? { ...entry, label: "Completed" } : entry;
  }

  function toneFor(tone: NodeTone): ToneEntry {
    return NODE_TONES[tone];
  }

  function nodeChrome(status: EventStatus, superseded = false) {
    return NODE_CHROME[superseded ? "superseded" : status];
  }

  function sessionTone(status: SessionStatus): ToneEntry {
    return SESSION_TONES[status];
  }

  /** Text-only — Paper SLA column style; no chip backgrounds. */
  function decisionTone(recommendation: string): ToneEntry {
    const label = recommendationLabel(recommendation);
    if (recommendation === "revoke") {
      return {
        badge: "",
        text: "text-metric-low",
        icon: "i-lucide-shield-off",
        label,
      };
    }
    return {
      badge: "",
      text: "text-muted",
      icon: "i-lucide-shield-check",
      label,
    };
  }

  /** Text-only — low = reddish, moderate = yellowish, high = muted. */
  function confidenceTone(value: number): ToneEntry {
    const band = confidenceBand(value);
    const label = `${band} · ${Math.round(value * 100)}%`;
    if (band === "Low") {
      return {
        badge: "",
        text: "text-metric-low",
        icon: "i-lucide-gauge",
        label,
      };
    }
    if (band === "Moderate") {
      return {
        badge: "",
        text: "text-metric-moderate",
        icon: "i-lucide-gauge",
        label,
      };
    }
    return {
      badge: "",
      text: "text-muted",
      icon: "i-lucide-gauge",
      label,
    };
  }

  return {
    nodeTone,
    rowTone,
    toneFor,
    nodeChrome,
    sessionTone,
    decisionTone,
    confidenceTone,
  };
}
