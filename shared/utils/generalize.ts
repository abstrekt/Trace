import type { TraceEvent } from "../types/events";
import { activePath, perceivedRecord, type EvidenceDocument } from "./events";

/**
 * Does the defect the operator just named apply to anything else in this run?
 *
 * A correction is the highest-value signal this system produces — a human
 * telling the agent exactly what it got wrong, with the criterion and the
 * evidence attached — and until now it went nowhere. One vendor got fixed and
 * the same mistake sat untouched in eleven other lanes.
 *
 * What this does *not* do: learn. The rules below are hand-authored, one per
 * criterion, in the same spirit as the confidence gate — embodied in data
 * rather than inferred. Nothing here trains, adapts, or persists. It reads the
 * event log and asks a question the operator would otherwise have to ask
 * fifteen times by hand.
 *
 * And it never acts. A match is surfaced for the operator to open; the
 * correction is still theirs to make, one vendor at a time. Auto-applying a
 * human's judgement across a dataset is exactly the unsupervised bulk action
 * this product exists to argue against.
 */

export interface GeneralizationMatch {
  vendorId: string;
  vendorName: string;
  /** Why this vendor matches, in the operator's terms. */
  note: string;
  /** Whether this vendor's decision already ran — an executed one is worse. */
  executed: boolean;
  confidence: number | null;
  recommendation: string | null;
}

export interface Generalization {
  /** The defect, stated as a rule rather than as this one vendor's story. */
  rule: string;
  /** What the operator should understand about the matches, in one line. */
  implication: string;
  matches: GeneralizationMatch[];
}

function documentOf(
  documents: EvidenceDocument[],
  type: string,
): EvidenceDocument | undefined {
  return documents.find((doc) => doc.type === type);
}

interface VendorView {
  vendorId: string;
  name: string;
  tier: string;
  accessScope: string[];
  documents: EvidenceDocument[];
  confidence: number | null;
  recommendation: string | null;
  /** True once an act has run for this vendor — the world already changed. */
  executed: boolean;
  /** True if a human has already corrected this vendor's decision. */
  corrected: boolean;
}

/**
 * Every vendor in the run, as the agent perceived them.
 *
 * Read off the event log rather than the fixture module, for the reason
 * `perceivedRecord` already states: the question is what this run actually
 * saw, not what the vendor's file says today.
 */
function vendorViews(events: TraceEvent[]): VendorView[] {
  const vendorIds = [...new Set(events.map((e) => e.vendorId))];

  return vendorIds.flatMap((vendorId) => {
    const record = perceivedRecord(events, vendorId);
    if (!record) return [];

    const live = activePath(events, vendorId);
    const decide = live.find((e) => e.phase === "decide");
    const output = (decide?.output ?? {}) as {
      confidence?: number;
      recommendation?: string;
    };

    return [
      {
        vendorId,
        name: record.name ?? vendorId,
        tier: record.tier ?? "",
        accessScope: record.accessScope ?? [],
        documents: record.documents ?? [],
        confidence:
          typeof output.confidence === "number" ? output.confidence : null,
        recommendation:
          typeof output.recommendation === "string"
            ? output.recommendation
            : null,
        executed: live.some((e) => e.phase === "act"),
        corrected: decide?.actor === "human",
      },
    ];
  });
}

interface Rule {
  /**
   * Which criterion the operator has to have disputed for this rule to fire.
   *
   * A pattern rather than the constant itself, so this module stays free of
   * `fixtures/` — importing it here would pull the whole vendor dataset into
   * the client bundle to compare two strings. Undefined = any criterion.
   *
   * Keying on what the operator *named* is the point: it is their judgement
   * generalising, not the system deciding on its own what the defect was.
   */
  criterion?: RegExp;
  /** Does the corrected vendor exhibit this defect at all? */
  applies: (vendor: VendorView) => boolean;
  /** Does another vendor share it? */
  matches: (vendor: VendorView) => boolean;
  rule: string;
  implication: string;
  note: (vendor: VendorView) => string;
}

