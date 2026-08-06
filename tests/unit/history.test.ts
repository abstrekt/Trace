import { describe, expect, it } from 'vitest'
import {
  meridianQ2Correction,
  meridianQ2Fixture,
  q1Vendors,
  q2Vendors,
  Q1_DATE,
  Q2_DATE,
} from '../../fixtures/history'
import {
  BLOCKED_VENDOR_ID,
  CRITERIA,
  REVIEW_THRESHOLD,
  vendorById,
} from '../../fixtures/vendors'
import type { VendorDocument } from '../../fixtures/vendors'
import {
  expectCitationsResolve,
  expectTierScopingConsistent,
  followUpDueDates,
} from './support/invariants'

describe('history fixtures — Q1', () => {
  it('defines all five vendors, none blocked', () => {
    expect(q1Vendors).toHaveLength(5)
    expect(new Set(q1Vendors.map((v) => v.id)).size).toBe(5)
    for (const vendor of q1Vendors) {
      expect(vendor.chain.map((e) => e.phase), vendor.id).toEqual([
        'perceive',
        'decide',
        'act',
        'observe',
      ])
      expect(vendor.chain.every((e) => e.status === 'done'), vendor.id).toBe(true)
    }
  })

  it('numbers each chain contiguously from 1', () => {
    for (const vendor of q1Vendors) {
      const sequences = vendor.chain.map((e) => e.sequence)
      expect(sequences, vendor.id).toEqual(sequences.map((_, i) => i + 1))
    }
  })

  it("shows Meridian's SOC 2 as still current — the same date it later expires", () => {
    const meridian = q1Vendors.find((v) => v.id === BLOCKED_VENDOR_ID)!
    const decide = meridian.chain.find((e) => e.phase === 'decide')!
    expect(decide.status).toBe('done')
    expect((decide.output as { recommendation: string }).recommendation).toBe('retain')
  })

  it('cites only documents that are actually on the vendor’s record', () => {
    expectCitationsResolve(q1Vendors)
  })

  it('treats a processor-only criterion as not-applicable below that tier', () => {
    expectTierScopingConsistent(q1Vendors)
  })

  it('never promises a re-review for a date after the run that supersedes it', () => {
    // Q1 tells each vendor when it will next be looked at. Q2 is that look —
    // so a Q1 date landing after Q2 ran would read, in the vendor-history
    // panel, as a review that happened before it was due.
    for (const { vendorId, due } of followUpDueDates(q1Vendors)) {
      expect(+due, vendorId).toBeGreaterThan(+Q1_DATE)
      expect(+due, vendorId).toBeLessThanOrEqual(+Q2_DATE)
    }
  })
})

describe('history fixtures — Q2', () => {
  it('covers the four straightforward vendors, all resolved', () => {
    expect(q2Vendors).toHaveLength(4)
    expect(q2Vendors.some((v) => v.id === BLOCKED_VENDOR_ID)).toBe(false)
    for (const vendor of q2Vendors) {
      expect(vendor.chain.every((e) => e.status === 'done'), vendor.id).toBe(true)
    }
  })

  it('cites only documents that are actually on the vendor’s record', () => {
    expectCitationsResolve(q2Vendors)
  })

  it('treats a processor-only criterion as not-applicable below that tier', () => {
    expectTierScopingConsistent(q2Vendors)
  })

  it('promises re-reviews that fall after Q2 ran and before the live run', () => {
    // The live run has no fixed date — it's seeded at `now()` — so the upper
    // bound is checked against real timestamps in the integration test. Here,
    // only that Q2 doesn't promise a date in its own past.
    for (const { vendorId, due } of followUpDueDates(q2Vendors)) {
      expect(+due, vendorId).toBeGreaterThan(+Q2_DATE)
    }
  })
})

