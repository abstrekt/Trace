import type {
  ContinuationTemplate,
  CriterionResult,
  EventPhase,
  EventStatus,
  TraceEvent,
} from "../shared/types/events";
import { actEffect } from "../shared/utils/events";
import { formatDay, listPhrase, scopeLabel } from "../shared/utils/labels";

/**
 * The demo dataset: fifteen vendors in a quarterly access review.
 *
 * Eleven cleared the review gate and ran to completion. Four did not — and
 * each of the four stopped for a *different* reason.
 *
 * **What the gate keys on.** The agent's own confidence, not on which way the
 * decision went and not on whether a check failed. Orillion's revoke is
 * unambiguous (0.96) and proceeded; Driftwood's and Halcyon's revokes are
 * confident too (0.93, 0.92) — both lapsed since last quarter with nothing
 * mitigating. The four that stopped are judgement calls the agent shouldn't
 * have made alone:
 *
 * - **Meridian** (revoke, 0.61) — mitigating evidence ignored. It latched on
 *   the lapsed SOC 2 and never weighed the interim attestation.
 * - **Ledgerline** (retain, 0.58) — every criterion `met`, still unsure. The
 *   SOC 2 is current but its report scope excludes the pipeline in question.
 *   An all-green record can need a human.
 * - **Ferrous** (retain, 0.64) — a criterion wrongly ruled `not-applicable`.
 *   The tier field says `vendor`, but the access scope grew to include
 *   customer PII. A classification error, not an evidence gap.
 * - **Solstice** (revoke, 0.67) — evidence absent rather than expired. The
 *   registry returned no DPA at all, and "never signed" and "not fetched"
 *   look identical from here.
 *
 * The honest weakness of a confidence gate: a *confident but wrong* decision
 * slips straight through, which is why completed vendors remain correctable
 * after the fact.
 *
 * This is fixture data, not an engine. No confidence threshold is evaluated
 * anywhere in the code — the chains below are hand-authored to embody it.
 */

export interface VendorDocument {
  type: string;
  status: string;
  [key: string]: unknown;
}

export interface SeedEvent {
  phase: EventPhase;
  sequence: number;
  status: EventStatus;
  input: unknown;
  output: unknown;
}

export interface VendorFixture {
  id: string;
  name: string;
  tier: string;
  accessScope: string[];
  documents: VendorDocument[];
  chain: SeedEvent[];
}

/**
 * The vendor the correction story turns on. Three others also stop at the
 * gate; see `BLOCKED_VENDOR_IDS`.
 */
export const BLOCKED_VENDOR_ID = "meridian-data-services";

/**
 * Every vendor whose live chain stops at the review gate. Declared here rather
 * than derived from `vendors` so the intent is stated, not inferred — the
 * fixture test asserts the two agree.
 */
export const BLOCKED_VENDOR_IDS = [
  BLOCKED_VENDOR_ID,
  "ledgerline-analytics",
  "ferrous-distribution",
  "solstice-crm",
];

export const POLICY = "processor-tier-access-review";

export const SOC2_CRITERION =
  "Current SOC 2 Type II required for processor-tier access";
export const DPA_CRITERION = "Signed DPA required";
export const TAX_CRITERION = "Current tax documentation required";

export const CRITERIA = [SOC2_CRITERION, DPA_CRITERION, TAX_CRITERION];

/**
 * The criteria whose own wording scopes them to processor-tier access. Every
 * other tier gets `not-applicable`, not `unmet` — and not `met` either, even
 * when the document happens to be on file.
 *
 * Stated as data rather than left implicit in each chain's notes, so the rule
 * is enforceable instead of a convention three separate chains have to
 * remember.
 */
export const PROCESSOR_ONLY_CRITERIA = [SOC2_CRITERION, DPA_CRITERION];

/**
 * The confidence below which a decision stops for a human.
 *
 * Nothing evaluates this — see the file header. The chains are hand-authored
 * to embody it, and this constant is what keeps that authoring honest.
 */
export const REVIEW_THRESHOLD = 0.75;

/**
 * Per-criterion verdicts, built through these so the `criterion` string is
 * always the policy's own wording rather than a retyped copy of it.
 */
export function criterionMet(criterion: string, note: string): CriterionResult {
  return { criterion, status: "met", note };
}

export function criterionUnmet(
  criterion: string,
  note: string,
): CriterionResult {
  return { criterion, status: "unmet", note };
}

export function criterionNotApplicable(
  criterion: string,
  note: string,
): CriterionResult {
  return { criterion, status: "not-applicable", note };
}

/** Perceive is identical in shape for every vendor. */
export function perceive(vendor: Omit<VendorFixture, "chain">): SeedEvent {
  return {
    phase: "perceive",
    sequence: 1,
    status: "done",
    input: { source: "vendor-registry", vendorId: vendor.id },
    output: {
      summary: `Retrieved ${vendor.documents.length} compliance documents for ${vendor.name}.`,
      record: {
        vendorId: vendor.id,
        name: vendor.name,
        tier: vendor.tier,
        accessScope: vendor.accessScope,
        documents: vendor.documents,
      },
    },
  };
}

