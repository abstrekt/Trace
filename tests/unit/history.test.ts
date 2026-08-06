import { describe, expect, it } from 'vitest'
import { HISTORICAL_RUNS, meridianHistoricalCorrection, meridianHistoricalFixture } from '../../fixtures/history'
import { BLOCKED_VENDOR_ID, CRITERIA, REVIEW_THRESHOLD, vendorById } from '../../fixtures/vendors'
import type { VendorDocument } from '../../fixtures/vendors'
import {
  expectCitationsResolve,
  expectTierScopingConsistent,
  followUpDueDates,
} from './support/invariants'

describe('history fixtures — every run', () => {
  it('every vendor in every run runs the full loop, sequenced from 1', () => {
    for (const run of HISTORICAL_RUNS) {
      for (const vendor of run.vendors) {
        expect(vendor.chain.map((e) => e.phase), vendor.id).toEqual([
          'perceive',
          'decide',
          'act',
          'observe',
        ])
        expect(vendor.chain.every((e) => e.status === 'done'), vendor.id).toBe(true)

        const sequences = vendor.chain.map((e) => e.sequence)
        expect(sequences, vendor.id).toEqual(sequences.map((_, i) => i + 1))
      }
    }
  })

  it('no run is empty, and no run\'s vendor list has a duplicate id', () => {
    for (const run of HISTORICAL_RUNS) {
      expect(run.vendors.length, run.date.toISOString()).toBeGreaterThan(0)
      expect(new Set(run.vendors.map((v) => v.id)).size, run.date.toISOString()).toBe(
        run.vendors.length,
      )
    }
  })

  it('cites only documents that are actually on the vendor’s record, every run', () => {
    for (const run of HISTORICAL_RUNS) expectCitationsResolve(run.vendors)
  })

  it('treats a processor-only criterion as not-applicable below that tier, every run', () => {
    for (const run of HISTORICAL_RUNS) expectTierScopingConsistent(run.vendors)
  })

  it('never promises a re-review for a date after the run that supersedes it', () => {
    // Each run tells its vendors when they'll next be looked at — the next
    // run in the array is that look, so a promised date landing after it
    // would read, in the vendor-history panel, as a review that happened
    // before it was due. The last run's dates have no fixed "next run" here
    // — the live session is seeded at `now()`, checked in the integration
    // test instead.
    for (let i = 0; i < HISTORICAL_RUNS.length; i++) {
      const run = HISTORICAL_RUNS[i]!
      const next = HISTORICAL_RUNS[i + 1]
      for (const { vendorId, due } of followUpDueDates(run.vendors)) {
        expect(+due, `${run.date.toISOString()} / ${vendorId}`).toBeGreaterThan(+run.date)
        if (next) {
          expect(+due, `${run.date.toISOString()} / ${vendorId}`).toBeLessThanOrEqual(+next.date)
        }
      }
    }
  })

  it('runs are ordered chronologically', () => {
    for (let i = 1; i < HISTORICAL_RUNS.length; i++) {
      expect(+HISTORICAL_RUNS[i]!.date).toBeGreaterThan(+HISTORICAL_RUNS[i - 1]!.date)
    }
  })

  it('once a vendor onboards, it appears in every run through the end of the sequence', () => {
    // Vendors onboard partway through, but don't drop out once seeded — a
    // gap would read as a vendor that vanished and reappeared, not one whose
    // review cadence is simply staggered. Meridian's Run-8 gap in `.vendors`
    // is not a gap — it's handled via `.correction` that run instead.
    const presentAt = (i: number, vendorId: string) =>
      HISTORICAL_RUNS[i]!.vendors.some((v) => v.id === vendorId) ||
      (vendorId === BLOCKED_VENDOR_ID && HISTORICAL_RUNS[i]!.correction !== undefined)

    const firstSeenAt = new Map<string, number>()
    HISTORICAL_RUNS.forEach((run, i) => {
      for (const vendor of run.vendors) {
        if (!firstSeenAt.has(vendor.id)) firstSeenAt.set(vendor.id, i)
      }
    })

    for (const [vendorId, firstIndex] of firstSeenAt) {
      for (let i = firstIndex; i < HISTORICAL_RUNS.length; i++) {
        expect(presentAt(i, vendorId), `${vendorId} missing from run ${i}`).toBe(true)
      }
    }
  })
})

