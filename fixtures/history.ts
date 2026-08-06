import {
  act,
  bellhaven,
  calyx,
  criterionMet,
  criterionNotApplicable,
  criterionUnmet,
  decide,
  DPA_CRITERION,
  meridian,
  northwind,
  observe,
  orillion,
  perceive,
  SOC2_CRITERION,
  TAX_CRITERION,
} from './vendors'
import type { VendorFixture, SeedEvent } from './vendors'

/**
 * Two closed, historical quarters behind the live session in `vendors.ts`
 * (which is "Q3" — its own fixture comment already calls the current window
 * that). Same reasoning-from-evidence discipline as the live chains: nothing
 * here is anything but a plausible LLM-agent output, dated strictly before
 * the current run, grounded in `policy`/`criteria`/`evidenceRefs`. See
 * decisions.md for the full rationale.
 *
 * Meridian is the through-line: Q1 clean, Q2 blocked-then-corrected (a closed
 * echo of the live correction mechanic, hand-authored rather than replayed
 * through `planCorrection` so it reads as its own event, not a duplicate of
 * whatever the reviewer later does live), Q3 (unchanged) blocked again on the
 * same still-unresolved SOC 2 renewal — a vendor that keeps needing review,
 * not a rerun of one bug.
 */

/**
 * When each closed run happened. Owned here rather than by the seeder, because
 * the chains below reference these dates in their own follow-up text — a run
 * can't promise a re-review for a date that falls after the run which
 * supersedes it, and keeping both halves in one file is what makes that
 * checkable.
 *
 * Q2 can't move earlier than 2026-06-05: Meridian's Q1 SOC 2 runs to
 * 2026-05-31 and its interim attestation is signed 2026-06-04, so an earlier
 * Q2 would find neither expired nor mitigated.
 */
export const Q1_DATE = new Date('2026-02-16T09:00:00Z')
export const Q2_DATE = new Date('2026-06-10T09:00:00Z')

/** Q1 documents: Meridian's SOC 2 is still current here — the same
 *  2026-05-31 date the live chain later shows as *expired*, so it reads as
 *  one continuous document lifecycle, not disconnected data. */
const meridianQ1: Omit<VendorFixture, 'chain'> = {
  ...meridian,
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-05-31' },
    {
      type: 'dpa',
      status: 'signed',
      signedOn: '2025-11-02',
      note: 'Covers sub-processor obligations',
    },
    { type: 'w9', status: 'current', filedOn: '2026-01-14' },
  ],
}