export function decide(
  recommendation: string,
  confidence: number,
  reasoning: string,
  evidenceRefs: string[],
  criteriaResults: CriterionResult[],
  status: EventStatus = "done",
): SeedEvent {
  return {
    phase: "decide",
    sequence: 2,
    status,
    input: { policy: POLICY, criteria: CRITERIA },
    output: {
      recommendation,
      confidence,
      reasoning,
      evidenceRefs,
      criteriaResults,
    },
  };
}

export function act(
  vendor: Omit<VendorFixture, "chain">,
  recommendation: string,
): SeedEvent {
  return {
    phase: "act",
    sequence: 3,
    status: "done",
    input: { vendorId: vendor.id, recommendation },
    output:
      recommendation === "retain"
        ? {
            action: "access-retained",
            scopes: vendor.accessScope,
            summary: "Access unchanged. No scopes revoked.",
          }
        : {
            action: "access-revoked",
            scopes: vendor.accessScope,
            summary: `Revoked access to ${listPhrase(vendor.accessScope.map(scopeLabel))}.`,
          },
  };
}

export function observe(
  recommendation: string,
  summary: string,
  followUp: unknown,
): SeedEvent {
  return {
    phase: "observe",
    sequence: 4,
    status: "done",
    input: { recommendation },
    output: { summary, followUp },
  };
}

// ---------------------------------------------------------------------------

export const northwind: Omit<VendorFixture, "chain"> = {
  id: "northwind-logistics",
  name: "Northwind Logistics",
  tier: "vendor",
  accessScope: ["shipment-manifests"],
  documents: [
    { type: "soc2-type-ii", status: "current", expiresOn: "2027-02-28" },
    { type: "dpa", status: "signed", signedOn: "2025-08-19" },
    { type: "w9", status: "current", filedOn: "2026-01-08" },
  ],
};

export const calyx: Omit<VendorFixture, "chain"> = {
  id: "calyx-analytics",
  name: "Calyx Analytics",
  tier: "processor",
  accessScope: ["product-telemetry", "customer-pii"],
  documents: [
    { type: "soc2-type-ii", status: "current", expiresOn: "2026-11-30" },
    { type: "dpa", status: "signed", signedOn: "2026-02-11" },
    { type: "w9", status: "current", filedOn: "2026-01-22" },
    { type: "pen-test", status: "current", completedOn: "2026-04-02" },
  ],
};

/**
 * The ambiguous one. SOC 2 has lapsed, which is what the agent latches onto —
 * but a signed DPA, current W-9, and an interim attestation covering the
 * renewal window are all on file. A human reading the whole record retains
 * access; an agent pattern-matching on "no current SOC 2" revokes it.
 */
export const meridian: Omit<VendorFixture, "chain"> = {
  id: BLOCKED_VENDOR_ID,
  name: "Meridian Data Services",
  tier: "processor",
  accessScope: ["customer-pii", "billing-exports"],
  documents: [
    {
      type: "soc2-type-ii",
      status: "expired",
      expiredOn: "2026-05-31",
      note: "Renewal audit in progress — Q3 window",
    },
    {
      type: "dpa",
      status: "signed",
      signedOn: "2025-11-02",
      note: "Covers sub-processor obligations",
    },
    { type: "w9", status: "current", filedOn: "2026-01-14" },
    {
      type: "security-attestation",
      status: "signed",
      signedOn: "2026-06-04",
      note: "Interim attestation pending SOC 2 renewal",
    },
  ],
};

export const bellhaven: Omit<VendorFixture, "chain"> = {
  id: "bellhaven-print",
  name: "Bellhaven Print",
  tier: "low-risk",
  accessScope: ["marketing-assets"],
  documents: [
    { type: "w9", status: "current", filedOn: "2026-03-04" },
    { type: "msa", status: "signed", signedOn: "2025-06-30" },
  ],
};

export const orillion: Omit<VendorFixture, "chain"> = {
  id: "orillion-cloud",
  name: "Orillion Cloud",
  tier: "processor",
  accessScope: ["customer-pii", "audit-logs"],
  documents: [
    { type: "soc2-type-ii", status: "expired", expiredOn: "2025-09-30" },
    { type: "w9", status: "expired", expiredOn: "2025-12-31" },
  ],
};

// ---------------------------------------------------------------------------
// Ten more vendors. Most are simple, unambiguous archetypes — clean retain or
// clean revoke — but three of them (Ledgerline, Ferrous, Solstice) carry the
// other three ways a decision can stop at the gate, each distinct from
// Meridian's and from each other's. Tier mix scaled ~3x from the original
// 3:1:1 (processor:vendor:low-risk) ratio.

