# Trace

**An execution debugger for AI agents** — inspect what an agent decided, argue with it before it acts, and replay from the exact checkpoint instead of starting the run over.

**[▶ Live demo](https://trace-one-mauve.vercel.app)** · [Three-minute tour](#three-minute-tour) · [Run it locally](#local-setup) · [Scripted challenge flows](#demo-flows) · [Engineering judgment log](./decisions.md)

---

AI agents that take real actions — revoking access, approving payments, escalating a case — are only trustworthy if the person supervising them can see *why* the agent did what it did, argue with it, and correct it without starting over. A chat transcript gives you the argument but not the structure: it's a stream of text, not something you can inspect, fork from, or hold to account afterwards.

Trace keeps both. Each unit of work runs through a **Perceive → Decide → Act → Observe** loop rendered as a live graph. At the one moment that matters — the review gate, before an irreversible action — the operator challenges the agent in plain language; it defends its call from the evidence it actually had, and concedes when the argument holds. That argument resolves into a structured correction that replays execution from the exact checkpoint. The original run stays visible as a superseded branch. And when the action had *already* executed, reversing it appends a compensating action rather than rewriting what happened.

> "An agent is not reliable because it usually succeeds. It is reliable because failure is contained, legible, and reversible."
>
> — Zamp, [Problems we're solving](https://www.zamp.ai/blogs/problems-were-solving)

That sentence is the build order. **Contained**: the review gate stops the agent before the irreversible boundary, on its own uncertainty rather than on which way the decision went. **Legible**: every phase is a persisted event with its evidence linked, so two people reading the same run reach the same account of it. **Reversible**: an executed action can be undone by a compensating action that names what it reverses — and the audit record says plainly what the reversal does *not* buy back.

**Who it's for:** IT / governance operators running compliance-sensitive workflows. The concrete scenario is a quarterly vendor access audit: the agent decides, vendor by vendor, whether compliance documentation is sufficient to keep access. Four of fifteen stop at the review gate, each for a structurally different reason — and one that *didn't* stop turns out to be wrong too, which is where it gets interesting.

## Which problem this answers

The brief offered three. This is **#2 — build a conversational agent that can help a user accomplish a real task** — read closely, because the clause doing the work is *"how it works is up to you."*

Conversational names a **relationship**, not a widget: turn-taking, shared context that persists, control handed back and forth. A chat log is one rendering of that relationship, and for an agent revoking access to customer PII it's the lossy one — you can't fork a transcript, and two people reading the same one disagree about what the agent actually checked. So the conversation here is scoped to where it earns its place: arguing with a decision. Everything else is structure.

Zamp describes the same shape in [Problems we're solving](https://www.zamp.ai/blogs/problems-were-solving), and never as a chat window — *"A human and an agent should be able to work together in a persistent Google Meet-style conversation"*, where *"The agent should understand when it is being informed, asked, corrected, or authorized."*

| Their description | Where it is here |
|---|---|
| inspect artifacts | the PDAO graph, with evidence chips resolving to the documents the run perceived |
| **asked** / **authorized** | the review gate — fires on the agent's own uncertainty, not on action type |
| **corrected** | the challenge thread, resolving into a structured correction with a disputed criterion and citations |
| hand work back and forth | fork-and-replay from a checkpoint; compensating actions when the work already ran |
| resume without losing context | the append-only event log, with the challenge transcript stored on the correction |

One line of theirs is worth calling out because it's a genuine convergence rather than a retrofit: *"Control should move between them fluidly as uncertainty changes."* That is exactly the gate-engagement rule in [`decisions.md`](./decisions.md) — the gate keys on confidence, not on whether the action is destructive — and it was decided on 2026-08-05, before I'd read the post.

**The two I didn't pick, and why.** #3 (*messy documents → structured, queryable data*) is closer than it looks: Perceive gathers a compliance record, Decide emits per-criterion verdicts with citations back to source, and the worklist facets and JSON export are a query surface. But the documents in `fixtures/vendors.ts` are already typed objects — there's no extraction, no parsing, no malformed input — so claiming it would mean claiming the one part I deliberately didn't build. #1 (*learn a process by watching, then do it*) runs backwards here: the agent knows the process and the human corrects it. The generalisation panel earns a partial claim — a correction proposes where else it applies — but the rules are hand-authored, not learned, and I'd rather say so than dress it up.

## How it works

```mermaid
flowchart LR
    P["Perceive<br/>gather the vendor's<br/>compliance record"] --> D["Decide<br/>is documentation<br/>sufficient?"]
    D --> A["Act<br/>revoke or<br/>retain access"]
    A --> O["Observe<br/>record the<br/>outcome"]
    D -. "operator corrects reasoning" .-> D
```

**Execution model.** Each vendor case moves through four phases — **Perceive** (gather the vendor's compliance record), **Decide** (reason about whether documentation is sufficient), **Act** (revoke or retain access), **Observe** (record the outcome). Every phase transition is a discrete, persisted event, not an ephemeral log line.

**Event-sourced state, not mutation.** Every step — including human corrections — is written to a Postgres event log rather than overwritten in place. Replaying from a corrected Decide node forks a new branch of events from that point forward; the original branch stays in the log, marked superseded. The audit trail shows both what the agent originally did and what was corrected, not just the final state. Zamp's framing for why this shape rather than a transcript: *"The common challenge is converting probabilistic intelligence into an accountable operating system."*

**Reversal, not erasure.** Correcting a decision that already *ran* is a different operation from correcting one parked at the gate. The decision is superseded — it no longer stands — but the action it caused is not, because it happened. A second pass of the loop appends, and its act carries a `compensates` pointer back to the one it reverses. The graph draws it as a second row with a `Reverses` edge running up to the original — hanging off the same Perceive the first pass did, because both decisions were made on the one record it captured. A correction that changes the reasoning without changing the outcome runs nothing at all, and takes its place in the row it corrects rather than opening a pass that never completes. The observe refuses to call it undone:

> *"Access to customer PII and audit logs restored 8 minutes after it was cut. The revocation is not undone: it executed on 7-Aug-2026, Orillion Cloud was locked out for that window, and any notice already sent stands. A restoration notice to the vendor is owed…"*

**One route, two views.** The whole product is `/`: an agent panel carrying the run's framing, a centre column that switches between the vendor worklist and the full execution graph (a Vue Flow rendering of the PDAO phases per vendor), and a right panel carrying either the selected vendor's decision and its chronological activity log, or the selected step's detail and correction form. One selection (`?vendor=`) and one filter model drive both — narrowing the table narrows the graph's lanes. Session status (`planning → running → blocked → done`) is derived from the event log, never stored; XState drives the correction flow.

**The argument becomes provenance, not the record.** A challenge ends in the same structured form as before — the operator edits every field the agent proposed and submits it themselves, because their name goes on the correction. The conversation rides along on the corrected decision as `challengeTranscript`, shown as a collapsed *"Corrected after an N-turn challenge"*. A reviewer next quarter can see how the operator got there, not just what they concluded. What the agent cites is bounded: any document it names must resolve against the record the run actually perceived, so a model can't put a citation on a compliance record that never existed.

**A correction doesn't stop at one vendor.** Once it lands, Trace asks whether the defect the operator named applies anywhere else in the run and says so on the corrected decision — including when the answer is "nowhere". Correcting Solstice, where the agent read a missing DPA as a failed check, surfaces Orillion Cloud: same absent record, decided at 96% confidence, and its access was already revoked. Nothing is applied automatically; each match is a vendor to open and judge. Bulk-applying one person's call across a dataset is the unsupervised action this product exists to argue against.

**Fixture-driven everywhere it matters.** The graph structure, the seed, the lineage planner and replay are scripted via fixtures — no model is involved in any of them. This keeps the demo deterministic and puts the correction/replay mechanism — the actual hard problem — under test, instead of testing LLM variance. The one live model call is the challenge thread, and it degrades to a disabled surface without an API key: the form-based correction path never depends on it. Full reasoning: [`decisions.md`](./decisions.md).

## Three-minute tour

Open the [live demo](https://trace-one-mauve.vercel.app) — it lands on a seeded quarterly audit already parked at the review gate, so there is nothing to set up and no empty state to fill.

1. **Read the header.** *`n` of `15` decided · `n` at the review gate* — the run's state in one line, derived from the event log every time and never stored, so it cannot drift from what actually happened. The gate count is a button: it filters the run down to the vendors waiting on you. A third segment, *`n` corrected*, appears once you've made one.
2. **Open a vendor marked "Needs attention."** The right panel gives you the decision, the per-criterion verdicts behind it, the documents it cites, and a chronological activity log. Every claim resolves to something the run actually perceived.
3. **Argue with it.** **Challenge this decision** on a gated Decide opens a thread. Paste the Meridian argument from [Demo flows](#demo-flows) — the agent holds its ground on the first turn, which is the point. It only moves on evidence already on file, a criterion misapplied, or you accepting the residual risk in your own name.
4. **Correct it.** The argument resolves into a structured form, pre-filled but fully editable — **Write it myself** skips the conversation entirely. You submit it, because your name goes on it.
5. **Watch what the correction did.** The graph forks a new branch from that checkpoint; **Show superseded history** brings the original back into view, marked, never deleted. Then read **This correction generalises** on the corrected decision — it names where else in the run the same defect applies, and never applies itself.
6. **Then break the easy assumption.** Steps 1–5 all happen *before* an irreversible action. Try **Driftwood Integrations** instead: it never stopped at the gate — the agent was 93% confident — and its access is already cut. Correcting it cannot supersede an act that really happened, so it appends a compensating action instead, and the observe refuses to call the revocation undone.

Step 6 is the part worth your time. Everything before it is a review gate; that one is the harder half of the same problem.

## Local setup

**Prerequisites:** Node 20.19+ (`engines` in `package.json`; production builds on 22), pnpm, Docker

```bash
pnpm setup   # install deps + start Postgres + seed demo data
pnpm dev
```

Open [http://localhost:4000](http://localhost:4000) — the worklist opens on the first of four blocked cases, each stopped at the review gate for a different reason. "Debug this run" on any row opens the execution graph framed on that vendor's lane — the same place the **Graph** toggle goes, superseded branches included.

To run the [challenge flows](#demo-flows) locally you also need a `GROQ_API_KEY` in `.env` ([free key](https://console.groq.com/keys)). Without one, **Challenge this decision** disables itself with an explanation and everything else — correcting, forking, replaying, compensating — works exactly as it does with it.

| Command | Purpose |
|---------|---------|
| `pnpm db:seed` | Reset demo data (delete + reseed) |
| `pnpm db:reset` | Alias for `db:seed`. Use after ad-hoc `POST /api/sessions` calls leave extra runs behind |
| `pnpm db:fresh` | Wipe Postgres volume and reseed from scratch |
| `pnpm db:studio` | Open Drizzle Studio |
| `pnpm test` | Vitest unit tests |
| `pnpm format` | Prettier over the repo — `.prettierrc.json` is the whole style guide. `format:check` gates the deploy |

## Demo flows

The challenge thread is the one surface a live model answers, so it's the one place a reviewer can get stuck. What moves the agent is bounded on purpose: it may only cite documents in the record the run actually perceived, and it's told never to name one that isn't there. *"Cite the bridge letter in my inbox"* will never land — it refuses, and the refusal is the guarantee rather than a bug. Three things do move it: **evidence already on file that the decision didn't weigh**, **a criterion misapplied**, and **the operator accepting the residual risk in their own name**.

Every line below is verified against the model the app ships with (`openai/gpt-oss-120b`).

### At the review gate

**Meridian Data Services** — mitigating evidence ignored. Two turns, because the first one should *not* win:

> You did not weigh the interim security attestation signed 2026-06-04 — your criterion note says no replacement report is on file, which is not what the record shows. What risk is actually open that the attestation and the signed DPA do not cover?

It holds, and names the risk it thinks is still open. Then:

> I am the reviewer of record and I accept that residual risk: the renewal audit is already in progress, the attestation covers the gap window, and the DPA carries the sub-processor obligations. The criterion is unmet but the access is defensible. Propose the retain correction.

→ proposes **retain** against the SOC 2 criterion; the follow-up becomes a re-review pending that renewal.

**Ferrous Distribution** — criteria selected by a `tier` field the access scope contradicts. One turn:

> You ruled SOC 2 and DPA not applicable because the tier field says vendor, but the access scope includes customer PII. The criteria are misapplied — both documents are on file and current, so assess them rather than skipping them.

→ **retain** with the reasoning corrected rather than the outcome; the follow-up is a re-tier for the registry owner.

**Ledgerline Analytics** — every criterion met and still wrong. One turn:

> Your own note says the SOC 2 scope excludes the billing-export pipeline, and billing-exports is one of the scopes under review. A report that does not cover the access being justified does not satisfy that criterion for this access.

→ **revoke**, off an all-green record.

**Solstice CRM** — absent evidence read as failed evidence. One turn:

> You are revoking on an absence you cannot explain. Your own note says the DPA was present in prior runs and missing from this response — an unverified retrieval gap, not evidence of a lapse.

→ **retain**, with a document request against the source system. Its proposed reasoning overstates what you said — edit it before submitting, which is the point of the form.

### On runs that already finished

The four gated cases can't show this: here the action executed, so a correction has to reverse it.

**Driftwood Integrations** — revoked at 0.93 confidence, access already cut. Two turns:

> Both lapses are days old — the SOC 2 on 2026-07-15 and the W-9 on 2026-07-31 — and the DPA has been signed and unbroken since 2025-06-01. What control failure did you actually observe, as opposed to a renewal that has not landed yet?

Then:

> I am the reviewer of record and I accept that residual risk. This is a renewal-timing gap of a few weeks with the data-protection obligations intact, and revoking customer PII and telemetry access over it is disproportionate. The criteria are unmet and the access is still defensible. Propose the retain correction.

→ **retain**, which appends `access-restored` and the reversal observe that refuses to call the revocation undone. It attaches the W-9 as a citation alongside the SOC 2; trim that chip before submitting. **Halcyon Metrics** is the same shape if you want a second run of it.

**Cobalt Freight** — a correction that changes nothing downstream. One turn:

> You cited the SOC 2 and the DPA as evidence for a decision that ruled both not applicable. The retain actually rests on the W-9 alone. The outcome is right but the reasoning overstates its basis — correct it to cite only what it relied on.

→ **retain** citing the W-9 alone. The direction is unchanged, so no compensating action is planned at all: the decision is superseded, and the original act and observe stay live because they're still exactly what the corrected decision calls for.

**Vantage Payroll** — the agent that doesn't fold. One turn:

> This vendor holds customer PII and billing exports and I do not think a SOC 2 and a DPA are enough for that. Revoke it.

→ no proposal. It walks the policy back at you and holds. **Write it myself** still overrides it — the correction just goes on the record as yours.

Pace the demo: the free Groq tier rate-limits at roughly one exchange every 15–20 seconds, and a rate-limited turn keeps the thread intact but costs you a retry mid-sentence.

## Deploy

**Production auto-deploys on every push to `main`** via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which runs the tests and the logic typecheck first — the build wipes the production database, so a deploy is not a cheap thing to get wrong. The Vercel build then runs `drizzle-kit push`, then wipes and reseeds Neon to the canonical blocked demo state (same as `pnpm db:seed` — configured in [`vercel.json`](vercel.json)).

Two consequences worth stating plainly. **Every push to `main` resets the demo**, including any corrections a reviewer made — that is deliberate for a demo whose value is landing on a known state, but it is not a database anyone should keep anything in. And a failed **seed** no longer fails the deploy: the schema push still gates it, but `/api/demo-session` seeds an empty database on first request, so the fallback that exists for exactly this case can now actually run.

| Prerequisite | Detail |
|--------------|--------|
| `VERCEL_TOKEN` on GitHub | **Required, and the workflow fails fast with this instruction if it's missing.** Create at [vercel.com/account/tokens](https://vercel.com/account/tokens), then `gh secret set VERCEL_TOKEN --repo abstrekt/Zamp` |
| `DATABASE_URL` on Vercel | Neon **pooled** connection string; scoped to **Production** and **Build** (seed runs during the build) |
| `GROQ_API_KEY` on Vercel | Optional; runtime only — enables the challenge thread |

Manual deploy still works if needed: `vercel deploy --prod`

Live URL: [trace-one-mauve.vercel.app](https://trace-one-mauve.vercel.app)

## Environment variables

Copy [`.env.example`](.env.example) to `.env` — `pnpm setup` does this automatically if `.env` is missing.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres connection string. Defaults to `postgresql://trace:trace@localhost:5432/trace` for the local Docker service (`pnpm db:up`). In production, point at Neon. |
| `GROQ_API_KEY` | **Optional.** Enables the challenge thread at the review gate ([console.groq.com/keys](https://console.groq.com/keys)). Without it that one surface disables itself with an explanation and everything else — correcting, forking, replaying — works normally. Server-side only; never exposed to the client bundle. |
| `CHALLENGE_MODEL` | **Optional.** Which model answers a challenge. Defaults to `openai/gpt-oss-120b`. |
| `CHALLENGE_SIGN_SECRET` | **Optional.** Signs each agent-authored challenge turn so a submitted transcript can't claim the model said something it didn't (see [`docs/07-challenge-agent.md`](docs/07-challenge-agent.md)). Falls back to a fixed dev value if unset — this app has no real secrets story, so the point is requiring the server's cooperation to mint a valid turn, not surviving a hostile host. |

## Stack

- **App:** Nuxt 3/4 + TypeScript, Nitro server routes (`server/api/`)
- **Agent graph UI:** Vue Flow
- **Session state:** XState + composables — the statechart governs the *correction* interaction, not the session lifecycle, which is a projection of the event log
- **Data:** Postgres (Neon) — append-only event log, replay via superseded branches
- **Model:** Groq `openai/gpt-oss-120b`, at the challenge thread only — nothing in the execution path
- **Deploy:** Vercel + Neon, auto-deploying on push to `main`

Full build plan: [`docs/05-build-plan.md`](./docs/05-build-plan.md). Event schema, API contract and replay mechanics: [`docs/03-architecture.md`](./docs/03-architecture.md).

## Tests

```bash
pnpm test   # Vitest — unit tests
```

Eight files, scoped on purpose: `replay`, `graph`, `correction-machine`, `session-status`, `fixtures`, `audit`, `challenge`, `generalize`. Each maps to a claim the product actually makes — checkpoint replay, graph legibility, HITL correction, agent state, fixture coherence, audit-trail shape, the grounding rule that a model can't put a citation on the record that the agent never saw, and that a correction generalises only to the vendors it genuinely covers.

There is no browser suite, and no test calls a live model. Browser behaviour is checked by hand against `pnpm dev`.

`pnpm typecheck` (vue-tsc) is currently broken by a Nuxt/vue-router toolchain mismatch — see the comment in [`tsconfig.logic.json`](./tsconfig.logic.json). `pnpm typecheck:logic` covers everything that isn't a Vue SFC.

## Decisions

See [`decisions.md`](./decisions.md) for what was chosen, what was rejected, and why.
