# Trace

AI agents that take real actions — revoking access, approving payments, escalating a case — are only trustworthy if the person supervising them can see *why* the agent did what it did, and correct it without starting over. A chat transcript doesn't give you that: it's a stream of text, not a structure you can inspect or fork from.

Trace makes an agent's execution structural instead of conversational. Each unit of work runs through a **Perceive → Decide → Act → Observe** loop, rendered as a live graph rather than a chat log. When the agent gets a step wrong, the operator opens that node, corrects its reasoning, and replays execution from that exact checkpoint — the original run stays visible as a superseded branch, so nothing about what actually happened gets erased.

**Who it's for:** IT / governance operators running compliance-sensitive workflows. The concrete scenario here is a vendor access audit: the agent decides, vendor by vendor, whether compliance documentation is sufficient to keep access — and gets one case wrong on purpose, so there's something real to correct.

## How it works

```mermaid
flowchart LR
    P["Perceive<br/>gather the vendor's<br/>compliance record"] --> D["Decide<br/>is documentation<br/>sufficient?"]
    D --> A["Act<br/>revoke or<br/>retain access"]
    A --> O["Observe<br/>record the<br/>outcome"]
    D -. "operator corrects reasoning" .-> D
```

**Execution model.** Each vendor case moves through four phases — **Perceive** (gather the vendor's compliance record), **Decide** (reason about whether documentation is sufficient), **Act** (revoke or retain access), **Observe** (record the outcome). Every phase transition is a discrete, persisted event, not an ephemeral log line.

**Event-sourced state, not mutation.** Every step — including human corrections — is written to a Postgres event log rather than overwritten in place. Replaying from a corrected Decide node forks a new branch of events from that point forward; the original branch stays in the log, marked superseded. The audit trail shows both what the agent originally did and what was corrected, not just the final state.

**One route, two views.** The whole product is `/`: an agent panel carrying the run's framing, a centre column that switches between the vendor worklist and the full execution graph (a Vue Flow rendering of the PDAO phases per vendor), and a right panel carrying either the selected vendor's decision and its chronological activity log, or the selected step's detail and correction form. One selection (`?vendor=`) and one filter model drive both — narrowing the table narrows the graph's lanes. Session status (`planning → running → blocked → done`) is derived from the event log, never stored; XState drives the correction flow.

**Argue with the decision, then correct it.** At the review gate the operator can challenge the agent in plain language. It defends its call from the evidence it actually had, concedes when the argument holds, and proposes a correction — which the operator edits and submits through the same structured form as before. The conversation isn't the audit record; it's stored *on* the corrected decision as provenance, so a reviewer can see how the operator got there, not just what they concluded.

**A correction doesn't stop at one vendor.** Once it lands, Trace asks whether the defect the operator named applies anywhere else in the run and says so on the corrected decision — including when the answer is "nowhere". Correcting Solstice, where the agent read a missing DPA as a failed check, surfaces Orillion Cloud: same absent record, decided at 96% confidence, and its access was already revoked. Nothing is applied automatically; each match is a vendor to open and judge. Bulk-applying one person's call across a dataset is the unsupervised action this product exists to argue against.

**Fixture-driven everywhere it matters.** The graph structure, the seed, the lineage planner and replay are scripted via fixtures — no model is involved in any of them. This keeps the demo deterministic and puts the correction/replay mechanism — the actual hard problem — under test, instead of testing LLM variance. The one live model call is the challenge thread, and it degrades to a disabled surface without an API key: the form-based correction path never depends on it. Full reasoning: [`decisions.md`](./decisions.md).

## Status

Not yet deployed — in active development. See [`decisions.md`](./decisions.md) for the engineering judgment log.

## Live demo

_(pending deploy)_

## Local setup

**Prerequisites:** Node 20+, pnpm, Docker

```bash
pnpm setup   # install deps + start Postgres + seed demo data
pnpm dev
```

Open [http://localhost:4000](http://localhost:4000) — the worklist opens on the first of four blocked cases, each stopped at the review gate for a different reason. "Debug this run" on any row opens the execution graph framed on that vendor's lane — the same place the **Graph** toggle goes, superseded branches included.

| Command | Purpose |
|---------|---------|
| `pnpm db:seed` | Reset demo data (delete + reseed) |
| `pnpm db:reset` | Alias for `db:seed`. Use after ad-hoc `POST /api/sessions` calls leave extra runs behind |
| `pnpm db:fresh` | Wipe Postgres volume and reseed from scratch |
| `pnpm db:studio` | Open Drizzle Studio |
| `pnpm test` | Vitest unit tests |

## Environment variables

Copy [`.env.example`](.env.example) to `.env` — `pnpm setup` does this automatically if `.env` is missing.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres connection string. Defaults to `postgresql://trace:trace@localhost:5432/trace` for the local Docker service (`pnpm db:up`). In production, point at Neon. |
| `GROQ_API_KEY` | **Optional.** Enables the challenge thread at the review gate ([console.groq.com/keys](https://console.groq.com/keys)). Without it that one surface disables itself with an explanation and everything else — correcting, forking, replaying — works normally. Server-side only; never exposed to the client bundle. |
| `CHALLENGE_MODEL` | **Optional.** Which model answers a challenge. Defaults to `openai/gpt-oss-120b`. |

## Stack

- **App:** Nuxt 3/4 + TypeScript, Nitro server routes (`server/api/`)
- **Agent graph UI:** Vue Flow
- **Session state:** XState + composables
- **Data:** Postgres (Neon) — append-only event log, replay via superseded branches
- **Deploy:** Vercel or Netlify

Full build plan: [`docs/05-build-plan.md`](./docs/05-build-plan.md).

## Tests

```bash
pnpm test   # Vitest — unit tests
```

Eight files, scoped on purpose: `replay`, `graph`, `correction-machine`, `session-status`, `fixtures`, `audit`, `challenge`, `generalize`. Each maps to a claim the product actually makes — checkpoint replay, graph legibility, HITL correction, agent state, fixture coherence, audit-trail shape, the grounding rule that a model can't put a citation on the record that the agent never saw, and that a correction generalises only to the vendors it genuinely covers.

There is no browser suite, and no test calls a live model. Browser behaviour is checked by hand against `pnpm dev`.

`pnpm typecheck` (vue-tsc) is currently broken by a Nuxt/vue-router toolchain mismatch — see the comment in [`tsconfig.logic.json`](./tsconfig.logic.json). `pnpm typecheck:logic` covers everything that isn't a Vue SFC.

## Decisions

See [`decisions.md`](./decisions.md) for what was chosen, what was rejected, and why.