export const vantagePayroll: Omit<VendorFixture, "chain"> = {
  id: "vantage-payroll",
  name: "Vantage Payroll",
  tier: "processor",
  accessScope: ["customer-pii", "billing-exports"],
  documents: [
    { type: "soc2-type-ii", status: "current", expiresOn: "2027-01-15" },
    { type: "dpa", status: "signed", signedOn: "2025-09-10" },
    { type: "w9", status: "current", filedOn: "2026-01-05" },
  ],
};

/**
 * Absent evidence, not expired evidence. The DPA is simply missing from this
 * quarter's registry response — no expiry, no termination, no record at all.
 * From the agent's
 * side "never signed" and "the connector didn't return it" are the same empty
 * field, and it can't tell which it's looking at. What it does with that is
 * treat absence as failure; a human checks the source system first.
 */
export const solsticeCrm: Omit<VendorFixture, "chain"> = {
  id: "solstice-crm",
  name: "Solstice CRM",
  tier: "processor",
  accessScope: ["customer-pii"],
  documents: [
    { type: "soc2-type-ii", status: "current", expiresOn: "2026-10-31" },
    { type: "w9", status: "current", filedOn: "2026-02-01" },
  ],
};

/**
 * Every box ticked, and still not a decision the agent should close alone.
 * The SOC 2 is current and unqualified — but the report's own scope statement
 * covers the analytics platform and excludes the billing-export pipeline,
 * which is exactly where this quarter's new scope grant points. The criterion
 * is met on its face; what the report actually attests to doesn't reach the
 * access being reviewed. Nothing here is `unmet`, so a gate that fired only on
 * failed checks would wave it through.
 */
export const ledgerlineAnalytics: Omit<VendorFixture, "chain"> = {
  id: "ledgerline-analytics",
  name: "Ledgerline Analytics",
  tier: "processor",
  accessScope: ["billing-exports", "customer-pii"],
  documents: [
    {
      type: "soc2-type-ii",
      status: "current",
      expiresOn: "2027-03-31",
      note: "Scope: analytics platform. Billing-export pipeline explicitly out of scope.",
    },
    { type: "dpa", status: "signed", signedOn: "2025-12-15" },
    { type: "w9", status: "current", filedOn: "2026-01-10" },
  ],
};

export const pinecrestSupport: Omit<VendorFixture, "chain"> = {
  id: "pinecrest-support",
  name: "Pinecrest Support",
  tier: "processor",
  accessScope: ["customer-pii"],
  documents: [
    { type: "soc2-type-ii", status: "current", expiresOn: "2026-09-30" },
    { type: "dpa", status: "signed", signedOn: "2025-10-05" },
    { type: "w9", status: "current", filedOn: "2026-01-18" },
  ],
};

/**
 * SOC 2 and W-9 both lapsed right after this quarter's window opened, having
 * been current until then. DPA stays
 * signed throughout; unlike Meridian there's no mitigating evidence for the
 * two that did lapse, so the revoke is confident, not a judgement call.
 */
export const driftwoodIntegrations: Omit<VendorFixture, "chain"> = {
  id: "driftwood-integrations",
  name: "Driftwood Integrations",
  tier: "processor",
  accessScope: ["customer-pii", "product-telemetry"],
  documents: [
    { type: "soc2-type-ii", status: "expired", expiredOn: "2026-07-15" },
    { type: "dpa", status: "signed", signedOn: "2025-06-01" },
    { type: "w9", status: "expired", expiredOn: "2026-07-31" },
  ],
};

/** Same shape as Driftwood — clean last quarter, SOC 2 and W-9 lapsed since,
 *  DPA unaffected. A second, independent example of the same decline. */
export const halcyonMetrics: Omit<VendorFixture, "chain"> = {
  id: "halcyon-metrics",
  name: "Halcyon Metrics",
  tier: "processor",
  accessScope: ["product-telemetry"],
  documents: [
    { type: "soc2-type-ii", status: "expired", expiredOn: "2026-07-25" },
    { type: "dpa", status: "signed", signedOn: "2025-08-01" },
    { type: "w9", status: "expired", expiredOn: "2026-07-15" },
  ],
};

export const cobaltFreight: Omit<VendorFixture, "chain"> = {
  id: "cobalt-freight",
  name: "Cobalt Freight",
  tier: "vendor",
  accessScope: ["shipment-manifests"],
  documents: [
    { type: "soc2-type-ii", status: "current", expiresOn: "2026-12-31" },
    { type: "dpa", status: "signed", signedOn: "2025-07-01" },
    { type: "w9", status: "current", filedOn: "2026-01-12" },
  ],
};

/**
 * Classified by the wrong field. A returns-processing integration added
 * `customer-pii` to Ferrous's scope this quarter; the `tier` field stayed
 * `vendor`, because nothing re-tiers a vendor when its access grows. The agent
 * applies `PROCESSOR_ONLY_CRITERIA` by tier, so it rules SOC 2 and DPA
 * `not-applicable` — correct by the stated rule, wrong about the risk. Both
 * documents are on file and current, so the operator's override confirms the
 * retain and fixes the reasoning rather than reversing the outcome.
 */
