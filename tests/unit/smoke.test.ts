import { describe, expect, it } from 'vitest'
import { agentEvents, sessions } from '../../server/db/schema'

/**
 * Phase 0 smoke test: proves the test harness runs and the schema module
 * imports cleanly. Real coverage of the fork/supersede mechanic lands in
 * Phase 2 (`replay.test.ts`).
 */
describe('phase 0 foundation', () => {
  it('exposes the two event-sourced tables', () => {
    expect(sessions).toBeDefined()
    expect(agentEvents).toBeDefined()
  })

  it('models branch lineage on agent_events', () => {
    const columns = Object.keys(agentEvents)
    expect(columns).toContain('branchId')
    expect(columns).toContain('forkedFrom')
    expect(columns).toContain('supersededBy')
  })
})
