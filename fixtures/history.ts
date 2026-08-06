import {
  act,
  bellhaven,
  briarcliffEvents,
  calyx,
  cobaltFreight,
  criterionMet,
  criterionNotApplicable,
  criterionUnmet,
  decide,
  DPA_CRITERION,
  driftwoodIntegrations,
  ferrousDistribution,
  halcyonMetrics,
  ledgerlineAnalytics,
  meridian,
  northwind,
  observe,
  orillion,
  perceive,
  pinecrestSupport,
  solsticeCrm,
  SOC2_CRITERION,
  TAX_CRITERION,
  vantagePayroll,
  willowmerePromo,
} from './vendors'
import type { VendorFixture, SeedEvent } from './vendors'

/**
 * Eight closed, historical quarters behind the live session in `vendors.ts`
 * (which is "Run 9" — its own fixture comment already calls the current
 * window that). Same reasoning-from-evidence discipline as the live chains:
 * nothing here is anything but a plausible LLM-agent output, dated strictly
 * before the current run, grounded in `policy`/`criteria`/`evidenceRefs`. See
 * decisions.md for the full rationale.
 *
 * Not every vendor appears in every run — a real vendor register grows over
 * time, so most of the fifteen onboard partway through this ~2-year window
 * rather than all having existed since Run 1. Once a vendor appears, it
 * appears in every run from then on (through the live one in `vendors.ts`).
 *
 * Meridian is the through-line: Run 7 clean, Run 8 blocked-then-corrected (a
 * closed echo of the live correction mechanic, hand-authored rather than
 * replayed through `planCorrection` so it reads as its own event, not a
 * duplicate of whatever the reviewer later does live), live (unchanged)
 * blocked again on the same still-unresolved SOC 2 renewal — a vendor that
 * keeps needing review, not a rerun of one bug. Driftwood Integrations and
 * Halcyon Metrics are a second, simpler kind of change over time: both were
 * clean through Run 8 and lapsed since — unlike Meridian, nothing mitigates
 * either gap, so their live revokes are confident, not judgement calls.
 *
 * Three more vendors are clean throughout this history and stop at the live
 * gate on something that changed after Run 8. Each needed a point-in-time
 * override below so past runs read back the record they actually saw:
 * Solstice CRM's DPA was on file every run and is missing from the live
 * registry response; Ferrous Distribution held only shipment-manifest access
 * until customer PII was added; Ledgerline Analytics had no billing-export
 * grant, which is what its SOC 2's analytics-only scope later fails to cover.
 * A vendor's record changing between runs is the ordinary case — what the
 * history is here to make visible.
 */

export interface HistoricalRun {
  date: Date
  vendors: VendorFixture[]
  /** Only the run where Meridian was blocked-then-corrected carries this. */
  correction?: {
    perceive: SeedEvent
    originalDecide: SeedEvent
    correctedDecide: { recommendation: string; reasoning: string; disputedCriterion?: string }
    continuation: SeedEvent[]
  }
}

const RUN_1_DATE = new Date('2024-05-01T09:00:00Z')
const RUN_2_DATE = new Date('2024-08-15T09:00:00Z')
const RUN_3_DATE = new Date('2024-12-01T09:00:00Z')
const RUN_4_DATE = new Date('2025-03-15T09:00:00Z')
const RUN_5_DATE = new Date('2025-07-01T09:00:00Z')
const RUN_6_DATE = new Date('2025-10-15T09:00:00Z')
/** = the original Q1_DATE. */
const RUN_7_DATE = new Date('2026-02-16T09:00:00Z')
/** = the original Q2_DATE. Can't move earlier: Meridian's Run-7 SOC 2 runs
 *  to 2026-05-31 and its interim attestation is signed 2026-06-04, so an
 *  earlier Run 8 would find the lapse neither present nor mitigated. */
const RUN_8_DATE = new Date('2026-06-10T09:00:00Z')

/** Every promised follow-up in the last historical run lands on this date —
 *  before any plausible live-run date, same discipline as every earlier run
 *  promising exactly the date the next run happened. */