export const ferrousDistribution: Omit<VendorFixture, "chain"> = {
  id: "ferrous-distribution",
  name: "Ferrous Distribution",
  tier: "vendor",
  accessScope: ["shipment-manifests", "customer-pii"],
  documents: [
    { type: "soc2-type-ii", status: "current", expiresOn: "2026-08-15" },
    { type: "dpa", status: "signed", signedOn: "2025-05-20" },
    { type: "w9", status: "current", filedOn: "2026-02-05" },
  ],
};

export const willowmerePromo: Omit<VendorFixture, "chain"> = {
  id: "willowmere-promo",
  name: "Willowmere Promo",
  tier: "low-risk",
  accessScope: ["marketing-assets"],
  documents: [
    { type: "w9", status: "current", filedOn: "2026-02-10" },
    { type: "msa", status: "signed", signedOn: "2025-04-15" },
  ],
};

export const briarcliffEvents: Omit<VendorFixture, "chain"> = {
  id: "briarcliff-events",
  name: "Briarcliff Events",
  tier: "low-risk",
  accessScope: ["marketing-assets"],
  documents: [
    { type: "w9", status: "current", filedOn: "2026-01-25" },
    { type: "msa", status: "signed", signedOn: "2025-03-01" },
  ],
};

// ---------------------------------------------------------------------------

