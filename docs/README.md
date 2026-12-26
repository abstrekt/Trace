# Trace — Internal Docs

Reference material behind the root [`README.md`](../README.md), which is the
product-facing entry point. Read `01` for the framing, `03` for how the event log
and replay actually work, and `07` for the one surface a live model touches; the
rest are consulted as needed.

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
| [08-guide.md](./08-guide.md) | The long README: how it works, tour, demo flows, testing, deployment, configuration |

Agent workflow: [`AGENTS.md`](../AGENTS.md) — single source of truth for both Cursor (reads it natively) and Claude Code (via root `CLAUDE.md`'s `@AGENTS.md` import). Skills: canonical at `.claude/skills/`, symlinked at `.cursor/skills/` for Cursor.

## Repo root

- `decisions.md` — engineering judgment log, chronological, with a grouped index at the top
- `README.md` — what Trace is, a picture, setup and links; the long version is `docs/08-guide.md`
