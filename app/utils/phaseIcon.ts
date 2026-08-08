import type { EventPhase } from "~~/shared/types/events";

/** One fixed icon per PDAO phase — legible independent of status color. */
export const PHASE_ICON: Record<EventPhase, string> = {
  perceive: "i-lucide-eye",
  decide: "i-lucide-git-fork",
  act: "i-lucide-zap",
  observe: "i-lucide-search",
};

/**
 * One fixed hue per PDAO phase — a *category* signal, never a state one.
 *
 * Colour on this canvas has been scarce on purpose since `Colour = attention`:
 * amber means a human is needed, and diluting it is how a review queue stops
 * reading as one. These four sit in a channel that has no state meaning to
 * collide with. A phase is a fixed property of a card — which column it lives
 * in — so a hue here can be read as "which kind of step" and never as "how did
 * it go", and the four values deliberately avoid amber, green, red and cobalt,
 * every one of which `useStatusTone` has already claimed.
 *
 * Two consumers, and they're the point: the rail down each card, and the
 * matching column header above the canvas. The header is what turns the colour
 * from decoration into a legend.
 *
 * Status still wins where it has something to say — see `railPhaseClass` in
 * `PhaseNode.vue`, which stands this down for a blocked, running or superseded
 * card rather than layering the two.
 */
export const PHASE_TONE: Record<EventPhase, string> = {
  perceive: "graph-phase-perceive",
  decide: "graph-phase-decide",
  act: "graph-phase-act",
  observe: "graph-phase-observe",
};