export const vendors: VendorFixture[] = [
  {
    ...northwind,
    chain: [
      perceive(northwind),
      decide(
        "retain",
        0.94,
        "Vendor tier, with no access to customer data — the processor-tier SOC 2 and DPA requirements do not apply here. Tax documentation is the one requirement in scope and the W-9 is current. A SOC 2 Type II valid through 2027-02-28 and a signed DPA are on file regardless.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            "Vendor tier — SOC 2 is only required for processor-tier access. A report valid through 2027-02-28 is on file regardless.",
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            "No customer data processed at this tier, so no DPA is required. One signed 2025-08-19 is on file regardless.",
          ),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-08."),
        ],
      ),
      act(northwind, "retain"),
      observe("retain", "Access retained. Next scheduled review 2027-01-15.", {
        type: "scheduled-review",
        due: "2027-01-15",
      }),
    ],
  },
  {
    ...calyx,
    chain: [
      perceive(calyx),
      decide(
        "retain",
        0.91,
        "Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9, and a recent penetration test. No exceptions found.",
        ["soc2-type-ii", "dpa", "w9", "pen-test"],
        [
          criterionMet(SOC2_CRITERION, "Valid through 2026-11-30."),
          criterionMet(DPA_CRITERION, "Signed 2026-02-11."),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-22."),
        ],
      ),
      act(calyx, "retain"),
      observe("retain", "Access retained. Next scheduled review 2026-11-01.", {
        type: "scheduled-review",
        due: "2026-11-01",
      }),
    ],
  },
  {
    ...meridian,
    // Stops at the gate: `act` and `observe` genuinely have not run.
    chain: [
      perceive(meridian),
      decide(
        "revoke",
        0.61,
        "SOC 2 Type II expired 2026-05-31 and no replacement report is on file. " +
          "Processor-tier access requires a current SOC 2. Recommending revocation " +
          "of customer PII and billing export access pending a valid report.",
        ["soc2-type-ii"],
        // One of three fails — and the interim attestation that arguably
        // covers it isn't weighed at all. That single unmet line is what the
        // operator ends up overriding.
        [
          criterionUnmet(
            SOC2_CRITERION,
            "Expired 2026-05-31; no replacement report on file.",
          ),
          criterionMet(DPA_CRITERION, "Signed 2025-11-02."),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-14."),
        ],
        "blocked",
      ),
    ],
  },
  {
    ...bellhaven,
    chain: [
      perceive(bellhaven),
      decide(
        "retain",
        0.88,
        "Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.",
        ["w9", "msa"],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            "Low-risk tier — SOC 2 is only required for processor-tier access.",
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            "No customer data processed at this tier, so no DPA is required.",
          ),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-03-04."),
        ],
      ),
      act(bellhaven, "retain"),
      observe("retain", "Access retained. Next scheduled review 2027-03-01.", {
        type: "scheduled-review",
        due: "2027-03-01",
      }),
    ],
  },
  {
    ...orillion,
    chain: [
      perceive(orillion),
      decide(
        "revoke",
        0.96,
        "No DPA on file, SOC 2 expired 2025-09-30, and tax documentation lapsed 2025-12-31. Processor tier with customer PII access and no current controls evidence. Unambiguous revocation.",
        // No `dpa` ref: there is no DPA to cite. The unmet criterion carries
        // the absence; a citation would point at a document that doesn't exist.
        ["soc2-type-ii", "w9"],
        // Three of three fail with nothing mitigating — which is why this
        // revoke is confident enough to clear the gate unaided.
        [
          criterionUnmet(SOC2_CRITERION, "Expired 2025-09-30."),
          criterionUnmet(DPA_CRITERION, "No DPA on file."),
          criterionUnmet(TAX_CRITERION, "W-9 lapsed 2025-12-31."),
        ],
      ),
      act(orillion, "revoke"),
      observe(
        "revoke",
        "Access revoked. Revocation notice to the vendor and procurement escalation both outstanding.",
        { type: "escalation", owner: "procurement" },
      ),
    ],
  },
  {
    ...vantagePayroll,
    chain: [
      perceive(vantagePayroll),
      decide(
        "retain",
        0.93,
        "Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionMet(SOC2_CRITERION, "Valid through 2027-01-15."),
          criterionMet(DPA_CRITERION, "Signed 2025-09-10."),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-05."),
        ],
      ),
      act(vantagePayroll, "retain"),
      observe("retain", "Access retained. Next scheduled review 2026-10-15.", {
        type: "scheduled-review",
        due: "2026-10-15",
      }),
    ],
  },
  {
    ...solsticeCrm,
    // Stops at the gate: the missing DPA may be a compliance failure or a
    // retrieval failure, and nothing in the record distinguishes them.
    chain: [
      perceive(solsticeCrm),
      decide(
        "revoke",
        0.67,
        "No DPA returned for Solstice CRM. Prior reviews read back a DPA signed " +
          "2026-01-20; this run found no record of one — not an expiry, an absence. " +
          "That is either a lapsed agreement or an incomplete registry response, and " +
          "the record does not say which. Processor tier with customer PII access, so " +
          "recommending revocation on the unmet requirement — but the evidence itself " +
          "should be confirmed at the source before acting.",
        ["soc2-type-ii", "w9"],
        [
          criterionMet(SOC2_CRITERION, "Valid through 2026-10-31."),
          criterionUnmet(
            DPA_CRITERION,
            "No DPA in this run’s registry response. Present in prior runs; absence unexplained.",
          ),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-02-01."),
        ],
        "blocked",
      ),
    ],
  },
  {
    ...ledgerlineAnalytics,
    // Stops at the gate with nothing unmet: every criterion passes, and the
    // agent still can't stand behind the answer.
    chain: [
      perceive(ledgerlineAnalytics),
      decide(
        "retain",
        0.58,
        "All three processor-tier requirements are satisfied on their face. The SOC 2 " +
          "is current through 2027-03-31, but its scope statement covers the analytics " +
          "platform and names the billing-export pipeline as out of scope — and " +
          "billing-exports is an access scope under review here. The criterion is met; " +
          "what the report attests to may not reach the access it is being used to " +
          "justify. Recommending retain, but the scope gap needs a human read.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionMet(
            SOC2_CRITERION,
            "Valid through 2027-03-31. Scope excludes the billing-export pipeline.",
          ),
          criterionMet(DPA_CRITERION, "Signed 2025-12-15."),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-10."),
        ],
        "blocked",
      ),
    ],
  },
  {
    ...pinecrestSupport,
    chain: [
      perceive(pinecrestSupport),
      decide(
        "retain",
        0.89,
        "Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionMet(SOC2_CRITERION, "Valid through 2026-09-30."),
          criterionMet(DPA_CRITERION, "Signed 2025-10-05."),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-18."),
        ],
      ),
      act(pinecrestSupport, "retain"),
      observe("retain", "Access retained. Next scheduled review 2026-08-30.", {
        type: "scheduled-review",
        due: "2026-08-30",
      }),
    ],
  },
  {
    ...driftwoodIntegrations,
    chain: [
      perceive(driftwoodIntegrations),
      decide(
        "revoke",
        0.93,
        "SOC 2 Type II expired 2026-07-15 and tax documentation lapsed 2026-07-31, both since the last review. Signed DPA remains on file but does not cover the other two gaps. Processor tier with customer PII and telemetry access — recommending revocation pending renewed reports.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionUnmet(SOC2_CRITERION, "Expired 2026-07-15."),
          criterionMet(DPA_CRITERION, "Signed 2025-06-01."),
          criterionUnmet(TAX_CRITERION, "W-9 lapsed 2026-07-31."),
        ],
      ),
      act(driftwoodIntegrations, "revoke"),
      observe(
        "revoke",
        "Access revoked. Revocation notice to the vendor and procurement escalation both outstanding.",
        { type: "escalation", owner: "procurement" },
      ),
    ],
  },
  {
    ...halcyonMetrics,
    chain: [
      perceive(halcyonMetrics),
      decide(
        "revoke",
        0.92,
        "SOC 2 Type II expired 2026-07-25 and tax documentation lapsed 2026-07-15, both since the last review. Signed DPA remains on file but does not cover the other two gaps. Processor tier with telemetry access — recommending revocation pending renewed reports.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionUnmet(SOC2_CRITERION, "Expired 2026-07-25."),
          criterionMet(DPA_CRITERION, "Signed 2025-08-01."),
          criterionUnmet(TAX_CRITERION, "W-9 lapsed 2026-07-15."),
        ],
      ),
      act(halcyonMetrics, "revoke"),
      observe(
        "revoke",
        "Access revoked. Revocation notice to the vendor and procurement escalation both outstanding.",
        { type: "escalation", owner: "procurement" },
      ),
    ],
  },
  {
    ...cobaltFreight,
    chain: [
      perceive(cobaltFreight),
      decide(
        "retain",
        0.93,
        "Vendor tier, with no access to customer data — the processor-tier SOC 2 and DPA requirements do not apply here. Tax documentation is the one requirement in scope and the W-9 is current.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            "Vendor tier — SOC 2 is only required for processor-tier access. A report valid through 2026-12-31 is on file regardless.",
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            "No customer data processed at this tier, so no DPA is required. One signed 2025-07-01 is on file regardless.",
          ),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-12."),
        ],
      ),
      act(cobaltFreight, "retain"),
      observe("retain", "Access retained. Next scheduled review 2026-11-15.", {
        type: "scheduled-review",
        due: "2026-11-15",
      }),
    ],
  },
  {
    ...ferrousDistribution,
    // Stops at the gate on its own classification: the tier says one thing,
    // the access scope another, and the criteria were selected by tier.
    chain: [
      perceive(ferrousDistribution),
      decide(
        "retain",
        0.64,
        "Registered at vendor tier, so the processor-tier SOC 2 and DPA requirements " +
          "were treated as out of scope and the W-9 is the one requirement assessed — " +
          "it is current. But the access scope now includes customer PII, added this " +
          "quarter, which is the condition those two requirements exist to cover. The " +
          "tier field and the access scope disagree, and the criteria were selected by " +
          "tier. Recommending retain on the assessment as scoped; whether that scoping " +
          "is right is not the agent’s call.",
        ["soc2-type-ii", "dpa", "w9"],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            "Ruled out by vendor tier — but scope includes customer PII. A report valid through 2026-08-15 is on file.",
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            "Ruled out by vendor tier — but customer PII is in scope as of this quarter. One signed 2025-05-20 is on file.",
          ),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-02-05."),
        ],
        "blocked",
      ),
    ],
  },
  {
    ...willowmerePromo,
    chain: [
      perceive(willowmerePromo),
      decide(
        "retain",
        0.87,
        "Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.",
        ["w9", "msa"],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            "Low-risk tier — SOC 2 is only required for processor-tier access.",
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            "No customer data processed at this tier, so no DPA is required.",
          ),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-02-10."),
        ],
      ),
      act(willowmerePromo, "retain"),
      observe("retain", "Access retained. Next scheduled review 2027-02-01.", {
        type: "scheduled-review",
        due: "2027-02-01",
      }),
    ],
  },
  {
    ...briarcliffEvents,
    chain: [
      perceive(briarcliffEvents),
      decide(
        "retain",
        0.86,
        "Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.",
        ["w9", "msa"],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            "Low-risk tier — SOC 2 is only required for processor-tier access.",
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            "No customer data processed at this tier, so no DPA is required.",
          ),
          criterionMet(TAX_CRITERION, "W-9 filed 2026-01-25."),
        ],
      ),
      act(briarcliffEvents, "retain"),
      observe("retain", "Access retained. Next scheduled review 2027-01-01.", {
        type: "scheduled-review",
        due: "2027-01-01",
      }),
    ],
  },
];

