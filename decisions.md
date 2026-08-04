# Engineering Decisions

Running log of real calls made while building. Not a changelog.

---

## Framework — Nuxt over Next.js — 2026-08-03

**Decision:** Nuxt 3/4 + TypeScript + Nitro server routes.

**Alternatives considered:** Next.js 15 App Router with server actions.

**Reasoning:** Bounded scope — execution speed matters more than ecosystem breadth. Vue's less verbose syntax and built-in reactivity mean less boilerplate for the live agent canvas, audit trail, and review gates than equivalent React/JSX. Composables keep multi-panel state straightforward without heavy hook ceremony. Nitro server routes (`server/api/`) cover agent orchestration and hide API keys in a single deploy to Vercel or Netlify. React's larger community and shadcn-style copy-paste libraries help long-lived products, but this is a bounded, focused build — we don't need that depth. Tradeoff: fewer off-the-shelf LLM chat UI examples in Vue; acceptable for a focused, fixture-backed demo.

**Deliberately cut:** Next.js + shadcn/ui stack; React ecosystem advantages we won't leverage in five days. Nuxt UI or hand-rolled Tailwind primitives instead.

---

## Doc sync enforcement — skill + rule — 2026-08-03

**Decision:** Project skill (`sync-project-docs`) plus always-on Cursor rule (`sync-docs-on-change.mdc`) for keeping docs in sync during agentic development.

**Alternatives considered:** Skill only (relies on agent noticing); skill + rule + stop hook (strongest but noisier every turn).

**Reasoning:** Skill carries detection heuristics, checklist, and file-map reference. Always-on rule ensures the agent runs sync before ending turns where decisions were made, without hook-injected follow-up noise. Tradeoff: no automated validation script yet — agent uses read/grep staleness checks.

**Deliberately cut:** Stop hook and validation script for v1; can add later if docs drift in practice.

---

## decisions.md curation — separate skill + rule — 2026-08-03

**Decision:** Dedicated `curate-decisions` skill + always-on `curate-decisions.mdc` rule, separate from `sync-project-docs`.

**Alternatives considered:** Keep decisions.md as step 1 inside sync-project-docs only; add stop hook for enforcement.

**Reasoning:** Doc sync answers "which files to update"; decision curation answers "what counts as a decision" and "is this entry good enough for reviewers." Different concerns deserve separate skills. Includes explicit trigger for user overriding agent's proposed approach during development. Tradeoff: two skills to maintain; mitigated by clear handoff (curate first, then sync).

**Deliberately cut:** Stop hook; `.gitignore` change for decisions.md (user will enable git tracking later).

---

## Product direction — Trace, an agent execution debugger — 2026-08-04

**Decision:** Scoped as **Trace** — vendor compliance audit with PDAO execution graph, checkpoint correction, and Postgres-backed replay.

**Alternatives considered:** Chat-only UI without execution graph; in-memory events without Postgres replay; separate non-Nuxt backend; Temporal-style durable workflow orchestration driving the agent's execution.

**Reasoning:** Operators supervising agent actions need behavior to be legible and correctable, not just observable after the fact — a chat transcript doesn't give them either. Schema-driven events (XState + Vue Flow) make reasoning inspectable; Postgres event log enables fork-and-replay from a corrected Decide node. Fixtures keep the demo deterministic. Temporal was considered specifically because it also talks about "replay" and "event history" — but it solves a different problem: durable execution across crashes and long timeframes, via deterministic replay of workflow *code*, invisible to the user. Trace's replay is a product feature — a human forks execution from a corrected decision and both branches stay visible — which is a data-modeling problem (branching event schema), not an execution-durability one. Temporal also requires a persistent worker process, which conflicts with the serverless Vercel/Netlify deploy already decided.

**Deliberately cut:** Multi-agent fleet UI, process discovery pipeline, live LLM graph structure, multi-user collaboration, full time-travel scrubber.

---

## Agent instructions — AGENTS.md as single source, no rule duplication — 2026-08-04

**Decision:** Consolidated all five `.cursor/rules/*.mdc` files directly into root `AGENTS.md`, added a one-line `CLAUDE.md` (`@AGENTS.md` import) so Claude Code loads the same content, and moved the two skills to `.claude/skills/` with `.cursor/skills` as a directory symlink.

**Alternatives considered:** Keep separate `.cursor/rules/*.mdc` files and duplicate their content by hand into `CLAUDE.md`; symlink individual rule files between `.cursor/rules/` and a shared `.claude/rules/` directory.

**Reasoning:** We're now building from both Cursor and Claude Code, and Claude Code was never actually loading any project instructions — it reads `CLAUDE.md`, not `AGENTS.md`, and doesn't scan `.cursor/` at all. Per-file rule symlinking was the cleanest fix in theory, but Cursor has a confirmed, currently-open bug where it stopped following symlinks inside `.cursor/rules/` (Dec 2025), so that path was unreliable. Folding the four always-on rules and the one glob-scoped rule (`frontend-code.mdc`) straight into `AGENTS.md` sidesteps the bug entirely: both tools load one real, non-symlinked file. Skills were unaffected by the bug — `.claude/skills/` and `.cursor/skills/` use the same open `SKILL.md` format, so a whole-directory symlink keeps those genuinely shared with zero duplication.

