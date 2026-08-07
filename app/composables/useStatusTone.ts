import type { EventStatus, SessionStatus } from "~~/shared/types/events";
import { confidenceBand, recommendationLabel } from "~~/shared/utils/labels";

export type NodeTone = EventStatus | "superseded";

interface ToneEntry {
  /** Classes for a pill/badge treatment (bg + text + border) — status column only. */
  badge: string;
  /** Classes for plain icon+text (metrics, or status plain variant). */
  text: string;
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
  running: {
    badge: "paper-status-chip paper-status-running",
    text: "text-primary",
    icon: "i-lucide-loader-circle",
    label: "Running",
  },
  done: {
    badge: "paper-status-chip paper-status-done",
    text: "text-muted",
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

const NODE_CHROME: Record<NodeTone, { border: string; pulse?: boolean }> = {
  pending: { border: "border-default" },
  running: { border: "border-primary" },
  done: { border: "border-default" },
  blocked: {
    border: "border-amber-500 bg-amber-50 dark:bg-amber-950/40",
    pulse: true,
  },
  superseded: { border: "border-dashed border-default" },
};

const SESSION_TONES: Record<SessionStatus, ToneEntry> = {
  planning: NODE_TONES.pending,
  running: NODE_TONES.running,
  blocked: NODE_TONES.blocked,
  done: NODE_TONES.done,
};

export function useStatusTone() {
  function nodeTone(status: EventStatus, superseded = false): ToneEntry {
    return NODE_TONES[superseded ? "superseded" : status];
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
      icon: "i-lucide-circle-check",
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
    toneFor,
    nodeChrome,
    sessionTone,
    decisionTone,
    confidenceTone,
  };
}