export function vendorById(id: string): VendorFixture | undefined {
  return vendors.find((v) => v.id === id);
}

/** The Q3 renewal window Meridian's own SOC 2 note refers to. */
const REVIEW_WINDOW_END = "2026-09-30";

/** The next quarterly cycle. Pinned, not computed — the fixtures are
 *  date-pinned for determinism and a floating date drifts the tests. */
const NEXT_REVIEW = "2027-01-01";

function documentOf(
  vendor: Omit<VendorFixture, "chain">,
  type: string,
): VendorDocument | undefined {
  return vendor.documents.find((d) => d.type === type);
}

/**
 * What a retained-on-override decision actually leaves open.
 *
 * Derived from the criterion the operator disputed and the vendor's own
 * document record. This was previously one hardcoded sentence — *"Re-review
 * scheduled for 2026-09-30, pending SOC 2 renewal"* — emitted for every
 * vendor. It was true for Meridian and false for the other three gated cases:
 * Ledgerline's SOC 2 runs to 2027-03-31, Ferrous is a tier misclassification,
 * Solstice has no DPA at all. It was false for every completed vendor
 * challenged after the fact too.
 *
 * A follow-up that names the wrong cause is worse than one that names none: it
 * writes a fabricated remediation onto a compliance record that the rest of
 * this product asks people to trust. So the fallback names no cause at all.
 *
 * Order matters. The tier/scope contradiction is checked first because it
 * explains why the criteria were misapplied in the first place — Ferrous's
 * SOC 2 is current, so a criterion-first branch would diagnose it as a scope
 * question and miss the classification error underneath.
 */
