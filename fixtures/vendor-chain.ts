import type { ContinuationTemplate } from '../shared/types/events'

/**
 * A single vendor case, deliberately the one the agent gets wrong — so the
 * correction path is exercised rather than a happy case.
 *
 * The ambiguity is the point. Meridian's SOC 2 has lapsed, which is what the
 * agent latches onto. But they hold a signed DPA and a current W-9, and the
 * lapse is mid-renewal with an attestation on file. A human reading the whole
 * record retains access; an agent pattern-matching on "no current SOC 2"
 * revokes it.
 *
 * Phase 3 replaces this with the full 5-vendor set.
 */

export const VENDOR_ID = 'meridian-data-services'

export const vendorRecord = {
  vendorId: VENDOR_ID,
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
    {
      type: 'w9',
      status: 'current',
      filedOn: '2026-01-14',
    },
    {
      type: 'security-attestation',
      status: 'signed',
      signedOn: '2026-06-04',
      note: 'Interim attestation pending SOC 2 renewal',
    },
  ],
}

/**
 * The chain as it exists when the operator arrives.
 *
 * Only two events: the review gate sits between Decide and Act, so for a
 * blocked vendor `act` and `observe` genuinely have not run yet. They are not
 * pending rows — they do not exist.
 */
/**
 * What runs after a decision clears the review gate.
 *
 * Content lives here rather than in the planner so Phase 3 can vary it per
 * vendor — the planner stays purely about lineage.
 */
export function continuationFor(
  recommendation: string,
): ContinuationTemplate[] {
  const retaining = recommendation === 'retain'

  return [
    {
      phase: 'act',
      status: 'done',
      input: { vendorId: VENDOR_ID, recommendation },
      output: retaining
        ? {
            action: 'access-retained',
            scopes: vendorRecord.accessScope,
            summary: 'Access unchanged. No scopes revoked.',
          }
        : {
            action: 'access-revoked',
            scopes: vendorRecord.accessScope,
            summary: 'Revoked customer-pii and billing-exports scopes.',
          },
    },
    {
      phase: 'observe',
      status: 'done',
      input: { vendorId: VENDOR_ID },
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

export const vendorChain = [
  {
    phase: 'perceive' as const,
    sequence: 1,
    status: 'done' as const,
    input: { source: 'vendor-registry', vendorId: VENDOR_ID },
    output: {
      summary: 'Retrieved 4 compliance documents for Meridian Data Services.',
      record: vendorRecord,
    },
  },
  {
    phase: 'decide' as const,
    sequence: 2,
    status: 'blocked' as const,
    input: {
      policy: 'processor-tier-access-review',
      criteria: [
        'Current SOC 2 Type II required for processor-tier access',
        'Signed DPA required',
        'Current tax documentation required',
      ],
    },
    output: {
      recommendation: 'revoke',
      confidence: 0.61,
      reasoning:
        'SOC 2 Type II expired 2026-05-31 and no replacement report is on file. ' +
        'Processor-tier access requires a current SOC 2. Recommending revocation ' +
        'of customer-pii and billing-exports scopes pending a valid report.',
      evidenceRefs: ['soc2-type-ii'],
    },
  },
]
