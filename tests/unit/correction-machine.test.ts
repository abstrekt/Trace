import { createActor } from 'xstate'
import { describe, expect, it, vi } from 'vitest'
import { classify, createCorrectionMachine } from '../../app/machines/correction'

function httpError(statusCode: number, statusMessage = 'nope') {
  return Object.assign(new Error(statusMessage), { statusCode, statusMessage })
}

function start(services: {
  submit?: () => Promise<unknown>
  refresh?: () => Promise<unknown>
}) {
  const machine = createCorrectionMachine({
    submit: services.submit ?? (async () => ({ ok: true })),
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
