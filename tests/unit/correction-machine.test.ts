import { createActor } from 'xstate'
import { describe, expect, it, vi } from 'vitest'
import { classify, createCorrectionMachine } from '../../app/machines/correction'
import type { SuggestedCorrection } from '../../shared/utils/challenge'

function httpError(statusCode: number, statusMessage = 'nope') {
  return Object.assign(new Error(statusMessage), { statusCode, statusMessage })
}

function start(services: {
  submit?: () => Promise<unknown>
  ask?: () => Promise<{ reply: string; suggestedCorrection: SuggestedCorrection | null }>
  refresh?: () => Promise<unknown>
}) {
  const machine = createCorrectionMachine({
    submit: services.submit ?? (async () => ({ ok: true })),
    ask: services.ask ?? (async () => ({ reply: 'I stand by it.', suggestedCorrection: null })),
    refresh: services.refresh ?? (async () => ({})),
  })
  const actor = createActor(machine, { input: { sessionId: 's1' } })
  actor.start()
  return actor
}

/** Drives the machine to the point of submitting. */
function submitWith(actor: ReturnType<typeof start>, reasoning = 'because') {
  actor.send({ type: 'EDIT', eventId: 'e1' })
  actor.send({ type: 'CHANGE', reasoning })
  actor.send({ type: 'SUBMIT' })
}

describe('classify', () => {
  it('maps status codes onto failure kinds', () => {
    expect(classify(httpError(400)).failure).toBe('rejected')
    expect(classify(httpError(409)).failure).toBe('conflict')
    expect(classify(httpError(404)).failure).toBe('notFound')
    expect(classify(new Error('offline')).failure).toBe('failed')
  })

  it('keeps the server’s message', () => {
    expect(classify(httpError(409, 'already superseded')).message).toBe(
      'already superseded',
    )
  })
})

describe('correction machine — happy path', () => {
  it('starts idle and only enters editing on EDIT', () => {
    const actor = start({})
    expect(actor.getSnapshot().value).toBe('idle')

    actor.send({ type: 'SUBMIT' })
    expect(actor.getSnapshot().value).toBe('idle')

    actor.send({ type: 'EDIT', eventId: 'e1' })
    expect(actor.getSnapshot().value).toBe('editing')
    expect(actor.getSnapshot().context.eventId).toBe('e1')
  })

  it('refuses to submit empty reasoning', () => {
    const actor = start({})
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CHANGE', reasoning: '   ' })
    actor.send({ type: 'SUBMIT' })

    expect(actor.getSnapshot().value).toBe('editing')
  })

  it('submits, refreshes, and returns to idle', async () => {
    const refresh = vi.fn(async () => ({}))
    const actor = start({ refresh })
    submitWith(actor)

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe('idle'))
    expect(refresh).toHaveBeenCalledOnce()
    // Selection and draft are cleared for the next correction.
    expect(actor.getSnapshot().context.eventId).toBeNull()
    expect(actor.getSnapshot().context.reasoning).toBe('')
  })

  it('CANCEL abandons the draft', () => {
    const actor = start({})
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CHANGE', reasoning: 'half-written' })
    actor.send({ type: 'CANCEL' })

    expect(actor.getSnapshot().value).toBe('idle')
    expect(actor.getSnapshot().context.reasoning).toBe('')
  })

  it('CHANGE carries disputedCriterion through to submit', async () => {
    const submit = vi.fn(async () => ({ ok: true }))
    const actor = start({ submit })
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CHANGE', reasoning: 'because', disputedCriterion: 'Signed DPA required' })
    expect(actor.getSnapshot().context.disputedCriterion).toBe('Signed DPA required')

    actor.send({ type: 'SUBMIT' })
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ disputedCriterion: 'Signed DPA required' }),
    )
  })

  it('a CHANGE that only sets reasoning does not clobber an already-picked criterion', () => {
    const actor = start({})
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CHANGE', reasoning: 'first', disputedCriterion: 'Signed DPA required' })
    actor.send({ type: 'CHANGE', reasoning: 'first draft' })

    expect(actor.getSnapshot().context.reasoning).toBe('first draft')
    expect(actor.getSnapshot().context.disputedCriterion).toBe('Signed DPA required')
  })

  // Three controls in the form fire CHANGE independently — the criterion
  // select, the textarea and the citation chips. Whichever moves last must
  // not blank the other two.
  it('CHANGE merges cited documents and survives an unrelated CHANGE', async () => {
    const submit = vi.fn(async () => ({ ok: true }))
    const actor = start({ submit })
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CHANGE', reasoning: 'because', evidenceRefs: ['security-attestation'] })
    expect(actor.getSnapshot().context.evidenceRefs).toEqual(['security-attestation'])

    actor.send({ type: 'CHANGE', reasoning: 'because, in detail' })
    expect(actor.getSnapshot().context.evidenceRefs).toEqual(['security-attestation'])

    actor.send({ type: 'SUBMIT' })
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ evidenceRefs: ['security-attestation'] }),
    )
  })

  it('EDIT on a new event starts with no citations carried over', () => {
    const actor = start({})
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CHANGE', reasoning: 'x', evidenceRefs: ['dpa'] })
    actor.send({ type: 'CANCEL' })
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([])

    actor.send({ type: 'EDIT', eventId: 'e2' })
    expect(actor.getSnapshot().context.evidenceRefs).toEqual([])
  })

  it('CANCEL also resets disputedCriterion', () => {
    const actor = start({})
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CHANGE', reasoning: 'x', disputedCriterion: 'Signed DPA required' })
    actor.send({ type: 'CANCEL' })

    expect(actor.getSnapshot().context.disputedCriterion).toBe('')
  })
})

