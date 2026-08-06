import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from '../server/db/schema'
import { agentEvents, sessions } from '../server/db/schema'
import { seedDemoWorkspace } from '../server/utils/seed'
import { deriveSessionStatus } from '../shared/utils/session'

/**
 * Resets the database to the canonical demo workspace: today's live session
 * plus every closed historical run in `fixtures/history.ts`.
 *
 * Truncates first, so running it twice leaves exactly this workspace rather
 * than accumulating duplicates — that's what makes the demo repeatable.
 *
 * The deployed app doesn't need this: `/api/demo-session` seeds on first
 * visit. This is for local resets and for putting a known state in place
 * before a demo.
 */
const DATABASE_URL = process.env.DATABASE_URL

if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env and run `pnpm db:up`.')
  process.exit(1)
}

const client = postgres(DATABASE_URL, { max: 1 })
const db = drizzle(client, { schema })

try {
  // agent_events cascades from sessions, but delete explicitly so the intent
  // is obvious and the order doesn't depend on the FK config.
  await db.delete(agentEvents)
  await db.delete(sessions)

  const { current, historical } = await seedDemoWorkspace(db)

  const events = await db.select().from(agentEvents)
  const blocked = events.filter((e) => e.phase === 'decide' && e.status === 'blocked')
  const currentEvents = events.filter((e) => e.sessionId === current.id)

  console.log(
    `Seeded workspace: current ${current.id}, ${historical.length} historical runs (${historical.map((s) => s.id).join(', ')})`,
  )
  console.log(`  status (current): ${deriveSessionStatus(currentEvents as never)}`)
  console.log(`  events (total):   ${events.length}`)
  console.log(`  blocked (total):  ${blocked.length} (${blocked.map((e) => e.vendorId).join(', ')})`)
} catch (error) {
  console.error('Seed failed:', error)
  process.exitCode = 1
} finally {
  await client.end()
}
