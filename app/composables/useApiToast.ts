import { apiMessage, statusOf } from "~~/shared/utils/correctionErrors";

/**
 * One place that turns an API outcome into words on screen.
 *
 * Every toast here states the outcome in the operator's terms first and keeps
 * the server's own sentence as the detail line — `apiMessage` reads it out of
 * the response body, which is the only place it survives on HTTP/2. When the
 * server said nothing usable, the caller's fallback stands in, so a toast is
 * never blank and never shows a raw `[POST] "/api/…": 502`.
 *
 * Titles are the *action's* outcome, not the status code: an operator who just
 * pressed Submit needs to know whether their correction landed, and "409" is
 * not an answer to that question.
 */

interface ToastCopy {
  title: string;
  description: string;
}

/** Human copy for a failed correction submit, by what actually went wrong. */
export function correctionFailureCopy(error: unknown): ToastCopy {
  const status = statusOf(error);
  const detail = apiMessage(error);

  if (status === 409) {
    return {
      title: "Someone corrected this first",
      description:
        detail ||
        "This decision was already superseded. Reload to see the one that stands.",
    };
  }
  if (status === 404) {
    return {
      title: "That step is no longer in the run",
      description:
        detail ||
        "The run was reseeded or replaced. Reload to see the current one.",
    };
  }
  if (status === 400) {
    return {
      title: "Correction not accepted",
      description:
        detail || "Check the reasoning and the decision, then submit again.",
    };
  }
  return {
    title: "Could not apply the correction",
    description: detail || "Nothing was written to the record. Try again.",
  };
}

/** Human copy for a failed challenge turn. The thread itself always survives. */
export function challengeFailureCopy(error: unknown): ToastCopy {
  const status = statusOf(error);
  const detail = apiMessage(error);

  const description = (fallback: string) =>
    detail
      ? `${detail} Your conversation is kept.`
      : `${fallback} Your conversation is kept.`;

  if (status === 503) {
    return {
      title: "The challenge thread is not configured",
      description: description(
        "This deployment has no model API key. Correcting the decision directly still works.",
      ),
    };
  }
  if (status === 429) {
    return {
      title: "The agent is rate limited",
      description: description(
        "The model provider is throttling this key. Wait a moment and send again.",
      ),
    };
  }
  if (status === 504) {
    return {
      title: "The agent took too long",
      description: description("It did not answer within 20 seconds."),
    };
  }
  if (status === 502) {
    return {
      title: "The agent’s answer did not arrive intact",
      description: description("The reply was cut off before it finished."),
    };
  }
  if (status === 409 || status === 404 || status === 400) {
    return {
      title: "This decision can no longer be challenged",
      description: description(
        "The step it belongs to changed underneath the conversation.",
      ),
    };
  }
  return {
    title: "The agent could not be reached",
    description: description("Nothing about the decision changed."),
  };
}

export function useApiToast() {
  const toast = useToast();

  return {
    success(title: string, description: string) {
      toast.add({
        title,
        description,
        color: "success",
        icon: "i-lucide-circle-check",
      });
    },
    warning(title: string, description: string) {
      toast.add({
        title,
        description,
        color: "warning",
        icon: "i-lucide-triangle-alert",
      });
    },
    failure({ title, description }: ToastCopy) {
      toast.add({
        title,
        description,
        color: "error",
        icon: "i-lucide-circle-alert",
      });
    },
  };
}
