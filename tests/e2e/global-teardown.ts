import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

/**
 * Restores the canonical demo workspace after an E2E run.
 *
 * The specs deliberately create their own sessions (`POST /api/sessions`) so
 * they don't correct events out from under each other — but they run against
 * the same database `pnpm dev` serves, and nothing in an append-only schema
 * removes them afterwards. Left alone they accumulate: every stray run shows
 * up in the homepage's vendor-history panel as another quarterly audit,
 * because that is exactly what a session row means.
 *
 * Reuses `scripts/seed.ts` rather than reimplementing the cleanup, so there's
 * one definition of "the canonical workspace" to keep correct. That script
 * deletes before it seeds, which is what makes this a reset and not another
 * duplicate.
 *
 * Runs regardless of whether the suite passed — a failing run leaves just as
 * many extra sessions behind as a passing one.
 */
export default function globalTeardown() {
  const root = resolve(import.meta.dirname, '../..')

  const result = spawnSync(
    'pnpm',
    ['exec', 'tsx', '--env-file-if-exists=.env', 'scripts/seed.ts'],
    { cwd: root, stdio: 'inherit', shell: false },
  )

  // Don't fail the run over cleanup — the test results are the signal, and a
  // teardown failure here is recoverable by hand with `pnpm db:seed`.
  if (result.status !== 0) {
    console.warn('\nE2E teardown: database reset failed. Run `pnpm db:seed` to restore the demo workspace.')
  }
}