/**
 * Hand-authored, one per way a decision goes wrong in this dataset.
 *
 * Order matters for the same reason it does in `retainFollowUp`: the
 * classification defect explains why the criteria were misapplied at all, so
 * it is tested before any criterion-specific rule.
 */
const RULES: Rule[] = [
  {
    applies: (v) =>
      v.tier !== "processor" && v.accessScope.includes("customer-pii"),
    matches: (v) =>
      v.tier !== "processor" && v.accessScope.includes("customer-pii"),
    rule: "Processor-tier criteria are selected by the tier field, and the tier field can contradict the access scope.",
    implication:
      "Any vendor tiered below processor while holding customer PII has had those criteria ruled not applicable for the same reason.",
    note: (v) =>
      `Tiered ${v.tier} with customer PII in scope — the processor-tier criteria were ruled not applicable.`,
  },
  {
    criterion: /\bDPA\b/i,
    applies: (v) => !documentOf(v.documents, "dpa"),
    matches: (v) => v.tier === "processor" && !documentOf(v.documents, "dpa"),
    rule: 'The agent reads an absent document as a failed check. It cannot tell "never signed" from "the registry did not return it".',
    implication:
      "Every processor-tier vendor whose DPA is missing from this run was judged on the same unverified absence.",
    note: (v) =>
      `No DPA in this run's record either${
        v.confidence !== null
          ? `, and the agent was ${Math.round(v.confidence * 100)}% confident`
          : ""
      }.`,
  },
  {
    criterion: /SOC\s*2/i,
    applies: (v) => {
      const soc2 = documentOf(v.documents, "soc2-type-ii");
      return soc2?.status === "current" && typeof soc2.note === "string";
    },
    matches: (v) => {
      const soc2 = documentOf(v.documents, "soc2-type-ii");
      return (
        soc2?.status === "current" &&
        typeof soc2.note === "string" &&
        /scope/i.test(soc2.note)
      );
    },
    rule: "A criterion can be met on its face while the evidence behind it does not reach the access being reviewed.",
    implication:
      "A current report is not the same as a report that covers this vendor’s access.",
    note: () =>
      "Its SOC 2 is current, but the report’s own scope is qualified.",
  },
  {
    criterion: /SOC\s*2/i,
    applies: (v) =>
      documentOf(v.documents, "soc2-type-ii")?.status === "expired" &&
      !!documentOf(v.documents, "security-attestation"),
    matches: (v) =>
      documentOf(v.documents, "soc2-type-ii")?.status === "expired" &&
      !!documentOf(v.documents, "security-attestation"),
    rule: "The agent weighs the lapsed document and not the one that mitigates it.",
    implication:
      "Any vendor holding interim cover for an expired report was judged on the expiry alone.",
    note: () =>
      "Expired SOC 2 with an interim attestation the assessment did not weigh.",
  },
];

export function generalizeCorrection(
  events: TraceEvent[],
  correctedVendorId: string,
  disputedCriterion: string | undefined,
): Generalization | null {
  const views = vendorViews(events);
  const corrected = views.find((v) => v.vendorId === correctedVendorId);
  if (!corrected) return null;

  const rule = RULES.find(
    (candidate) =>
      (candidate.criterion === undefined ||
        (!!disputedCriterion && candidate.criterion.test(disputedCriterion))) &&
      candidate.applies(corrected),
  );
  if (!rule) return null;

  const matches = views
    .filter((v) => v.vendorId !== correctedVendorId)
    .filter((v) => !v.corrected)
    .filter(rule.matches)
    // Executed decisions first: those already changed the world, so they are
    // the ones worth an operator's attention before anything still parked at
    // the gate.
    .sort((a, b) => Number(b.executed) - Number(a.executed))
    .map((v) => ({
      vendorId: v.vendorId,
      vendorName: v.name,
      note: rule.note(v),
      executed: v.executed,
      confidence: v.confidence,
      recommendation: v.recommendation,
    }));

  // Returned even when empty. "No other cases this quarter" is a real answer
  // to the question the operator is now asking, and hiding the panel would
  // leave them assuming it was never checked.
  return { rule: rule.rule, implication: rule.implication, matches };
}
