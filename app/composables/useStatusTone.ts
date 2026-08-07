import type { EventStatus, SessionStatus } from '~~/shared/types/events'

export type NodeTone = EventStatus | 'superseded'

interface ToneEntry {
  /** Classes for a pill/badge treatment (bg + text). */
  badge: string
  /** Classes for a plain icon+text treatment (no background). */
  text: string
  icon: string
  /**
   * Display text for badges — distinct from the enum value (e.g. `blocked`
   * reads as "Needs attention", matching Zamp's own product language).
   *
   * Sentence case, always. These were a mix of `done` and `Needs attention`
   * and only looked uniform because `StatusBadge` uppercased them in CSS,
   * which meant the label couldn't be used anywhere that didn't shout.
   */
  label: string
}

/**
 * Single source of truth for status colors/icons, reused by PhaseNode,
 * the worklist table, and AuditTrail. Reuses the exact shade pairs already measured
 * against WCAG AA (main.css's contrast-fix comment) — no new colors here.
 *
 * Status is carried primarily by StatusShape's silhouette (see ui/StatusShape
 * + ui/StatusBadge), not by a colored background tint — a shape survives
 * greyscale and colorblindness, a bg-tint pill doesn't. `badge` here is kept
 * text-only for the same reason: text on the panel surface, not a chip.
 *
 * ---------------------------------------------------------------------------
 * Only `blocked` carries a hue
 * ---------------------------------------------------------------------------
 * `done` used to be green, which meant colour marked the *normal* case: twelve
 * of fifteen worklist rows and around forty-eight graph cards were tinted, and
 * the green landed the same pixel value as the table's "Retain access" in the
 * column beside it. Muted here rather than at the call sites, because
 * `StatusShape` fills with `currentColor` — the disc follows the tone
 * everywhere at once, which is the point.
 *
 * `running` keeps the accent, but nothing in the demo fixtures reaches it.
 * What's left is amber for the one state that wants a human, and greys for
 * every state that doesn't.
 */
const NODE_TONES: Record<NodeTone, ToneEntry> = {
  pending: {
    badge: 'text-muted',
    text: 'text-muted',
    icon: 'i-lucide-clock',
    label: 'Pending',
  },
  running: {
    // Runs on the accent hue, not a separate blue — with cobalt as primary a
    // second blue for "running" would read as a collision, not a distinct
    // signal. NODE_CHROME.running already borders on `border-primary`.
    badge: 'text-primary',
    text: 'text-primary',
    icon: 'i-lucide-loader-circle',
    label: 'Running',
  },
  done: {
    badge: 'text-muted',
    text: 'text-muted',
    icon: 'i-lucide-circle-check-big',
    label: 'Done',
  },
  blocked: {
    badge: 'text-warning',
    // `text-muted` measures 4.35:1 on an amber tint — a hairline AA miss, since
    // that token is tuned for a neutral background. Overridden here, not
    // globally, since it's fine everywhere else.
    text: 'text-amber-900/70 dark:text-amber-200/70',
    icon: 'i-lucide-circle-alert',
    // Zamp's own product language for a paused item — reads as "here's what
    // to do," not just a status word.
    label: 'Needs attention',
  },
  superseded: {
    badge: 'text-muted',
    text: 'text-muted',
    icon: 'i-lucide-rotate-ccw-clock',
    label: 'Superseded',
  },
}

/** Node/graph card chrome — hairline border + pulse, per status. Weight
 *  stays low across the board; only `blocked` earns a stronger border,
 *  because that's the one status that needs you to notice it. */
const NODE_CHROME: Record<NodeTone, { border: string; pulse?: boolean }> = {
  pending: { border: 'border-default' },
  running: { border: 'border-primary' },
  done: { border: 'border-default' },
  blocked: { border: 'border-amber-500 bg-amber-50 dark:bg-amber-950/40', pulse: true },
  superseded: { border: 'border-dashed border-default' },
}

const SESSION_TONES: Record<SessionStatus, ToneEntry> = {
  planning: {
    badge: 'text-muted',
    text: 'text-muted',
    icon: 'i-lucide-circle-dashed',
    label: 'Planning',
  },
  running: NODE_TONES.running,
  blocked: NODE_TONES.blocked,
  done: NODE_TONES.done,
}

export function useStatusTone() {
  function nodeTone(status: EventStatus, superseded = false): ToneEntry {
    return NODE_TONES[superseded ? 'superseded' : status]
  }

  /** Same lookup as nodeTone, but keyed directly by NodeTone (incl.
   *  'superseded') — for call sites like StatusBadge that already have a
   *  single resolved tone rather than a status+superseded pair. */
  function toneFor(tone: NodeTone): ToneEntry {
    return NODE_TONES[tone]
  }

  function nodeChrome(status: EventStatus, superseded = false) {
    return NODE_CHROME[superseded ? 'superseded' : status]
  }

  function sessionTone(status: SessionStatus): ToneEntry {
    return SESSION_TONES[status]
  }

  return { nodeTone, toneFor, nodeChrome, sessionTone }
}
