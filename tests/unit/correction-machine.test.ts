import { createActor } from "xstate";
import { describe, expect, it, vi } from "vitest";
import { createCorrectionMachine } from "../../app/machines/correction";
import { classify, classifyTurn } from "../../shared/utils/correctionErrors";
import type { SuggestedCorrection } from "../../shared/utils/challenge";

function httpError(statusCode: number, statusMessage = "nope") {
  return Object.assign(new Error(statusMessage), { statusCode, statusMessage });
}

function start(services: {
  submit?: () => Promise<unknown>;
  ask?: () => Promise<{
    reply: string;
    suggestedCorrection: SuggestedCorrection | null;
    signature: string;
  }>;
  refresh?: () => Promise<unknown>;
}) {
  const machine = createCorrectionMachine({
    submit: services.submit ?? (async () => ({ ok: true })),
    ask:
      services.ask ??
      (async () => ({
        reply: "I stand by it.",
        suggestedCorrection: null,
        signature: "sig-test",
      })),
    refresh: services.refresh ?? (async () => ({})),
  });
  const actor = createActor(machine, { input: { sessionId: "s1" } });
  actor.start();
  return actor;
}

/** Drives the machine to the point of submitting. */
function submitWith(actor: ReturnType<typeof start>, reasoning = "because") {
  actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
  actor.send({ type: "CHANGE", reasoning });
  actor.send({ type: "SUBMIT" });
}

describe("classify", () => {
  it("maps status codes onto failure kinds", () => {
    expect(classify(httpError(400)).failure).toBe("rejected");
    expect(classify(httpError(409)).failure).toBe("conflict");
    expect(classify(httpError(404)).failure).toBe("notFound");
    expect(classify(new Error("offline")).failure).toBe("failed");
  });

  it("keeps the server’s message", () => {
    expect(classify(httpError(409, "already superseded")).message).toBe(
      "already superseded",
    );
  });

  // What production actually hands back. `ofetch` maps `statusMessage` onto the
  // HTTP reason phrase, HTTP/2 has none, and `??` passes '' straight through —
  // so every alert rendered blank on Vercel while reading fine on the HTTP/1.1
  // dev server. The body is the copy that survives.
  it("reads the message from the body when the reason phrase is empty", () => {
    const overHttp2 = Object.assign(new Error('[POST] "/api/…": 409'), {
      statusCode: 409,
      statusMessage: "",
      data: {
        statusCode: 409,
        statusMessage: "This event has already been superseded",
      },
    });

    expect(classify(overHttp2).failure).toBe("conflict");
    expect(classify(overHttp2).message).toBe(
      "This event has already been superseded",
    );
    expect(classifyTurn(overHttp2)).toBe(
      "This event has already been superseded",
    );
  });

  it("never renders an empty explanation", () => {
    const blank = Object.assign(new Error(""), {
      statusCode: 502,
      statusMessage: "",
    });

    expect(classify(blank).message).not.toBe("");
    expect(classifyTurn(blank)).not.toBe("");
  });

  it("does not surface ofetch’s synthetic message as operator copy", () => {
    const network = Object.assign(new Error('[POST] "/api/x": <no response>'), {
      statusCode: 500,
    });

    expect(classify(network).message).toBe(
      "The correction could not be applied.",
    );
  });
});

