# Open Decisions

Mirror resolved calls in root `decisions.md`.

## Blocking

Trace scope resolved — no blocking items.

## Stack

| # | Decision | Status |
| --- | --- | --- |
| 4 | Framework — Nuxt 3/4 + TypeScript | Resolved |
| 5 | Styling — Tailwind + Nuxt UI or custom | Resolved |
| 6 | State — XState + composables | Resolved |
| 7 | Database — Postgres (Neon) | Resolved |
| 8 | LLM provider | Resolved — deferred, no live call in MVP |
| 9 | Agent backend — fixtures for graph | Resolved |
| 10 | Deploy — Vercel or Netlify | Resolved |

## Resolved

Mirrors real entries in root `decisions.md` — only add a row here if it has a matching decisions.md entry.

| Decision | Resolution | Date |
| --- | --- | --- |
| Framework | Nuxt 3/4 + TypeScript + Nitro | 2026-08-03 |
| Product direction | **Trace** — agent execution debugger | 2026-08-04 |
| Review gate | Between Decide and Act — before the irreversible step, not after | 2026-08-04 |
| Gate engagement | Pauses on low agent confidence, not on action type | 2026-08-05 |
| Styling | Tailwind + Nuxt UI | 2026-08-04 |
| Database | Postgres (Neon) over in-memory/SQLite/document/streaming alternatives | 2026-08-04 |
| State | XState statechart over plain ref / reducer / Pinia | 2026-08-04 |
| LLM provider | Deferred — no live call in MVP, fixture-authored reasoning | 2026-08-04 |
| Deploy | Confirmed Vercel/Netlify + Neon, not Railway/Render | 2026-08-04 |
| Build sequencing | Walking skeleton, phase-based — not top-down or bottom-up | 2026-08-05 |
| Event lineage | Active path = `superseded_by IS NULL`; upstream shared, not copied; downstream cascades on correction | 2026-08-05 |
| ORM | Drizzle + drizzle-kit over Prisma / Kysely / raw SQL | 2026-08-05 |
| Motion | `@vueuse/motion`, transform-only presets (no opacity) over hand-rolled Transition+Tailwind | 2026-08-05 |
| Accessibility | Global color-token override, not per-component patches; opacity de-emphasis removed | 2026-08-05 |
| Status-tone consolidation | One `useStatusTone` composable + `StatusBadge` primitive, reversing the motion-pass's "cut" call | 2026-08-05 |
| Visual identity | Cobalt accent + Geist/Geist Mono, hairlines over shadows, two-tier radius — supersedes the earlier indigo/zinc/Inter call | 2026-08-05 |
| Shape-encoded status | Status carried by silhouette (StatusShape) as well as color — the chosen accessibility depth problem, over a chrome-focused restyle | 2026-08-05 |
| Dark mode | Toggle added and exposed; axe suite parameterized over both color modes, which caught and fixed a real opacity-fade contrast bug | 2026-08-05 |
| Zamp-inspired enhancements | Policy/criteria visibility, provenance-linked corrections (`disputedCriterion`), "Needs attention" product language, audit-trail JSON export — additional HITL trigger types (threshold/anomaly) deliberately not modeled | 2026-08-06 |
| Homepage restructure | Vendor worklist (not a run-history list) as the primary table; per-vendor history as a drill-in; 9-run seed (8 historical + live), all LLM-plausible; new single-vendor route reused across every run | 2026-08-06 |
| Operator language | Slugs/enums mapped to display text; evidence rendered as documents with inline citations; per-criterion `met`/`unmet`/`not-applicable` verdicts; identifiers demoted to tooltips, not deleted | 2026-08-06 |
| Test hardening | E2E back on parallel workers via a 15s expect timeout (cold-compile, not a DB race); `smoke.test.ts` deleted; accessibility matrix kept on evidence | 2026-08-06 |
| Fixture integrity | Fixture coherence enforced by invariants, not authoring care: citations must resolve to a real document, processor-scoped criteria are `not-applicable` below that tier, `disputedCriterion` must be a member of `CRITERIA`, and a closed run can't promise a date after the run that supersedes it | 2026-08-06 |
| Playwright E2E | Default `pnpm test:e2e` disabled (skip stub); specs kept, opt-in via `pnpm test:e2e:run` | 2026-08-06 |
| Un-run phases | Dimmed, inert placeholder nodes in the columns a chain never reached — a gate reads as a stopping point, not an empty canvas | 2026-08-06 |
| Attention queue | Four vendors at the gate, each for a structurally different reason (ignored mitigation / all-met-but-unsure / wrong tier classification / absent evidence); session holds `blocked` until the queue drains — reverses the earlier "exactly one vendor needs a human" invariant | 2026-08-06 |
| Vitest scope | Cut to five core files (`replay`, `graph`, `correction-machine`, `session-status`, `fixtures`) — supersedes the fixture-invariant and DB-immutability rows above | 2026-08-06 |
| Back navigation | Vendor view returns to the worklist at `/?vendor=<id>`; selection carried in the URL, run graph a separate action | 2026-08-06 |
| Browser automation | `agent-browser` CLI over Bash; Chrome MCP tools only for flows needing the user's logged-in session | 2026-08-06 |
| Vitest scope | Cut to 5 core files / 70 tests (replay, graph, correction-machine, session-status, trimmed fixtures); label/export/history/DB-integration tests deleted — supersedes **Fixture integrity** and the DB half of **Event lineage**'s test split | 2026-08-06 |
| Navigation | Vendor debug view returns to the worklist it is entered from, with the selection carried in `?vendor=` — not `/session/:id`, and not `router.back()` | 2026-08-06 |

Stack row 9 (agent backend — fixtures) has no standalone entry: it's covered inside **Product direction** (fixtures keep the demo deterministic) and **LLM provider** (no live call in MVP).