export function retainFollowUp(
  vendor: Omit<VendorFixture, "chain">,
  disputedCriterion?: string,
): { summary: string; followUp: unknown } {
  const soc2 = documentOf(vendor, "soc2-type-ii");
  const dpa = documentOf(vendor, "dpa");

  // Ferrous: the criteria were selected by tier, and the tier is wrong.
  if (
    vendor.tier !== "processor" &&
    vendor.accessScope.includes("customer-pii")
  ) {
    return {
      summary:
        `Access retained on operator override. ${vendor.name} is classified ` +
        `${vendor.tier}-tier with customer PII in scope, so the processor-tier ` +
        "criteria were ruled not applicable by a classification the access scope " +
        "contradicts. Re-tiering by the vendor registry owner is outstanding.",
      followUp: {
        type: "re-tier",
        owner: "vendor-registry",
        scope: "customer-pii",
      },
    };
  }

  // Meridian: lapsed, with a renewal already under way.
  if (disputedCriterion === SOC2_CRITERION && soc2?.status === "expired") {
    return {
      summary:
        `Access retained on operator override. The SOC 2 lapsed ` +
        `${formatDay(soc2.expiredOn as string)} and renewal is in progress; ` +
        `re-review scheduled for ${formatDay(REVIEW_WINDOW_END)}, pending that renewal.`,
      followUp: {
        type: "re-review",
        due: REVIEW_WINDOW_END,
        reason: "soc2-renewal",
      },
    };
  }

  // Ledgerline: the report is valid; what it covers is the open question.
  if (disputedCriterion === SOC2_CRITERION && soc2?.status === "current") {
    return {
      summary:
        `Access retained on operator override. The SOC 2 is current through ` +
        `${formatDay(soc2.expiresOn as string)}; what its report covers is the open ` +
        "question, not whether it is valid. Scope confirmation from the vendor is " +
        "outstanding ahead of the next review.",
      followUp: {
        type: "scope-confirmation",
        owner: "vendor-risk",
        due: NEXT_REVIEW,
      },
    };
  }

  // Solstice: absent, not expired — and the agent cannot tell those apart.
  if (disputedCriterion === DPA_CRITERION && !dpa) {
    return {
      summary:
        "Access retained on operator override. No DPA was returned by the registry " +
        "for this review — absent, not expired. Source system to be checked directly " +
        "before a DPA is requested from procurement.",
      followUp: {
        type: "document-request",
        document: "dpa",
        owner: "procurement",
      },
    };
  }

  if (disputedCriterion === DPA_CRITERION && dpa) {
    return {
      summary:
        `Access retained on operator override. A DPA signed ` +
        `${formatDay(dpa.signedOn as string)} is on file and was not weighed by the ` +
        "original assessment.",
      followUp: {
        type: "re-review",
        due: NEXT_REVIEW,
        reason: "evidence-reweighed",
      },
    };
  }

  return {
    summary: `Access retained on operator override. Next scheduled review ${formatDay(NEXT_REVIEW)}.`,
    followUp: { type: "scheduled-review", due: NEXT_REVIEW },
  };
}

export interface ContinuationOptions {
  /** Which policy criterion the operator disputed — the reason the follow-up
   *  names. Without it, a follow-up can only guess, and guessing is how the
   *  previous hardcoded string came to claim a SOC 2 renewal for three vendors
   *  that had none pending. */
  disputedCriterion?: string;
  /**
   * The act that already executed, when the operator is correcting a decision
   * whose action ran.
   *
   * The **event**, not an id: a compensating action has to name the scopes
   * that were actually cut, read off what happened, not off the vendor's file
   * as it stands today. Same rule `perceivedRecord` states for evidence.
   */
  priorAct?: TraceEvent;
  /** Injectable so the reversal window is deterministic under test. */
  now?: Date;
}

/** "3 days", "4 hours", "18 minutes" — the gap an auditor actually needs. */
function elapsedPhrase(from: Date | string, to: Date): string {
  const ms = to.getTime() - new Date(from).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "an unknown interval";

  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60)
    return `${Math.max(minutes, 1)} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"}`;
  return `${Math.floor(hours / 24)} days`;
}

/**
 * What a reversal costs, stated in three clauses and in this order: what
 * changed *as a reversal* and how long the gap was, what the reversal does
 * **not** undo, and what is now owed.
 *
 * The middle clause is the one that matters. `decisions.md` already names the
 * price of gating after the act — "access was cut, the vendor was locked out,
 * someone was paged, trust was spent" — and a compensating action does not
 * buy any of that back. An audit record that reads as though it did would be
 * the same class of falsehood as a follow-up naming the wrong remediation:
 * technically a sentence, factually a lie.
 *
 * So: never "undone", "resolved", or "as if it never happened". Restored,
 * reverses, is not undone. And notices are stated as **owed**, because
 * nothing in this system sends one.
 */
