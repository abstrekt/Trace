import type { TraceEvent } from "../types/events";

/**
 * Builds a downloadable JSON snapshot of an audit trail. Pure so it's
 * testable without mounting Vue or touching the DOM — the component only
 * owns triggering the browser download.
 */
export function buildAuditExport(
  entries: TraceEvent[],
  sessionId: string,
): { filename: string; json: string } {
  return {
    filename: `trace-audit-${sessionId.slice(0, 8)}.json`,
    json: JSON.stringify(entries, null, 2),
  };
}
