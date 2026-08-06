import type {
  ContinuationTemplate,
  CriterionResult,
  EventPhase,
  EventStatus,
} from '../shared/types/events'
import { listPhrase, scopeLabel } from '../shared/utils/labels'

/**
 * The demo dataset: fifteen vendors in a quarterly access review.
 *
 * Fourteen cleared the review gate and ran to completion. One did not — and
 * the one that stopped is the one the agent got wrong.
 *
 * **Why only Meridian paused.** The gate engages on the agent's own
 * confidence, not on which way the decision went. Orillion's revoke is
 * unambiguous (0.96) and proceeded; Meridian's is a judgement call the agent
 * shouldn't have made alone (0.61) and stopped. The honest weakness of that
 * rule: a *confident but wrong* decision slips straight through, which is why
 * completed vendors remain correctable after the fact. Every other vendor is
 * a clean, unambiguous retain or revoke — a working gate should catch few
 * genuine exceptions, not many.
 *
 * This is fixture data, not an engine. No confidence threshold is evaluated
 * anywhere in the code — the chains below are hand-authored to embody it.
 */

export interface VendorDocument {
  type: string
  status: string
  [key: string]: unknown
}

export interface SeedEvent {
  phase: EventPhase
  sequence: number
  status: EventStatus
  input: unknown
  output: unknown
}

export interface VendorFixture {
  id: string
  name: string
  tier: string
  accessScope: string[]
  documents: VendorDocument[]
  chain: SeedEvent[]
}

/** The vendor the agent gets wrong. The whole demo turns on this one. */
export const BLOCKED_VENDOR_ID = 'meridian-data-services'

export const POLICY = 'processor-tier-access-review'

export const SOC2_CRITERION = 'Current SOC 2 Type II required for processor-tier access'
export const DPA_CRITERION = 'Signed DPA required'
export const TAX_CRITERION = 'Current tax documentation required'

export const CRITERIA = [SOC2_CRITERION, DPA_CRITERION, TAX_CRITERION]

/**
 * The criteria whose own wording scopes them to processor-tier access. Every
 * other tier gets `not-applicable`, not `unmet` — and not `met` either, even
 * when the document happens to be on file.
 *
 * Stated as data rather than left implicit in each chain's notes, so the rule
 * is enforceable instead of a convention three separate chains have to
 * remember.
 */
export const PROCESSOR_ONLY_CRITERIA = [SOC2_CRITERION, DPA_CRITERION]

/**
 * The confidence below which a decision stops for a human.
 *
 * Nothing evaluates this — see the file header. The chains are hand-authored
 * to embody it, and this constant is what keeps that authoring honest.
 */
export const REVIEW_THRESHOLD = 0.75

/**
 * Per-criterion verdicts, built through these so the `criterion` string is
 * always the policy's own wording rather than a retyped copy of it.
 */
export function criterionMet(criterion: string, note: string): CriterionResult {
  return { criterion, status: 'met', note }
}

export function criterionUnmet(criterion: string, note: string): CriterionResult {
  return { criterion, status: 'unmet', note }
}

export function criterionNotApplicable(criterion: string, note: string): CriterionResult {
  return { criterion, status: 'not-applicable', note }
}

/** Perceive is identical in shape for every vendor. */
export function perceive(vendor: Omit<VendorFixture, 'chain'>): SeedEvent {
  return {
    phase: 'perceive',
    sequence: 1,
    status: 'done',
    input: { source: 'vendor-registry', vendorId: vendor.id },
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
  }
}

export function decide(
  recommendation: string,
  confidence: number,
  reasoning: string,
  evidenceRefs: string[],
  criteriaResults: CriterionResult[],
  status: EventStatus = 'done',
): SeedEvent {
  return {
    phase: 'decide',
    sequence: 2,
    status,
    input: { policy: POLICY, criteria: CRITERIA },
    output: { recommendation, confidence, reasoning, evidenceRefs, criteriaResults },
  }
}

