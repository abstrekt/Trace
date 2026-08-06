import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  actorLabel,
  confidenceLabel,
  criteriaSummary,
  criterionStatusIcon,
  criterionStatusLabel,
  criterionStatusTone,
  documentDate,
  documentLabel,
  documentStatusLabel,
  documentStatusTone,
  formatDay,
  formatTimestamp,
  listPhrase,
  policyLabel,
  recommendationLabel,
  recommendationSentence,
  scopeLabel,
  tierLabel,
} from '../../shared/utils/labels'

/**
 * `shared/utils/labels.ts` has no dedicated test file — these helpers back
 * every label rendered on the homepage and debugger, so a wording or
 * date-math regression here is silent everywhere it's used.
 */

describe('formatDay', () => {
  it('renders D-Mon-YYYY with no zero-padding on the day', () => {
    expect(formatDay(new Date(Date.UTC(2026, 7, 9)))).toBe('9-Aug-2026')
  })

  it('does not pad a double-digit day either', () => {
    expect(formatDay(new Date(Date.UTC(2026, 0, 31)))).toBe('31-Jan-2026')
  })

  it('accepts an ISO date string', () => {
    expect(formatDay('2026-08-09')).toBe('9-Aug-2026')
  })

  // formatDay reads UTC getters, not local ones — the host machine's own
  // timezone must never change what a stored instant renders as.
  describe('is UTC-based regardless of host timezone', () => {
    const originalTz = process.env.TZ

    beforeEach(() => {
      // UTC-5: a naive local read of a Jan-1-just-after-midnight-UTC instant
      // would land on Dec 31.
      process.env.TZ = 'America/New_York'
    })

    afterEach(() => {
      process.env.TZ = originalTz
    })

    it('keeps the UTC day even when local time falls on the previous day', () => {
      expect(formatDay('2026-01-01T02:00:00Z')).toBe('1-Jan-2026')
    })
  })

  it('falls back to an em dash for null', () => {
    expect(formatDay(null)).toBe('—')
  })

  it('falls back to an em dash for undefined', () => {
    expect(formatDay(undefined)).toBe('—')
  })

  it('falls back to an em dash for an empty string', () => {
    expect(formatDay('')).toBe('—')
  })

  it('falls back to an em dash for an unparsable date string', () => {
    expect(formatDay('not-a-date')).toBe('—')
  })
})

describe('formatTimestamp', () => {
  it('appends UTC hours:minutes, zero-padded, after the formatDay date', () => {
    expect(formatTimestamp(new Date(Date.UTC(2026, 7, 9, 3, 5)))).toBe('9-Aug-2026, 03:05 UTC')
  })

  it('zero-pads both hour and minute independently', () => {
    expect(formatTimestamp(new Date(Date.UTC(2026, 0, 1, 0, 0)))).toBe('1-Jan-2026, 00:00 UTC')
    expect(formatTimestamp(new Date(Date.UTC(2026, 0, 1, 23, 59)))).toBe('1-Jan-2026, 23:59 UTC')
  })

  describe('is UTC-based regardless of host timezone', () => {
    const originalTz = process.env.TZ

    beforeEach(() => {
      // UTC+14: a naive local read would push both the clock time and the
      // calendar day forward a full day from the stored UTC instant.
      process.env.TZ = 'Pacific/Kiritimati'
    })

    afterEach(() => {
      process.env.TZ = originalTz
    })

    it('keeps the UTC date and clock time', () => {
      expect(formatTimestamp('2026-08-09T23:05:00Z')).toBe('9-Aug-2026, 23:05 UTC')
    })
  })

  it('falls back to an em dash for an invalid value', () => {
    expect(formatTimestamp('not-a-date')).toBe('—')
  })
})

