/**
 * Display names for the slugs and enum values the event log stores.
 *
 * The operator here is an IT/governance reviewer, not the person who designed
 * the schema — `soc2-type-ii`, `customer-pii` and `revoke` are storage keys,
 * and putting them on screen unchanged asks the reader to decode the data
 * model before they can do their job. Identifiers aren't dropped, just
 * demoted: the audit trail keeps the real ids in tooltips, because for a
 * compliance record precision is the point.
 *
 * Every lookup falls back to a readable rendering of the slug, so data added
 * later never surfaces as raw kebab-case.
 */

function titleize(slug: string): string {
  const spaced = slug.replace(/[-_]/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** The one digital employee running this audit. Placeholder for a world with
 *  more than one — nothing models multiple agents yet. */
export const AGENT_NAME = "Compliance Reviewer Agent";

const DOCUMENT_LABELS: Record<string, string> = {
  "soc2-type-ii": "SOC 2 Type II report",
  dpa: "Data processing agreement",
  w9: "W-9 tax form",
  msa: "Master service agreement",
  "pen-test": "Penetration test",
  "security-attestation": "Security attestation",
};

export function documentLabel(type: string): string {
  return DOCUMENT_LABELS[type] ?? titleize(type);
}

const SCOPE_LABELS: Record<string, string> = {
  "customer-pii": "customer PII",
  "billing-exports": "billing exports",
  "product-telemetry": "product telemetry",
  "audit-logs": "audit logs",
  "shipment-manifests": "shipment manifests",
  "marketing-assets": "marketing assets",
};

export function scopeLabel(scope: string): string {
  return SCOPE_LABELS[scope] ?? scope.replace(/[-_]/g, " ");
}

const TIER_LABELS: Record<string, string> = {
  processor: "Processor tier",
  vendor: "Vendor tier",
  "low-risk": "Low-risk tier",
};

export function tierLabel(tier: string): string {
  return TIER_LABELS[tier] ?? titleize(tier);
}

export function policyLabel(policy: string): string {
  return titleize(policy);
}

const ACTOR_LABELS: Record<string, string> = {
  agent: "Agent",
  // Not "You" — an audit trail is often read by someone other than whoever
  // made the correction.
  human: "Operator",
};

export function actorLabel(actor: string): string {
  return ACTOR_LABELS[actor] ?? titleize(actor);
}

export function actorIcon(actor: string): string {
  return actor === "human" ? "i-lucide-user" : "i-lucide-bot";
}

const RECOMMENDATION_LABELS: Record<string, string> = {
  retain: "Retain access",
  revoke: "Revoke access",
};

export function recommendationLabel(recommendation: string): string {
  return RECOMMENDATION_LABELS[recommendation] ?? titleize(recommendation);
}

/** "a, b and c" — for reading scopes aloud in a sentence. */
export function listPhrase(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "Revoke access to customer PII and billing exports" — the decision with
 *  its object attached, rather than a bare verb. */
export function recommendationSentence(
  recommendation: string,
  scopes: string[] = [],
): string {
  const action = recommendationLabel(recommendation);
  if (scopes.length === 0) return action;
  return `${action} to ${listPhrase(scopes.map(scopeLabel))}`;
}

/**
 * The bands, in one place, so the thresholds can't drift apart.
 *
 * A bare 0.61 asks the reader to know where the threshold sits; the band is
 * what they act on, and `useStatusTone().confidenceTone` renders it beside the
 * percent that stays for the record.
 */
export function confidenceBand(value: number): "High" | "Moderate" | "Low" {
  return value >= 0.9 ? "High" : value >= 0.75 ? "Moderate" : "Low";
}

const DOCUMENT_STATUS_LABELS: Record<string, string> = {
  current: "Current",
  expired: "Expired",
  signed: "Signed",
};

export function documentStatusLabel(status: string): string {
  return DOCUMENT_STATUS_LABELS[status] ?? titleize(status);
}

/** Expired documents are the thing a reviewer is scanning for. */
export function documentStatusTone(status: string): string {
  return status === "expired" ? "text-error" : "text-muted";
}

const MONTH_ABBREVIATIONS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Rendered wherever a date is missing or unreadable, so a row never collapses. */
const EMPTY_DATE = "—";

function toDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * "9-Aug-2026" — the one date format the app renders.
 *
 * Hand-built from a fixed month table and UTC getters rather than
 * `toLocaleDateString`, for two reasons. Locale formatting resolves against
 * the *host's* locale and timezone, so the Node server (UTC/en-US) and the
 * reader's browser produce different strings for the same instant — a
 * hydration mismatch on every date the page server-renders. And an audit
 * record shouldn't silently restate its timestamps in whoever's timezone
 * happens to be reading: the stored instant is UTC, so that's what's shown.
 *
 * No zero-padding on the day — `9-Aug-2026`, not `09-Aug-2026`.
 *
 * Used as SSR placeholder for `formatLocalDay` (which pairs with
 * `formatLocalTime`). After mount in a browser, `formatLocalDay` shows the
 * local date instead, avoiding hydration mismatch while keeping date/time in
 * sync across the UTC/local day boundary.
 */
export function formatDay(value: Date | string | null | undefined): string {
  const date = toDate(value);
  if (!date) return EMPTY_DATE;
  return `${date.getUTCDate()}-${MONTH_ABBREVIATIONS[date.getUTCMonth()]}-${date.getUTCFullYear()}`;
}

/**
 * Browser-local date — same shape as `formatDay` (`9-Aug-2026`) but built
 * from local calendar date instead of UTC. Pairs with `formatLocalTime` to
 * show a consistent local date/time for timestamps that span the UTC/local
 * day boundary.
 *
 * Call from the client after hydration, or gate with `useLocalTimeDisplay`
 * so SSR can show `formatDay` first (which uses UTC, avoiding hydration
 * mismatch). Hover `title` should carry `toIsoTimestamp`.
 */
export function formatLocalDay(
  value: Date | string | null | undefined,
): string {
  const date = toDate(value);
  if (!date) return EMPTY_DATE;
  return `${date.getDate()}-${MONTH_ABBREVIATIONS[date.getMonth()]}-${date.getFullYear()}`;
}

/**
 * The one date a document row should lead with. Which field carries it
 * depends on the document's own lifecycle, so the label comes with it.
 */
export function documentDate(doc: Record<string, unknown>): string | null {
  if (typeof doc.expiredOn === "string")
    return `Expired ${formatDay(doc.expiredOn)}`;
  if (typeof doc.expiresOn === "string")
    return `Valid through ${formatDay(doc.expiresOn)}`;
  if (typeof doc.signedOn === "string")
    return `Signed ${formatDay(doc.signedOn)}`;
  if (typeof doc.filedOn === "string") return `Filed ${formatDay(doc.filedOn)}`;
  if (typeof doc.completedOn === "string")
    return `Completed ${formatDay(doc.completedOn)}`;
  return null;
}

const CRITERION_STATUS_LABELS: Record<string, string> = {
  met: "Met",
  unmet: "Not met",
  "not-applicable": "N/A",
};

export function criterionStatusLabel(status: string): string {
  return CRITERION_STATUS_LABELS[status] ?? titleize(status);
}

export function criterionStatusTone(status: string): string {
  if (status === "unmet") return "text-error";
  if (status === "met") return "text-success";
  // Not `text-dimmed` — that token is decorative only (see main.css) and
  // fails AA as text. "Not applicable" still has to be readable.
  return "text-muted";
}

export function criterionStatusIcon(status: string): string {
  if (status === "unmet") return "i-lucide-circle-x";
  if (status === "met") return "i-lucide-circle-check";
  return "i-lucide-circle-minus";
}

/**
 * "1 of 3 requirements not met" — the headline a reviewer scans for.
 *
 * A tier that only one requirement applies to is normal here, not an edge
 * case, so the singular is spelled out rather than left to render as
 * "All 1 applicable requirements met".
 */
export function criteriaSummary(results: { status: string }[]): string {
  const unmet = results.filter((r) => r.status === "unmet").length;
  const applicable = results.filter(
    (r) => r.status !== "not-applicable",
  ).length;

  if (unmet === 0) {
    return applicable === 1
      ? "The only applicable requirement is met"
      : `All ${applicable} applicable requirements met`;
  }

  const noun = applicable === 1 ? "requirement" : "requirements";
  return `${unmet} of ${applicable} applicable ${noun} not met`;
}

function formatClock12(date: Date, utc: boolean): string {
  const hours = utc ? date.getUTCHours() : date.getHours();
  const minutes = utc ? date.getUTCMinutes() : date.getMinutes();
  const hour12 = hours % 12 || 12;
  const period = hours < 12 ? "am" : "pm";
  return `${hour12}:${String(minutes).padStart(2, "0")}${period}`;
}

/** SSR placeholder — same shape as local display, UTC clock. */
export function formatUtcTime(value: Date | string): string {
  const date = toDate(value);
  if (!date) return EMPTY_DATE;
  return formatClock12(date, true);
}

/**
 * Browser-local clock — `6:23am`.
 *
 * No timezone abbreviation in the visible label — the full ISO instant is
 * already available on hover via `toIsoTimestamp`, so a parenthetical like
 * `(IST)` on every timestamp was information already stated, restated.
 *
 * Call from the client after hydration, or gate with `useLocalTimeDisplay` so
 * SSR can show `formatUtcTime` first. Hover `title` should carry `toIsoTimestamp`.
 */
export function formatLocalTime(value: Date | string): string {
  const date = toDate(value);
  if (!date) return EMPTY_DATE;
  return formatClock12(date, false);
}

export function toIsoTimestamp(
  value: Date | string | null | undefined,
): string {
  const date = toDate(value);
  return date ? date.toISOString() : "";
}