describe("correction machine — happy path", () => {
  it("starts idle and only enters editing on EDIT", () => {
    const actor = start({});
    expect(actor.getSnapshot().value).toBe("idle");

    actor.send({ type: "SUBMIT" });
    expect(actor.getSnapshot().value).toBe("idle");

    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    expect(actor.getSnapshot().value).toBe("editing");
    expect(actor.getSnapshot().context.eventId).toBe("e1");
  });

  it("refuses to submit empty reasoning", () => {
    const actor = start({});
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "CHANGE", reasoning: "   " });
    actor.send({ type: "SUBMIT" });

    expect(actor.getSnapshot().value).toBe("editing");
  });

  it("submits, refreshes, and returns to idle", async () => {
    const refresh = vi.fn(async () => ({}));
    const actor = start({ refresh });
    submitWith(actor);

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe("idle"));
    expect(refresh).toHaveBeenCalledOnce();
    // Selection and draft are cleared for the next correction.
    expect(actor.getSnapshot().context.eventId).toBeNull();
    expect(actor.getSnapshot().context.reasoning).toBe("");
  });

  it("CANCEL abandons the draft", () => {
    const actor = start({});
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "CHANGE", reasoning: "half-written" });
    actor.send({ type: "CANCEL" });

    expect(actor.getSnapshot().value).toBe("idle");
    expect(actor.getSnapshot().context.reasoning).toBe("");
  });

  it("CHANGE carries disputedCriterion through to submit", async () => {
    const submit = vi.fn(async () => ({ ok: true }));
    const actor = start({ submit });
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({
      type: "CHANGE",
      reasoning: "because",
      disputedCriterion: "Signed DPA required",
    });
    expect(actor.getSnapshot().context.disputedCriterion).toBe(
      "Signed DPA required",
    );

    actor.send({ type: "SUBMIT" });
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ disputedCriterion: "Signed DPA required" }),
    );
  });

  it("a CHANGE that only sets reasoning does not clobber an already-picked criterion", () => {
    const actor = start({});
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({
      type: "CHANGE",
      reasoning: "first",
      disputedCriterion: "Signed DPA required",
    });
    actor.send({ type: "CHANGE", reasoning: "first draft" });

    expect(actor.getSnapshot().context.reasoning).toBe("first draft");
    expect(actor.getSnapshot().context.disputedCriterion).toBe(
      "Signed DPA required",
    );
  });

  // Three controls in the form fire CHANGE independently — the criterion
  // select, the textarea and the citation chips. Whichever moves last must
  // not blank the other two.
  it("CHANGE merges cited documents and survives an unrelated CHANGE", async () => {
    const submit = vi.fn(async () => ({ ok: true }));
    const actor = start({ submit });
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({
      type: "CHANGE",
      reasoning: "because",
      evidenceRefs: ["security-attestation"],
    });
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([
      "security-attestation",
    ]);

    actor.send({ type: "CHANGE", reasoning: "because, in detail" });
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([
      "security-attestation",
    ]);

    actor.send({ type: "SUBMIT" });
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ evidenceRefs: ["security-attestation"] }),
    );
  });

  it("EDIT on a new event starts with no citations carried over", () => {
    const actor = start({});
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "CHANGE", reasoning: "x", evidenceRefs: ["dpa"] });
    actor.send({ type: "CANCEL" });
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([]);

    actor.send({ type: "EDIT", eventId: "e2", recommendation: "retain" });
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([]);
  });

  // The outcome used to be a hidden constant: written only by
  // ACCEPT_PROPOSAL, cleared by nothing, initialised to 'retain'. A
  // hand-written correction of a revoke therefore submitted a retain nobody
  // chose, and an accepted proposal leaked into the next vendor's form.
  it("opens on the outcome the decision already carries", () => {
    const actor = start({});
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "revoke" });

    expect(actor.getSnapshot().context.recommendation).toBe("revoke");
  });

  it("submits the outcome the operator chose", async () => {
    const submit = vi.fn(async () => ({ ok: true }));
    const actor = start({ submit });

    actor.send({ type: "EDIT", eventId: "e1", recommendation: "revoke" });
    actor.send({ type: "SET_RECOMMENDATION", recommendation: "retain" });
    actor.send({ type: "CHANGE", reasoning: "the attestation covers the gap" });
    actor.send({ type: "SUBMIT" });

    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ recommendation: "retain" }),
    );
  });

  it("submits the standing outcome when the operator only fixes the reasoning", async () => {
    const submit = vi.fn(async () => ({ ok: true }));
    const actor = start({ submit });

    actor.send({ type: "EDIT", eventId: "e1", recommendation: "revoke" });
    actor.send({
      type: "CHANGE",
      reasoning: "right call, wrong criterion cited",
    });
    actor.send({ type: "SUBMIT" });

    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ recommendation: "revoke" }),
    );
  });

  it("does not carry an accepted proposal’s outcome to the next decision", async () => {
    const actor = start({
      ask: async () => ({
        reply: "You are right.",
        suggestedCorrection: {
          recommendation: "revoke",
          reasoning: "scope gap",
        },
        signature: "sig-test",
      }),
    });

    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({
      type: "MESSAGE",
      content: "The report excludes this pipeline.",
    });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().context.suggestion).not.toBeNull(),
    );
    actor.send({ type: "ACCEPT_PROPOSAL" });
    expect(actor.getSnapshot().context.recommendation).toBe("revoke");

    // What moving the panel to another step does.
    actor.send({ type: "RESET" });
    actor.send({ type: "EDIT", eventId: "e2", recommendation: "retain" });

    expect(actor.getSnapshot().context.recommendation).toBe("retain");
  });

  it("CANCEL also resets disputedCriterion", () => {
    const actor = start({});
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({
      type: "CHANGE",
      reasoning: "x",
      disputedCriterion: "Signed DPA required",
    });
    actor.send({ type: "CANCEL" });

    expect(actor.getSnapshot().context.disputedCriterion).toBe("");
  });

  it("RESET abandons a challenge thread when the operator moves to another step", async () => {
    const actor = start({});
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "Why revoke?" });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true),
    );

    actor.send({ type: "RESET" });

    expect(actor.getSnapshot().value).toBe("idle");
    expect(actor.getSnapshot().context.eventId).toBeNull();
    expect(actor.getSnapshot().context.thread).toEqual([]);
  });

  it("RESET drops a form mid-draft even when a conversation preceded it", async () => {
    const actor = start({});
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "Why revoke?" });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true),
    );
    actor.send({ type: "SKIP_TO_FORM" });
    actor.send({ type: "CHANGE", reasoning: "half-written" });

    actor.send({ type: "RESET" });

    expect(actor.getSnapshot().value).toBe("idle");
    expect(actor.getSnapshot().context.reasoning).toBe("");
    expect(actor.getSnapshot().context.thread).toEqual([]);
  });
});

