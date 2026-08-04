import { describe, expect, it } from 'vitest'
import { buildSessionEvents } from '../../fixtures/orchestrator'
import { BLOCKED_VENDOR_ID, continuationFor, vendorById, vendors } from '../../fixtures/vendors'

const SESSION = 'session-under-test'

describe('vendor fixtures', () => {
  it('defines five vendors with unique ids', () => {
    expect(vendors).toHaveLength(5)
    expect(new Set(vendors.map((v) => v.id)).size).toBe(5)
  })

  it('blocks exactly one vendor, and it is the declared one', () => {
    const blocked = vendors.filter((v) =>
      v.chain.some((e) => e.phase === 'decide' && e.status === 'blocked'),
    )

    expect(blocked).toHaveLength(1)
    expect(blocked[0]!.id).toBe(BLOCKED_VENDOR_ID)
  })

  it('stops the blocked vendor at the review gate — act and observe never ran', () => {
    const blocked = vendorById(BLOCKED_VENDOR_ID)!
    expect(blocked.chain.map((e) => e.phase)).toEqual(['perceive', 'decide'])
  })

  it('runs every other vendor through the full loop', () => {
    for (const vendor of vendors.filter((v) => v.id !== BLOCKED_VENDOR_ID)) {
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

  it('only pauses a decision the agent was unsure about', () => {
    // The gate engages on confidence, not on which way the decision went —
    // which is why Orillion's correct revoke completed while Meridian's
    // low-confidence revoke stopped.
    for (const vendor of vendors) {
      const decide = vendor.chain.find((e) => e.phase === 'decide')!
      const { confidence } = decide.output as { confidence: number }

      if (decide.status === 'blocked') expect(confidence, vendor.id).toBeLessThan(0.75)
      else expect(confidence, vendor.id).toBeGreaterThanOrEqual(0.75)
    }
  })

  it('includes both a correct revoke and the incorrect one', () => {
    const revokes = vendors.filter(
      (v) =>
        (v.chain.find((e) => e.phase === 'decide')!.output as any).recommendation ===
        'revoke',
    )
    expect(revokes.map((v) => v.id).sort()).toEqual(
      ['orillion-cloud', BLOCKED_VENDOR_ID].sort(),
    )
  })
})

describe('continuationFor', () => {
  it('uses the requested vendor’s own access scopes', () => {
    const [act] = continuationFor('orillion-cloud', 'revoke')
    expect((act!.output as any).scopes).toEqual(vendorById('orillion-cloud')!.accessScope)
  })

  it('does not leak another vendor’s scopes', () => {
    const [meridianAct] = continuationFor(BLOCKED_VENDOR_ID, 'retain')
    const northwindScopes = vendorById('northwind-logistics')!.accessScope
    expect((meridianAct!.output as any).scopes).not.toEqual(northwindScopes)
  })

  it('retaining leaves scopes intact; revoking removes them', () => {
    expect((continuationFor(BLOCKED_VENDOR_ID, 'retain')[0]!.output as any).action).toBe(
      'access-retained',
    )
    expect((continuationFor(BLOCKED_VENDOR_ID, 'revoke')[0]!.output as any).action).toBe(
      'access-revoked',
    )
  })

  it('throws on an unknown vendor rather than returning something empty', () => {
    expect(() => continuationFor('does-not-exist', 'retain')).toThrow(/unknown vendor/i)
  })
})

describe('buildSessionEvents', () => {
  const events = buildSessionEvents(SESSION)

  it('emits every vendor’s chain', () => {
    expect(events).toHaveLength(vendors.reduce((n, v) => n + v.chain.length, 0))
    expect(events.every((e) => e.sessionId === SESSION)).toBe(true)
    expect(events.every((e) => e.actor === 'agent')).toBe(true)
    expect(events.every((e) => e.forkedFrom === null)).toBe(true)
  })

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

  it('seeds exactly one blocked decide across the whole session', () => {
    const blocked = events.filter((e) => e.phase === 'decide' && e.status === 'blocked')
    expect(blocked).toHaveLength(1)
    expect(blocked[0]!.vendorId).toBe(BLOCKED_VENDOR_ID)
  })

  it('is deterministic — repeated builds differ only by branch id', () => {
    const strip = (list: typeof events) => list.map(({ branchId, ...rest }) => rest)
    expect(strip(buildSessionEvents(SESSION))).toEqual(strip(buildSessionEvents(SESSION)))
  })
})
