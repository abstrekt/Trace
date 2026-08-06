import { expect } from 'vitest'
import type { CriterionResult } from '../../../shared/types/events'
import { PROCESSOR_ONLY_CRITERIA } from '../../../fixtures/vendors'
import type { SeedEvent, VendorFixture } from '../../../fixtures/vendors'

/**
 * Invariants that have to hold for every fixture set — the live run and both
 * closed quarters alike. Shared rather than duplicated so a rule can't be
 * enforced on one quarter and quietly not on another, which is exactly how the
 * defects these catch got in.
 *
 * Not named `*.test.ts`, so vitest's `include` doesn't collect it as a suite.
 */

function decideOf(vendor: VendorFixture): SeedEvent {
  const decide = vendor.chain.find((e) => e.phase === 'decide')
  if (!decide) throw new Error(`${vendor.id} has no decide step`)
  return decide
}

/**
 * Every cited document exists on the record the same run perceived.
 *
 * `NodeDetail.vue` turns each `evidenceRefs` entry into a button that scrolls
 * to `#doc-<type>`. A ref with no matching document renders a chip that does
 * nothing when clicked — invisible in the data, obvious to whoever clicks it.
 */
export function expectCitationsResolve(vendors: VendorFixture[]): void {
  for (const vendor of vendors) {
    const onFile = new Set(vendor.documents.map((d) => d.type))
    const { evidenceRefs } = decideOf(vendor).output as { evidenceRefs: string[] }

    for (const ref of evidenceRefs) {
      expect(onFile.has(ref), `${vendor.id} cites "${ref}", which is not on its record`).toBe(
        true,
      )
    }
  }
}

/**
 * A criterion scoped to processor tier is `not-applicable` to every vendor
 * that isn't one.
 *
 * Without this, the same policy line can read `met` for one non-processor
 * vendor and `not-applicable` for another — two rules for one requirement,
 * both on screen.
 */
export function expectTierScopingConsistent(vendors: VendorFixture[]): void {
  for (const vendor of vendors) {
    if (vendor.tier === 'processor') continue

    const { criteriaResults } = decideOf(vendor).output as {
      criteriaResults: CriterionResult[]
    }

    for (const criterion of PROCESSOR_ONLY_CRITERIA) {
      const result = criteriaResults.find((r) => r.criterion === criterion)
      expect(result, `${vendor.id} does not evaluate "${criterion}"`).toBeDefined()
      expect(
        result!.status,
        `${vendor.id} is ${vendor.tier} tier, so "${criterion}" cannot apply to it`,
      ).toBe('not-applicable')
    }
  }
}

/** Every follow-up date a run promises, with the vendor that promised it. */
export function followUpDueDates(
  vendors: VendorFixture[],
): { vendorId: string; due: Date }[] {
  return vendors.flatMap((vendor) =>
    vendor.chain
      .filter((e) => e.phase === 'observe')
      .map((e) => (e.output as { followUp?: { due?: unknown } }).followUp?.due)
      .filter((due): due is string => typeof due === 'string')
      .map((due) => ({ vendorId: vendor.id, due: new Date(due) })),
  )
}