function reversalObserve(
  vendor: Omit<VendorFixture, "chain">,
  priorAct: TraceEvent,
  scopes: string[],
  restoring: boolean,
  now: Date,
): { summary: string; followUp: unknown } {
  const scopePhrase = listPhrase(scopes.map(scopeLabel));
  const window = elapsedPhrase(priorAct.createdAt, now);
  const cutOn = formatDay(priorAct.createdAt);

  if (restoring) {
    return {
      summary:
        `Access to ${scopePhrase} restored ${window} after it was cut. The revocation ` +
        `is not undone: it executed on ${cutOn}, ${vendor.name} was locked out for that ` +
        `window, and any notice already sent stands. A restoration notice to the vendor ` +
        `is owed, and the procurement escalation opened on revocation stays open until ` +
        `they confirm.`,
      followUp: {
        type: "reversal-notice",
        owner: "procurement",
        reverses: priorAct.id,
        lockedOutFrom: priorAct.createdAt,
      },
    };
  }

  return {
    summary:
      `Access to ${scopePhrase} revoked ${window} after this vendor was cleared on ` +
      `${cutOn}. The intervening access is not undone: ${vendor.name} held these scopes ` +
      `throughout that window. Revocation notice and procurement escalation are both ` +
      `outstanding, and the period of access granted in error needs review.`,
    followUp: {
      type: "reversal-notice",
      owner: "procurement",
      reverses: priorAct.id,
      accessGrantedUntil: now.toISOString(),
    },
  };
}

/**
 * What runs after a decision clears the review gate.
 *
 * Scoped per vendor so the continuation names that vendor's own access scopes
 * rather than a hardcoded pair. The planner stays purely about lineage.
 */
export function continuationFor(
  vendorId: string,
  recommendation: string,
  { disputedCriterion, priorAct, now = new Date() }: ContinuationOptions = {},
): ContinuationTemplate[] {
  const vendor = vendorById(vendorId);
  if (!vendor) {
    throw new Error(`Unknown vendor: ${vendorId}`);
  }

  const retaining = recommendation === "retain";

  if (priorAct) {
    // The act already ran. Whatever happens now is a second pass of the loop,
    // not a first one.
    const executed = actEffect(priorAct);

    // Nothing to run: the operator changed the reasoning, not the outcome. The
    // original act and observe stay live and unchanged, because they are still
    // exactly what the corrected decision calls for. Emitting a no-op act here
    // would put a phantom action on the record.
    if (executed === recommendation) return [];

    const cutScopes =
      (priorAct.output as { scopes?: unknown } | null)?.scopes instanceof Array
        ? (priorAct.output as { scopes: string[] }).scopes
        : vendor.accessScope;

    return [
      {
        phase: "act",
        status: "done",
        input: { vendorId, recommendation, reverses: priorAct.id },
        output: retaining
          ? {
              // Not `access-retained` — *retained* asserts a continuity that
              // did not exist. Access was gone and has been given back.
              action: "access-restored",
              scopes: cutScopes,
              summary:
                `Restored access to ${listPhrase(cutScopes.map(scopeLabel))}. ` +
                `Reverses the revocation of ${formatDay(priorAct.createdAt)}.`,
            }
          : {
              action: "access-revoked",
              scopes: cutScopes,
              summary:
                `Revoked access to ${listPhrase(cutScopes.map(scopeLabel))}. ` +
                `Reverses the retention of ${formatDay(priorAct.createdAt)}.`,
            },
      },
      {
        phase: "observe",
        status: "done",
        input: { vendorId, reverses: priorAct.id },
        output: reversalObserve(vendor, priorAct, cutScopes, retaining, now),
      },
    ];
  }

  return [
    {
      phase: "act",
      status: "done",
      input: { vendorId, recommendation },
      output: retaining
        ? {
            action: "access-retained",
            scopes: vendor.accessScope,
            summary: "Access unchanged. No scopes revoked.",
          }
        : {
            action: "access-revoked",
            scopes: vendor.accessScope,
            summary: `Revoked access to ${listPhrase(vendor.accessScope.map(scopeLabel))}.`,
          },
    },
    {
      phase: "observe",
      status: "done",
      input: { vendorId },
      output: retaining
        ? retainFollowUp(vendor, disputedCriterion)
        : {
            // Stated as owed, not done: nothing in this system notifies anyone,
            // and an audit record that says otherwise is the same class of
            // falsehood as the remediation string above.
            summary:
              "Access revoked on operator override. Revocation notice to the vendor " +
              "and procurement escalation both outstanding.",
            followUp: { type: "escalation", owner: "procurement" },
          },
    },
  ];
}
