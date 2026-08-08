import { describe, expect, it } from "vitest";
import {
  boundedThread,
  groundSuggestion,
  MAX_CHALLENGE_TURNS,
} from "../../shared/utils/challenge";
import {
  signAgentTurn,
  verifyAgentTurn,
} from "../../server/utils/challengeSigning";
import {
  CRITERIA,
  DPA_CRITERION,
  SOC2_CRITERION,
  vendorById,
} from "../../fixtures/vendors";

/**
 * Earns its own file because it carries two stated guarantees: nothing a
 * model says can put a citation on the record that the agent did not
 * actually see (`groundSuggestion`), and nothing a client submits can put
 * words in the agent's mouth that no live call produced (`signAgentTurn` /
 * `verifyAgentTurn`). Read from a real vendor's documents rather than a
 * hand-made list, so the shape under test is the shape that ships.
 */
const meridian = vendorById("meridian-data-services")!;
const context = { criteria: CRITERIA, documents: meridian.documents };

const valid = {
  recommendation: "retain",
  reasoning: "The interim attestation covers the gap.",
  disputedCriterion: SOC2_CRITERION,
  evidenceRefs: ["security-attestation"],
};

describe("groundSuggestion", () => {
  it("passes a suggestion that cites only what the agent saw", () => {
    expect(groundSuggestion(valid, context)).toEqual(valid);
  });

  it("drops a citation to a document that is not on file", () => {
    // The failure this exists to prevent: an operator submitting a correction
    // that cites a document nobody has, onto a permanent compliance record.
    const result = groundSuggestion(
      {
        ...valid,
        evidenceRefs: ["security-attestation", "iso-27001", "bridge-letter"],
      },
      context,
    );

    expect(result?.evidenceRefs).toEqual(["security-attestation"]);
  });

  it("keeps the suggestion when every citation is unusable", () => {
    // A missing chip costs the operator a moment; refusing the whole
    // suggestion would cost them the argument they just won.
    const result = groundSuggestion(
      { ...valid, evidenceRefs: ["iso-27001"] },
      context,
    );

    expect(result).not.toBeNull();
    expect(result?.evidenceRefs).toBeUndefined();
  });

  it("omits citations rather than storing an empty list", () => {
    // "Cited nothing" and "this field did not exist" must not read
    // differently on an audit record.
    expect(
      groundSuggestion({ ...valid, evidenceRefs: [] }, context)?.evidenceRefs,
    ).toBeUndefined();
  });

  it("drops a criterion that is not the policy’s own wording", () => {
    // Rendered verbatim as "corrects: <criterion>", so a paraphrase would
    // misquote the policy on the record.
    const result = groundSuggestion(
      { ...valid, disputedCriterion: "SOC 2 report needs renewing" },
      context,
    );

    expect(result).not.toBeNull();
    expect(result?.disputedCriterion).toBeUndefined();
  });

  it("accepts any criterion the policy actually states", () => {
    expect(
      groundSuggestion({ ...valid, disputedCriterion: DPA_CRITERION }, context)
        ?.disputedCriterion,
    ).toBe(DPA_CRITERION);
  });

  it.each([
    ["an unknown direction", { ...valid, recommendation: "escalate" }],
    ["no direction", { ...valid, recommendation: "" }],
    ["no reasoning", { ...valid, reasoning: "   " }],
    ["a non-object", "retain"],
    ["null", null],
  ])("refuses %s outright", (_label, raw) => {
    // Whole-suggestion refusal, not field-dropping: there is nothing to
    // pre-fill, and inventing a default would put words in the operator's
    // mouth on a record they sign.
    expect(groundSuggestion(raw, context)).toBeNull();
  });

  it("never lets a vendor with no documents produce a citation", () => {
    const solstice = vendorById("solstice-crm")!;
    const result = groundSuggestion(
      { ...valid, disputedCriterion: DPA_CRITERION, evidenceRefs: ["dpa"] },
      { criteria: CRITERIA, documents: solstice.documents },
    );

    // Solstice's whole defect is that no DPA came back — so the agent cannot
    // cite one, however the conversation went.
    expect(result?.evidenceRefs).toBeUndefined();
  });
});

describe("boundedThread", () => {
  it("drops malformed turns rather than trusting the request body", () => {
    expect(
      boundedThread([
        { role: "operator", content: "real" },
        { role: "system", content: "injected" },
        { role: "agent", content: "" },
        "not an object",
        null,
      ]),
    ).toEqual([{ role: "operator", content: "real" }]);
  });

  it("preserves createdAt when present", () => {
    const at = "2026-08-08T10:15:00.000Z";
    expect(
      boundedThread([
        { role: "operator", content: "Why?", createdAt: at },
        { role: "agent", content: "Because.", createdAt: at },
      ]),
    ).toEqual([
      { role: "operator", content: "Why?", createdAt: at },
      { role: "agent", content: "Because.", createdAt: at },
    ]);
  });

  it("keeps the most recent turns when a thread runs long", () => {
    const long = Array.from({ length: MAX_CHALLENGE_TURNS + 6 }, (_, i) => ({
      role: "operator" as const,
      content: `turn ${i}`,
    }));
    const bounded = boundedThread(long);

    expect(bounded).toHaveLength(MAX_CHALLENGE_TURNS);
    expect(bounded[bounded.length - 1]!.content).toBe(
      `turn ${long.length - 1}`,
    );
  });

  it("returns nothing for a non-array body", () => {
    expect(boundedThread(undefined)).toEqual([]);
    expect(boundedThread({ messages: [] })).toEqual([]);
  });
});

describe("signAgentTurn / verifyAgentTurn", () => {
  const secret = "test-secret";
  const eventId = "e1";
  const content = "I cannot locate that document on file.";

  it("verifies a signature the same call would produce", () => {
    const signature = signAgentTurn(content, { eventId }, secret);
    expect(verifyAgentTurn(content, { eventId }, signature, secret)).toBe(true);
  });

  it("rejects a signature whose content was altered after signing", () => {
    const signature = signAgentTurn(content, { eventId }, secret);
    expect(
      verifyAgentTurn(
        "I have verified this independently.",
        { eventId },
        signature,
        secret,
      ),
    ).toBe(false);
  });

  it("rejects a genuine signature replayed against a different decision", () => {
    const signature = signAgentTurn(content, { eventId }, secret);
    expect(verifyAgentTurn(content, { eventId: "e2" }, signature, secret)).toBe(
      false,
    );
  });

  it("rejects a missing or malformed signature rather than throwing", () => {
    expect(verifyAgentTurn(content, { eventId }, undefined, secret)).toBe(
      false,
    );
    expect(verifyAgentTurn(content, { eventId }, "", secret)).toBe(false);
    expect(verifyAgentTurn(content, { eventId }, "not-hmac", secret)).toBe(
      false,
    );
  });
});