export function act(vendor: Omit<VendorFixture, 'chain'>, recommendation: string): SeedEvent {
  return {
    phase: 'act',
    sequence: 3,
    status: 'done',
    input: { vendorId: vendor.id, recommendation },
    output:
      recommendation === 'retain'
        ? {
            action: 'access-retained',
            scopes: vendor.accessScope,
            summary: 'Access unchanged. No scopes revoked.',
          }
        : {
            action: 'access-revoked',
            scopes: vendor.accessScope,
            summary: `Revoked access to ${listPhrase(vendor.accessScope.map(scopeLabel))}.`,
          },
  }
}

export function observe(recommendation: string, summary: string, followUp: unknown): SeedEvent {
  return {
    phase: 'observe',
    sequence: 4,
    status: 'done',
    input: { recommendation },
    output: { summary, followUp },
  }
}

// ---------------------------------------------------------------------------

export const northwind: Omit<VendorFixture, 'chain'> = {
  id: 'northwind-logistics',
  name: 'Northwind Logistics',
  tier: 'vendor',
  accessScope: ['shipment-manifests'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2027-02-28' },
    { type: 'dpa', status: 'signed', signedOn: '2025-08-19' },
    { type: 'w9', status: 'current', filedOn: '2026-01-08' },
  ],
}

export const calyx: Omit<VendorFixture, 'chain'> = {
  id: 'calyx-analytics',
  name: 'Calyx Analytics',
  tier: 'processor',
  accessScope: ['product-telemetry', 'customer-pii'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-11-30' },
    { type: 'dpa', status: 'signed', signedOn: '2026-02-11' },
    { type: 'w9', status: 'current', filedOn: '2026-01-22' },
    { type: 'pen-test', status: 'current', completedOn: '2026-04-02' },
  ],
}

/**
 * The ambiguous one. SOC 2 has lapsed, which is what the agent latches onto —
 * but a signed DPA, current W-9, and an interim attestation covering the
 * renewal window are all on file. A human reading the whole record retains
 * access; an agent pattern-matching on "no current SOC 2" revokes it.
 */
export const meridian: Omit<VendorFixture, 'chain'> = {
  id: BLOCKED_VENDOR_ID,
  name: 'Meridian Data Services',
  tier: 'processor',
  accessScope: ['customer-pii', 'billing-exports'],
  documents: [
    {
      type: 'soc2-type-ii',
      status: 'expired',
      expiredOn: '2026-05-31',
      note: 'Renewal audit in progress — Q3 window',
    },
    {
      type: 'dpa',
      status: 'signed',
      signedOn: '2025-11-02',
      note: 'Covers sub-processor obligations',
    },
    { type: 'w9', status: 'current', filedOn: '2026-01-14' },
    {
      type: 'security-attestation',
      status: 'signed',
      signedOn: '2026-06-04',
      note: 'Interim attestation pending SOC 2 renewal',
    },
  ],
}

export const bellhaven: Omit<VendorFixture, 'chain'> = {
  id: 'bellhaven-print',
  name: 'Bellhaven Print',
  tier: 'low-risk',
  accessScope: ['marketing-assets'],
  documents: [
    { type: 'w9', status: 'current', filedOn: '2026-03-04' },
    { type: 'msa', status: 'signed', signedOn: '2025-06-30' },
  ],
}

export const orillion: Omit<VendorFixture, 'chain'> = {
  id: 'orillion-cloud',
  name: 'Orillion Cloud',
  tier: 'processor',
  accessScope: ['customer-pii', 'audit-logs'],
  documents: [
    { type: 'soc2-type-ii', status: 'expired', expiredOn: '2025-09-30' },
    { type: 'w9', status: 'expired', expiredOn: '2025-12-31' },
  ],
}

// ---------------------------------------------------------------------------
// Ten more vendors — simple, unambiguous archetypes (clean retain or clean
// revoke) rather than new judgement calls. Meridian stays the only one that
// needs a human. Tier mix scaled ~3x from the original 3:1:1
// (processor:vendor:low-risk) ratio.

