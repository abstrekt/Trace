import { useDb } from '../../db'
import { seedSession } from '../../utils/seed'

/**
 * Creates a fresh session pre-parked at the blocked state, seeded with all
 * five vendors.
 */
export default defineEventHandler(async () => {
  const session = await seedSession(useDb())
  return { id: session.id, status: session.status }
})