const LAST_FOLLOW_UP_DUE = '2026-08-01'

// ---------------------------------------------------------------------------
// Meridian's document lifecycle across Run 7 → Run 8 → live. Run 7: SOC 2
// still current, the same 2026-05-31 date the live chain later shows as
// *expired* — one continuous document lifecycle, not disconnected data.
// Run 8: SOC 2 just lapsed, interim attestation not yet filed — that comes
// four days later per the live chain's own dating, so Run 8 has none either.

const meridianRun7: Omit<VendorFixture, 'chain'> = {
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

/** Run 8's record — SOC 2 just lapsed, same document the Run 7 chain above
 *  showed as current through 2026-05-31. */
const meridianRun8: Omit<VendorFixture, 'chain'> = {
  ...meridian,
  documents: [
    { type: 'soc2-type-ii', status: 'expired', expiredOn: '2026-05-31' },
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

export const meridianHistoricalFixture = meridianRun8

export const meridianHistoricalCorrection: NonNullable<HistoricalRun['correction']> = {
  perceive: perceive(meridianRun8),
  originalDecide: decide(
    'revoke',
    0.58,
    'SOC 2 Type II expired 2026-05-31 and no replacement report is on file. ' +
      'Processor-tier access requires a current SOC 2. Recommending revocation ' +
      'of customer PII and billing export access pending a valid report.',
    ['soc2-type-ii'],
    [
      criterionUnmet(SOC2_CRITERION, 'Expired 2026-05-31; no replacement report on file.'),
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
    act(meridianRun8, 'retain'),
    observe(
      'retain',
      'Access retained on operator override. Re-review scheduled once SOC 2 renewal completes.',
      { type: 're-review', due: LAST_FOLLOW_UP_DUE },
    ),
  ],
}

// ---------------------------------------------------------------------------
// Driftwood Integrations and Halcyon Metrics: clean through Run 8, using the
// document dates their live chain (`vendors.ts`) later shows as lapsed.

const driftwoodStable: Omit<VendorFixture, 'chain'> = {
  ...driftwoodIntegrations,
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-07-15' },
    { type: 'dpa', status: 'signed', signedOn: '2025-06-01' },
    { type: 'w9', status: 'current', filedOn: '2026-01-15' },
  ],
}

const halcyonStable: Omit<VendorFixture, 'chain'> = {
  ...halcyonMetrics,
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-07-25' },
    { type: 'dpa', status: 'signed', signedOn: '2025-08-01' },
    { type: 'w9', status: 'current', filedOn: '2026-02-01' },
  ],
}

// ---------------------------------------------------------------------------
// Solstice CRM, Ferrous Distribution and Ledgerline Analytics: the records as
// they stood *before* the change that stops each of them at the live gate.
// Without these, past runs would read back this quarter's data and their own
// reasoning would contradict it.

/** The DPA the live run can no longer find. Present, signed, unremarkable —
 *  which is what makes its later absence a question rather than a verdict. */
const solsticeWithDpa: Omit<VendorFixture, 'chain'> = {
  ...solsticeCrm,
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2026-10-31' },
    { type: 'dpa', status: 'signed', signedOn: '2026-01-20' },
    { type: 'w9', status: 'current', filedOn: '2026-02-01' },
  ],
}

/** Before the returns-processing integration widened the scope. Here the
 *  vendor-tier classification and the access actually held do agree, so the
 *  `not-applicable` rulings these runs make are sound. */
const ferrousVendorScope: Omit<VendorFixture, 'chain'> = {
  ...ferrousDistribution,
  accessScope: ['shipment-manifests'],
}

/** Before billing-exports was granted. The SOC 2's analytics-only scope is
 *  unremarkable while analytics is all the access there is. */
const ledgerlineBeforeGrant: Omit<VendorFixture, 'chain'> = {
  ...ledgerlineAnalytics,
  accessScope: ['customer-pii'],
  documents: [
    { type: 'soc2-type-ii', status: 'current', expiresOn: '2027-03-31' },
    { type: 'dpa', status: 'signed', signedOn: '2025-12-15' },
    { type: 'w9', status: 'current', filedOn: '2026-01-10' },
  ],
}

// ---------------------------------------------------------------------------
// Chain builders for the simple, stable vendors — reused across every run
// they appear in, since nothing about their record changes quarter to
// quarter. Only the confidence, wording, and follow-up date vary.

function briarcliffChain(confidence: number, reasoning: string, due: string): SeedEvent[] {
  return [
    perceive(briarcliffEvents),
    decide(
      'retain',
      confidence,
      reasoning,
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
    act(briarcliffEvents, 'retain'),
    observe('retain', `Access retained. Next scheduled review ${due}.`, {
      type: 'scheduled-review',
      due,
    }),
  ]
}

function cobaltChain(confidence: number, due: string): SeedEvent[] {
  return [
    perceive(cobaltFreight),
    decide(
      'retain',
      confidence,
      'Vendor tier, with no access to customer data — the processor-tier SOC 2 and DPA requirements do not apply here. Tax documentation is the one requirement in scope and the W-9 is current.',
      ['soc2-type-ii', 'dpa', 'w9'],
      [
        criterionNotApplicable(
          SOC2_CRITERION,
          'Vendor tier — SOC 2 is only required for processor-tier access. A report is on file regardless.',
        ),
        criterionNotApplicable(
          DPA_CRITERION,
          'No customer data processed at this tier, so no DPA is required. One is on file regardless.',
        ),
        criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-12.'),
      ],
    ),
    act(cobaltFreight, 'retain'),
    observe('retain', `Access retained. Next scheduled review ${due}.`, {
      type: 'scheduled-review',
      due,
    }),
  ]
}

function pinecrestChain(confidence: number, due: string): SeedEvent[] {
  return [
    perceive(pinecrestSupport),
    decide(
      'retain',
      confidence,
      'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
      ['soc2-type-ii', 'dpa', 'w9'],
      [
        criterionMet(SOC2_CRITERION, 'Valid through 2026-09-30.'),
        criterionMet(DPA_CRITERION, 'Signed 2025-10-05.'),
        criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-18.'),
      ],
    ),
    act(pinecrestSupport, 'retain'),
    observe('retain', `Access retained. Next scheduled review ${due}.`, {
      type: 'scheduled-review',
      due,
    }),
  ]
}

function vantageChain(confidence: number, due: string): SeedEvent[] {
  return [
    perceive(vantagePayroll),
    decide(
      'retain',
      confidence,
      'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
      ['soc2-type-ii', 'dpa', 'w9'],
      [
        criterionMet(SOC2_CRITERION, 'Valid through 2027-01-15.'),
        criterionMet(DPA_CRITERION, 'Signed 2025-09-10.'),
        criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-05.'),
      ],
    ),
    act(vantagePayroll, 'retain'),
    observe('retain', `Access retained. Next scheduled review ${due}.`, {
      type: 'scheduled-review',
      due,
    }),
  ]
}

function solsticeChain(due: string): SeedEvent[] {
  return [
    perceive(solsticeWithDpa),
    decide(
      'retain',
      0.9,
      'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
      ['soc2-type-ii', 'dpa', 'w9'],
      [
        criterionMet(SOC2_CRITERION, 'Valid through 2026-10-31.'),
        criterionMet(DPA_CRITERION, 'Signed 2026-01-20.'),
        criterionMet(TAX_CRITERION, 'W-9 filed 2026-02-01.'),
      ],
    ),
    act(solsticeWithDpa, 'retain'),
    observe('retain', `Access retained. Next scheduled review ${due}.`, {
      type: 'scheduled-review',
      due,
    }),
  ]
}

function ferrousChain(due: string): SeedEvent[] {
  return [
    perceive(ferrousVendorScope),
    decide(
      'retain',
      0.9,
      'Vendor tier, with no access to customer data — the processor-tier SOC 2 and DPA requirements do not apply here. Tax documentation is the one requirement in scope and the W-9 is current.',
      ['soc2-type-ii', 'dpa', 'w9'],
      [
        criterionNotApplicable(
          SOC2_CRITERION,
          'Vendor tier — SOC 2 is only required for processor-tier access. A report is on file regardless.',
        ),
        criterionNotApplicable(
          DPA_CRITERION,
          'No customer data processed at this tier, so no DPA is required. One is on file regardless.',
        ),
        criterionMet(TAX_CRITERION, 'W-9 filed 2026-02-05.'),
      ],
    ),
    act(ferrousVendorScope, 'retain'),
    observe('retain', `Access retained. Next scheduled review ${due}.`, {
      type: 'scheduled-review',
      due,
    }),
  ]
}

function driftwoodStableChain(confidence: number, reasoning: string, due: string): SeedEvent[] {
  return [
    perceive(driftwoodStable),
    decide('retain', confidence, reasoning, ['soc2-type-ii', 'dpa', 'w9'], [
      criterionMet(SOC2_CRITERION, 'Valid through 2026-07-15.'),
      criterionMet(DPA_CRITERION, 'Signed 2025-06-01.'),
      criterionMet(TAX_CRITERION, 'W-9 filed 2026-01-15.'),
    ]),
    act(driftwoodStable, 'retain'),
    observe('retain', `Access retained. Next scheduled review ${due}.`, {
      type: 'scheduled-review',
      due,
    }),
  ]
}

// ---------------------------------------------------------------------------

export const HISTORICAL_RUNS: HistoricalRun[] = [
  {
    date: RUN_1_DATE,
    vendors: [
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.83,
          'Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.',
          '2024-08-15',
        ),
      },
    ],
  },
  {
    date: RUN_2_DATE,
    vendors: [
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.84,
          'Low-risk tier, no customer data or financial system access. W-9 and MSA remain current; SOC 2 not required at this tier.',
          '2024-12-01',
        ),
      },
    ],
  },
  {
    date: RUN_3_DATE,
    vendors: [
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.84,
          'Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.',
          '2025-03-15',
        ),
      },
    ],
  },
  {
    date: RUN_4_DATE,
    vendors: [
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.85,
          'Low-risk tier, no customer data or financial system access. W-9 and MSA remain current; SOC 2 not required at this tier.',
          '2025-07-01',
        ),
      },
      { ...cobaltFreight, chain: cobaltChain(0.9, '2025-07-01') },
    ],
  },
  {
    date: RUN_5_DATE,
    vendors: [
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.85,
          'Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.',
          '2025-10-15',
        ),
      },
      { ...cobaltFreight, chain: cobaltChain(0.91, '2025-10-15') },
      { ...pinecrestSupport, chain: pinecrestChain(0.87, '2025-10-15') },
    ],
  },
  {
    date: RUN_6_DATE,
    vendors: [
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.86,
          'Low-risk tier, no customer data or financial system access. W-9 and MSA remain current; SOC 2 not required at this tier.',
          '2026-02-16',
        ),
      },
      { ...cobaltFreight, chain: cobaltChain(0.92, '2026-02-16') },
      { ...pinecrestSupport, chain: pinecrestChain(0.88, '2026-02-16') },
      { ...vantagePayroll, chain: vantageChain(0.91, '2026-02-16') },
    ],
  },
  {
    date: RUN_7_DATE,
    vendors: [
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
        ...meridianRun7,
        chain: [
          perceive(meridianRun7),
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
          act(meridianRun7, 'retain'),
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
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.86,
          'Low-risk tier with no access to customer data or financial systems. SOC 2 is not required at this tier; W-9 and MSA are both current.',
          '2026-06-10',
        ),
      },
      { ...cobaltFreight, chain: cobaltChain(0.92, '2026-06-10') },
      { ...pinecrestSupport, chain: pinecrestChain(0.89, '2026-06-10') },
      { ...vantagePayroll, chain: vantageChain(0.92, '2026-06-10') },
      { ...solsticeCrm, chain: solsticeChain('2026-06-10') },
      { ...ferrousDistribution, chain: ferrousChain('2026-06-10') },
      {
        ...driftwoodStable,
        chain: driftwoodStableChain(
          0.9,
          'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
          '2026-06-10',
        ),
      },
    ],
  },
  {
    date: RUN_8_DATE,
    correction: meridianHistoricalCorrection,
    vendors: [
      {
        ...northwind,
        chain: [
          perceive(northwind),
          decide(
            'retain',
            0.93,
            'Vendor tier remains out of scope for SOC 2 and DPA — no access to customer data. Tax documentation is the one applicable requirement and the W-9 stays current. A SOC 2 Type II valid through 2027-02-28 and a signed DPA remain on file regardless.',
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
          observe('retain', `Access retained. Next scheduled review ${LAST_FOLLOW_UP_DUE}.`, {
            type: 'scheduled-review',
            due: LAST_FOLLOW_UP_DUE,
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
          observe('retain', `Access retained. Next scheduled review ${LAST_FOLLOW_UP_DUE}.`, {
            type: 'scheduled-review',
            due: LAST_FOLLOW_UP_DUE,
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
          observe('retain', `Access retained. Next scheduled review ${LAST_FOLLOW_UP_DUE}.`, {
            type: 'scheduled-review',
            due: LAST_FOLLOW_UP_DUE,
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
      {
        ...briarcliffEvents,
        chain: briarcliffChain(
          0.86,
          'Low-risk tier, no customer data or financial system access. W-9 and MSA remain current; SOC 2 not required at this tier.',
          LAST_FOLLOW_UP_DUE,
        ),
      },
      { ...cobaltFreight, chain: cobaltChain(0.93, LAST_FOLLOW_UP_DUE) },
      { ...pinecrestSupport, chain: pinecrestChain(0.9, LAST_FOLLOW_UP_DUE) },
      { ...vantagePayroll, chain: vantageChain(0.93, LAST_FOLLOW_UP_DUE) },
      { ...solsticeCrm, chain: solsticeChain(LAST_FOLLOW_UP_DUE) },
      { ...ferrousDistribution, chain: ferrousChain(LAST_FOLLOW_UP_DUE) },
      {
        ...driftwoodStable,
        chain: driftwoodStableChain(
          0.88,
          'Processor-tier requirements remain satisfied: SOC 2, DPA, and W-9 all current. SOC 2 renewal is due next month and already in motion.',
          LAST_FOLLOW_UP_DUE,
        ),
      },
      {
        ...halcyonStable,
        chain: [
          perceive(halcyonStable),
          decide(
            'retain',
            0.85,
            'Processor-tier requirements fully satisfied: current SOC 2, signed DPA, current W-9. No exceptions found.',
            ['soc2-type-ii', 'dpa', 'w9'],
            [
              criterionMet(SOC2_CRITERION, 'Valid through 2026-07-25.'),
              criterionMet(DPA_CRITERION, 'Signed 2025-08-01.'),
              criterionMet(TAX_CRITERION, 'W-9 filed 2026-02-01.'),
            ],
          ),
          act(halcyonStable, 'retain'),
          observe('retain', `Access retained. Next scheduled review ${LAST_FOLLOW_UP_DUE}.`, {
            type: 'scheduled-review',
            due: LAST_FOLLOW_UP_DUE,
          }),
        ],
      },
      {
        ...ledgerlineBeforeGrant,
        chain: [
          perceive(ledgerlineBeforeGrant),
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
          act(ledgerlineBeforeGrant, 'retain'),
          observe('retain', `Access retained. Next scheduled review ${LAST_FOLLOW_UP_DUE}.`, {
            type: 'scheduled-review',
            due: LAST_FOLLOW_UP_DUE,
          }),
        ],
      },
      {
        ...willowmerePromo,
        chain: [
          perceive(willowmerePromo),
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
              criterionMet(TAX_CRITERION, 'W-9 filed 2026-02-10.'),
            ],
          ),
          act(willowmerePromo, 'retain'),
          observe('retain', `Access retained. Next scheduled review ${LAST_FOLLOW_UP_DUE}.`, {
            type: 'scheduled-review',
            due: LAST_FOLLOW_UP_DUE,
          }),
        ],
      },
    ],
  },
]