describe('history fixtures — meridianQ2Correction', () => {
  it('blocks on the same shape the live gate uses', () => {
    expect(meridianQ2Correction.originalDecide.status).toBe('blocked')
    expect(meridianQ2Correction.originalDecide.sequence).toBe(2)
    const { confidence } = meridianQ2Correction.originalDecide.output as { confidence: number }
    expect(confidence).toBeLessThan(REVIEW_THRESHOLD)
  })

  it('the human correction disputes the SOC 2 criterion specifically', () => {
    expect(meridianQ2Correction.correctedDecide.recommendation).toBe('retain')
    expect(meridianQ2Correction.correctedDecide.disputedCriterion).toMatch(/soc 2/i)
  })

  it('disputes a criterion the policy actually contains, verbatim', () => {
    // Rendered as-is in the detail panel ("Overrides the agent on: …"). A
    // retyped copy would drift the moment the policy is reworded, and the
    // regex above wouldn't notice.
    expect(CRITERIA).toContain(meridianQ2Correction.correctedDecide.disputedCriterion)
  })

  it('cites only documents on the record it was decided against', () => {
    const onFile = new Set(meridianQ2Fixture.documents.map((d) => d.type))
    const { evidenceRefs } = meridianQ2Correction.originalDecide.output as {
      evidenceRefs: string[]
    }
    for (const ref of evidenceRefs) {
      expect(onFile.has(ref), `cites "${ref}", which is not on Meridian's Q2 record`).toBe(
        true,
      )
    }
  })

  it('carries a full act + observe continuation, sequenced after the decide', () => {
    expect(meridianQ2Correction.continuation.map((e) => e.phase)).toEqual(['act', 'observe'])
    expect(meridianQ2Correction.continuation.map((e) => e.sequence)).toEqual([3, 4])
    expect(meridianQ2Correction.continuation.every((e) => e.status === 'done')).toBe(true)
  })

  it('carries the same policy criteria the live gate checks', () => {
    const { criteria } = meridianQ2Correction.originalDecide.input as { criteria: string[] }
    expect(criteria).toEqual(CRITERIA)
  })

  it('reasoning stays evidence-grounded, not an unexplained flip', () => {
    // The correction cites the same fields the original decision omitted —
    // DPA and the interim attestation — not a bare "trust me" override.
    expect(meridianQ2Correction.correctedDecide.reasoning).toMatch(/dpa/i)
    expect(meridianQ2Correction.correctedDecide.reasoning).toMatch(/attestation/i)
  })
})

describe('Meridian across all three runs', () => {
  /** The one document the whole storyline turns on. */
  function soc2(documents: VendorDocument[]): VendorDocument {
    const doc = documents.find((d) => d.type === 'soc2-type-ii')
    if (!doc) throw new Error('Meridian has no SOC 2 document')
    return doc
  }

  it('reads as one continuous document lifecycle, not three unrelated records', () => {
    // Q1 sees it current *through* the same date Q2 and the live run see it
    // expired *on*. The file's comments claim this; without an assertion,
    // editing one quarter's date silently breaks the through-line.
    const q1 = soc2(q1Vendors.find((v) => v.id === BLOCKED_VENDOR_ID)!.documents)
    expect(q1.status).toBe('current')
    expect(q1.expiresOn).toBe('2026-05-31')

    for (const [label, documents] of [
      ['Q2', meridianQ2Fixture.documents],
      ['live', vendorById(BLOCKED_VENDOR_ID)!.documents],
    ] as const) {
      const doc = soc2(documents)
      expect(doc.status, label).toBe('expired')
      expect(doc.expiredOn, label).toBe('2026-05-31')
    }
  })

  it('gains the interim attestation only after the SOC 2 lapses', () => {
    // Q1 has no attestation to weigh — which is why Q1 needed no correction.
    const q1 = q1Vendors.find((v) => v.id === BLOCKED_VENDOR_ID)!
    expect(q1.documents.some((d) => d.type === 'security-attestation')).toBe(false)

    for (const documents of [meridianQ2Fixture.documents, vendorById(BLOCKED_VENDOR_ID)!.documents]) {
      const attestation = documents.find((d) => d.type === 'security-attestation')
      expect(attestation).toBeDefined()
      expect(attestation!.signedOn).toBe('2026-06-04')
    }
  })
})