describe("correction machine — failure branches", () => {
  it.each([
    [400, "rejected"],
    [409, "conflict"],
    [404, "notFound"],
  ])("routes %i to its own state", async (code, expected) => {
    const actor = start({
      submit: async () => {
        throw httpError(code, `error ${code}`);
      },
    });
    submitWith(actor);

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe(expected));
    expect(actor.getSnapshot().context.message).toBe(`error ${code}`);
  });

  it("routes a network error to failed", async () => {
    const actor = start({
      submit: async () => {
        throw new Error("offline");
      },
    });
    submitWith(actor);

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe("failed"));
  });

  it("a rejection can be edited and resubmitted", async () => {
    const actor = start({
      submit: async () => {
        throw httpError(400);
      },
    });
    submitWith(actor);
    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe("rejected"));

    actor.send({ type: "RETRY" });
    expect(actor.getSnapshot().value).toBe("editing");
  });

  it("a conflict cannot be retried — resubmitting the same event is futile", async () => {
    const actor = start({
      submit: async () => {
        throw httpError(409);
      },
    });
    submitWith(actor);
    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe("conflict"));

    actor.send({ type: "RETRY" });
    expect(actor.getSnapshot().value).toBe("conflict");

    actor.send({ type: "DISMISS" });
    expect(actor.getSnapshot().value).toBe("idle");
  });

  // The correction is committed before `refreshing` runs, so this is the one
  // failure that must not offer a retry: resubmitting would come back 409 and
  // tell the operator someone corrected this first, when it was them.
  it("surfaces a failed refresh as stale, not as a correction that can be retried", async () => {
    const actor = start({
      refresh: async () => {
        throw new Error("network");
      },
    });
    submitWith(actor);

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe("stale"));
    expect(actor.getSnapshot().context.message).toMatch(/saved/i);

    actor.send({ type: "RETRY" });
    expect(actor.getSnapshot().value).toBe("stale");

    actor.send({ type: "DISMISS" });
    expect(actor.getSnapshot().value).toBe("idle");
  });
});

