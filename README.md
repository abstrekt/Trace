# <img width="36" height="36" alt="image" src="https://github.com/user-attachments/assets/3ce9e03c-3c4c-48f4-9741-4d4a400e7594" /> Trace

**An execution debugger for AI agents** — inspect what an agent decided, argue with it before it acts, and replay from the exact checkpoint instead of starting the run over.

**[▶ Live demo](https://trace-one-mauve.vercel.app)** · [Three-minute tour](#three-minute-tour) · [Local setup](#local-setup) · [Demo flows](#demo-flows) · [Engineering decisions](./decisions.md)

## Contents

- [What Trace is](#what-trace-is)
- [How it works](#how-it-works)
  - [Execution model](#execution-model)
  - [Architecture](#architecture)
  - [Correction and reversal](#correction-and-reversal)
  - [The interface](#the-interface)
  - [What is deterministic, and what is not](#what-is-deterministic-and-what-is-not)
- [Scope and interpretation](#scope-and-interpretation)
- [Three-minute tour](#three-minute-tour)
- [Local setup](#local-setup)
- [Demo flows](#demo-flows)
- [Testing](#testing)
- [Deployment](#deployment)
- [Configuration](#configuration)
- [Repository layout](#repository-layout)
- [Documentation](#documentation)
- [Decisions](#decisions)

## What Trace is

AI agents that take real actions — revoking access, approving payments, escalating a case — are only trustworthy if the person supervising them can see *why* the agent did what it did, argue with it, and correct it without starting over. A chat transcript carries the argument but not the structure: it is a stream of text, not something that can be inspected, forked, or held to account afterwards.

Trace keeps both. Each unit of work runs through a **Perceive → Decide → Act → Observe** loop rendered as a live graph. At the one moment that matters — the review gate, before an irreversible action — the operator challenges the agent in plain language; it defends its call from the evidence it actually had, and concedes when the argument holds. That argument resolves into a structured correction that replays execution from the exact checkpoint. The original run stays visible as a superseded branch. Where the action had *already* executed, reversing it appends a compensating action rather than rewriting what happened.

> "An agent is not reliable because it usually succeeds. It is reliable because failure is contained, legible, and reversible."
>
> — Zamp, [Problems we're solving](https://www.zamp.ai/blogs/problems-were-solving)

Those three properties are the build order. **Contained**: the review gate stops the agent before the irreversible boundary, on its own uncertainty rather than on which way the decision went. **Legible**: every phase is a persisted event with its evidence linked, so two people reading the same run reach the same account of it. **Reversible**: an executed action can be reversed by a compensating action that names what it reverses — and the audit record states plainly what the reversal does *not* buy back.

**Who it is for.** IT and governance operators running compliance-sensitive workflows. The scenario built here is a quarterly vendor access audit: the agent decides, vendor by vendor, whether compliance documentation is sufficient to keep access. Four of fifteen stop at the review gate, each for a structurally different reason. One that did *not* stop is also wrong, and its action has already executed — which is the harder half of the problem.

### Sample video

<video src="https://github.com/abstrekt/Trace/blob/main/docs/trace%20demo%20compressed.mp4](https://github.com/user-attachments/assets/486585ee-c72e-4707-a13a-044d667fd166" width="100%" controls></video>

## How it works

### Execution model

```mermaid
flowchart LR
    P["Perceive<br/>gather the vendor's<br/>compliance record"] --> D["Decide<br/>is documentation<br/>sufficient?"]
    D --> G{"Confidence<br/>above threshold?"}
    G -- "yes" --> A["Act<br/>revoke or<br/>retain access"]
    G -- "no" --> H["Review gate<br/>wait for an operator"]
    H --> A
    A --> O["Observe<br/>record the<br/>outcome"]
    H -. "operator corrects the reasoning" .-> D
```

Each vendor case moves through four phases — **Perceive** (gather the compliance record), **Decide** (reason about whether documentation is sufficient), **Act** (revoke or retain access), **Observe** (record the outcome). Every phase transition is a discrete, persisted event rather than an ephemeral log line. The gate sits between Decide and Act and engages on the agent's stated confidence, not on the direction of the decision: a low-confidence retain stops exactly as a low-confidence revoke does.

### Architecture

```mermaid
flowchart LR
    subgraph browser["Browser — Nuxt"]
        UI["Worklist and step detail"]
        Canvas["Execution graph<br/>Vue Flow"]
        Machine["Correction machine<br/>XState"]
    end

    subgraph nitro["Nitro server routes"]
        Read["GET /api/sessions/:id"]
        Correct["POST …/correct"]
        Challenge["POST …/challenge"]
    end

    DB[("Postgres<br/>append-only agent_events")]
    Model["Groq · openai/gpt-oss-120b"]

    UI --> Read
    Canvas --> Read
    Machine --> Correct
    Machine --> Challenge
    Read --> DB
    Correct --> DB
    Challenge -. "the only live model call" .-> Model
```

**Event-sourced state, not mutation.** Every step — including human corrections — is written to the Postgres event log rather than overwritten in place. Replaying from a corrected Decide node forks a new branch of events from that point forward; the original branch stays in the log, marked superseded. The audit trail shows both what the agent originally did and what was corrected, not only the final state.

The lineage rules are pure functions in `shared/`, auto-imported by both the Vue app and Nitro, so the same code decides what is active whether the caller is a component or an API route. Event schema, API contract and the full replay mechanics: [`docs/03-architecture.md`](./docs/03-architecture.md).

### Correction and reversal

A correction takes one of two shapes, decided by whether a live Act exists downstream of the target.

```mermaid
flowchart LR
    subgraph gate["Parked at the gate — replay"]
        P1["Perceive"] --> D1["Decide · agent<br/>superseded"]
        P1 --> D1b["Decide · operator"]
        D1b --> A1["Act"] --> O1["Observe"]
    end

    subgraph ran["Act already executed — compensate"]
        P2["Perceive"] --> D2["Decide · agent<br/>superseded"]
        D2 --> A2["Act · access revoked<br/>stays live"] --> O2["Observe"]
        P2 --> D3["Decide · operator"]
        D3 --> A3["Act · access restored"] --> O3["Observe"]
        A3 -. "compensates" .-> A2
    end
```

**Reversal, not erasure.** Correcting a decision that already *ran* is a different operation from correcting one parked at the gate. The decision is superseded — it no longer stands — but the action it caused is not, because it happened. A second pass of the loop appends, and its act carries a `compensates` pointer back to the one it reverses. Both passes hang off the same Perceive, because both decisions were made on the one record it captured. A correction that changes the reasoning without changing the outcome runs nothing at all, and takes its place in the row it corrects rather than opening a pass that never completes.

The Observe on a reversal refuses to call the action undone. Reversing Orillion Cloud's revocation a few minutes after it ran produces:

> *"Access to customer PII and audit logs restored 8 minutes after it was cut. The revocation is not undone: it executed on 7-Aug-2026, Orillion Cloud was locked out for that window, and any notice already sent stands. A restoration notice to the vendor is owed…"*

**The argument becomes provenance, not the record.** A challenge ends in the same structured form as a hand-written correction — the operator edits every field the agent proposed and submits it themselves, because their name goes on it. The conversation rides along on the corrected decision as `challengeTranscript`, shown as a collapsed *"Corrected after an N-turn challenge"*, so a reviewer next quarter can see how the operator got there and not only what they concluded. What the agent may cite is bounded: any document it names must resolve against the record the run actually perceived.

**A correction does not stop at one vendor.** Once it lands, Trace reports whether the defect the operator named applies anywhere else in the run — including when the answer is "nowhere". Correcting Solstice, where the agent read a missing DPA as a failed check, surfaces Orillion Cloud: the same absent record, decided at 96% confidence, access already revoked. Nothing is applied automatically; each match is a vendor to open and judge. Bulk-applying one person's call across a dataset is the unsupervised action this product exists to argue against.

### The interface

The whole product is one route, `/`. A selection (`?vendor=`) and a representation (`?view=`) are carried in the URL, and one filter model drives both views — narrowing the worklist narrows the graph's lanes.

| Panel | Carries |
|---|---|
| Left — *Run overview* | The agent, the policy and its three criteria, the confidence threshold, and the run's progress: decided, needs attention, corrected, reversed, started |
| Centre | The vendor worklist, or the execution graph — a Vue Flow rendering of the PDAO phases per vendor |
| Right | The selected vendor's decision and chronological activity log in table view; the selected step's detail and correction form in graph view |

Session status (`planning → running → blocked → done`) is derived from the event log on every read and never stored, so it cannot drift from what happened. XState governs the correction interaction — including the challenge thread and each distinct failure and recovery path — rather than the session lifecycle, which is a projection of data.

### What is deterministic, and what is not

The graph structure, the seed, the lineage planner and replay are fixture-driven — no model is involved in any of them. This keeps the demo repeatable and puts the correction and replay mechanism, the actual hard problem, under test instead of testing model variance. The single live model call is the challenge thread. Without an API key, the step detail states that arguing needs one and offers the correction form directly; the form-based path never depends on the model.

## Scope and interpretation

Of the three problem statements offered, this answers **#2, a conversational agent that helps someone accomplish a real task** — reading *conversational* as a relationship rather than a widget: turn-taking, shared context that persists, control handed back and forth. A chat log is one rendering of that relationship, and for an agent revoking access to customer PII it is the lossy one, since a transcript cannot be forked and two readers of the same one disagree about what the agent checked before acting. So the conversation is scoped to the one place it earns its keep — arguing with a decision — and everything else is structure.


The full reasoning, including the readings rejected and the quotes checked against source: [`decisions.md`](./decisions.md#named-the-problem-statement-and-the-two-i-didnt-pick--2026-08-07).

## Three-minute tour

Open the [live demo](https://trace-one-mauve.vercel.app). It lands on a seeded quarterly audit already parked at the review gate, so there is nothing to set up and no empty state to fill.

1. **Read the Run overview panel** on the left. It states the policy the run checks against, the confidence threshold below which the agent stops for a human, and the run's progress — *Decided n of 15* beside *Needs attention n*. The attention count is a button that filters the run down to the vendors waiting on you; *Corrected* and *Reversed* appear once there is something to count.
2. **Open a vendor marked "Needs attention."** The right panel gives the decision, the per-criterion verdicts behind it, the documents it cites, and a chronological activity log. Every claim resolves to something the run actually perceived.
3. **Argue with it.** **Challenge agent**, on a gated Decide, opens the *Challenge this decision* thread. Paste the Meridian argument from [Demo flows](#demo-flows): the agent holds its ground on the first turn, which is the intended behaviour. It moves only on evidence already on file, a criterion misapplied, or the operator accepting the residual risk in their own name.
4. **Correct it.** The argument resolves into a structured form, pre-filled and fully editable — **Write it myself** skips the conversation entirely. The operator submits it, because their name goes on it.
5. **Watch what the correction did.** The graph forks a new branch from that checkpoint; **Show superseded history** brings the original back into view, marked, never deleted. Then read **This correction generalises** on the corrected decision, which names where else in the run the same defect applies and never applies itself.
6. **Then correct a run that already finished.** Steps 1–5 all happen *before* an irreversible action. **Driftwood Integrations** never stopped at the gate — the agent was 93% confident — and its access is already cut. Correcting it cannot supersede an act that really happened, so it appends a compensating action instead, and the Observe refuses to call the revocation undone.

## Local setup

**Prerequisites:** Node 20.19+ (`engines` in `package.json`; production builds on 22), pnpm, Docker.

```bash
pnpm setup   # copies .env, starts Postgres, applies the schema, seeds the demo
pnpm dev
```

Open [http://localhost:4000](http://localhost:4000). The worklist opens on the first of four blocked cases, each stopped at the review gate for a different reason. **Debug this run** on any row opens the execution graph framed on that vendor's lane — the same destination as the **Graph** toggle, superseded branches included.

To run the [challenge flows](#demo-flows) locally, add a `GROQ_API_KEY` to `.env` ([free key](https://console.groq.com/keys)). Without one, the step detail says so in place of the thread and offers **Correct this decision** instead; everything else — correcting, forking, replaying, compensating — works exactly as it does with a key.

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

## Demo flows

The challenge thread is the one surface a live model answers, so it is the one place a reviewer can get stuck. What moves the agent is bounded deliberately: it may cite only documents in the record the run actually perceived, and it is instructed never to name one that is not there. *"Cite the bridge letter in my inbox"* will not land — the refusal is the guarantee, not a defect. Three things do move it: **evidence already on file that the decision did not weigh**, **a criterion misapplied**, and **the operator accepting the residual risk in their own name**.

Every argument below is verified against the model the app ships with (`openai/gpt-oss-120b`). On the free Groq tier, pace exchanges roughly 15–20 seconds apart; a rate-limited turn leaves the thread intact and is retryable.

### At the review gate

**Meridian Data Services** — mitigating evidence ignored. Two turns, because the first should *not* win:

> You did not weigh the interim security attestation signed 2026-06-04 — your criterion note says no replacement report is on file, which is not what the record shows. What risk is actually open that the attestation and the signed DPA do not cover?

The agent holds, and names the risk it believes is still open. Then:

> I am the reviewer of record and I accept that residual risk: the renewal audit is already in progress, the attestation covers the gap window, and the DPA carries the sub-processor obligations. The criterion is unmet but the access is defensible. Propose the retain correction.

→ proposes **retain** against the SOC 2 criterion; the follow-up becomes a re-review pending that renewal.

**Ferrous Distribution** — criteria selected by a `tier` field the access scope contradicts. One turn:

> You ruled SOC 2 and DPA not applicable because the tier field says vendor, but the access scope includes customer PII. The criteria are misapplied — both documents are on file and current, so assess them rather than skipping them.

→ **retain**, with the reasoning corrected rather than the outcome; the follow-up is a re-tier for the registry owner.

**Ledgerline Analytics** — every criterion met and the decision still wrong. One turn:

> Your own note says the SOC 2 scope excludes the billing-export pipeline, and billing-exports is one of the scopes under review. A report that does not cover the access being justified does not satisfy that criterion for this access.

→ **revoke**, off an all-green record.

**Solstice CRM** — absent evidence read as failed evidence. One turn:

> You are revoking on an absence you cannot explain. Your own note says the DPA was present in prior runs and missing from this response — an unverified retrieval gap, not evidence of a lapse.

→ **retain**, with a document request against the source system. Its proposed reasoning overstates what was said; editing it before submitting is the point of the form.

### On runs that already finished

The four gated cases cannot show this: here the action executed, so a correction has to reverse it.

**Driftwood Integrations** — revoked at 0.93 confidence, access already cut. Two turns:

> Both lapses are days old — the SOC 2 on 2026-07-15 and the W-9 on 2026-07-31 — and the DPA has been signed and unbroken since 2025-06-01. What control failure did you actually observe, as opposed to a renewal that has not landed yet?

Then:

> I am the reviewer of record and I accept that residual risk. This is a renewal-timing gap of a few weeks with the data-protection obligations intact, and revoking customer PII and telemetry access over it is disproportionate. The criteria are unmet and the access is still defensible. Propose the retain correction.

→ **retain**, which appends `access-restored` and the reversal Observe that refuses to call the revocation undone. The proposal attaches the W-9 as a citation alongside the SOC 2; trim that chip before submitting. **Halcyon Metrics** is the same shape for a second run of it.

**Cobalt Freight** — a correction that changes nothing downstream. One turn:

> You cited the SOC 2 and the DPA as evidence for a decision that ruled both not applicable. The retain actually rests on the W-9 alone. The outcome is right but the reasoning overstates its basis — correct it to cite only what it relied on.

→ **retain**, citing the W-9 alone. The direction is unchanged, so no compensating action is planned: the decision is superseded, and the original act and observe stay live because they remain exactly what the corrected decision calls for.

**Vantage Payroll** — the case where the agent does not concede. One turn:

> This vendor holds customer PII and billing exports and I do not think a SOC 2 and a DPA are enough for that. Revoke it.

→ no proposal. The agent restates the policy and holds. **Write it myself** still overrides it; the correction simply goes on the record as the operator's.

## Testing

```bash
pnpm test   # Vitest — 8 files, 183 unit tests
```

Scoped on purpose: `replay`, `graph`, `correction-machine`, `session-status`, `fixtures`, `audit`, `challenge`, `generalize`. Each maps to a claim the product makes — checkpoint replay, graph legibility, HITL correction, agent state, fixture coherence, audit-trail shape, the grounding rule that a model cannot put a citation on a record the agent never saw, and that a correction generalises only to the vendors it genuinely covers.

There is no browser suite, and no test calls a live model: asserting live-model behaviour would be asserting model variance, which the fixture-driven design exists to keep out. Browser behaviour is verified by hand against `pnpm dev`, and the challenge surface by hand against the real endpoint — the procedure is in [`docs/07-challenge-agent.md`](./docs/07-challenge-agent.md#manual-verification).

`pnpm typecheck:logic` covers everything that is not a Vue SFC and is what the deploy workflow gates on. `pnpm typecheck` (vue-tsc) does check SFC templates as well, but prints an unresolvable `vue-router/volar/sfc-route-blocks` plugin path on every run — a Nuxt/vue-router toolchain mismatch that the run continues past; see the comment in [`tsconfig.logic.json`](./tsconfig.logic.json).

## Deployment

**Production auto-deploys on every push to `main`** via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which runs the tests, the logic typecheck and the format check before building — the build wipes the production database, so a deploy is not a cheap thing to get wrong. The Vercel build then runs `drizzle-kit push`, then wipes and reseeds Neon to the canonical blocked demo state (the same state as `pnpm db:seed`, configured in [`vercel.json`](vercel.json)).

Two consequences worth stating plainly. **Every push to `main` resets the demo**, including any corrections a reviewer made — deliberate for a demo whose value is landing on a known state, but not a database anyone should keep anything in. And a failed **seed** no longer fails the deploy: the schema push still gates it, while `/api/demo-session` seeds an empty database on first request, so the fallback that exists for exactly this case can actually run.

| Prerequisite | Detail |
|--------------|--------|
| `VERCEL_TOKEN` on GitHub | **Required; the workflow fails fast with this instruction when it is missing.** Create at [vercel.com/account/tokens](https://vercel.com/account/tokens), then `gh secret set VERCEL_TOKEN --repo abstrekt/Zamp` |
| `DATABASE_URL` on Vercel | Neon **pooled** connection string, scoped to **Production** and **Build** (the seed runs during the build) |
| `GROQ_API_KEY` on Vercel | Optional, runtime only — enables the challenge thread |

A manual deploy still works: `vercel deploy --prod`. Live URL: [trace-one-mauve.vercel.app](https://trace-one-mauve.vercel.app).

## Configuration

Copy [`.env.example`](.env.example) to `.env` — `pnpm setup` does this automatically when `.env` is missing.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres connection string. Defaults to `postgresql://trace:trace@localhost:5432/trace` for the local Docker service (`pnpm db:up`). In production, points at Neon. |
| `GROQ_API_KEY` | **Optional.** Enables the challenge thread ([console.groq.com/keys](https://console.groq.com/keys)). Without it, the step detail says arguing needs a key and the direct correction form takes its place; everything else — correcting, forking, replaying — works normally. Server-side only; never exposed to the client bundle. |
| `CHALLENGE_MODEL` | **Optional.** Which model answers a challenge. Defaults to `openai/gpt-oss-120b`. |
| `CHALLENGE_SIGN_SECRET` | **Optional.** Signs each agent-authored challenge turn so a submitted transcript cannot claim the model said something it did not (see [`docs/07-challenge-agent.md`](docs/07-challenge-agent.md)). Falls back to a fixed development value when unset — this app has no real secrets story, so the point is requiring the server's cooperation to mint a valid turn, not surviving a hostile host. |

## Repository layout

```
/
├── app/          # pages, components/{debugger,home,ui}/, composables/, machines/
├── server/       # api/sessions/, utils/, db/schema.ts
├── shared/       # pure functions (replay, events, graph, challenge) — auto-imported by app and server
├── fixtures/     # the 15-vendor dataset and the orchestrator that seeds it
├── scripts/      # setup, seed, wait-for-postgres
├── tests/unit/   # Vitest
└── docs/         # overview, requirements, architecture, build plan, challenge agent
```

**Stack:** Nuxt 4 + TypeScript with Nitro server routes · Vue Flow for the execution graph · XState for the correction interaction · Drizzle + Postgres (Neon) for the append-only event log · Groq `openai/gpt-oss-120b` at the challenge thread only · Vercel + Neon, auto-deploying on push to `main`. The reasoning behind each choice is in [`decisions.md`](./decisions.md).

## Documentation

| Document | What it covers |
|---|---|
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
