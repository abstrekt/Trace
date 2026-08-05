import { desc } from 'drizzle-orm'
import { useDb } from '../db'
import { sessions } from '../db/schema'
import { seedDemoWorkspace } from '../utils/seed'

/**
 * The demo's entry point: returns the newest session, seeding one if the
 * database is empty.
 *
 * This is what makes FR12 hold without a deploy-time step — a reviewer opening
 * a cold URL lands on a real blocked session rather than an empty workspace.
 *
 * Deliberately *not* `/api/sessions/current`: a static segment there collides
 * with `/api/sessions/:id`, and while Nitro resolves it at runtime, the typed
 * `$fetch` for a dynamic id then unions both routes' return shapes.
 */
export default defineEventHandler(async () => {
  const db = useDb()

  const [latest] = await db
    .select()
    .from(sessions)
    .orderBy(desc(sessions.createdAt))
    .limit(1)

  // No status here — it's derived from events, and the index only needs a
  // session to link into.
  if (latest) {
    return { id: latest.id, seeded: false }
  }

  // Seeds the whole workspace (today's live run plus two closed historical
  // ones), not just the session this endpoint links into — the homepage's
  // vendor-history panel needs Q1/Q2 to exist from the first cold visit too.
  const { current } = await seedDemoWorkspace(db)
  return { id: current.id, seeded: true }
})