describe("correction machine — challenge thread", () => {
  const proposal: SuggestedCorrection = {
    recommendation: "retain",
    reasoning: "Interim attestation covers the gap.",
    disputedCriterion:
      "Current SOC 2 Type II required for processor-tier access",
    evidenceRefs: ["security-attestation"],
  };

  it("opens a thread on DISCUSS and sends the operator’s turn", async () => {
    const actor = start({});
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true);

    actor.send({ type: "MESSAGE", content: "Why revoke?" });
    expect(actor.getSnapshot().matches({ discussing: "asking" })).toBe(true);
    expect(actor.getSnapshot().context.thread).toEqual([
      expect.objectContaining({
        role: "operator",
        content: "Why revoke?",
        createdAt: expect.any(String),
      }),
    ]);

    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true),
    );
    expect(actor.getSnapshot().context.thread.map((m) => m.role)).toEqual([
      "operator",
      "agent",
    ]);
  });

  it("keeps the thread when a turn fails, so it can be retried", async () => {
    // The distinction the nested state exists for: a failed *turn* is not a
    // failed *correction*. Losing the conversation to a rate limit would make
    // the operator retype an argument they already made.
    const actor = start({
      ask: async () => {
        throw httpError(429, "Rate limited by the model provider.");
      },
    });
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "Why revoke?" });

    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true),
    );
    expect(actor.getSnapshot().context.threadError).toMatch(/rate limited/i);
    expect(actor.getSnapshot().context.thread).toHaveLength(1);

    actor.send({ type: "MESSAGE", content: "Try again" });
    expect(actor.getSnapshot().context.threadError).toBe("");
  });

  it("carries an accepted proposal into the form, every field editable", async () => {
    const actor = start({
      ask: async () => ({
        reply: "You are right.",
        suggestedCorrection: proposal,
        signature: "sig-test",
      }),
    });
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "You ignored the attestation." });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().context.suggestion).not.toBeNull(),
    );

    actor.send({ type: "ACCEPT_PROPOSAL" });
    const { value, context } = actor.getSnapshot();
    expect(value).toBe("editing");
    expect(context.reasoning).toBe(proposal.reasoning);
    expect(context.recommendation).toBe("retain");
    expect(context.disputedCriterion).toBe(proposal.disputedCriterion);
    expect(context.evidenceRefs).toEqual(["security-attestation"]);
  });

  it("refuses to accept a proposal the agent never made", async () => {
    const actor = start({});
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "Why revoke?" });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true),
    );

    actor.send({ type: "ACCEPT_PROPOSAL" });
    expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true);
  });

  it("drops a stale proposal when the operator asks something new", async () => {
    // A concession made against an earlier turn must not sit on screen looking
    // like an answer to the question just asked.
    const actor = start({
      ask: async () => ({
        reply: "You are right.",
        suggestedCorrection: proposal,
        signature: "sig-test",
      }),
    });
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "first" });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().context.suggestion).not.toBeNull(),
    );

    actor.send({ type: "MESSAGE", content: "second" });
    expect(actor.getSnapshot().context.suggestion).toBeNull();
  });

  it("lets the operator skip the conversation entirely", () => {
    const actor = start({});
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "SKIP_TO_FORM" });
    expect(actor.getSnapshot().value).toBe("editing");
  });

  it("carries a document cited mid-conversation into the form", () => {
    // The chat's own evidence chips write CHANGE just like the form's do —
    // same context field, so a citation picked while still arguing isn't
    // lost if the operator ends up writing the correction themselves.
    // SKIP_TO_FORM assigns nothing, so whatever CHANGE left in context
    // carries straight through.
    const actor = start({});
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({
      type: "CHANGE",
      reasoning: "",
      evidenceRefs: ["security-attestation"],
    });
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([
      "security-attestation",
    ]);

    actor.send({ type: "SKIP_TO_FORM" });
    expect(actor.getSnapshot().value).toBe("editing");
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([
      "security-attestation",
    ]);
  });

  it("an accepted proposal takes its own citations, not ones picked mid-conversation", async () => {
    // ACCEPT_PROPOSAL always assigns evidenceRefs from the agent's own
    // suggestion — intentional: accepting the agent's proposal means taking
    // *its* case, not silently keeping the operator's own in-progress picks.
    const actor = start({
      ask: async () => ({
        reply: "You are right.",
        suggestedCorrection: proposal,
        signature: "sig-test",
      }),
    });
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "CHANGE", reasoning: "", evidenceRefs: ["dpa"] });
    actor.send({ type: "MESSAGE", content: "You ignored the attestation." });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().context.suggestion).not.toBeNull(),
    );

    actor.send({ type: "ACCEPT_PROPOSAL" });
    expect(actor.getSnapshot().context.evidenceRefs).toEqual(
      proposal.evidenceRefs,
    );
  });

  it("backing out of the form returns to the conversation, not to nothing", async () => {
    const actor = start({});
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "Why revoke?" });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true),
    );
    actor.send({ type: "SKIP_TO_FORM" });

    actor.send({ type: "CANCEL" });
    expect(actor.getSnapshot().matches({ discussing: "ready" })).toBe(true);
    expect(actor.getSnapshot().context.thread).toHaveLength(2);
  });

  it("still cancels to idle when there was no conversation", () => {
    const actor = start({});
    actor.send({ type: "EDIT", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "CANCEL" });
    expect(actor.getSnapshot().value).toBe("idle");
  });

  it("clears the thread once the correction lands", async () => {
    const actor = start({
      ask: async () => ({
        reply: "You are right.",
        suggestedCorrection: proposal,
        signature: "sig-test",
      }),
    });
    actor.send({ type: "DISCUSS", eventId: "e1", recommendation: "retain" });
    actor.send({ type: "MESSAGE", content: "You ignored the attestation." });
    await vi.waitFor(() =>
      expect(actor.getSnapshot().context.suggestion).not.toBeNull(),
    );
    actor.send({ type: "ACCEPT_PROPOSAL" });
    actor.send({ type: "SUBMIT" });

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe("idle"));
    expect(actor.getSnapshot().context.thread).toEqual([]);
    expect(actor.getSnapshot().context.suggestion).toBeNull();
  });
});
