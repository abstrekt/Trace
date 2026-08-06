import { describe, expect, it } from 'vitest'
import { buildSessionEvents } from '../../fixtures/orchestrator'
import type { CriterionResult } from '../../shared/types/events'
import {
  BLOCKED_VENDOR_ID,
  BLOCKED_VENDOR_IDS,
  continuationFor,
  REVIEW_THRESHOLD,
  vendorById,
  vendors,
} from '../../fixtures/vendors'

const SESSION = 'session-under-test'

describe('vendor fixtures', () => {
  it('defines fifteen vendors with unique ids', () => {
    expect(vendors).toHaveLength(15)
    expect(new Set(vendors.map((v) => v.id)).size).toBe(15)
  })

  it('blocks exactly the declared vendors', () => {
    const blocked = vendors.filter((v) =>
      v.chain.some((e) => e.phase === 'decide' && e.status === 'blocked'),
    )

    expect(blocked.map((v) => v.id).sort()).toEqual([...BLOCKED_VENDOR_IDS].sort())
  })

  it('stops every blocked vendor at the review gate — act and observe never ran', () => {
    for (const id of BLOCKED_VENDOR_IDS) {
      const blocked = vendorById(id)!
      expect(blocked.chain.map((e) => e.phase), id).toEqual(['perceive', 'decide'])
    }
  })

  it('runs every other vendor through the full loop', () => {
    for (const vendor of vendors.filter((v) => !BLOCKED_VENDOR_IDS.includes(v.id))) {
      expect(vendor.chain.map((e) => e.phase), vendor.id).toEqual([
        'perceive',
        'decide',
        'act',
        'observe',
      ])
      expect(vendor.chain.every((e) => e.status === 'done'), vendor.id).toBe(true)
    }
  })

  it('numbers each vendor’s chain contiguously from 1', () => {
    for (const vendor of vendors) {
      const sequences = vendor.chain.map((e) => e.sequence)
      expect(sequences, vendor.id).toEqual(sequences.map((_, i) => i + 1))
    }
  })

  it('never revokes without an unmet criterion, nor retains with one', () => {
    // The per-criterion verdicts have to agree with the recommendation they
    // sit next to; a revoke justified by nothing unmet would be incoherent.
    for (const vendor of vendors) {
      const decide = vendor.chain.find((e) => e.phase === 'decide')!
      const { recommendation, criteriaResults } = decide.output as {
        recommendation: string
        criteriaResults: CriterionResult[]
      }
      const unmet = criteriaResults.filter((r) => r.status === 'unmet').length

      if (recommendation === 'revoke') expect(unmet, vendor.id).toBeGreaterThan(0)
      else expect(unmet, vendor.id).toBe(0)
    }
  })

  it('only pauses a decision the agent was unsure about', () => {
    // The gate engages on confidence — not on which way the decision went,
    // and not on whether a check failed. Orillion's correct revoke completed
    // while Meridian's low-confidence revoke stopped; Ledgerline stopped with
    // every criterion met.
    for (const vendor of vendors) {
      const decide = vendor.chain.find((e) => e.phase === 'decide')!
      const { confidence } = decide.output as { confidence: number }

      if (decide.status === 'blocked')
        expect(confidence, vendor.id).toBeLessThan(REVIEW_THRESHOLD)
      else expect(confidence, vendor.id).toBeGreaterThanOrEqual(REVIEW_THRESHOLD)
    }
  })
})

describe('continuationFor', () => {
  it('retaining leaves scopes intact; revoking removes them', () => {
    expect((continuationFor(BLOCKED_VENDOR_ID, 'retain')[0]!.output as any).action).toBe(
      'access-retained',
    )
    expect((continuationFor(BLOCKED_VENDOR_ID, 'revoke')[0]!.output as any).action).toBe(
      'access-revoked',
    )
  })
})

describe('buildSessionEvents', () => {
  const events = buildSessionEvents(SESSION)

  it('gives each vendor its own branch', () => {
    const byVendor = new Map<string, Set<string>>()
    for (const e of events) {
      byVendor.set(e.vendorId, (byVendor.get(e.vendorId) ?? new Set()).add(e.branchId))
    }

    // One branch per vendor...
    for (const [vendorId, branches] of byVendor) {
      expect(branches.size, vendorId).toBe(1)
    }
    // ...and no two vendors share one.
    const allBranches = [...byVendor.values()].flatMap((s) => [...s])
    expect(new Set(allBranches).size).toBe(vendors.length)
  })

  it('seeds one blocked decide per declared vendor and no others', () => {
    const blocked = events.filter((e) => e.phase === 'decide' && e.status === 'blocked')
    expect(blocked.map((e) => e.vendorId).sort()).toEqual([...BLOCKED_VENDOR_IDS].sort())
  })

  it('is deterministic — repeated builds differ only by branch id', () => {
    const strip = (list: typeof events) => list.map(({ branchId, ...rest }) => rest)
    expect(strip(buildSessionEvents(SESSION))).toEqual(strip(buildSessionEvents(SESSION)))
  })
})
