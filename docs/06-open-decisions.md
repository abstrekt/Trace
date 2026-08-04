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
| Styling | Tailwind + Nuxt UI | 2026-08-04 |
| Database | Postgres (Neon) over in-memory/SQLite/document/streaming alternatives | 2026-08-04 |
| State | XState statechart over plain ref / reducer / Pinia | 2026-08-04 |
| LLM provider | Deferred — no live call in MVP, fixture-authored reasoning | 2026-08-04 |
| Deploy | Confirmed Vercel/Netlify + Neon, not Railway/Render | 2026-08-04 |
| Build sequencing | Walking skeleton, phase-based — not top-down or bottom-up | 2026-08-05 |
| Agent backend | Fixtures for graph structure | 2026-08-04 |
| Doc sync + curate skills | Skills + always-on rules | 2026-08-03 |
| Agent instructions, dual-tool | AGENTS.md single source; skills symlinked `.claude/` ↔ `.cursor/` | 2026-08-04 |
