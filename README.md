# <img width="36" height="36" alt="" src="https://github.com/user-attachments/assets/3ce9e03c-3c4c-48f4-9741-4d4a400e7594" /> Trace

**An execution debugger for AI agents.**

[![Trace's execution graph: each vendor is a lane of Perceive, Decide, Act and Observe steps, four decisions wait for review, and the side panel shows why the agent wants to revoke access](docs/images/graph.png)](https://trace-one-mauve.vercel.app)

Trace shows what an agent decided and the evidence behind it, as a live graph. Where the agent is unsure, it stops before the irreversible action, and you can argue with it or correct it. The run then replays from that exact checkpoint, with the original kept beside it.

**[▶ Live demo](https://trace-one-mauve.vercel.app)** · [Three-minute tour](./docs/08-guide.md#three-minute-tour) · [Local setup](#local-setup) · [How it works](./docs/08-guide.md#how-it-works) · [Engineering decisions](./decisions.md)

## Local setup

**Prerequisites:** Node 20.19+ (`engines` in `package.json`; production builds on 22), pnpm, Docker.

```bash
pnpm setup   # copies .env, starts Postgres, applies the schema, seeds the demo
pnpm dev
```

Open [http://localhost:4000](http://localhost:4000). The worklist opens on the first of four blocked cases, each stopped at the review gate for a different reason. **Debug this run** on any row opens the execution graph framed on that vendor's lane — the same destination as the **Graph** toggle, superseded branches included.

To run the [challenge flows](./docs/08-guide.md#demo-flows) locally, add a `GROQ_API_KEY` to `.env` ([get a key](https://console.groq.com/keys)). Without one, the step detail says so in place of the thread and offers **Correct this decision** instead; everything else — correcting, forking, replaying, compensating — works exactly as it does with a key.

| Command | Purpose |
|---------|---------|
| `pnpm dev` | Dev server on port 4000 |
| `pnpm test` | Vitest unit tests |
| `pnpm test:watch` | The same suite in watch mode |
| `pnpm typecheck:logic` | Typecheck everything that is not a Vue SFC (~1s; this is what CI runs) |
| `pnpm typecheck` | Full `vue-tsc` pass, SFC templates included |
| `pnpm format` / `pnpm format:check` | Prettier over the repo — `.prettierrc.json` is the whole style guide, and `format:check` gates the deploy |
| `pnpm db:up` / `pnpm db:down` | Start or stop the local Postgres container |
| `pnpm db:seed` | Reset demo data (delete and reseed) |
| `pnpm db:reset` | Alias for `db:seed`. Use after ad-hoc `POST /api/sessions` calls leave extra runs behind |
| `pnpm db:fresh` | Wipe the Postgres volume and reseed from scratch |
| `pnpm db:studio` | Open Drizzle Studio |

## Documentation

| Document | What it covers |
|---|---|
| [`docs/08-guide.md`](./docs/08-guide.md) | How it works, the tour, demo flows, testing, deployment, configuration, repository layout |
| [`decisions.md`](./decisions.md) | The engineering judgment log — what was chosen, what was rejected, and why. Grouped index at the top |
| [`docs/01-overview.md`](./docs/01-overview.md) | What Trace is, why this shape rather than a chat log, who it is for |
| [`docs/02-requirements.md`](./docs/02-requirements.md) | Scope in and out, functional and non-functional requirements |
| [`docs/03-architecture.md`](./docs/03-architecture.md) | Event schema, API contract, replay and compensation mechanics, lineage drawing |
| [`docs/05-build-plan.md`](./docs/05-build-plan.md) | Stack rationale, repo layout, phase sequencing |
| [`docs/07-challenge-agent.md`](./docs/07-challenge-agent.md) | The one live-model surface: request flow, prompt rules, validators, accepted risks |
| [`AGENTS.md`](./AGENTS.md) | Working agreement for AI coding tools on this repo |

Two internal process documents — the `decisions.md` format guide and the resolved-decision ledger the log is mirrored into — are indexed in [`docs/README.md`](./docs/README.md).

## Decisions

[`decisions.md`](./decisions.md) is the running log of the calls made while building this: the decision, the alternatives seriously considered, the reasoning including the tradeoff accepted, and what was deliberately cut. It is grouped by theme at the top and chronological below, and an entry that supersedes an earlier one says which and why — including the several places where a later pass reversed an earlier call.
