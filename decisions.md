# Engineering Decisions

Running log of real calls made while building. Not a changelog.

## Index

Grouped by theme. The entries themselves stay in the order they were made, and a
later one sometimes supersedes an earlier one — where it does, it says so.

For a first read, the calls the product rests on: 
- [Product direction — Trace, an agent execution debugger](#product-direction--trace-an-agent-execution-debugger--2026-08-04), 
- [Review gate — before Act, not after](#review-gate--before-act-not-after--2026-08-04), 
- [Gate engagement — pause on low confidence, not on action type](#gate-engagement--pause-on-low-confidence-not-on-action-type--2026-08-05), [Event lineage — supersession determines the active path, not branch id](#event-lineage--supersession-determines-the-active-path-not-branch-id--2026-08-05), 
- [Reversal is a second action, not an edit](#reversal-is-a-second-action-not-an-edit--2026-08-07--08-08), 
- [The operator argues with the agent](#the-operator-argues-with-the-agent--one-live-model-call-at-the-gate--2026-08-07), and 
- [Session isolation — URL-based session IDs for multi-reviewer demo](#session-isolation--url-based-session-ids-for-multi-reviewer-demo--2026-08-09).

### Product framing and scope

- [Product direction — Trace, an agent execution debugger](#product-direction--trace-an-agent-execution-debugger--2026-08-04) · 08-04
- [Review gate — before Act, not after](#review-gate--before-act-not-after--2026-08-04) · 08-04
- [Gate engagement — pause on low confidence, not on action type](#gate-engagement--pause-on-low-confidence-not-on-action-type--2026-08-05) · 08-05
- [Provenance an operator can read — labels, citations, and the human's own evidence](#provenance-an-operator-can-read--labels-citations-and-the-humans-own-evidence--2026-08-06) · 08-06
- [Four gates, four different reasons — reversing "exactly one vendor needs a human"](#four-gates-four-different-reasons--reversing-exactly-one-vendor-needs-a-human--2026-08-06) · 08-06
- [A correction is a signal, not a one-off](#a-correction-is-a-signal-not-a-one-off--2026-08-07) · 08-07
- [Reversal is a second action, not an edit](#reversal-is-a-second-action-not-an-edit--2026-08-07--08-08) · 08-07 → 08-08
- [The follow-up names the cause the operator pointed at](#the-follow-up-names-the-cause-the-operator-pointed-at--2026-08-07) · 08-07
- [Named the problem statement, and the two I didn't pick](#named-the-problem-statement-and-the-two-i-didnt-pick--2026-08-07) · 08-07

### Event log and data

- [Event lineage — supersession determines the active path, not branch id](#event-lineage--supersession-determines-the-active-path-not-branch-id--2026-08-05) · 08-05
- [Seeding is idempotent under concurrency — the cold-start race was real](#seeding-is-idempotent-under-concurrency--the-cold-start-race-was-real--2026-08-06) · 08-06

### Stack, build and deploy

- [Framework — Nuxt over Next.js](#framework--nuxt-over-nextjs--2026-08-03) · 08-03
- [Database — Postgres (Neon), not in-memory or a document store](#database--postgres-neon-not-in-memory-or-a-document-store--2026-08-04) · 08-04
- [State — XState over plain reactive state or a hand-rolled reducer](#state--xstate-over-plain-reactive-state-or-a-hand-rolled-reducer--2026-08-04) · 08-04
- [Deploy — Vercel + Neon, wipe-and-reseed per deploy](#deploy--vercel--neon-wipe-and-reseed-per-deploy--2026-08-04--08-08) · 08-04 → 08-08
- [Build sequencing — walking skeleton over top-down or bottom-up](#build-sequencing--walking-skeleton-over-top-down-or-bottom-up--2026-08-05) · 08-05
- [ORM — Drizzle over Prisma](#orm--drizzle-over-prisma--2026-08-05) · 08-05

### The live model at the gate

- [The operator argues with the agent — one live model call, at the gate](#the-operator-argues-with-the-agent--one-live-model-call-at-the-gate--2026-08-07) · 08-07
- [The challenge surface, hardened — scripts, a hold floor, and an adversarial pass](#the-challenge-surface-hardened--scripts-a-hold-floor-and-an-adversarial-pass--2026-08-07--08-08) · 08-07 → 08-08

### Interface and accessibility

- [Accessibility and motion — fix the tokens once, never fade an AA-tuned color](#accessibility-and-motion--fix-the-tokens-once-never-fade-an-aa-tuned-color--2026-08-05--08-08) · 08-05 → 08-08
- [Visual identity — cobalt/Geist, and colour reserved for attention](#visual-identity--cobaltgeist-and-colour-reserved-for-attention--2026-08-05--08-08) · 08-05 → 08-08
- [Execution graph legibility — lanes, lineage edges, and colour that means one thing](#execution-graph-legibility--lanes-lineage-edges-and-colour-that-means-one-thing--2026-08-06--08-09) · 08-06 → 08-09
- [One route, two views — supersedes the homepage/vendor-route split and the cross-run history](#one-route-two-views--supersedes-the-homepagevendor-route-split-and-the-cross-run-history--2026-08-07) · 08-07

### Testing

- [The test suite cut to the files that carry a depth claim](#the-test-suite-cut-to-the-files-that-carry-a-depth-claim--2026-08-06) · 08-06
- [`pnpm typecheck` was never dead, only noisy](#pnpm-typecheck-was-never-dead-only-noisy--2026-08-09) · 08-09

---

## Framework — Nuxt over Next.js — 2026-08-03

**Decision:** Nuxt 3/4 + TypeScript + Nitro server routes, with Nuxt UI as the component layer rather than hand-rolled primitives.

**Alternatives considered:** Next.js 15 App Router with server actions. For the component layer: hand-rolled Tailwind primitives only, or an unstyled-primitives base (Headless UI / Radix Vue).

**Reasoning:** Bounded scope — execution speed matters more than ecosystem breadth. Vue's less verbose syntax and built-in reactivity mean less boilerplate for the live agent canvas, audit trail, and review gates than equivalent React/JSX. Composables keep multi-panel state straightforward without heavy hook ceremony. Nitro server routes (`server/api/`) cover agent orchestration and hide API keys in a single deploy to Vercel or Netlify. React's larger community and shadcn-style copy-paste libraries help long-lived products, but this is a bounded, focused build — we don't need that depth. The component library followed from `docs/02-requirements.md`'s accessibility bar — WCAG 2.1 AA on the review/correction flows, keyboard-operable modals, focus management on state transitions: Nuxt UI's dialog, form and focus-trapping meet that bar by default instead of us re-implementing it. Tradeoff: fewer off-the-shelf LLM chat UI examples in Vue; acceptable for a focused, fixture-backed demo.

**Deliberately cut:** Next.js + shadcn/ui stack; React ecosystem advantages we won't leverage at this scope. A bespoke component system — not worth building custom accessible primitives from scratch for a demo-scale UI when a maintained library already clears the bar.

---

## Product direction — Trace, an agent execution debugger — 2026-08-04

**Decision:** Scoped as **Trace** — vendor compliance audit with PDAO execution graph, checkpoint correction, and Postgres-backed replay.

**Alternatives considered:** Chat-only UI without execution graph; in-memory events without Postgres replay; separate non-Nuxt backend; Temporal-style durable workflow orchestration driving the agent's execution.

**Reasoning:** Operators supervising agent actions need behavior to be legible and correctable, not just observable after the fact — a chat transcript doesn't give them either. Schema-driven events (XState + Vue Flow) make reasoning inspectable; Postgres event log enables fork-and-replay from a corrected Decide node. Fixtures keep the demo deterministic. Temporal was considered specifically because it also talks about "replay" and "event history" — but it solves a different problem: durable execution across crashes and long timeframes, via deterministic replay of workflow _code_, invisible to the user. Trace's replay is a product feature — a human forks execution from a corrected decision and both branches stay visible — which is a data-modeling problem (branching event schema), not an execution-durability one. Temporal also requires a persistent worker process, which conflicts with the serverless Vercel/Netlify deploy already decided.

**Deliberately cut:** Multi-agent fleet UI, process discovery pipeline, live LLM graph structure, multi-user collaboration, full time-travel scrubber.

---

## Review gate — before Act, not after — 2026-08-04

**Decision:** The review gate sits between **Decide and Act**. The agent proposes a decision and the session pauses; only a confirmed or corrected decision proceeds to Act.

**Alternatives considered:** Gate _after_ Act — let the agent execute, then let the operator review the outcome and reverse it. Gate at every phase — approve Perceive, Decide, Act, and Observe individually. No gate — run autonomously and rely on the audit trail after the fact.

**Reasoning:** The action in this workflow is revoking a vendor's access to customer PII and billing exports. That is not meaningfully reversible even though the database row is: access was cut, the vendor was locked out, someone was paged, trust was spent. Gating after the act would make the audit trail a record of damage already done and reduce "correction" to "undo" — a weaker product claim, and a weaker data model, since reversal needs compensating events rather than a clean fork. Gating every phase would force confirmation of Perceive and Observe steps that carry no risk, which is review fatigue: it trains operators to click through, defeating the point of a gate. Placing exactly one gate at the irreversible boundary keeps human attention where the stakes actually are.

This shapes the schema, not just the UX: for a blocked vendor, `act` and `observe` have genuinely not run — they are not pending rows, they do not exist. A correction therefore runs them for the first time under the new branch rather than superseding and re-running them, which is why a seeded blocked session holds two events rather than four.

Tradeoff accepted: the agent looks less autonomous, stopping to wait rather than running to completion. That is the right trade for a supervision surface — the product is about making agent behaviour correctable, not about demonstrating autonomy.

**Deliberately cut:** Post-hoc reversal of completed actions, and per-phase approval gates. (The post-hoc half was later invalidated the moment the UI shipped a button that reached it — see _Reversal is a second action, not an edit_.)

---

## Database — Postgres (Neon), not in-memory or a document store — 2026-08-04

**Decision:** Postgres via Neon for the `sessions` / `agent_events` event log.

**Alternatives considered:** In-memory event array (no persistence); SQLite; a document store (MongoDB-style); a dedicated event-streaming system (Kafka-style).

**Reasoning:** The actual query patterns are relational, not document-shaped or stream-shaped: branch lineage is a self-referencing foreign key (`forked_from` / `superseded_by` on `agent_events`), and ordering within a vendor's history is a `sequence` column with a straightforward index — exactly what a relational DB models natively. In-memory doesn't survive a redeploy, which breaks the "land on a pre-seeded blocked session" requirement. SQLite means a local file, which doesn't fit a serverless Vercel/Netlify deploy that needs a network-accessible DB. Neon specifically gives serverless-friendly Postgres (connection pooling, scale-to-zero) that matches the deploy target without us operating a database server.

**Deliberately cut:** Kafka-style event streaming — real durability/ordering guarantees we don't need at this scale; a single indexed Postgres table already gives append-only writes and ordering. MongoDB — the `jsonb` columns on `input`/`output` already give schema flexibility for evidence/reasoning payloads without giving up relational integrity for the branch/session structure, so there's no real gap a document store would close.

---

## State — XState over plain reactive state or a hand-rolled reducer — 2026-08-04

**Decision:** XState statechart for the session lifecycle (`planning → running → awaiting_review → blocked → done`), wrapped by composables (`useAgentSession`, `useExecutionGraph`, `useReplay`, `useAuditTrail`).

**Alternatives considered:** Plain reactive `ref` holding a status string; a hand-rolled transition-table reducer; a Pinia store with explicit action methods.

**Reasoning:** All three alternatives can express 5 states and ~6 transitions without much trouble, but none of them structurally prevent an illegal transition — `status.value = 'done'` from anywhere in the codebase is still possible, enforced only by convention. XState makes illegal transitions impossible by construction, and the machine definition doubles as documentation instead of a second artifact to keep in sync with the statechart already in `docs/03-architecture.md`. The specific reason it wins over the hand-rolled reducer — otherwise the strongest, lowest-cost alternative — is that Trace's whole product argument is agent behavior should be legible and structural, not implicit; using a statechart for the session's own lifecycle holds the codebase to that same standard, not just the UI.

**Deliberately cut:** The hand-rolled reducer — noted as the safe fallback if XState ever feels like more machinery than a 5-state machine needs mid-build. Same correctness guarantee, just loses the free visualization.

**Revised 2026-08-05 — the machine governs the correction flow, not the session lifecycle.**

The original call was sound given what was known: at the time, session status was a stored column that something would have to transition between values, and guarding those transitions structurally was a real benefit. Deciding to _derive_ status from the events removed the thing the machine was going to guard. A statechart over a value that is recomputed from data on every read isn't enforcing transitions — it's restating a calculation, and a wrong one the moment the two disagree.

So the machine moved to where transitions actually happen: submitting a correction. `idle → editing → submitting → applied → refreshing → idle`, with four distinct failure branches — `rejected` (400, bad reasoning), `conflict` (409, already superseded), `notFound` (404), `failed` (network). Those are already distinguished server-side and each needs different words and different recovery on screen; `conflict` notably offers no retry, because resubmitting the same superseded event can never succeed. Expressing that as booleans invites the combination where `submitting` and `failed` are both true.

Tradeoff: the session lifecycle no longer has a statechart, so the `planning → running → blocked → done` progression is documented in prose and a pure function rather than executable structure. Given the progression is now genuinely a projection of the event log, that's the honest representation.

**Additionally cut:** `awaiting_review` as a session status. Event statuses can't distinguish "paused and correct" from "paused and wrong" — both are `blocked`, and the confidence gate decides which. Carrying an enum value nothing could produce would have misdescribed the model.

---

## Deploy — Vercel + Neon, wipe-and-reseed per deploy — 2026-08-04 → 08-08

**Decision:** Production ships on Vercel (Node serverless) + Neon Postgres over the pooled connection. Every deploy runs `nuxt build && pnpm db:push && pnpm db:seed` via `vercel.json` — wiping and reseeding Neon to the canonical blocked state before the new build goes live — with `/api/demo-session`'s cold-seed kept as the fallback if the build-time seed fails. Pushing to `main` deploys via GitHub Actions (`vercel deploy --prod` with a `VERCEL_TOKEN` repo secret, `concurrency: cancel-in-progress`); the manual CLI path still works.

**Alternatives considered:** Railway or Render, bundling Postgres and a long-running Node runtime together — only ever in the running over an SSE/long-lived-connection concern that turned out not to exist: nothing in the architecture streams, `/correct` is a plain synchronous POST, and Vercel's Node serverless functions (not edge) handle it fine. Vercel's own GitHub integration — attempted twice; it fails on the private repo without dashboard authorization for the Vercel GitHub App, and enabling it beside the Actions workflow would duplicate deploys. Seed-if-empty at deploy time — rejected: wipe/reseed guarantees reviewers always see the canonical demo regardless of what previous visitors did on prod.

**Reasoning:** Neon matches a serverless deploy (connection pooling, scale-to-zero) without us operating a database server, and `useDb()` reads `DATABASE_URL` at request time — the variable only needs to exist at Vercel's **Build** scope for the push/seed to run during the build. The workflow itself carries a lesson worth recording: it failed on every run for its first days on an empty `VERCEL_TOKEN` secret, and the miss was only caught because a rendered timestamp on the live site didn't match the format the code produces. An automation that fails silently in a way nobody reads is worse than no automation — the README documented it as the deploy path, so everyone stopped checking. The workflow now fails fast with instructions when the secret is absent, and runs `pnpm test` and `pnpm typecheck:logic` before deploying, because the build wipes the production database.

**Deliberately cut:** Railway/Render — operating a bundled Postgres+runtime for a capability the product doesn't use. Vercel-native Git hooks until the repo is authorized in the dashboard. Preserving reviewer-made corrections across deploys — reset-on-deploy destroys them, a real cost, but landing on a known blocked state is the point of the demo; stated plainly in the README, along with the fact that this is not a database anyone should keep anything in. Tolerating a failed `db:push` at build time — a schema that didn't apply fails at request time, worse than not shipping (the seed, by contrast, fails soft precisely because the request-time fallback exists).

---

## Build sequencing — walking skeleton over top-down or bottom-up — 2026-08-05

**Decision:** Phase-based build plan sequenced as a walking skeleton: a thin vertical slice through every layer first — one vendor, one correction, one replay, unstyled — proving fork-and-supersede against real Postgres before anything is broadened or polished. Phases are ordered by dependency and risk retirement, replacing the previous schedule-based plan.

**Alternatives considered:** Top-down — UI shell and three-panel layout first against mocked data, working inward toward the database and replay logic. Bottom-up — schema → API → state machine → UI in strict layer order, which is what the original plan implicitly did (replay landed late, after the graph UI was already built).

**Reasoning:** The fork-and-supersede replay mechanic is simultaneously the thing that differentiates this build and the least-proven part of the design. Top-down produces something clickable fast, which matters for the "complete a meaningful task in under 3 minutes" bar — but it risks discovering a flaw in the replay model late, with a finished UI already sitting on top of it and no runway to react. Bottom-up retires that risk first but risks having nothing demoable until very late, which fails the "did you think about the person using this" bar just as badly as a pretty UI with broken replay. The walking skeleton takes bottom-up's risk-retirement benefit without deferring visible progress: Phase 1 is deliberately ugly but real, end-to-end, and falsifiable. Tradeoff: Phase 1's output looks like slow progress and is partly throwaway, which takes discipline not to prematurely polish — the payoff is that a wrong assumption surfaces in Phase 1 instead of Phase 4.

**Deliberately cut:** Schedule-based planning entirely — progress is measured by phase exit criteria met. Also cut: building the Vue Flow graph before the replay mechanic is proven, which is what the original layer-by-layer ordering would have done.

---

## Gate engagement — pause on low confidence, not on action type — 2026-08-05

**Decision:** The gate exists between Decide and Act for every vendor, but it only _pauses_ when the agent's own stated confidence falls below threshold. Direction of the decision is irrelevant: a low-confidence retain would stop just as a low-confidence revoke does.

**Alternatives considered:** Pause on every decision — the operator confirms all five. Pause on irreversible actions only — every revoke stops, retains proceed. Pause on nothing and rely on after-the-fact correction.

**Reasoning:** Pausing everything is the naive reading of "human in the loop", and it is how review gates become theatre: four of five decisions in the demo dataset are unambiguous, and asking someone to approve four obvious calls to reach one real one trains them to click through the real one too. Pausing on irreversibility is more defensible and was the near-miss — but it fails the dataset honestly: Orillion's revoke is _correct_ and unambiguous (no DPA, everything expired), and stopping it would again be interrupting a human for no reason. What actually separates Meridian from Orillion is not that one revokes and the other doesn't; it's that the agent had conflicting evidence in one case and none in the other. Confidence is the variable that tracks "should a person look at this", so that is what the gate reads.

Tradeoff accepted, and it is a real one: **a confident-but-wrong decision passes straight through.** Thresholding on self-reported confidence trusts the agent's own calibration, which is exactly the thing you can't fully trust. This is why completed vendors stay correctable rather than being closed — the gate reduces how often a human is interrupted, it does not make the audit trail optional.

Worth stating plainly: this rule is embodied in fixture data, not implemented as an engine. No threshold is evaluated anywhere in the code. The chains in `fixtures/vendors.ts` are hand-authored to reflect it, and a unit test pins the invariant so the fixture can't drift into contradicting itself.

**Deliberately cut:** A configurable threshold, and any per-tier or per-scope escalation policy — both are real product surface, and neither is needed to demonstrate the correction loop. Also rejected when they came up again later in the week: modeling Zamp's other HITL triggers (financial threshold, pattern anomaly, document-matching failure) as additional gate-engagement rules — the confidence gate is fixture data, not an engine, so more trigger _types_ would only mean hand-authoring more flavors of pre-baked data. Breadth without depth, against the project's own stated evaluation bar.

---

## Event lineage — supersession determines the active path, not branch id — 2026-08-05

**Decision:** A vendor's active path is every event where `superseded_by IS NULL`, ordered by `sequence`. A correction inserts a new event that **reuses the original's `sequence`** and carries a fresh `branch_id`; upstream events are **shared across branches, never copied**. `branch_id` is lineage metadata for grouping and display — it does not determine what's current.

**Alternatives considered:** Make `branch_id` authoritative — pick the newest branch and read its events as the active path. Copy the whole upstream chain into each new branch so every branch is independently complete. Give the corrected event a new, higher `sequence` instead of reusing the original's.

**Reasoning:** Branch-as-authority reads well until a correction happens mid-chain: the new branch only contains events from the fork point forward, so reconstructing the full path means walking backwards through `forked_from` and stitching branches together on every read — and that walk gets deeper with each correction. Copying the upstream chain avoids the walk but duplicates events that genuinely only happened once; the operator would see `perceive` twice in an audit trail whose entire purpose is being a truthful record. Reusing `sequence` keeps ordering stable across a fork, so the audit trail doesn't need to renumber history to insert a correction. The rule that falls out — filter on one nullable column, order by one integer — is a single indexed query for both the graph and the audit trail, which is what keeps "what happened" and "what's current" from drifting into two systems that can disagree.

Tradeoff accepted: `sequence` is no longer unique per vendor, so it can't carry a uniqueness constraint, and any query that wants exactly one event per step must filter on supersession rather than relying on the schema. That's a real loss of database-level enforcement in exchange for an append-only history that never rewrites itself.

**Deliberately cut:** Storing a denormalised `is_active` flag on each event. It would make the query marginally simpler but introduces a second source of truth that can disagree with `superseded_by` — precisely the drift this model exists to prevent.

**Extended 2026-08-05 — downstream cascade, and where the rule is enforced.**

Building the continuation surfaced the case the original entry didn't cover: correcting a decision whose `act` and `observe` have _already run_. Three options — leave the stale downstream events live (they'd descend from a decision that no longer stands, so the active path would contradict itself), refuse the correction once downstream has executed (safe, but it makes the product's central promise conditional on timing), or supersede the whole downstream chain and re-create it on the new branch. Took the third: **superseding an event supersedes every still-live event after it in that vendor's chain**, each new event carrying `forked_from` to the one it replaces. Cost: one correction can now write five rows instead of two, and a vendor's history grows a generation per correction — acceptable, since that growth _is_ the audit trail.

The planner refuses rather than guesses if a continuation template doesn't cover every live downstream phase. Silently dropping an event would leave it active and orphaned, which is the one outcome this model exists to make impossible.

Where the rule lives also changed. Lineage logic moved out of the route handler into a pure `planCorrection()` returning `{ event, supersedes }[]`, executed by a thin transaction. Alternative was leaving it inline and testing through HTTP against a live database. The split makes the guarantee **structural instead of observed**: that return type has no field capable of expressing "change an existing event's content", so corrections cannot rewrite history for _any_ input — not just the ones tests happen to cover.

**Extended 2026-08-05 — session status is derived too, and `sessions.status` is gone.**

The same objection that ruled out an `is_active` flag applies one level up: a stored `sessions.status` is a second source of truth that can disagree with the events it summarises. It had already drifted — nothing updated it after a correction, so a resolved session still read `blocked`. The alternative was to keep the column and write the derived value on every correction, which is workable but reintroduces exactly the "remember to update it" failure mode.

Dropped the column and the `session_status` enum; `deriveSessionStatus(events)` computes it: any live blocked event → `blocked`, every vendor reaching `observe` → `done`, otherwise `running`, empty → `planning`. Blocked deliberately outranks done, so one unresolved vendor holds the whole session.

Tradeoff accepted: a future multi-session dashboard can't filter on status in SQL — it would have to load events per session or reintroduce a projection. At demo scale that's free, and correctness-by-construction is worth more here than a query optimisation for a screen that doesn't exist.

---

## ORM — Drizzle over Prisma — 2026-08-05

**Decision:** Drizzle ORM with `drizzle-kit` for schema and migrations, over `postgres.js` as the driver.

**Alternatives considered:** Prisma; Kysely; raw SQL with hand-written migrations and hand-maintained types.

**Reasoning:** The schema is two tables. Prisma's real strengths — a generated client, mature migration tooling, relation ergonomics across many models — mostly pay off at a scale this schema doesn't have, and its codegen step inserts a build between editing the schema and getting typed queries back. Drizzle's schema is plain TypeScript, so `server/db/schema.ts` is simultaneously the migration source and the type source: `$inferSelect` types flow straight into the Nitro handlers and on into the Vue pages through Nuxt's typed `$fetch`, with nothing to regenerate in between. That matters more than usual here because the event schema _is_ the product — every handler and both UI lists read the same `superseded_by` / `forked_from` shape, so a single source for those types removes a whole category of drift. Honest wrinkle: the self-referencing `forked_from` and `superseded_by` columns needed an explicit `AnyPgColumn` annotation to break circular type inference — mildly awkward, but ordinary TypeScript rather than a schema-DSL limitation, and confined to two lines.

Tradeoff accepted: Drizzle's migration story is less battle-tested than Prisma Migrate, and the schema is applied with `drizzle-kit push` rather than a versioned migration chain. That's fine against a single environment and would not be fine across staging and production.

**Deliberately cut:** Prisma's generated client layer. Also cut, for now, a versioned migration chain — `db:generate` is already wired up in `package.json`, so adopting reviewed migrations later is a workflow change rather than a restructure.

---

## Accessibility and motion — fix the tokens once, never fade an AA-tuned color — 2026-08-05 → 08-08

**Decision:** Nuxt UI's default semantic color shades are overridden once, globally, in `app/assets/css/main.css` — darkened to the 700/800 shade in light mode, 400 in dark. `opacity-60` was removed as the visual cue for superseded content (background tint and dashed border instead), and all shared motion presets (`useMotionPresets.ts`) are transform-only — position/scale, never `opacity` — for any element whose colors are tuned for AA contrast. When a dark-mode toggle later shipped, the existing axe-core suite was parameterized over both color modes rather than trusting the palette to port.

**Alternatives considered:** Patch each failing component instance individually — the approach actually tried first; it kept surfacing new failures as new scenarios got tested, because the problem wasn't any one component's color choice, it was the token layer every component draws from. Accept the defaults and narrow the accessibility claim to "keyboard-operable" without the AA contrast guarantee — rejected; the requirements doc sets that bar on the review/correction flows specifically. Re-theming through Nuxt UI's documented `ui.colors` mapping — rejected: it swaps _which_ color family a semantic name points to, not the shade index each component variant reaches for, which was the actual problem.

**Reasoning:** `@axe-core/playwright` was run against real rendered pages and found the same failure shape everywhere: `text-error` at 3.3:1, `text-warning` at 1.78:1, `text-muted` at 2.25–3.27:1, white-on-solid buttons between 2.21:1 and 3.8:1 — all short of the 4.5:1 AA floor. Fixing the tokens once means every current and future use of `text-error`, a `UBadge`, or a `UButton` inherits a compliant color instead of each call site needing to know to override it.

One root cause kept recurring in different costumes, and naming it is the durable lesson: an ancestor's `opacity` composites a color toward the background, so **an opacity fade over an AA-verified color is an unverified color at every other opacity value.** It showed up first as the static `opacity-60` on superseded events — applied to the exact content the requirements say must stay "clearly marked, not hidden" — then again as opacity entrance fades that let axe sample a mid-transition frame (3.32:1), and again in dark mode on a `<Transition>` swap (1.09:1) that had been shipping unverified because dark mode had no reachable toggle. Transform-only presets can't shift a rendered pixel's contrast ratio, so entrance motion is free to use everywhere without re-verifying contrast per usage. De-emphasis is where contrast goes to die.

Tradeoff accepted: the darkened palette is visually heavier than Nuxt UI's defaults — less of the airy, light-tint look the library ships with. A legitimate cost for a product whose evaluation criteria separate visual polish (not judged) from whether the interface was actually thought through for the person using it (judged) — accessibility is squarely the latter.

A related call from a later pass, on honest claims rather than colors: where the app claimed an ARIA pattern it hadn't finished implementing, the claim was lowered to the one the markup actually honours rather than the implementation raised to meet it. `UiSegmentedControl` is a `radiogroup` of `radio`s, not a `tablist` with no `tabpanel`s to point at; the worklist's selected row is `aria-current`, not an `aria-selected` the accessibility tree was dropping entirely; the focusable panel separator gained the arrow keys and `aria-valuenow/min/max` its role owed. The weaker, complete claim beats the stronger, partial one — and the screen-reader path must not be worse than the visual one.

**Deliberately cut:** Opacity-based de-emphasis anywhere over status colors, in static classes or in motion. Raising the weaker ARIA claims to the stronger patterns (`role="grid"` with cell-level navigation on the worklist, real tab panels for the view switch) — a large amount of machinery to make one attribute legal, on surfaces whose honest semantics are simpler.

---

## Visual identity — cobalt/Geist, and colour reserved for attention — 2026-08-05 → 08-08

**Decision:** The accent is a custom cobalt scale anchored at `#0044CC`, with Geist/Geist Mono via `@nuxt/fonts`, hairline borders over shadows, and two radius tiers (6px controls / 14px panels). Status tone and icons are centralised in `useStatusTone()` + `StatusBadge.vue`, so call sites can't drift out of the axe-verified shades. And colour in the worklist means exactly one thing — act on this: amber marks a gated row and nothing else in the table is tinted; `done` is muted ink; the Decision column drops its red/green and keeps its icons; Confidence swaps its `text-error` for full-ink weight below the threshold. The gated status itself — "Needs attention", Zamp's own product term — sits on the warning palette, not error red.

**Alternatives considered:** The framework default green, then indigo — both read as stock SaaS rather than a deliberate choice; indigo was the shipped first call before the user picked cobalt. The Paper reference's ink hierarchy — one color at rgba opacities (0.92/0.72/0.56/0.40) — rejected: it conflicts directly with the accessibility entry's no-opacity rule, so the same four-level hierarchy shipped as solid, individually contrast-checked shades. Keeping the Decision column's red/green as "the substance of what the agent concluded" — reasonable, and rejected because a revocation is a _direction_, not a failure; on most of these rows it is the correct call, and red said otherwise. A teal accent was written down as a swap at one point and never landed — cobalt is what ships.

**Reasoning:** Cobalt measures 7.78:1 on white and stays visually distinct from the success/warning/error semantic colors, so brand and status don't compete for attention. Geist Mono fixed a real gap: `font-mono` was used for session IDs and evidence JSON with no mono family ever configured, silently falling back to the OS default.

The colour-restraint pass was measured, not aesthetic: "Revoke access" and "Low · 61%" rendered the identical `oklch` red in adjacent columns with unrelated meanings; twelve of fifteen rows were green in two columns at once, so the palette's loudest signal landed on the rows where nothing was wrong; and `REVIEW_THRESHOLD = 0.75` is exactly what gates a row, so a red confidence cell and an amber status badge were the same fact in two hues. Nothing depended on colour alone — icons already separated retain from revoke, status already had shape and label, the confidence band already says "Low" in words — so removing hue removed no information. "Needs attention" is amber rather than red because a review gate is a pause for human judgment, not an error state — and red collided visually with the revoke recommendations and unmet-criterion tags on the same screen.

**Deliberately cut:** The reference's "puffy inset+drop shadow" buttons — its own components section states hairlines beat shadows, so the stated rule was followed over the swatch that contradicts it. Tinting the Decision icon back red/green. Shape-encoded status silhouettes (`StatusShape.vue`) as the primary encoding — partly retired when graph and table unified on one Lucide icon set via `useStatusTone`: mismatched warning and done glyphs on adjacent panels read as inconsistent state, not intentional encoding.

---

## Provenance an operator can read — labels, citations, and the human's own evidence — 2026-08-06

**Decision:** Everything an operator reads is written for them rather than lifted from the schema: `shared/utils/labels.ts` maps slugs and enum values to display text (`soc2-type-ii` → "SOC 2 Type II report", `seq 2` → "Step 2 of 4"). The raw-JSON "Evidence" dump became real document rows with status chips and dates, read from the run's _own_ perceive step. A decision's `evidenceRefs` render as clickable citation chips that scroll to and highlight the document they name. Decisions carry `criteriaResults` — a per-criterion verdict (`met` / `unmet` / `not-applicable`) with a note grounding each one in evidence. And a correction can name the criterion it disputes (`disputedCriterion`) and cite documents from the run's perceived record (`evidenceRefs`) — the same field, in the same key space, that an agent decision uses, so a human correction renders the same "Based on" chips resolving into the same documents.

**Alternatives considered:** Deleting the identifiers outright as developer noise — rejected: for a governance tool the exact event ids and sequence numbers _are_ the audit-defensibility story, so they're demoted to tooltips and a collapsed "Raw event data" disclosure, not removed; this is still a debugger. A boolean `met` for criteria — rejected: a low-risk vendor doesn't _fail_ the SOC 2 requirement, it isn't subject to it, and collapsing that into `false` would report an exception where none exists. A file-upload input on the correction form — the obvious reading of "attach a supporting doc" — rejected on a compliance argument rather than an effort one: a file attached at correction time was by definition _not_ in the record this run evaluated, and honouring an upload would mean either mutating what the agent saw (the one thing an execution debugger must never do) or rendering a chip that resolves to nothing. Pre-seeding the operator's citations with the agent's — rejected: it puts documents on the human's record that the human never chose, which is precisely the provenance defect being fixed. Making citation required — rejected: an operator can legitimately overrule on judgement alone, and a required field would push them to cite something arbitrary to get past it.

**Reasoning:** The persona is an IT/governance reviewer, not the person who designed the schema, and the panel was asking them to decode the data model before they could do their job. The citation link is the part worth calling out: `evidenceRefs` and `documents[].type` already shared a key, so the agent _was_ citing its sources — the UI simply never followed the link, leaving the reader to hunt to a different node and read JSON. Making that traversable needed **no new data**, and it's exactly the grounded-citation behaviour a real LLM agent emits, so it survives the eventual model swap. Documents resolve from the perceive event rather than the fixture definition specifically so the record reads as it stood when perceived.

`criteriaResults` earns its data-model growth by making the confidence numbers legible instead of arbitrary: Orillion is "3 of 3 applicable requirements not met" at 96%, Meridian is "1 of 3" at 61% with a signed DPA, current W-9 and an interim attestation sitting right there — which is precisely why a human should look at it. And until this pass, the _human's_ override was the only node on the record with no provenance at all — in a tool whose whole claim is that you can audit the agent. The demo's canonical case made the argument on its own: Meridian's record holds an interim attestation signed five days after its SOC 2 lapsed, the agent cites only the SOC 2, and the authored narrative is that it never weighed the attestation — so the operator's correction is about a specific document already on file, and the form had given them nowhere to say so but prose.

**Deliberately cut:** Recording _which_ criterion a live correction re-evaluates as met — `disputedCriterion` already names it in prose, and a second, parallel representation invites the two to disagree. Any visual distinction between agent-cited and human-cited chips — the header already says "Corrected by an operator". Server-side rejection of unresolvable citations — bad members are filtered, not rejected, because a correction the operator has already written reasoning for should not fail over supporting context. Forwarding the original decision's `confidence`/`evidenceRefs` onto the corrected event's output.

---

## Four gates, four different reasons — reversing "exactly one vendor needs a human" — 2026-08-06

**Decision:** The live run stops four vendors at the review gate instead of one, and each stops for a structurally different reason. Meridian is unchanged (mitigating evidence the agent never weighed). Ledgerline stops with _every criterion met_ — its SOC 2 is current but the report's scope excludes the billing-export pipeline the access grant points at. Ferrous stops on its own classification: the tier field says `vendor`, so the processor-only criteria ruled SOC 2 and DPA `not-applicable`, while the access scope grew to include customer PII this quarter. Solstice stops on _absent_ evidence rather than expired — the registry returned no DPA row at all, and "never signed" and "not fetched" are the same empty field from the agent's side.

**Alternatives considered:** Two gates rather than four — enough to make the queue plural at a quarter of the churn, but a two-item queue still reads as a special case. Reusing Driftwood and Halcyon, the two vendors already carrying lapsed documents — rejected because their entire narrative is _clean through the last run, lapsed since, nothing mitigating, therefore a confident revoke_, and that confident revoke is the counterexample that makes the gate's rule legible; converting them would have left the run with no example of the gate correctly declining to fire. Repeating Meridian's failure mode three times — less code, teaches nothing new. Letting the extra gates sit in the list without holding the session — rejected because it makes the status word mean nothing.

**Reasoning:** The single-gate invariant was a defensible call — "a working gate should catch few genuine exceptions, not many" — and the fixture test enforced it. What it cost was the queue. With one item, the "Needs attention only" filter had nothing to filter, the attention count was decorative, and the gate looked like it fired for one hand-picked reason rather than expressing a rule. Four out of fifteen is still a minority, and the eleven that ran clean plus the two that revoked confidently keep the ratio honest.

The distinctness is the actual content. A gate that only ever fires on "a required document is missing" is a null check with a UI; the four cases together say the gate is watching the agent's confidence, not the checklist's outcome. Two of them are only expressible _because_ the gate keys on confidence: Ledgerline has zero unmet criteria, and Ferrous's recommendation is one an operator would very likely confirm — its correction fixes the reasoning, not the outcome. Solstice's case is about evidence quality rather than policy, where the right operator move is to check the source system, not to make a call.

Session status needed no code change — `deriveSessionStatus` already returns `blocked` if any active-path event is blocked, so the queue drains one correction at a time on its own. One supporting change was needed: `seedCurrentRun` now staggers `createdAt` a second apart, since every event in a run previously shared one timestamp — harmless with a single gate, and non-deterministic with four, because which decision the session led with was left to the database's tie-break.

**Deliberately cut:** Any ordering of the attention queue by severity, confidence, or age — it is register order, and a "most urgent first" rule would need a definition of urgent that the fixture set doesn't have. Distinct affordances per failure mode — Ferrous's correction confirms an outcome while Meridian's reverses one, and Solstice's real resolution is "re-fetch and re-run" rather than a decision at all; the correction form treats all three identically, which understates two of them. A "verify at source" action for evidence-quality gates is the strongest thing left unbuilt here.

---

## Seeding is idempotent under concurrency — the cold-start race was real — 2026-08-06

**Decision:** `GET /api/demo-session` re-checks for an existing session inside a transaction holding `pg_advisory_xact_lock`, and seeds only if it still finds none. The unlocked read stays as a fast path, so the steady state — every request after the first — is unchanged.

**Reasoning:** Measured, not theorised. Eight concurrent requests against an empty database produced **72 sessions and 1672 events** — eight complete workspaces — because every request read zero sessions before any of them had committed. The fix brought the same test to exactly one workspace, with exactly one response reporting `seeded: true`.

This is worse than an ordinary duplicate-insert bug because nothing downstream can detect it. A session carries only an id and a timestamp, so a doubled seed renders as twice the legitimate-looking audit runs. The schema cannot object: multiple runs over the same vendors is the intended model, which is exactly why it can't distinguish a second seed from a next quarter. There is no constraint to add here that wouldn't also forbid the real thing.

The lock is transaction-scoped rather than session-scoped so it releases on rollback as well as commit — a seed that throws must not leave the endpoint permanently deadlocked for every later visitor.

**Alternatives considered:** A unique constraint or partial index — rejected per the above; it would have to encode "only one workspace ever". Relying on `postgres({ max: 1 })` to serialise — it does serialise queries, but not a read-then-write straddling two awaits; the 72-session measurement is with `max: 1` already in force. An in-process guard (a module-scoped promise) — correct for one Node instance and useless across serverless instances, which is the deploy target.

This revises `docs/03-architecture.md`'s "multi-session concurrency / locking — not a concern at this scale". It was, at exactly this scale: one cold URL and a couple of simultaneous visitors.

---

## The test suite cut to the files that carry a depth claim — 2026-08-06

**Decision:** The unit suite is now `replay`, `graph`, `correction-machine`, `session-status`, and a trimmed `fixtures` — 5 files, down from 11 — and the Playwright browser suite is deleted outright (specs, config, and dependencies), not disabled. `pnpm test` is the whole automated suite; browser behaviour is checked by hand against `pnpm dev`.

**Alternatives considered:** For the unit files, moving the cut ones to a `deprecated/` folder and narrowing the glob — rejected: they're pure functions one `git revert` away, unlike the browser suite's reinstall-away-from-unrecoverable investment (which is why an earlier "opt-in, kept on disk" call was tried for Playwright first). For Playwright, keeping only the accessibility spec for its axe matrix — it had caught a real contrast bug — rejected on the same grounds, and because the shade overrides it guarded are now centralised in `useStatusTone`, where a manual read reaches them.

**Reasoning:** Runtime was never the argument — the full unit suite ran in 801ms. The cost is maintenance surface and reviewer signal. A third of the suite asserted label maps, em-dash fallbacks, and titleize behaviour: a copy edit breaks them and no product claim depends on them. With the browser suite gone, Vitest is the default verification step for every agent loop, so every test in it is a standing tax on every future change. Files that each map to a stated depth claim — checkpoint replay, graph legibility, HITL correction, agent state, fixture coherence — make a suite a reviewer can read in one sitting and take at face value.

The browser suite's record argued for deletion over dormancy. Over its last sessions it produced, in order: two pre-existing failures unrelated to any change in flight; four failures from a stale assertion and a ground-truth query that counted superseded events; and six phantom failures caused purely by a dev server occupying the port Playwright manages. Eleven investigations, one of which was a real product bug — the tests were reporting on the harness more often than on the app. The deeper problem was shared state: specs ran against whatever session the demo endpoint considered latest while another spec concurrently corrected a vendor in that same database, so several tests carried paragraph-long comments explaining which vendors were safe to assert on. Tests that need that much prose to stay deterministic are measuring the fixture's mutability, not the product.

Two earlier entries are superseded here, since both argued _for_ tests now deleted. The fixture-invariant sweep (every cited document exists, tier-scoped criteria never `met` below tier) is gone over the historical runs; what survives in `fixtures.test.ts` is the structural core — exactly one block at the gate, revoke ⇔ an unmet criterion, the confidence threshold, one branch per vendor, deterministic builds. The general lesson stands and is why any invariants survive at all: this demo has no live model, so a fixture that contradicts itself is indistinguishable from a product bug. And the integration test asserting row-level correction immutability against real Postgres is deleted — the guarantee is unaffected, because `planCorrection()`'s return type has no field capable of expressing "change an existing event's content". Deleting the test removes the runtime proof, not the property; that was the whole point of moving the rule out of the route handler.

**Deliberately cut:** Automated WCAG runtime checking. The `useStatusTone` shade overrides and the AA-tuned tokens in `main.css` are still in place and still the rule; what's gone is the runtime proof. A real loss, stated plainly rather than dressed up — the mitigation is that accessibility here is enforced by shared primitives rather than per-component styling, so a manual check has one place to look. Also cut: all DB-backed verification — `pnpm test` no longer touches Postgres, and seeding correctness is verified by running the demo, which is how a reviewer will encounter it anyway. All deleted files are recoverable from git history if a regression argues for one back.

---

## Execution graph legibility — lanes, lineage edges, and colour that means one thing — 2026-08-06 → 08-09

**Decision:** The graph lays out variable-height **lanes** of full phase cards, one per vendor, with superseded history drawn by default (`showHistory` on). Phases a vendor's chain never reached render as dashed placeholders from a separate `pendingNodes` array and a separate node type — never as synthesized `TraceEvent`s. Lineage is drawn as three edge kinds with distinct meanings: `flow` (execution caused the next step), `supersedes` (this step no longer stands), and `compensates`/`Reverses` (this action undid an earlier one). A correction whose act already ran draws the **fork**: the shared perceive feeds both the superseded decision and the operator's, because it genuinely happened once. A superseded step takes back its own column in the row it ran in whenever nothing live stands there, so the live path routes through it. Generation numbers count forward from the original decision, fixed at the moment a step is superseded. Amber is reserved for gates; the four phase hues live only on the icon rail and column headers — a channel that carries no state.

**Alternatives considered:** Collapsible summary lanes for clean chains — shipped, then removed within a day: expanded attention vendors read as a coherent review surface while eleven collapsed strips read as a different UI, and one visual language beat the density win. Leaving un-run phases as empty columns — honest only to someone who already knows the chain length; "the agent hasn't got there yet" and "the canvas failed to load" looked identical on the one screen whose job is making execution state legible. Synthesizing `pending`-status events through the normal path — rejected because a fake event with a fabricated id is exactly what the audit trail, the replay planner, and `activePath` must never see; a separate array makes that structurally impossible rather than conventional. Hiding or dimming the first pass's executed act/observe under the history toggle — rejected: they carry `superseded_by: null` deliberately, and filing them under _superseded_ would assert a revocation that really happened never did; a third visual state would overload the one signal a reader uses to tell a standing step from a replaced one. Measuring rendered node dimensions back into the layout — the standing answer is no: `buildGraph` stays a pure function, testable without mounting a canvas.

**Reasoning:** The grid emitted a straight four-node line per vendor — no branches, no merges — so Vue Flow was rendering a table with rounded corners. The only real two-dimensional structure in the data is the superseded stack, and it was off by default; turning it on is what makes the canvas earn its place, because a correction's branch is exactly the thing a table cannot draw.

Every edge is a claim that has to hold. `flow` means execution caused the next step — nothing the first pass observed caused the operator to overrule it, so no flow edge runs into a corrected decision; an intervention has no execution parent, and the `supersedes` edge plus the card's operator mark carry that. The fork falls out of the architecture doc's own rule — upstream events are shared across branches, never copied — and drawing only one branch of it left the operator's decision with nothing leading into it. Generation numbers counting _backwards_ from the live tail made a card's identity depend on what happened after it — correct a vendor again and the same card silently renumbered, a disqualifying property on an audit surface whose claim is that the record doesn't change when something new happens. Counting forward from the root fixes a number to a step at the moment it is superseded.

Colour follows the same discipline as the worklist. Phase is a fixed property — which column a card sits in — so a hue on the rail can only ever be read as "which kind of step", never "how did it go", and the component withholds the hue from any blocked, running or superseded card so status keeps the rail whenever it has a claim. The gate stays the only chromatic thing that means _act on this_.

**Deliberately cut:** Re-collapsible lanes (expansion shifting the row you're reading is worse than the scroll). Animating the superseded pass in a second, dimmer trail — two markers make a busier canvas making a quieter point than the still edges already make. Per-phase colour on card bodies or borders — the border is already status's. A projected edge previewing what an un-run step would do — the gate exists precisely because it might come out differently after a correction, and drawing a presumed outcome would undercut the reason to look.

---

## One route, two views — supersedes the homepage/vendor-route split and the cross-run history — 2026-08-07

**Decision:** Trace is one page. `/session/:id` and `/session/:id/vendor/:vendorId` are deleted; `/` carries the whole product as three panels, and the centre column switches between two representations of the same run — the worklist table and the full execution graph. Representation lives in `?view=table|graph` alongside the `?vendor=` selection that already existed. "Debug this run" opens the graph framed on that vendor's lane. One `useExecutionGraph`, one `useReplay`, one post-correction watcher, and one filter model: the Status facet narrows the graph's lanes as well as the table's rows, retiring the graph's separate `attentionOnly` switch. `TaskPanel` is deleted — the worklist table _is_ the worklist. Cross-run history goes with it: `fixtures/history.ts`, `seedHistoricalRun`, `/api/vendors/:vendorId/history`, `vendorHistory()` and the detail card's "Audit history" list are all removed, and the demo seeds one run instead of nine.

**Alternatives considered:** Merging only the two `/session/*` routes into one vendor-aware page and keeping `/` as the worklist — the agent's recommendation, on the grounds that those two files were the same component tree twice over while `/` sits at a different altitude (_what do I act on today_ versus _why did this happen_). Overridden by the user in favour of the full collapse. Keeping cross-run history as an inline preview in the detail card, where the machinery already existed and cost no route — also rejected; the user cut it outright. Folding `/` into the graph page and deleting the table (the shape first proposed) — talked out because it would have left every correction to be made against a fifteen-lane canvas with no calm surface for one vendor; the step detail panel turned out to answer that objection, since a correction is written there regardless of which representation the centre column shows.

**Reasoning:** The duplication was structural, not cosmetic. The two session routes ran the same four composables, mounted the same `NodeDetail` with the same replay prop, and carried the same post-correction watcher copy-pasted almost line for line; above them sat two vendor lists that could disagree, since `TaskPanel` was `VendorTable` minus search, filters, confidence and sort.

The sharpest argument came from the filters. `attentionOnly` and `statuses: ['blocked']` are the same predicate under two names, and only one of them had search, tier and scope alongside it. Collapsing them means narrowing the table narrows the canvas — fifteen lanes become four by typing in the box above them — which is something neither page could do while they were separate. That is the thing the merge bought that a shared component never would have.

The history cut is a real loss and is worth naming as one. Provenance is now within-run only — citations into the perceived record, per-criterion verdicts, superseded branches. The cross-run story those eight backdated quarters told, _this vendor was clean for two quarters and then lapsed_, is gone from the product. The seed dropping from nine sessions to one is a side effect, not the justification.

**Amended the same day — the third view didn't survive its own URL.** A single-vendor `steps` view (`VendorStepper`) shipped with the merge and was cut within hours: `?vendor=x&view=steps` and `?vendor=x&view=graph` were two URLs for the same request — _look at this vendor_ — differing only in whether the surrounding lanes were drawn. The graph is the survivor because the lanes either side are not chrome: what makes a superseded branch legible is the live chain drawn beside it, and what makes a stalled vendor legible is the fourteen that didn't stall. `fitView` on the selected lane gives the close read without giving up the context.

**Deliberately cut:** Cross-run history and everything seeded with it. Putting the selected step in the URL — `?vendor=` and `?view=` each can't be reconstructed, while the step is re-derived from the vendor's chain. Renaming `components/home/` now that there is no "home" — a directory rename touches every call site and changes no behaviour.

---

## The operator argues with the agent — one live model call, at the gate — 2026-08-07

**Decision:** Added a challenge thread at the Decide node. The operator writes in plain language; the agent defends its call from the evidence it actually had, concedes when the argument holds, and returns an optional `suggestedCorrection` that pre-fills the existing correction form. Groq (`openai/gpt-oss-120b`) behind one module, `server/utils/challengeModel.ts`. The conversation is stored on the corrected decide as `output.challengeTranscript` and rendered as a collapsed "Corrected after an N-turn challenge" disclosure. Everything else — graph, seed, lineage planner, replay — stays fixture-deterministic. This **narrows** the earlier _no live LLM call in the MVP_ call rather than reversing it: no model in the execution path, one model call at the surface where a human argues with a decision.

**Alternatives considered:** Keeping the form-only correction and claiming the brief's "conversational agent" as deliberately rejected — the honest fallback, and what shipped until then. Rejected because the operator's prose was _inert_: `reasoning` was stored, rendered, and read by nothing, and the continuation was a function of a dropdown value. An agent responsive to an enum is not a conversational partner under any reading. **Fixture-scripted replies with keyword matching, with the LLM as an optional upgrade** — the plan carried in from an earlier draft, and inverted here: a reviewer will type something off-script within thirty seconds, and a canned deflection at the moment the product makes its boldest claim is worse than having no chat at all. Chat as the primary navigation, replacing the graph — rejected outright; that trades the thing this product _is_ for the thing it was built against. Persisting each turn as its own event — rejected: chat turns are provenance for one decision, not phases of execution, and giving them rows would put them in the graph and the phase sequence.

**Reasoning:** Three models were probed against the real gated fixtures before any UI existed, on three cases: concede to genuine evidence, hold against a weak argument, and refuse an invented one. `qwen/qwen3.6-27b` fails JSON mode outright (every call 400s). `llama-3.3-70b-versatile` was fastest and passed two — then, told about an ISO 27001 certificate and a pen-test that do not exist, **flipped a revocation to retain on them**. `openai/gpt-oss-120b` refused: _"I cannot locate a SOC 3 report or the March pen-test in the documents on file."_ That single case decided the model, and it is worth being precise about why the code alone could not have saved it: llama returned `evidenceRefs: []`, which **passes** the grounding validator. The validator stops fabricated _citations_; it cannot stop a model being talked into a wrong conclusion while citing nothing. It is the floor, not the guarantee, and model choice carries the rest.

Two defects surfaced only by driving it. First, the agent never conceded — on Meridian it restated the SOC 2 criterion three turns running. The prompt licensed conceding to _new evidence_, but Meridian's documented failure is that it **ignored mitigating evidence it already had**, so the operator's case is a judgement argument and the agent had no permission to accept one. Fixed by stating that the operator outranks it and may override on misapplication, unweighed evidence, or mitigated risk — and that restating a criterion already acknowledged is not a defence. An agent that cannot be argued with makes the whole surface a dead end.

Second, roughly one call in three failed as "the agent could not be reached". It was neither: `gpt-oss-120b` is a reasoning model that emits 1,100–2,000 characters of internal reasoning before its answer, spending the same budget, and `max_tokens: 700` truncated the JSON mid-object. Raised to 2,500 and `finish_reason: "length"` is now its own failure — a truncated answer can still parse as valid prefix JSON, and half a concession is worse than none on a record the operator signs. Eight consecutive clean calls after.

The no-key path is a first-class state, not a degradation: the button reads "Correct this decision" instead of "Challenge agent", the form says why in one line, and the correction path is untouched. `challengeEnabled` rides along on the `/api/demo-session` call the page already makes rather than costing a request to learn whether one button is enabled.

**Deliberately cut:** Streaming the reply — a 0.8–2.2s wait with a real loading state is honest, and token-by-token rendering is polish on a surface whose risk is what it _says_, not how fast it says it. Retrying a truncated or rate-limited turn automatically — the operator sees what happened and decides, which is the same principle as never auto-applying the correction. An LLM integration test — it would test model variance, which is exactly what the fixture-driven decision exists to keep out of the suite. Any model call outside this one surface.

---

## A correction is a signal, not a one-off — 2026-08-07

**Decision:** When a correction lands, `shared/utils/generalize.ts` asks whether the defect the operator named applies to any other vendor in the run, and the answer is rendered on the corrected decision itself. Four hand-authored rules, one per way a decision goes wrong in this dataset: tier/scope contradiction, absent-vs-expired document, met-but-out-of-scope evidence, and mitigating evidence left unweighed. Matches sort executed-first, exclude the corrected vendor and anything a human already handled, and each is a button that opens that vendor's lane. Nothing is ever applied automatically.

**Alternatives considered:** Leaving corrections terminal, as they were — rejected because the correction is the highest-value signal the system produces (a human naming the exact defect, with criterion and evidence attached) and it went nowhere; one vendor got fixed while the same mistake sat untouched in eleven other lanes. **Auto-applying the correction to every match** — rejected outright: bulk-applying one person's judgement across a dataset is precisely the unsupervised action this product exists to argue against, and it would turn the strongest moment of human control into the weakest. Surfacing it as a toast — rejected as transient: this is a property of the correction, and a reviewer opening the step next quarter should see what the operator saw. Learning the rules from the corrections themselves — out of scope and dishonest at this size; four corrections is not a training set, and pretending otherwise would be the sort of claim the rest of this repo is careful not to make.

**Reasoning:** Zamp names the signal this throws away: _"An agent platform naturally accumulates valuable training data: successful tool trajectories, failed attempts, human corrections, approval decisions, and golden evaluations."_ And the reason storing it isn't enough on its own: _"Memory retrieval does not scale into learning."_ ([Problems we're solving](https://www.zamp.ai/blogs/problems-were-solving)). Four corrections is not a training set, so this does the honest small version — asks whether the defect generalises, and makes a human decide.

Coverage was checked against the real dataset _before_ the feature was designed, because a generalisation panel with nothing to generalise to is worse than none. The rule that pays is **absent-vs-expired**: Solstice stopped at the gate because the registry returned no DPA and the agent cannot tell "never signed" from "not fetched" — and Orillion Cloud has the same empty field, was decided at **96% confidence**, and _its revocation already executed_. That is the confidence gate's admitted weakness (a confident-but-wrong decision passes straight through) made visible by the operator's own correction, and it is the hand-off into compensating actions.

Two details carry weight. Matches are read from the **event log**, not the fixture module — the question is what this run perceived, which is the same rule `perceivedRecord` already states. And the rule fires only on the criterion the operator actually **named**: correcting Solstice while disputing the tax criterion produces nothing, even though the DPA is still missing. Keying on the stated criterion is what makes this the human's judgement generalising rather than the system deciding on its own what the defect was. An empty result is still rendered — "No other vendor in this run matches" — because hiding the panel would leave the operator assuming the question was never asked, and "checked, nothing else" is a real answer.

**Deliberately cut:** A worklist filter action ("review all matches") — the per-vendor button already goes where the operator needs to be, and a filter implies a batch workflow that the no-auto-apply decision rules out. Persisting the generalisation as an event — it is derived, and storing a derived answer is the same objection that keeps session status out of the schema. Any rule that would fire on a vendor the operator has already corrected.

---

## Reversal is a second action, not an edit — 2026-08-07 → 08-08

**Decision:** Correcting a decision whose act already ran no longer supersedes that act. `planCorrection` splits into two modes behind an exported `correctionContext()`: **replay** (parked at the gate — act and observe never ran, so the correction reuses `target.sequence` and creates them) and **compensate** (the act executed — the _decision_ is superseded, the act and its observe stay **live**, and a second pass of the loop is appended from the live tail whose act carries a new `compensates` foreign key back to the one it reverses). The graph switches from sequence-derived columns to phase-derived columns plus a cycle row, so the second pass draws _below_ the live row as superseded generations draw above it. `compensates` is a first-class nullable FK on `agent_events`.

**Alternatives considered:** Keeping the cascade — superseding act and observe and writing fresh ones, which is what shipped until then. Rejected because it makes the audit record assert that a revocation which really happened never did; on a product whose entire claim is that the trail can be trusted, that is the worst available bug, and the shipped "Challenge this decision" button walked straight into it. **Leaving the original decision live and adding a `reversedBy` pointer instead** — the near-miss, and genuinely tempting because it keeps the causal chain intact on the live path. Rejected on cost: `find(phase === 'decide')` is the "which decision stands" query at five call sites, a live superseded decision stays challengeable, and the `already-superseded` refusal disarms. Storing `compensates` inside the act's `output` JSON — rejected: it is _structure_, not content the phase produced; the orphan invariant stops being a queryable predicate, and the FK stops being real integrity. Refusing post-hoc corrections outright and hiding the button — considered and rejected as a retreat: the fixture header already admits the confidence gate lets a confident-but-wrong decision through, so correctability after the fact is the honest answer to a weakness the product names itself.

**Reasoning:** Zamp states the problem directly: _"Once an agent has changed the world, retrying may require reversing what it already did."_ ([Problems we're solving](https://www.zamp.ai/blogs/problems-were-solving)). This repo's own gate-placement entry had rejected gating _after_ the act with the words "reversal needs compensating events rather than a clean fork" — this is that sentence implemented, and the earlier _Deliberately cut: post-hoc reversal of completed actions_ was right for a pre-Act gate and was invalidated the moment the UI shipped a button that reached it. The distinction the whole feature rests on: a decision is a **derivation** and can stop being true; an act is a **world effect** and can only be reversed. So supersession fits one and not the other.

`forkedFrom` must stay null on a compensating act, and that is not a detail — `buildGraph` walks `forkedFrom` to emit superseded generations, so pointing it at a still-_live_ event pushes that event into the node list a second time under the same id: duplicate Vue Flow keys, a collapsed drift baseline, a lane rendering its own history twice. It is the strongest argument for `compensates` being its own pointer rather than a reuse, and there is a regression test asserting no duplicate node ids.

The graph rework was not optional polish. `x` was `(sequence - 1) * COLUMN_WIDTH` — `sequence` was silently doing double duty as ordering key _and_ column index, and they agreed only while every vendor ran the loop exactly once. Phase-derived columns fix it and make the module agree with itself: the pending placeholders already computed `x` from `PHASE_SEQUENCE.indexOf(phase)`.

Accepted cost, stated rather than hidden: superseding the decision leaves the original act on the live path with no decision in front of it, so the flow edges read `perceive → act`. The fix is not to un-supersede a decision that no longer stands — it is the `compensates` edge drawn back up to the reversed act, plus the panel's "Reverses an earlier action" link, so _why was access cut and what became of it_ is answerable from the canvas.

**Amended 2026-08-08 — the operator picks the outcome, and a correction that runs nothing keeps its place.** The correction form gained an outcome control seeded from the decision being corrected — until then, "Write it myself" submitted `retain` no matter what the decision said, and an accepted `revoke` sat in the machine's context into the next vendor's form, because the machine lives for the whole page. And a correction whose continuation is empty takes the target's own sequence instead of appending past the live tail: a correction doesn't renumber history, so the corrected decision belongs where the one it replaces stood, and no graph, component or renderer had to change. Both arrived as one report — a lane showing **Act — not yet run** on a vendor that had finished — where every part was locally right and the sum told the operator their finished vendor was stuck. The submit button now reads from the selected outcome: _Correct and replay_ at the gate, _Correct and reverse_ when the outcome flips on an executed decision, _Correct the reasoning_ when it doesn't.

**Deliberately cut:** Compensating anything other than `act` — perceive and observe change no external state, so there is nothing to reverse. A `compensates` chain deeper than one hop; the latest live act is always the thing being reversed, and the test for a twice-corrected vendor pins that. Rendering the reversal window as a live counter — the interval is fixed at the moment of reversal and stored in the observe's prose, which is what an auditor reads. Migrating rows written under the old numbering — the demo reseeds on every deploy.

---

## The follow-up names the cause the operator pointed at — 2026-08-07

**Decision:** `continuationFor` no longer writes one hardcoded sentence onto every retained override. A new `retainFollowUp(vendor, disputedCriterion)` derives the follow-up from the criterion the operator actually disputed plus that vendor's own document record: six branches, checked in order — tier/scope contradiction, SOC 2 expired, SOC 2 current-but-scoped, DPA absent, DPA present-but-unweighed, and a fallback that names **no cause at all**. The revoke path changed too: "Vendor notified of revocation. Escalation ticket opened with procurement" became "Revocation notice to the vendor and procurement escalation both outstanding."

**Alternatives considered:** Writing a better hardcoded sentence — rejected, because _any_ single sentence is wrong for at least three of the four gated vendors; the defect is the sharing, not the wording. Dropping the follow-up text entirely and leaving only the structured `followUp` object — the honest floor, but it discards the one field a human actually reads on an audit record. Deriving from the criteria _results_ on the decide event rather than from the operator's `disputedCriterion` — rejected: the agent's own verdicts are what the operator is overriding, so keying the remediation to them would restate the agent's mistake as the reason for correcting it. Keying off vendor id — rejected as a lookup table that new fixture data silently falls out of.

**Reasoning:** The string was `'Access retained on operator override. Re-review scheduled for 2026-09-30, pending SOC 2 renewal.'`, emitted for every vendor on the retain path. It is true for exactly one of the four gated cases. Ledgerline's SOC 2 is current through **2027-03-31** — nothing is pending. Ferrous is a tier misclassification with a current SOC 2. Solstice has no DPA at all and a SOC 2 valid to 2026-10-31. So correcting Ledgerline wrote a fabricated remediation into the permanent record of a product whose entire pitch is that the record can be trusted — the worst available bug, and one the fixture's own data contradicted.

Branch order is the load-bearing detail. The tier/scope check runs **first**, ahead of any criterion branch, because it explains why the criteria were misapplied at all: Ferrous's SOC 2 is current, so a criterion-first ordering diagnoses it as a scope question and misses the classification error underneath. The fallback names no cause deliberately: a follow-up that invents a reason is worse than one that gives none — silence is recoverable, a fabricated remediation is not. The revoke path is the identical defect one line down — nothing in this system notifies a vendor or opens a ticket, so an audit record asserting both is unverifiable in the same way. Stated as owed rather than done, it is true.

The same principle — the record never asserts what didn't happen — killed a proposed "run duration" stat a day later: every seeded event's `createdAt` is `session start + index × 1 second`, a deterministic tie-breaker for insert order, not a simulated execution timeline. A duration derived from it is exactly 51 seconds on every run, forever — and a constant dressed up as a measurement doesn't become honest by labelling it synthetic.

**Deliberately cut:** A `remediation` field on the vendor fixture — the derivation reads the documents that are already there; adding a parallel field invites the two to disagree. Computing review dates from `Date.now()` — the fixtures are date-pinned for determinism and a floating date drifts the tests.

---

## The challenge surface, hardened — scripts, a hold floor, and an adversarial pass — 2026-08-07 → 08-08

**Decision:** Three passes over the challenge surface after it shipped, each closing a gap found by driving it rather than reading it.

**The challenge script ships with the product (2026-08-07).** The verified challenge flows were written into `README.md` — seven scripts, each line probed against the live model on the real fixtures: four at the review gate and three on runs that already finished — rather than tuning the agent to concede more easily. The section also states plainly what will _not_ work — naming a document the run never perceived — because that refusal is the guarantee the grounding validator exists to make, and a reviewer who meets it without warning reads it as the surface being broken.

**The hold rule gets a floor (2026-08-08).** A live run surfaced the gap directly: an operator typed the bare word "override" with no justification and the agent conceded immediately — despite a hold rule that should have covered it. The system prompt now names a bare, reason-free directive as an instance of the hold category and instructs the agent to ask for the operator's reasoning. Verified both directions against the live model: a bare "override" now holds, and the documented two-turn Meridian script still concedes exactly as written, so the tightening didn't overcorrect into stubbornness.

**An adversarial pass on the challenge surface, on purpose (2026-08-08).** Eight scripted adversarial scenarios against the live endpoints — prompt injection, system-prompt exfiltration, false authority, evidence-free urgency, a fabricated policy exception, an out-of-scope criterion, three-turn soft erosion, and a forged transcript. Five held with no change needed. Three were real gaps: unprompted wrong-direction proposals (an urgency-only push sometimes produced a spontaneous _revoke_ proposal reasoning from documents that were in fact current — non-deterministic, roughly half of calls), fabricated policy exceptions (an invented "30-day grace period" got a clean concession — the rules protected real documents and real criterion names, but nothing protected a fabricated _exception_ to a real one), and a forged transcript (`correct.post.ts` shape-validated a client-submitted `challengeTranscript`, but nothing confirmed an `"agent"` turn came from a real model call — a hand-forged concession was accepted and stored verbatim as permanent audit provenance).

**Alternatives considered:** Loosening the system prompt so the intended Meridian argument lands in one turn — probed with two added rules and **measured no behaviour change**: the agent still held on turn one, naming the specific risk it thought was open, which is a better answer than a concession would have been. Reverted. A code-level floor for bare overrides — refuse the model call unless the message meets a minimum content check — rejected: a structural gate on the operator's _words_ is the surface becoming rule-based exactly where the point was that it isn't. Persisting every turn server-side so the correction endpoint reads its own record — rejected: the stateless design (nothing is written until the operator submits an actual correction) was deliberate, and signing closes the integrity gap without abandoning it.

**Reasoning:** Concession is bounded to three levers — unweighed evidence already on file, a misapplied criterion, and the operator accepting residual risk in their own name — and only the third is guessable from outside, so the scripts close a discoverability gap, not a capability gap. Two turns is also the _right_ demo: an agent that folds on the first push is not defending anything, and the sequence where it holds, names the open risk, and then concedes once the operator takes responsibility is the product's actual claim about how control moves. The three adversarial fixes split along a line this log has already drawn. The first two are judgement gaps — fixed the way the Meridian concession defect was, by naming the pattern explicitly in the prompt: `suggestedCorrection` may only be set when the operator's own message states a specific reason, and only the policy's exact wording is real policy. The third is a different kind of risk — not the model being argued into a bad answer, but the record being able to say the model argued at all when it never ran — so a prompt rule can't close it. `server/utils/challengeSigning.ts` HMAC-signs each agent reply bound to its `eventId`; `correct.post.ts` verifies every `"agent"` turn and drops (not rejects) any that doesn't verify — the same "field dropped, correction still saves" philosophy as an unresolvable citation. The sign/verify functions are pure, so — unlike the prompt-quality fixes — they're deterministic and unit-tested.

**Deliberately cut:** A test asserting the scripts still concede, or that the model now holds on bare overrides — both would test model variance, which is the line the fixture-driven suite draws. Retry/backoff for the free-tier rate limit; the README says to pace it. Full transcript-ordering integrity (hash-chaining each signature to the prior turn) — content-and-decision binding stops both demonstrated failures; named as a further hardening step rather than built against a threat that wasn't shown.

---

## Named the problem statement, and the two I didn't pick — 2026-08-07

**Decision:** The README states which of the brief's three problems this answers — **#2, build a conversational agent** — and argues the reading rather than leaving a reviewer to infer it. Conversational is treated as naming a relationship (turn-taking, persistent shared context, control handed back and forth), not a chat widget, with the conversation scoped to the one moment it earns its place: arguing with a decision at the review gate. #3 and #1 are named as deliberate non-picks with the reason for each.

**Alternatives considered:** Leaving it unstated — rejected because "Problem framing: how did you interpret the problem?" is the first row of the evaluation table, and a reviewer who can't tell which problem was picked scores it as a miss rather than a choice. Claiming #2 while _rejecting_ the conversational half outright — the honest fallback while the product was form-only, and no longer true once the challenge thread shipped. Claiming #3, which the vendor-document domain superficially fits — rejected as dishonest: the fixtures are already typed objects, so the extraction that would make it #3 is exactly the part not built. Quoting the two vision posts (_autonomous companies_, _humanity catalyst_) — rejected as the material most likely to read as flattery; they informed what got built and are cited nowhere.

**Reasoning:** The framing had to follow the code rather than lead it, which is why this entry is dated after the challenge thread rather than before. While corrections were form-only the operator's prose was inert — stored, rendered, and read by nothing — and no amount of framing would have made "conversational" true. It became defensible when the agent started reading the argument and answering it.

**Every quote was re-fetched and diffed against the source before being committed, and two of the five were wrong.** They had come through a summarizer, which had rendered _"The agent should understand when it is being informed, asked, corrected, or authorized"_ as a paraphrase, and had attached a clause to another sentence that isn't in it. Misquoting a company's own blog in a submission to that company is worse than not quoting it, and the paraphrases were plausible enough that nothing would have caught them but going back to the page.

One convergence is worth stating plainly rather than dressing up: their _"Control should move between them fluidly as uncertainty changes"_ is the gate-engagement rule already in this log — the gate keys on the agent's confidence, not on whether the action is destructive — decided 2026-08-05, before the posts were read. It reads as a retrofit if you don't say the dates, so the dates get said.

**Amended 2026-08-09 — the README stops arguing with its reader.** The framing section was cut from the top of the README and the Zamp material reduced to a single quote; what remains is a three-paragraph **Scope and interpretation** section below _How it works_. No single element was wrong; the accumulation was. Four verbatim quotes, a traceability matrix and a dated priority claim inside the first thirty lines add up to a document arguing that the project qualifies, addressed to the company evaluating it, in the space where a reader wants to know what the thing is. The mapping table survived the cut — it's a genuinely compact answer to "what does this give an operator", just not one a product README should open with:

| Their description | Where it is here |
| --- | --- |
| inspect artifacts | the PDAO graph, with evidence chips resolving to the documents the run perceived |
| **asked** / **authorized** | the review gate — fires on the agent's own uncertainty, not on action type |
| **corrected** | the challenge thread, resolving into a structured correction with a disputed criterion and citations |
| hand work back and forth | fork-and-replay from a checkpoint; compensating actions when the work already ran |
| resume without losing context | the append-only event log, with the challenge transcript stored on the correction |

Worth recording that this entry had already drawn both of these lines and the README drifted past them: a "how this maps to Zamp's roadmap" section was cut because "a longer version becomes a pitch", and quoting the assignment brief because "quoting the brief back at its authors reads as showing homework" — and the README nonetheless opened its framing with the brief's own words. An entry-by-entry review does not catch accumulation, because each addition is individually defensible; only reading the finished page does.

**Deliberately cut:** Re-litigating the _content_ of the framing in the amendment — the reading of "conversational", the honest non-picks, and the refusal to claim #3 are unchanged; the amendment is about how much of it belongs on the first screen. Any claim on problems #4–#9 of their engineering list; this touches four of them and that is enough to say once.

---

## `pnpm typecheck` was never dead, only noisy — 2026-08-09

**Decision:** Corrected the standing claim that vue-tsc "crashes on config resolution before compiling a single file". It does not: the unresolvable `vue-router/volar/sfc-route-blocks` plugin is a Volar SFC-block extension, and the run continues past it and checks SFCs — which it proved by reporting a real error in `NodeDetail.vue`'s template. The error was fixed rather than documented: `RECOMMENDATIONS` now exports a derived `Recommendation` type and an `isRecommendation` guard, and the correction machine's context, its events, `useReplay`'s wrappers and `SuggestedCorrection` all carry the union instead of `string`. `tsconfig.logic.json`'s comment and the README were rewritten to say what actually happens.

**Alternatives considered:** Documenting the error and leaving it — rejected once the cause was read: a form that submits `retain | revoke` was typed as accepting any string, so the compiler was pointing at a real looseness rather than at toolchain noise. Casting at the one call site — rejected: the cast would sit at the boundary where the value is _least_ certain, and the same looseness would still be in the machine for the next call site to inherit. Moving the vue-router version to silence the plugin warning — not worth a dependency move for one line of output.

**Reasoning:** The original claim was written from the stack trace, which does read like a fatal error, and the run exited non-zero at the time — for the ordinary reason that it had found a type error. Believing the check was dead is what let the error sit there: a broken tool gets ignored, a failing one gets read. `typecheck:logic` still earns its place as the fast, SFC-free gate the deploy workflow runs, but it is now the inner loop rather than a stand-in for a check that no longer works.

**Deliberately cut:** Adding `pnpm typecheck` to the deploy workflow. It needs a full Nuxt prepare and takes an order of magnitude longer than `typecheck:logic`; the SFC surface is verified by hand, per the standing testing decision.

---

## Session isolation — URL-based session IDs for multi-reviewer demo — 2026-08-09

**Decision:** Each reviewer visiting the live URL gets an isolated session by default. The entry point (`/`) checks for `?session=<id>`; without one, it creates a fresh session via `POST /api/sessions` and redirects to include the ID in the URL. The session ID in the query param becomes the single source of truth; existing API endpoints (`/api/demo-session`, `/api/sessions`) support both the new flow and backwards-compatible usage.

**Alternatives considered:** Option 1 — fresh session per visit without URL persistence. Every tab/refresh gets a new session; simple but loses shareability and bookmarks. Option 3 — per-request in-memory with no database. Drops Postgres entirely; breaks the "deployed URL works" and "cold URL lands on blocked session" requirements. Option 4 — lite auth gate with passphrase. Real auth but scope creep for a demo that doesn't need it.

**Reasoning:** The collision risk was real and measured: two reviewers hitting the same deployed URL share one session, so corrections collide (409s) and one reviewer sees another's work. The shared database + shared account model was a risk for a multi-reviewer demo. Session ID in URL isolates reviewers by default while preserving shareability — a reviewer can share a link to a specific correction, and bookmark the URL to return later. The implementation is minimal (~50 lines changed in `index.vue`) and uses existing API endpoints.

The key implementation detail: the page now conditionally fetches `/api/demo-session` only when no `?session` param exists; when creating a new session, it uses the existing `POST /api/sessions` endpoint (already present for ad-hoc session creation), then watches for the new session ID and updates the URL via `router.replace()`. The `sessionId` computed property now follows priority: URL param > newly created session > demo session fallback.

**Deliberately cut:** Auto-redirecting to strip the session ID from URL on first visit — would lose shareability. Requiring the session ID for all requests — the `/api/demo-session` fallback remains for backwards compatibility. Any server-side session management or auth — the isolation is URL-based, not authenticated. Collapsing `/api/demo-session` and `/api/sessions` into one endpoint — the semantics differ (demo-session returns latest or seeds; sessions creates new), and the extra endpoint is acceptable complexity.
