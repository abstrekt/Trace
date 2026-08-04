# Engineering Decisions

Running log of real calls made while building. Not a changelog.

---

## Framework — Nuxt over Next.js — 2026-08-03

**Decision:** Nuxt 3/4 + TypeScript + Nitro server routes.

**Alternatives considered:** Next.js 15 App Router with server actions.

**Reasoning:** Five-day build — execution speed matters more than ecosystem breadth. Vue's less verbose syntax and built-in reactivity mean less boilerplate for the live agent canvas, audit trail, and review gates than equivalent React/JSX. Composables keep multi-panel state straightforward without heavy hook ceremony. Nitro server routes (`server/api/`) cover agent orchestration and hide API keys in a single deploy to Vercel or Netlify. React's larger community and shadcn-style copy-paste libraries help long-lived products, but this is a bounded five-day build — we don't need that depth. Tradeoff: fewer off-the-shelf LLM chat UI examples in Vue; acceptable for a focused, fixture-backed demo.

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

**Alternatives considered:** Chat-only UI without execution graph; in-memory events without Postgres replay; separate non-Nuxt backend.

**Reasoning:** Operators supervising agent actions need behavior to be legible and correctable, not just observable after the fact — a chat transcript doesn't give them either. Schema-driven events (XState + Vue Flow) make reasoning inspectable; Postgres event log enables fork-and-replay from a corrected Decide node. Fixtures keep the demo deterministic.

**Deliberately cut:** Multi-agent fleet UI, process discovery pipeline, live LLM graph structure, multi-user collaboration, full time-travel scrubber.

---

## Agent instructions — AGENTS.md as single source, no rule duplication — 2026-08-04

**Decision:** Consolidated all five `.cursor/rules/*.mdc` files directly into root `AGENTS.md`, added a one-line `CLAUDE.md` (`@AGENTS.md` import) so Claude Code loads the same content, and moved the two skills to `.claude/skills/` with `.cursor/skills` as a directory symlink.

**Alternatives considered:** Keep separate `.cursor/rules/*.mdc` files and duplicate their content by hand into `CLAUDE.md`; symlink individual rule files between `.cursor/rules/` and a shared `.claude/rules/` directory.

**Reasoning:** We're now building from both Cursor and Claude Code, and Claude Code was never actually loading any project instructions — it reads `CLAUDE.md`, not `AGENTS.md`, and doesn't scan `.cursor/` at all. Per-file rule symlinking was the cleanest fix in theory, but Cursor has a confirmed, currently-open bug where it stopped following symlinks inside `.cursor/rules/` (Dec 2025), so that path was unreliable. Folding the four always-on rules and the one glob-scoped rule (`frontend-code.mdc`) straight into `AGENTS.md` sidesteps the bug entirely: both tools load one real, non-symlinked file. Skills were unaffected by the bug — `.claude/skills/` and `.cursor/skills/` use the same open `SKILL.md` format, so a whole-directory symlink keeps those genuinely shared with zero duplication.

**Deliberately cut:** `frontend-code.mdc`'s Cursor-specific glob-scoping (only auto-attaching when editing `.vue`/`.ts`/`.css` files) — it's now always in context for both tools instead. Accepted given the file is small (~45 lines) and the project is small; not worth the added complexity of a genuinely duplicated file just to preserve that optimization.