describe('correction machine — failure branches', () => {
  it.each([
    [400, 'rejected'],
    [409, 'conflict'],
    [404, 'notFound'],
  ])('routes %i to its own state', async (code, expected) => {
    const actor = start({
      submit: async () => {
        throw httpError(code, `error ${code}`)
      },
    })
    submitWith(actor)

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe(expected))
    expect(actor.getSnapshot().context.message).toBe(`error ${code}`)
  })

  it('routes a network error to failed', async () => {
    const actor = start({
      submit: async () => {
        throw new Error('offline')
      },
    })
    submitWith(actor)

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe('failed'))
  })

  it('a rejection can be edited and resubmitted', async () => {
    const actor = start({
      submit: async () => {
        throw httpError(400)
      },
    })
    submitWith(actor)
    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe('rejected'))

    actor.send({ type: 'RETRY' })
    expect(actor.getSnapshot().value).toBe('editing')
  })

  it('a conflict cannot be retried — resubmitting the same event is futile', async () => {
    const actor = start({
      submit: async () => {
        throw httpError(409)
      },
    })
    submitWith(actor)
    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe('conflict'))

    actor.send({ type: 'RETRY' })
    expect(actor.getSnapshot().value).toBe('conflict')

    actor.send({ type: 'DISMISS' })
    expect(actor.getSnapshot().value).toBe('idle')
  })

  it('surfaces a failed refresh without pretending the correction was lost', async () => {
    const actor = start({
      refresh: async () => {
        throw new Error('network')
      },
    })
    submitWith(actor)

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe('failed'))
    expect(actor.getSnapshot().context.message).toMatch(/saved/i)
  })
})

