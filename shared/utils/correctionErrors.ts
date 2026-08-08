/** Not exported: nothing outside `classify`'s own return type names this, and
 *  `shared/utils/*` is auto-imported globally, where it collided with the
 *  unrelated `CorrectionFailure` in `server/utils/corrections.ts`. */
type CorrectionFailure = "rejected" | "conflict" | "notFound" | "failed";

/** The HTTP status behind a failure, whichever field carried it. */
export function statusOf(error: unknown): number | undefined {
  const candidate = error as { statusCode?: unknown; status?: unknown };
  for (const value of [candidate?.statusCode, candidate?.status]) {
    if (typeof value === "number") return value;
  }
  return undefined;
}

/**
 * The server's own words for a failure, wherever they survived the trip.
 *
 * `ofetch` maps `error.statusMessage` onto the HTTP **reason phrase**, and
 * HTTP/2 has no reason phrase. Vercel serves HTTP/2, so in production every
 * `createError` message arrived as `''` — and `??` passes an empty string
 * through unchanged, which left the correction alert with a blank title and
 * the challenge thread, whose alert is `v-if="error"`, showing nothing at all.
 * Locally it worked, because the dev server is HTTP/1.1.
 *
 * The body still carries it. Read that first, and treat empty as absent.
 *
 * Deliberately does *not* fall back to `error.message`: on a `FetchError` that
 * is the synthetic `[POST] "/api/…": 502` string, which is worse than the
 * caller's own human sentence. Callers supply that fallback.
 */
export function apiMessage(error: unknown): string {
  const candidate = error as {
    data?: { statusMessage?: unknown; message?: unknown };
    statusMessage?: unknown;
  };
  for (const value of [
    candidate?.data?.statusMessage,
    candidate?.data?.message,
    candidate?.statusMessage,
  ]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/** Maps a Nitro error onto the branch that explains it. */
export function classify(error: unknown): {
  failure: CorrectionFailure;
  message: string;
} {
  const status = statusOf(error);
  const server = apiMessage(error);

  if (status === 400) {
    return {
      failure: "rejected",
      message: server || "That correction was not accepted.",
    };
  }
  if (status === 409) {
    return {
      failure: "conflict",
      message: server || "This decision was already superseded.",
    };
  }
  if (status === 404) {
    return {
      failure: "notFound",
      message: server || "This step is no longer part of the run.",
    };
  }
  return {
    failure: "failed",
    message: server || "The correction could not be applied.",
  };
}

/** A failed turn keeps the thread; only the wording differs by cause. */
export function classifyTurn(error: unknown): string {
  const status = statusOf(error);
  const server = apiMessage(error);
  if (server) return server;

  if (status === 503) {
    return "The challenge thread needs a model API key. Correcting the decision directly still works.";
  }
  if (status === 429)
    return "Rate limited by the model provider. Try again shortly.";
  if (status === 504) return "The agent took too long to answer. Try again.";
  if (status === 502)
    return "The agent’s answer did not arrive intact. Try again.";
  return "The agent could not be reached. Try again.";
}