export const q1Vendors: VendorFixture[] = [
  {
    ...northwind,
    chain: [
      perceive(northwind),
      decide(
        'retain',
        0.92,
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
      observe('retain', 'Access retained. Next scheduled review 2026-06-10.', {
        type: 'scheduled-review',
        due: '2026-06-10',
      }),
    ],
  },
  {
    ...calyx,
    chain: [
      perceive(calyx),
      decide(
        'retain',
        0.9,
        'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9, and a recent penetration test. No exceptions found.',
        ['soc2-type-ii', 'dpa', 'w9', 'pen-test'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2026-11-30.'),
          criterionMet(DPA_CRITERION, 'Signed 2026-02-11.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-22.'),
        ],
      ),
      act(calyx, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-06-10.', {
        type: 'scheduled-review',
        due: '2026-06-10',
      }),
    ],
  },
  {
    ...meridianQ1,
    chain: [
      perceive(meridianQ1),
      decide(
        'retain',
        0.93,
        'SOC 2 Type II current through 2026-05-31, DPA signed, W-9 on file. No exceptions found for processor-tier access.',
        ['soc2-type-ii', 'dpa', 'w9'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2026-05-31.'),
          criterionMet(DPA_CRITERION, 'Signed 2025-11-02.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-14.'),
        ],
      ),
      act(meridianQ1, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-06-10.', {
        type: 'scheduled-review',
        due: '2026-06-10',
      }),
    ],
  },
  {
    ...bellhaven,
    chain: [
      perceive(bellhaven),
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
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-03-04.'),
        ],
      ),
      act(bellhaven, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-06-10.', {
        type: 'scheduled-review',
        due: '2026-06-10',
      }),
    ],
  },
  {
    ...orillion,
    chain: [
      perceive(orillion),
      decide(
        'revoke',
        0.95,
        'No DPA on file, SOC 2 expired 2025-09-30, and tax documentation lapsed 2025-12-31. Processor tier with customer PII access and no current controls evidence. Unambiguous revocation.',
        // No `dpa` ref — there is no DPA to cite. Same as the live chain.
        ['soc2-type-ii', 'w9'],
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
]

/** Q2: the same four straightforward vendors, Meridian handled separately
 *  below via `meridianQ2Correction`. */
export const q2Vendors: VendorFixture[] = [
  {
    ...northwind,
    chain: [
      perceive(northwind),
      decide(
        'retain',
        0.93,
        'Vendor tier, unchanged since the last review — the processor-tier SOC 2 and DPA requirements still do not apply. The W-9, the one requirement in scope, remains current.',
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
      observe('retain', 'Access retained. Next scheduled review 2026-08-01.', {
        type: 'scheduled-review',
        due: '2026-08-01',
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
        'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9, recent penetration test on file.',
        ['soc2-type-ii', 'dpa', 'w9', 'pen-test'],
        [
          criterionMet(SOC2_CRITERION, 'Valid through 2026-11-30.'),
          criterionMet(DPA_CRITERION, 'Signed 2026-02-11.'),
          criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-22.'),
        ],
      ),
      act(calyx, 'retain'),
      observe('retain', 'Access retained. Next scheduled review 2026-08-01.', {
        type: 'scheduled-review',
        due: '2026-08-01',
      }),
    ],
  },
  {
    ...bellhaven,
    chain: [
      perceive(bellhaven),
      decide(
        'retain',
        0.88,
        'Low-risk tier, no customer data or financial system access. W-9 and MSA remain current; SOC 2 and DPA not required at this tier.',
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
      observe('retain', 'Access retained. Next scheduled review 2026-08-01.', {
        type: 'scheduled-review',
        due: '2026-08-01',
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
        'SOC 2 (expired 2025-09-30) and W-9 (expired 2025-12-31) remain unresolved. No new documentation filed since last review. Revocation stands.',
        ['soc2-type-ii', 'w9'],
        [
          criterionUnmet(SOC2_CRITERION, 'Still expired since 2025-09-30.'),
          criterionUnmet(DPA_CRITERION, 'No DPA on file.'),
          criterionUnmet(TAX_CRITERION, 'W-9 still lapsed since 2025-12-31.'),
        ],
      ),
      act(orillion, 'revoke'),
      observe(
        'revoke',
        'Revocation reaffirmed. No reinstatement since last review; escalation ticket remains open with procurement.',
        { type: 'escalation', owner: 'procurement' },
      ),
    ],
  },
]

/** Meridian's SOC 2 lapsed right after Q1's window closed — same document
 *  the Q1 chain above showed as current through 2026-05-31. */
const meridianQ2: Omit<VendorFixture, 'chain'> = {
  ...meridian,
  documents: [
    {
      type: 'soc2-type-ii',
      status: 'expired',
      expiredOn: '2026-05-31',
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

export const meridianQ2Fixture = meridianQ2

export const meridianQ2Correction: {
  perceive: SeedEvent
  /** The agent's own call — blocked, same shape as the live gate. */
  originalDecide: SeedEvent
  /** What a human overrode it to, once corrected. */
  correctedDecide: { recommendation: string; reasoning: string; disputedCriterion?: string }
  /** Act + observe that only exist because the correction cleared the gate. */
  continuation: SeedEvent[]
} = {
  perceive: perceive(meridianQ2),
  originalDecide: decide(
    'revoke',
    0.58,
    'SOC 2 Type II expired 2026-05-31 and no replacement report is on file. ' +
      'Processor-tier access requires a current SOC 2. Recommending revocation ' +
      'of customer PII and billing export access pending a valid report.',
    ['soc2-type-ii'],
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
  correctedDecide: {
    recommendation: 'retain',
    reasoning:
      'Signed DPA (2025-11-02) and current W-9 remain on file, and Meridian filed an ' +
      'interim security attestation (2026-06-04) explicitly covering the SOC 2 renewal ' +
      'gap. Retaining access while renewal is in progress.',
    disputedCriterion: SOC2_CRITERION,
  },
  continuation: [
    act(meridianQ2, 'retain'),
    observe(
      'retain',
      'Access retained on operator override. Re-review scheduled once SOC 2 renewal completes.',
      { type: 're-review', due: '2026-08-01' },
    ),
  ],
}