describe('correction machine — challenge thread', () => {
  const proposal: SuggestedCorrection = {
    recommendation: 'retain',
    reasoning: 'Interim attestation covers the gap.',
    disputedCriterion: 'Current SOC 2 Type II required for processor-tier access',
    evidenceRefs: ['security-attestation'],
  }

  it('opens a thread on DISCUSS and sends the operator’s turn', async () => {
    const actor = start({})
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    expect(actor.getSnapshot().matches({ discussing: 'ready' })).toBe(true)

    actor.send({ type: 'MESSAGE', content: 'Why revoke?' })
    expect(actor.getSnapshot().matches({ discussing: 'asking' })).toBe(true)
    expect(actor.getSnapshot().context.thread).toEqual([
      { role: 'operator', content: 'Why revoke?' },
    ])

    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: 'ready' })).toBe(true),
    )
    expect(actor.getSnapshot().context.thread.map((m) => m.role)).toEqual([
      'operator',
      'agent',
    ])
  })

  it('keeps the thread when a turn fails, so it can be retried', async () => {
    // The distinction the nested state exists for: a failed *turn* is not a
    // failed *correction*. Losing the conversation to a rate limit would make
    // the operator retype an argument they already made.
    const actor = start({
      ask: async () => {
        throw httpError(429, 'Rate limited by the model provider.')
      },
    })
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    actor.send({ type: 'MESSAGE', content: 'Why revoke?' })

    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: 'ready' })).toBe(true),
    )
    expect(actor.getSnapshot().context.threadError).toMatch(/rate limited/i)
    expect(actor.getSnapshot().context.thread).toHaveLength(1)

    actor.send({ type: 'MESSAGE', content: 'Try again' })
    expect(actor.getSnapshot().context.threadError).toBe('')
  })

  it('carries an accepted proposal into the form, every field editable', async () => {
    const actor = start({
      ask: async () => ({ reply: 'You are right.', suggestedCorrection: proposal }),
    })
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    actor.send({ type: 'MESSAGE', content: 'You ignored the attestation.' })
    await vi.waitFor(() => expect(actor.getSnapshot().context.suggestion).not.toBeNull())

    actor.send({ type: 'ACCEPT_PROPOSAL' })
    const { value, context } = actor.getSnapshot()
    expect(value).toBe('editing')
    expect(context.reasoning).toBe(proposal.reasoning)
    expect(context.recommendation).toBe('retain')
    expect(context.disputedCriterion).toBe(proposal.disputedCriterion)
    expect(context.evidenceRefs).toEqual(['security-attestation'])
  })

  it('refuses to accept a proposal the agent never made', async () => {
    const actor = start({})
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    actor.send({ type: 'MESSAGE', content: 'Why revoke?' })
    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: 'ready' })).toBe(true),
    )

    actor.send({ type: 'ACCEPT_PROPOSAL' })
    expect(actor.getSnapshot().matches({ discussing: 'ready' })).toBe(true)
  })

  it('drops a stale proposal when the operator asks something new', async () => {
    // A concession made against an earlier turn must not sit on screen looking
    // like an answer to the question just asked.
    const actor = start({
      ask: async () => ({ reply: 'You are right.', suggestedCorrection: proposal }),
    })
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    actor.send({ type: 'MESSAGE', content: 'first' })
    await vi.waitFor(() => expect(actor.getSnapshot().context.suggestion).not.toBeNull())

    actor.send({ type: 'MESSAGE', content: 'second' })
    expect(actor.getSnapshot().context.suggestion).toBeNull()
  })

  it('lets the operator skip the conversation entirely', () => {
    const actor = start({})
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    actor.send({ type: 'SKIP_TO_FORM' })
    expect(actor.getSnapshot().value).toBe('editing')
  })

  it('backing out of the form returns to the conversation, not to nothing', async () => {
    const actor = start({})
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    actor.send({ type: 'MESSAGE', content: 'Why revoke?' })
    await vi.waitFor(() =>
      expect(actor.getSnapshot().matches({ discussing: 'ready' })).toBe(true),
    )
    actor.send({ type: 'SKIP_TO_FORM' })

    actor.send({ type: 'CANCEL' })
    expect(actor.getSnapshot().matches({ discussing: 'ready' })).toBe(true)
    expect(actor.getSnapshot().context.thread).toHaveLength(2)
  })

  it('still cancels to idle when there was no conversation', () => {
    const actor = start({})
    actor.send({ type: 'EDIT', eventId: 'e1' })
    actor.send({ type: 'CANCEL' })
    expect(actor.getSnapshot().value).toBe('idle')
  })

  it('clears the thread once the correction lands', async () => {
    const actor = start({
      ask: async () => ({ reply: 'You are right.', suggestedCorrection: proposal }),
    })
    actor.send({ type: 'DISCUSS', eventId: 'e1' })
    actor.send({ type: 'MESSAGE', content: 'You ignored the attestation.' })
    await vi.waitFor(() => expect(actor.getSnapshot().context.suggestion).not.toBeNull())
    actor.send({ type: 'ACCEPT_PROPOSAL' })
    actor.send({ type: 'SUBMIT' })

    await vi.waitFor(() => expect(actor.getSnapshot().value).toBe('idle'))
    expect(actor.getSnapshot().context.thread).toEqual([])
    expect(actor.getSnapshot().context.suggestion).toBeNull()
  })
})
