import type { TraceEvent } from "../types/events";
import { recommendationSentence } from "./labels";

export type AuditActivityFilter = "all" | "human" | "superseded";

export function isHumanAction(event: TraceEvent): boolean {
  return event.actor === "human" || event.forkedFrom !== null;
}

export function isSupersededEntry(event: TraceEvent): boolean {
  return event.supersededBy !== null;
}

export function filterAuditEntries(
  entries: TraceEvent[],
  options: {
    activityFilter?: AuditActivityFilter;
    vendorId?: string | null;
  } = {},
): TraceEvent[] {
  let result = entries;

  if (options.vendorId) {
    result = result.filter((e) => e.vendorId === options.vendorId);
  }

  switch (options.activityFilter) {
    case "human":
      result = result.filter(isHumanAction);
      break;
    case "superseded":
      result = result.filter(isSupersededEntry);
      break;
  }

  return result;
}

function perceiveScopes(
  events: TraceEvent[] | undefined,
  vendorId: string,
): string[] {
  if (!events) return [];
  const perceive = events.find(
    (e) => e.vendorId === vendorId && e.phase === "perceive",
  );
  const record = (
    perceive?.output as { record?: { accessScope?: string[] } } | null
  )?.record;
  return record?.accessScope ?? [];
}

/** One-line outcome for an audit log row — what happened, not where in the graph. */
export function auditEntrySummary(
  event: TraceEvent,
  allEvents?: TraceEvent[],
): string {
  const output = (event.output ?? {}) as Record<string, unknown>;

  if (event.forkedFrom) {
    const disputed = output.disputedCriterion;
    if (typeof disputed === "string" && disputed) {
      return `Operator corrected decision — ${disputed}`;
    }
    return "Operator corrected the agent's decision";
  }

  switch (event.phase) {
    case "perceive": {
      if (typeof output.summary === "string") return output.summary;
      return "Collected vendor record";
    }
    case "decide": {
      const recommendation = output.recommendation;
      if (typeof recommendation === "string") {
        return recommendationSentence(
          recommendation,
          perceiveScopes(allEvents, event.vendorId),
        );
      }
      if (typeof output.reasoning === "string") return output.reasoning;
      return "Decision recorded";
    }
    case "act": {
      if (typeof output.summary === "string") return output.summary;
      if (output.action === "access-retained")
        return "Access unchanged. No scopes revoked.";
      // Distinct from `access-retained`: retained asserts a continuity that
      // didn't exist. Access was gone, and has been given back.
      if (output.action === "access-restored")
        return "Access restored. Revocation reversed.";
      if (output.action === "access-revoked") return "Access revoked.";
      return "Action executed";
    }
    case "observe": {
      if (typeof output.summary === "string") return output.summary;
      return "Run completed";
    }
    default:
      return "Event recorded";
  }
}

function toTimestamp(value: Date | string): number | null {
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();
  return Number.isNaN(time) ? null : time;
}

function formatTimeUtc(value: Date | string): string | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

/** Compact time span for panel chrome, e.g. "12:04–12:18 UTC". */
export function auditTimeSpan(entries: TraceEvent[]): string | null {
  if (entries.length === 0) return null;

  const sorted = [...entries].sort((a, b) => {
    const at = toTimestamp(a.createdAt) ?? 0;
    const bt = toTimestamp(b.createdAt) ?? 0;
    return at - bt;
  });

  const first = formatTimeUtc(sorted[0]!.createdAt);
  const last = formatTimeUtc(sorted[sorted.length - 1]!.createdAt);
  if (!first || !last) return null;
  if (first === last) return `${first} UTC`;
  return `${first}–${last} UTC`;
}
