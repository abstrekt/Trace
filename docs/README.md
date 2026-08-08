# Trace — Internal Docs

## Index

| Doc | Purpose |
| --- | --- |
| [01-overview.md](./01-overview.md) | What Trace is, why, who for |
| [02-requirements.md](./02-requirements.md) | Scope, functional + non-functional requirements |
| [03-architecture.md](./03-architecture.md) | Event schema, API contract, replay mechanics |
| [04-decisions-guide.md](./04-decisions-guide.md) | `decisions.md` format |
| [05-build-plan.md](./05-build-plan.md) | Stack, repo layout, schedule |
| [06-open-decisions.md](./06-open-decisions.md) | Open choices |
| [07-challenge-agent.md](./07-challenge-agent.md) | The live-model challenge surface: request flow, system prompt rules, validators, known risks |

Agent workflow: [`AGENTS.md`](../AGENTS.md) — single source of truth for both Cursor (reads it natively) and Claude Code (via root `CLAUDE.md`'s `@AGENTS.md` import). Skills: canonical at `.claude/skills/`, symlinked at `.cursor/skills/` for Cursor.

## Repo root

- `decisions.md` — engineering judgment log
- `README.md` — brief, architecture, setup, demo URL