describe('criteriaSummary', () => {
  it('0 unmet, 1 applicable: singular "only applicable requirement"', () => {
    expect(criteriaSummary([{ status: 'met' }])).toBe('The only applicable requirement is met')
  })

  it('0 unmet, N applicable: "All N applicable requirements met"', () => {
    expect(
      criteriaSummary([{ status: 'met' }, { status: 'met' }, { status: 'met' }]),
    ).toBe('All 3 applicable requirements met')
  })

  it('N unmet, 1 applicable: singular noun even though N unmet', () => {
    expect(criteriaSummary([{ status: 'unmet' }])).toBe('1 of 1 applicable requirement not met')
  })

  it('N unmet, M applicable (M > 1): plural noun', () => {
    expect(
      criteriaSummary([{ status: 'unmet' }, { status: 'unmet' }, { status: 'met' }]),
    ).toBe('2 of 3 applicable requirements not met')
  })

  it('excludes not-applicable results from the applicable count, but not from consideration', () => {
    expect(
      criteriaSummary([
        { status: 'unmet' },
        { status: 'met' },
        { status: 'not-applicable' },
        { status: 'not-applicable' },
      ]),
    ).toBe('1 of 2 applicable requirements not met')
  })

  it('treats an all-not-applicable list as 0 unmet of 0 applicable (plural branch)', () => {
    expect(criteriaSummary([{ status: 'not-applicable' }])).toBe(
      'All 0 applicable requirements met',
    )
  })
})

describe('recommendationLabel', () => {
  it('maps known recommendations', () => {
    expect(recommendationLabel('retain')).toBe('Retain access')
    expect(recommendationLabel('revoke')).toBe('Revoke access')
  })

  it('titleizes an unknown recommendation as a fallback', () => {
    expect(recommendationLabel('escalate-to-legal')).toBe('Escalate to legal')
  })
})

describe('tierLabel', () => {
  it('maps known tiers', () => {
    expect(tierLabel('processor')).toBe('Processor tier')
    expect(tierLabel('vendor')).toBe('Vendor tier')
    expect(tierLabel('low-risk')).toBe('Low-risk tier')
  })

  it('titleizes an unknown tier as a fallback', () => {
    expect(tierLabel('enterprise')).toBe('Enterprise')
  })
})

describe('scopeLabel', () => {
  it('maps known scopes to hand-written phrases', () => {
    expect(scopeLabel('customer-pii')).toBe('customer PII')
    expect(scopeLabel('billing-exports')).toBe('billing exports')
  })

  it('falls back to a de-kebabed, non-titleized string for an unknown scope', () => {
    expect(scopeLabel('new-fancy-scope')).toBe('new fancy scope')
  })
})

describe('documentLabel', () => {
  it('maps known document types', () => {
    expect(documentLabel('soc2-type-ii')).toBe('SOC 2 Type II report')
    expect(documentLabel('w9')).toBe('W-9 tax form')
  })

  it('titleizes an unknown document type as a fallback', () => {
    expect(documentLabel('background-check')).toBe('Background check')
  })
})

describe('documentStatusLabel / documentStatusTone', () => {
  it('labels known statuses', () => {
    expect(documentStatusLabel('current')).toBe('Current')
    expect(documentStatusLabel('expired')).toBe('Expired')
    expect(documentStatusLabel('signed')).toBe('Signed')
  })

  it('titleizes an unknown status as a fallback', () => {
    expect(documentStatusLabel('pending-signature')).toBe('Pending signature')
  })

  it('gives expired documents the error tone', () => {
    expect(documentStatusTone('expired')).toBe('text-error')
  })

  it('gives every other status (including unknown ones) the muted tone', () => {
    expect(documentStatusTone('current')).toBe('text-muted')
    expect(documentStatusTone('signed')).toBe('text-muted')
    expect(documentStatusTone('pending-signature')).toBe('text-muted')
  })
})

describe('criterionStatusLabel / criterionStatusTone / criterionStatusIcon', () => {
  it('labels the three known statuses', () => {
    expect(criterionStatusLabel('met')).toBe('Met')
    expect(criterionStatusLabel('unmet')).toBe('Not met')
    expect(criterionStatusLabel('not-applicable')).toBe('N/A')
  })

  it('titleizes an unknown status as a fallback', () => {
    expect(criterionStatusLabel('waived')).toBe('Waived')
  })

  it('tones unmet as error and met as success', () => {
    expect(criterionStatusTone('unmet')).toBe('text-error')
    expect(criterionStatusTone('met')).toBe('text-success')
  })

  it('tones not-applicable and any unknown status as muted, never dimmed', () => {
    expect(criterionStatusTone('not-applicable')).toBe('text-muted')
    expect(criterionStatusTone('waived')).toBe('text-muted')
  })

  it('icons each status distinctly', () => {
    expect(criterionStatusIcon('unmet')).toBe('i-lucide-circle-x')
    expect(criterionStatusIcon('met')).toBe('i-lucide-circle-check')
    expect(criterionStatusIcon('not-applicable')).toBe('i-lucide-circle-minus')
    // Unknown statuses fall back to the not-applicable icon rather than a
    // missing icon name.
    expect(criterionStatusIcon('waived')).toBe('i-lucide-circle-minus')
  })
})