describe('history fixtures — meridianHistoricalCorrection', () => {
  it('blocks on the same shape the live gate uses', () => {
    expect(meridianHistoricalCorrection.originalDecide.status).toBe('blocked')
    expect(meridianHistoricalCorrection.originalDecide.sequence).toBe(2)
    const { confidence } = meridianHistoricalCorrection.originalDecide.output as {
      confidence: number
    }
    expect(confidence).toBeLessThan(REVIEW_THRESHOLD)
  })

  it('the human correction disputes the SOC 2 criterion specifically', () => {
    expect(meridianHistoricalCorrection.correctedDecide.recommendation).toBe('retain')
    expect(meridianHistoricalCorrection.correctedDecide.disputedCriterion).toMatch(/soc 2/i)
  })

  it('disputes a criterion the policy actually contains, verbatim', () => {
    // Rendered as-is in the detail panel ("Overrides the agent on: …"). A
    // retyped copy would drift the moment the policy is reworded, and the
    // regex above wouldn't notice.
    expect(CRITERIA).toContain(meridianHistoricalCorrection.correctedDecide.disputedCriterion)
  })

  it('cites only documents on the record it was decided against', () => {
    const onFile = new Set(meridianHistoricalFixture.documents.map((d) => d.type))
    const { evidenceRefs } = meridianHistoricalCorrection.originalDecide.output as {
      evidenceRefs: string[]
    }
    for (const ref of evidenceRefs) {
      expect(onFile.has(ref), `cites "${ref}", which is not on Meridian's record`).toBe(true)
    }
  })

  it('carries a full act + observe continuation, sequenced after the decide', () => {
    expect(meridianHistoricalCorrection.continuation.map((e) => e.phase)).toEqual([
      'act',
      'observe',
    ])
    expect(meridianHistoricalCorrection.continuation.map((e) => e.sequence)).toEqual([3, 4])
    expect(meridianHistoricalCorrection.continuation.every((e) => e.status === 'done')).toBe(true)
  })

  it('carries the same policy criteria the live gate checks', () => {
    const { criteria } = meridianHistoricalCorrection.originalDecide.input as {
      criteria: string[]
    }
    expect(criteria).toEqual(CRITERIA)
  })

  it('reasoning stays evidence-grounded, not an unexplained flip', () => {
    // The correction cites the same fields the original decision omitted —
    // DPA and the interim attestation — not a bare "trust me" override.
    expect(meridianHistoricalCorrection.correctedDecide.reasoning).toMatch(/dpa/i)
    expect(meridianHistoricalCorrection.correctedDecide.reasoning).toMatch(/attestation/i)
  })
})

describe('Meridian across every run', () => {
  /** The one document the whole storyline turns on. */
  function soc2(documents: VendorDocument[]): VendorDocument {
    const doc = documents.find((d) => d.type === 'soc2-type-ii')
    if (!doc) throw new Error('Meridian has no SOC 2 document')
    return doc
  }

  /** The one historical run where Meridian appears as a plain, clean vendor
   *  rather than via `meridianHistoricalCorrection`. */
  function meridianCleanRun() {
    const run = HISTORICAL_RUNS.find((r) => r.vendors.some((v) => v.id === BLOCKED_VENDOR_ID))
    if (!run) throw new Error('No historical run has a clean Meridian entry')
    return run.vendors.find((v) => v.id === BLOCKED_VENDOR_ID)!
  }

  it('reads as one continuous document lifecycle, not unrelated records', () => {
    // The clean run sees it current *through* the same date the correction
    // and the live run see it expired *on*. The file's comments claim this;
    // without an assertion, editing one run's date silently breaks the
    // through-line.
    const clean = soc2(meridianCleanRun().documents)
    expect(clean.status).toBe('current')
    expect(clean.expiresOn).toBe('2026-05-31')

    for (const [label, documents] of [
      ['corrected run', meridianHistoricalFixture.documents],
      ['live', vendorById(BLOCKED_VENDOR_ID)!.documents],
    ] as const) {
      const doc = soc2(documents)
      expect(doc.status, label).toBe('expired')
      expect(doc.expiredOn, label).toBe('2026-05-31')
    }
  })

  it('gains the interim attestation only after the SOC 2 lapses', () => {
    // The clean run has no attestation to weigh — which is why it needed no
    // correction.
    expect(meridianCleanRun().documents.some((d) => d.type === 'security-attestation')).toBe(
      false,
    )

    for (const documents of [
      meridianHistoricalFixture.documents,
      vendorById(BLOCKED_VENDOR_ID)!.documents,
    ]) {
      const attestation = documents.find((d) => d.type === 'security-attestation')
      expect(attestation).toBeDefined()
      expect(attestation!.signedOn).toBe('2026-06-04')
    }
  })
})