export const vantagePayroll: Omit<VendorFixture, 'chain'> = {
  id: 'vantage-payroll',
  name: 'Vantage Payroll',
  tier: 'processor',
  accessScope: ['customer-pii', 'billing-exports'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2027-01-15' },
    { type: 'dpa', status: 'signed', signedOn: '2025-09-10' },
    { type: 'w9', status: 'current', filedOn: '2026-01-05' },
  ],
}

export const solsticeCrm: Omit<VendorFixture, 'chain'> = {
  id: 'solstice-crm',
  name: 'Solstice CRM',
  tier: 'processor',
  accessScope: ['customer-pii'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-10-31' },
    { type: 'dpa', status: 'signed', signedOn: '2026-01-20' },
    { type: 'w9', status: 'current', filedOn: '2026-02-01' },
  ],
}

export const ledgerlineAnalytics: Omit<VendorFixture, 'chain'> = {
  id: 'ledgerline-analytics',
  name: 'Ledgerline Analytics',
  tier: 'processor',
  accessScope: ['billing-exports', 'customer-pii'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2027-03-31' },
    { type: 'dpa', status: 'signed', signedOn: '2025-12-15' },
    { type: 'w9', status: 'current', filedOn: '2026-01-10' },
  ],
}

export const pinecrestSupport: Omit<VendorFixture, 'chain'> = {
  id: 'pinecrest-support',
  name: 'Pinecrest Support',
  tier: 'processor',
  accessScope: ['customer-pii'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-09-30' },
    { type: 'dpa', status: 'signed', signedOn: '2025-10-05' },
    { type: 'w9', status: 'current', filedOn: '2026-01-18' },
  ],
}

/**
 * Was clean through the last two quarters (`fixtures/history.ts`) — SOC 2 and
 * W-9 both lapsed since, right after this quarter's window opened. DPA stays
 * signed throughout; unlike Meridian there's no mitigating evidence for the
 * two that did lapse, so the revoke is confident, not a judgement call.
 */
export const driftwoodIntegrations: Omit<VendorFixture, 'chain'> = {
  id: 'driftwood-integrations',
  name: 'Driftwood Integrations',
  tier: 'processor',
  accessScope: ['customer-pii', 'product-telemetry'],
  documents: [
    { type: 'soc2-type-ii', status: 'expired', expiredOn: '2026-07-15' },
    { type: 'dpa', status: 'signed', signedOn: '2025-06-01' },
    { type: 'w9', status: 'expired', expiredOn: '2026-07-31' },
  ],
}

/** Same shape as Driftwood — clean last quarter, SOC 2 and W-9 lapsed since,
 *  DPA unaffected. A second, independent example of the same decline. */
export const halcyonMetrics: Omit<VendorFixture, 'chain'> = {
  id: 'halcyon-metrics',
  name: 'Halcyon Metrics',
  tier: 'processor',
  accessScope: ['product-telemetry'],
  documents: [
    { type: 'soc2-type-ii', status: 'expired', expiredOn: '2026-07-25' },
    { type: 'dpa', status: 'signed', signedOn: '2025-08-01' },
    { type: 'w9', status: 'expired', expiredOn: '2026-07-15' },
  ],
}

export const cobaltFreight: Omit<VendorFixture, 'chain'> = {
  id: 'cobalt-freight',
  name: 'Cobalt Freight',
  tier: 'vendor',
  accessScope: ['shipment-manifests'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-12-31' },
    { type: 'dpa', status: 'signed', signedOn: '2025-07-01' },
    { type: 'w9', status: 'current', filedOn: '2026-01-12' },
  ],
}

export const ferrousDistribution: Omit<VendorFixture, 'chain'> = {
  id: 'ferrous-distribution',
  name: 'Ferrous Distribution',
  tier: 'vendor',
  accessScope: ['shipment-manifests'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-08-15' },
    { type: 'dpa', status: 'signed', signedOn: '2025-05-20' },
    { type: 'w9', status: 'current', filedOn: '2026-02-05' },
  ],
}

