import { buildSessionEvents } from '../../fixtures/orchestrator'
import { agentEvents, sessions } from '../db/schema'
import type { Session } from '../db/schema'

type Db = {
  transaction: <T>(fn: (tx: any) => Promise<T>) => Promise<T>
}

/**
 * Creates a session pre-parked at the blocked state, with all five vendors
 * seeded from the fixtures.
 *
 * Takes the db instance as a parameter so the API route, the standalone seed
 * script, and tests can all share one implementation.
 */
export async function seedSession(db: Db): Promise<Session> {
  return await db.transaction(async (tx) => {
    const [session] = await tx.insert(sessions).values({ status: 'blocked' }).returning()
    if (!session) {
      throw new Error('Session insert returned no row')
    }

    await tx.insert(agentEvents).values(buildSessionEvents(session.id))

    return session as Session
  })
}
