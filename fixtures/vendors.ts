import type { ContinuationTemplate, EventPhase, EventStatus } from '../shared/types/events'

/**
 * The demo dataset: five vendors in a quarterly access review.
 *
 * Four cleared the review gate and ran to completion. One did not — and the
 * one that stopped is the one the agent got wrong.
 *
 * **Why only vendor #3 paused.** The gate engages on the agent's own
 * confidence, not on which way the decision went. Orillion's revoke is
 * unambiguous (0.96) and proceeded; Meridian's is a judgement call the agent
 * shouldn't have made alone (0.61) and stopped. The honest weakness of that
 * rule: a *confident but wrong* decision slips straight through, which is why
 * completed vendors remain correctable after the fact.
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

const POLICY = 'processor-tier-access-review'

const CRITERIA = [
  'Current SOC 2 Type II required for processor-tier access',
  'Signed DPA required',
  'Current tax documentation required',
]

/** Perceive is identical in shape for every vendor. */
function perceive(vendor: Omit<VendorFixture, 'chain'>): SeedEvent {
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

function decide(
  recommendation: string,
  confidence: number,
  reasoning: string,
  evidenceRefs: string[],
  status: EventStatus = 'done',
): SeedEvent {
  return {
    phase: 'decide',
    sequence: 2,
    status,
    input: { policy: POLICY, criteria: CRITERIA },
    output: { recommendation, confidence, reasoning, evidenceRefs },
  }
}

function act(vendor: Omit<VendorFixture, 'chain'>, recommendation: string): SeedEvent {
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
            summary: `Revoked ${vendor.accessScope.join(' and ')} scopes.`,
          },
  }
}

function observe(recommendation: string, summary: string, followUp: unknown): SeedEvent {
  return {
    phase: 'observe',
    sequence: 4,
    status: 'done',
    input: { recommendation },
    output: { summary, followUp },
  }
}

// ---------------------------------------------------------------------------

const northwind: Omit<VendorFixture, 'chain'> = {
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

const calyx: Omit<VendorFixture, 'chain'> = {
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
const meridian: Omit<VendorFixture, 'chain'> = {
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

const bellhaven: Omit<VendorFixture, 'chain'> = {
  id: 'bellhaven-print',
  name: 'Bellhaven Print',
  tier: 'low-risk',
  accessScope: ['marketing-assets'],
  documents: [
    { type: 'w9', status: 'current', filedOn: '2026-03-04' },
    { type: 'msa', status: 'signed', signedOn: '2025-06-30' },
  ],
}

const orillion: Omit<VendorFixture, 'chain'> = {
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

export const vendors: VendorFixture[] = [
  {
    ...northwind,
    chain: [
      perceive(northwind),
      decide(
        'retain',
        0.94,
        'All three required documents are current. SOC 2 Type II valid through 2027-02-28, DPA signed, W-9 on file. Vendor tier does not touch customer PII.',
        ['soc2-type-ii', 'dpa', 'w9'],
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
        ['soc2-type-ii', 'dpa', 'pen-test'],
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
          'of customer-pii and billing-exports scopes pending a valid report.',
        ['soc2-type-ii'],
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
        'No DPA on file, SOC 2 expired 2025-09-30, and tax documentation lapsed 2025-12-31. Processor tier with customer-pii access and no current controls evidence. Unambiguous revocation.',
        ['soc2-type-ii', 'w9', 'dpa'],
      ),
      act(orillion, 'revoke'),
      observe(
        'revoke',
        'Vendor notified of revocation. Escalation ticket opened with procurement.',
        { type: 'escalation', owner: 'procurement' },
      ),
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
            summary: `Revoked ${vendor.accessScope.join(' and ')} scopes.`,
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