**Deliberately cut:** `frontend-code.mdc`'s Cursor-specific glob-scoping (only auto-attaching when editing `.vue`/`.ts`/`.css` files) — it's now always in context for both tools instead. Accepted given the file is small (~45 lines) and the project is small; not worth the added complexity of a genuinely duplicated file just to preserve that optimization.

---

## Styling — Tailwind + Nuxt UI — 2026-08-04

**Decision:** Tailwind CSS with Nuxt UI components, not fully custom Tailwind primitives.

**Alternatives considered:** Hand-rolled Tailwind primitives only (no component library); Headless UI / Radix Vue as an unstyled-primitives-only base.

**Reasoning:** `docs/02-requirements.md` sets a real accessibility bar — WCAG 2.1 AA on the review/correction flows specifically, keyboard-operable modals, focus management on state transitions. Nuxt UI's components (dialog, form, focus trapping) meet that bar by default instead of us re-implementing it, which matters more here than it would for a purely cosmetic UI. Tradeoff: less visual differentiation than a fully custom design system, but visual polish isn't what's being evaluated — legibility and correctness of the review flow is.

**Deliberately cut:** A bespoke component system. Not worth building custom accessible primitives from scratch for a demo-scale UI when a maintained library already clears the bar.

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

---

## LLM provider — deferred, no live call in MVP — 2026-08-04

**Decision:** No live LLM call in the MVP execution path. Reasoning text for each Decide event is fixture-authored, not generated. LLM-backed reasoning is a stretch goal for later, not a resolved provider choice.

**Alternatives considered:** Anthropic API for reasoning generation; OpenAI API; picking a provider now and stubbing it behind a flag for later.

**Reasoning:** `docs/02-requirements.md` requires the demo path to be deterministic, and the architecture's `/correct` endpoint (`docs/03-architecture.md`) is synchronous request/response, not streaming — a live model call would add latency and failure variance to the one flow that most needs to be reliable during review. Deferring the provider choice entirely, rather than picking one and stubbing it, also avoids adding env vars, API keys, and a timeout/rate-limit failure mode for a call that isn't in the MVP's critical path at all.

**Deliberately cut:** Live LLM reasoning generation for MVP — a real candidate for a later polish pass or post-MVP work, but the provider decision itself isn't worth making until that's actually being built.

---

## Deploy — confirmed Vercel/Netlify + Neon, not Railway/Render — 2026-08-04

**Decision:** Confirmed Vercel (or Netlify) + Neon Postgres as the deploy target.

**Alternatives considered:** Railway or Render, bundling Postgres and a long-running Node runtime together.

**Reasoning:** Railway/Render was only worth considering because of an SSE/long-lived-connection concern — Vercel edge functions handle long-lived streaming connections poorly. But nothing in the actual architecture streams: the `/correct` endpoint is a plain synchronous POST. With that concern removed, there's no reason to move off the original assumption — Vercel's Node.js serverless functions (not edge) handle a synchronous API fine, and Neon already matches a serverless deploy (connection pooling, scale-to-zero) without us operating a database server.

**Deliberately cut:** Railway/Render — would have meant operating a bundled Postgres+runtime service for a capability (long-lived streaming) the product doesn't actually use.

---

## Build sequencing — walking skeleton over top-down or bottom-up — 2026-08-05

**Decision:** Phase-based build plan sequenced as a walking skeleton: a thin vertical slice through every layer first — one vendor, one correction, one replay, unstyled — proving fork-and-supersede against real Postgres before anything is broadened or polished. Phases are ordered by dependency and risk retirement, replacing the previous schedule-based plan.

**Alternatives considered:** Top-down — UI shell and three-panel layout first against mocked data, working inward toward the database and replay logic. Bottom-up — schema → API → state machine → UI in strict layer order, which is what the original plan implicitly did (replay landed late, after the graph UI was already built).

**Reasoning:** The fork-and-supersede replay mechanic is simultaneously the thing that differentiates this build and the least-proven part of the design. Top-down produces something clickable fast, which matters for the "complete a meaningful task in under 3 minutes" bar — but it risks discovering a flaw in the replay model late, with a finished UI already sitting on top of it and no runway to react. Bottom-up retires that risk first but risks having nothing demoable until very late, which fails the "did you think about the person using this" bar just as badly as a pretty UI with broken replay. The walking skeleton takes bottom-up's risk-retirement benefit without deferring visible progress: Phase 1 is deliberately ugly but real, end-to-end, and falsifiable. Tradeoff: Phase 1's output looks like slow progress and is partly throwaway, which takes discipline not to prematurely polish — the payoff is that a wrong assumption surfaces in Phase 1 instead of Phase 4.

**Deliberately cut:** Schedule-based planning entirely — progress is measured by phase exit criteria met. Also cut: building the Vue Flow graph before the replay mechanic is proven, which is what the original layer-by-layer ordering would have done.
