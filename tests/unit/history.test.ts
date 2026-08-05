import { describe, expect, it } from 'vitest'
import { meridianQ2Correction, q1Vendors, q2Vendors } from '../../fixtures/history'
import { BLOCKED_VENDOR_ID } from '../../fixtures/vendors'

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
})

describe('history fixtures — Q2', () => {
  it('covers the four straightforward vendors, all resolved', () => {
    expect(q2Vendors).toHaveLength(4)
    expect(q2Vendors.some((v) => v.id === BLOCKED_VENDOR_ID)).toBe(false)
    for (const vendor of q2Vendors) {
      expect(vendor.chain.every((e) => e.status === 'done'), vendor.id).toBe(true)
    }
  })
})

describe('history fixtures — meridianQ2Correction', () => {
  it('blocks on the same shape the live gate uses', () => {
    expect(meridianQ2Correction.originalDecide.status).toBe('blocked')
    expect(meridianQ2Correction.originalDecide.sequence).toBe(2)
    const { confidence } = meridianQ2Correction.originalDecide.output as { confidence: number }
    expect(confidence).toBeLessThan(0.75)
  })

  it('the human correction disputes the SOC 2 criterion specifically', () => {
    expect(meridianQ2Correction.correctedDecide.recommendation).toBe('retain')
    expect(meridianQ2Correction.correctedDecide.disputedCriterion).toMatch(/soc 2/i)
  })

  it('carries a full act + observe continuation, sequenced after the decide', () => {
    expect(meridianQ2Correction.continuation.map((e) => e.phase)).toEqual(['act', 'observe'])
    expect(meridianQ2Correction.continuation.map((e) => e.sequence)).toEqual([3, 4])
    expect(meridianQ2Correction.continuation.every((e) => e.status === 'done')).toBe(true)
  })

  it('reasoning stays evidence-grounded, not an unexplained flip', () => {
    // The correction cites the same fields the original decision omitted —
    // DPA and the interim attestation — not a bare "trust me" override.
    expect(meridianQ2Correction.correctedDecide.reasoning).toMatch(/dpa/i)
    expect(meridianQ2Correction.correctedDecide.reasoning).toMatch(/attestation/i)
  })
})
