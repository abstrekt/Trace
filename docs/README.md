# Trace — Internal Docs

## Index

| Doc | Purpose |
| --- | --- |
| [01-decisions-guide.md](./01-decisions-guide.md) | `decisions.md` format |
| [02-build-plan.md](./02-build-plan.md) | Trace execution plan |
| [03-open-decisions.md](./03-open-decisions.md) | Open choices |

Agent workflow: [`AGENTS.md`](../AGENTS.md) — single source of truth for both Cursor (reads it natively) and Claude Code (via root `CLAUDE.md`'s `@AGENTS.md` import). Skills: canonical at `.claude/skills/`, symlinked at `.cursor/skills/` for Cursor.

## Repo root

- `decisions.md` — engineering judgment log
- `README.md` — brief, architecture, setup, demo URL