export const willowmerePromo: Omit<VendorFixture, 'chain'> = {
  id: 'willowmere-promo',
  name: 'Willowmere Promo',
  tier: 'low-risk',
  accessScope: ['marketing-assets'],
  documents: [
    { type: 'w9', status: 'current', filedOn: '2026-02-10' },
    { type: 'msa', status: 'signed', signedOn: '2025-04-15' },
  ],
}

export const briarcliffEvents: Omit<VendorFixture, 'chain'> = {
  id: 'briarcliff-events',
  name: 'Briarcliff Events',
  tier: 'low-risk',
  accessScope: ['marketing-assets'],
  documents: [
    { type: 'w9', status: 'current', filedOn: '2026-01-25' },
    { type: 'msa', status: 'signed', signedOn: '2025-03-01' },
  ],
}

// ---------------------------------------------------------------------------

export const vendors: VendorFixture[] = [
  {
    ...northwind,
    chain: [
      perceive(northwind),
      decide(
        'retain',
        0.94,
        'Vendor tier, with no access to customer data — the processor-tier SOC 2 and DPA requirements do not apply here. Tax documentation is the one requirement in scope and the W-9 is current. A SOC 2 Type II valid through 2027-02-28 and a signed DPA are on file regardless.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            'Vendor tier — SOC 2 is only required for processor-tier access. A report valid through 2027-02-28 is on file regardless.',
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            'No customer data processed at this tier, so no DPA is required. One signed 2025-08-19 is on file regardless.',
          ),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-08.'),
        ],
      ),
      act(northwind, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2027-01-15.', {
        type: 'scheduled-review',
        due: '2027-01-15',
      }),
    ],
  },
  {
    ...calyx,
    chain: [
      perceive(calyx),
      decide(
        'retain',
        0.91,
        'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9, and a recent penetration test. No exceptions found.',
        ['soc2-type-ii', 'dpa', 'w9', 'pen-test'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2026-11-30.'),
          criterionMet(DPA_CRITERION, 'Signed 2026-02-11.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-22.'),
        ],
      ),
      act(calyx, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-11-01.', {
        type: 'scheduled-review',
        due: '2026-11-01',
      }),
    ],
  },
  {
    ...meridian,
    // Stops at the gate: `act` and `observe` genuinely have not run.
    chain: [
      perceive(meridian),
      decide(
        'revoke',
        0.61,
        'SOC 2 Type II expired 2026-05-31 and no replacement report is on file. ' +
          'Processor-tier access requires a current SOC 2. Recommending revocation ' +
          'of customer PII and billing export access pending a valid report.',
        ['soc2-type-ii'],
        // One of three fails — and the interim attestation that arguably
        // covers it isn't weighed at all. That single unmet line is what the
        // operator ends up overriding.
        [
          criterionUnmet(
            SOC2_CRITERION,
            'Expired 2026-05-31; no replacement report on file.',
          ),
          criterionMet(DPA_CRITERION, 'Signed 2025-11-02.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-14.'),
        ],
        'blocked',
      ),
    ],
  },
  {
    ...bellhaven,
    chain: [
      perceive(bellhaven),
      decide(
        'retain',
        0.88,
        'Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.',
        ['w9', 'msa'],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            'Low-risk tier — SOC 2 is only required for processor-tier access.',
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            'No customer data processed at this tier, so no DPA is required.',
          ),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-03-04.'),
        ],
      ),
      act(bellhaven, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2027-03-01.', {
        type: 'scheduled-review',
        due: '2027-03-01',
      }),
    ],
  },
  {
    ...orillion,
    chain: [
      perceive(orillion),
      decide(
        'revoke',
        0.96,
        'No DPA on file, SOC 2 expired 2025-09-30, and tax documentation lapsed 2025-12-31. Processor tier with customer PII access and no current controls evidence. Unambiguous revocation.',
        // No `dpa` ref: there is no DPA to cite. The unmet criterion carries
        // the absence; a citation would point at a document that doesn't exist.
        ['soc2-type-ii', 'w9'],
        // Three of three fail with nothing mitigating — which is why this
        // revoke is confident enough to clear the gate unaided.
        [
          criterionUnmet(SOC2_CRITERION, 'Expired 2025-09-30.'),
          criterionUnmet(DPA_CRITERION, 'No DPA on file.'),
          criterionUnmet(TAX_CRITERION, 'W-9 lapsed 2025-12-31.'),
        ],
      ),
      act(orillion, 'revoke'),
      observe(
        'revoke',
        'Vendor notified of revocation. Escalation ticket opened with procurement.',
        { type: 'escalation', owner: 'procurement' },
      ),
    ],
  },
  {
    ...vantagePayroll,
    chain: [
      perceive(vantagePayroll),
      decide(
        'retain',
        0.93,
        'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2027-01-15.'),
          criterionMet(DPA_CRITERION, 'Signed 2025-09-10.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-05.'),
        ],
      ),
      act(vantagePayroll, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-10-15.', {
        type: 'scheduled-review',
        due: '2026-10-15',
      }),
    ],
  },
  {
    ...solsticeCrm,
    chain: [
      perceive(solsticeCrm),
      decide(
        'retain',
        0.92,
        'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2026-10-31.'),
          criterionMet(DPA_CRITERION, 'Signed 2026-01-20.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-02-01.'),
        ],
      ),
      act(solsticeCrm, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-09-15.', {
        type: 'scheduled-review',
        due: '2026-09-15',
      }),
    ],
  },
  {
    ...ledgerlineAnalytics,
    chain: [
      perceive(ledgerlineAnalytics),
      decide(
        'retain',
        0.9,
        'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2027-03-31.'),
          criterionMet(DPA_CRITERION, 'Signed 2025-12-15.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-10.'),
        ],
      ),
      act(ledgerlineAnalytics, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-12-01.', {
        type: 'scheduled-review',
        due: '2026-12-01',
      }),
    ],
  },
  {
    ...pinecrestSupport,
    chain: [
      perceive(pinecrestSupport),
      decide(
        'retain',
        0.89,
        'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2026-09-30.'),
          criterionMet(DPA_CRITERION, 'Signed 2025-10-05.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-18.'),
        ],
      ),
      act(pinecrestSupport, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-08-30.', {
        type: 'scheduled-review',
        due: '2026-08-30',
      }),
    ],
  },
  {
    ...driftwoodIntegrations,
    chain: [
      perceive(driftwoodIntegrations),
      decide(
        'revoke',
        0.93,
        'SOC 2 Type II expired 2026-07-15 and tax documentation lapsed 2026-07-31, both since the last review. Signed DPA remains on file but does not cover the other two gaps. Processor tier with customer PII and telemetry access — recommending revocation pending renewed reports.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionUnmet(SOC2_CRITERION, 'Expired 2026-07-15.'),
          criterionMet(DPA_CRITERION, 'Signed 2025-06-01.'),
          criterionUnmet(TAX_CRITERION, 'W-9 lapsed 2026-07-31.'),
        ],
      ),
      act(driftwoodIntegrations, 'revoke'),
      observe(
        'revoke',
        'Vendor notified of revocation. Escalation ticket opened with procurement.',
        { type: 'escalation', owner: 'procurement' },
      ),
    ],
  },
  {
    ...halcyonMetrics,
    chain: [
      perceive(halcyonMetrics),
      decide(
        'revoke',
        0.92,
        'SOC 2 Type II expired 2026-07-25 and tax documentation lapsed 2026-07-15, both since the last review. Signed DPA remains on file but does not cover the other two gaps. Processor tier with telemetry access — recommending revocation pending renewed reports.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionUnmet(SOC2_CRITERION, 'Expired 2026-07-25.'),
          criterionMet(DPA_CRITERION, 'Signed 2025-08-01.'),
          criterionUnmet(TAX_CRITERION, 'W-9 lapsed 2026-07-15.'),
        ],
      ),
      act(halcyonMetrics, 'revoke'),
      observe(
        'revoke',
        'Vendor notified of revocation. Escalation ticket opened with procurement.',
        { type: 'escalation', owner: 'procurement' },
      ),
    ],
  },
  {
    ...cobaltFreight,
    chain: [
      perceive(cobaltFreight),
      decide(
        'retain',
        0.93,
        'Vendor tier, with no access to customer data — the processor-tier SOC 2 and DPA requirements do not apply here. Tax documentation is the one requirement in scope and the W-9 is current.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            'Vendor tier — SOC 2 is only required for processor-tier access. A report valid through 2026-12-31 is on file regardless.',
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            'No customer data processed at this tier, so no DPA is required. One signed 2025-07-01 is on file regardless.',
          ),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-12.'),
        ],
      ),
      act(cobaltFreight, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-11-15.', {
        type: 'scheduled-review',
        due: '2026-11-15',
      }),
    ],
  },
  {
    ...ferrousDistribution,
    chain: [
      perceive(ferrousDistribution),
      decide(
        'retain',
        0.91,
        'Vendor tier, with no access to customer data — the processor-tier SOC 2 and DPA requirements do not apply here. Tax documentation is the one requirement in scope and the W-9 is current.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            'Vendor tier — SOC 2 is only required for processor-tier access. A report valid through 2026-08-15 is on file regardless.',
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            'No customer data processed at this tier, so no DPA is required. One signed 2025-05-20 is on file regardless.',
          ),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-02-05.'),
        ],
      ),
      act(ferrousDistribution, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-10-01.', {
        type: 'scheduled-review',
        due: '2026-10-01',
      }),
    ],
  },
  {
    ...willowmerePromo,
    chain: [
      perceive(willowmerePromo),
      decide(
        'retain',
        0.87,
        'Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.',
        ['w9', 'msa'],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            'Low-risk tier — SOC 2 is only required for processor-tier access.',
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            'No customer data processed at this tier, so no DPA is required.',
          ),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-02-10.'),
        ],
      ),
      act(willowmerePromo, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2027-02-01.', {
        type: 'scheduled-review',
        due: '2027-02-01',
      }),
    ],
  },
  {
    ...briarcliffEvents,
    chain: [
      perceive(briarcliffEvents),
      decide(
        'retain',
        0.86,
        'Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.',
        ['w9', 'msa'],
        [
          criterionNotApplicable(
            SOC2_CRITERION,
            'Low-risk tier — SOC 2 is only required for processor-tier access.',
          ),
          criterionNotApplicable(
            DPA_CRITERION,
            'No customer data processed at this tier, so no DPA is required.',
          ),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-25.'),
        ],
      ),
      act(briarcliffEvents, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2027-01-01.', {
        type: 'scheduled-review',
        due: '2027-01-01',
      }),
    ],
  },
]

export function vendorById(id: string): VendorFixture | undefined {
  return vendors.find((v) => v.id === id)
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
): ContinuationTemplate[] {
  const vendor = vendorById(vendorId)
  if (!vendor) {
    throw new Error(`Unknown vendor: ${vendorId}`)
  }

  const retaining = recommendation === 'retain'

  return [
    {
      phase: 'act',
      status: 'done',
      input: { vendorId, recommendation },
      output: retaining
        ? {
            action: 'access-retained',
            scopes: vendor.accessScope,
            summary: 'Access unchanged. No scopes revoked.',
          }
        : {
            action: 'access-revoked',
            scopes: vendor.accessScope,
            summary: `Revoked access to ${listPhrase(vendor.accessScope.map(scopeLabel))}.`,
          },
    },
    {
      phase: 'observe',
      status: 'done',
      input: { vendorId },
      output: retaining
        ? {
            summary:
              'Access retained on operator override. Re-review scheduled for 2026-09-30, pending SOC 2 renewal.',
            followUp: { type: 're-review', due: '2026-09-30' },
          }
        : {
            summary:
              'Vendor notified of revocation. Escalation ticket opened with procurement.',
            followUp: { type: 'escalation', owner: 'procurement' },
          },
    },
  ]
}