describe('listPhrase', () => {
  it('returns an empty string for no items', () => {
    expect(listPhrase([])).toBe('')
  })

  it('returns the item itself for a single item', () => {
    expect(listPhrase(['customer PII'])).toBe('customer PII')
  })

  it('joins two items with "and", no comma', () => {
    expect(listPhrase(['customer PII', 'billing exports'])).toBe('customer PII and billing exports')
  })

  it('joins three+ items with commas and a final "and"', () => {
    expect(listPhrase(['a', 'b', 'c'])).toBe('a, b and c')
  })
})

describe('recommendationSentence', () => {
  it('attaches the scope list to the recommendation verb', () => {
    expect(recommendationSentence('revoke', ['customer-pii', 'billing-exports'])).toBe(
      'Revoke access to customer PII and billing exports',
    )
  })

  it('returns the bare action when no scopes are given', () => {
    expect(recommendationSentence('retain')).toBe('Retain access')
    expect(recommendationSentence('retain', [])).toBe('Retain access')
  })
})

describe('confidenceLabel', () => {
  it('bands high confidence at >= 0.9', () => {
    expect(confidenceLabel(0.9)).toBe('High confidence · 90%')
    expect(confidenceLabel(0.95)).toBe('High confidence · 95%')
  })

  it('bands moderate confidence at >= 0.75 and < 0.9', () => {
    expect(confidenceLabel(0.75)).toBe('Moderate confidence · 75%')
    expect(confidenceLabel(0.89)).toBe('Moderate confidence · 89%')
  })

  it('bands low confidence below 0.75', () => {
    expect(confidenceLabel(0.61)).toBe('Low confidence · 61%')
    expect(confidenceLabel(0)).toBe('Low confidence · 0%')
  })

  it('rounds the percentage', () => {
    expect(confidenceLabel(0.606)).toBe('Low confidence · 61%')
  })
})

describe('actorLabel', () => {
  it('maps known actors', () => {
    expect(actorLabel('agent')).toBe('Agent')
    expect(actorLabel('human')).toBe('Operator')
  })

  it('titleizes an unknown actor as a fallback', () => {
    expect(actorLabel('system-job')).toBe('System job')
  })
})

describe('policyLabel', () => {
  it('titleizes the policy slug', () => {
    expect(policyLabel('processor-tier-review')).toBe('Processor tier review')
  })
})

describe('documentDate', () => {
  it('prefers expiredOn, prefixed "Expired"', () => {
    expect(documentDate({ expiredOn: '2026-05-31', expiresOn: '2026-06-01' })).toBe(
      'Expired 31-May-2026',
    )
  })

  it('falls back to expiresOn, prefixed "Valid through"', () => {
    expect(documentDate({ expiresOn: '2026-06-01' })).toBe('Valid through 1-Jun-2026')
  })

  it('falls back to signedOn, prefixed "Signed"', () => {
    expect(documentDate({ signedOn: '2026-06-04' })).toBe('Signed 4-Jun-2026')
  })

  it('falls back to filedOn, prefixed "Filed"', () => {
    expect(documentDate({ filedOn: '2026-04-15' })).toBe('Filed 15-Apr-2026')
  })

  it('falls back to completedOn, prefixed "Completed"', () => {
    expect(documentDate({ completedOn: '2026-03-01' })).toBe('Completed 1-Mar-2026')
  })

  it('returns null when the document carries no recognised date field', () => {
    expect(documentDate({ type: 'w9' })).toBeNull()
  })
})
