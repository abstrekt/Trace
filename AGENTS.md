# Agent Instructions — Trace

Trace is an execution debugger for AI agents — a Perceive → Decide → Act → Observe graph that operators can inspect, correct, and replay from a checkpoint instead of trusting a black-box chat transcript. Full brief: root `README.md`.

This file is the single source of truth for both Cursor (reads it natively) and Claude Code (reads it via `CLAUDE.md`'s `@AGENTS.md` import). Do not duplicate its content into tool-specific rule files — add here instead.

## Required reading (every session)

1. `docs/06-open-decisions.md` — open choices
2. `docs/05-build-plan.md` — Trace execution plan

Consult when needed: `docs/01-overview.md`, `docs/02-requirements.md`, `docs/03-architecture.md`, `docs/04-decisions-guide.md`, `docs/07-challenge-agent.md` (the live-model surface).

## Authority order

1. User's latest message
2. `docs/06-open-decisions.md` (resolved decisions)
3. `docs/05-build-plan.md` (execution plan)
4. Other `docs/*` reference files
5. This file's workflow rules

When docs conflict with what you're about to do: stop and reconcile. Update `docs/06-open-decisions.md` and root `decisions.md` — do not silently override documented decisions.

## North star

> "You're not building dashboards. You're building the surface of an AI employee."

**Active product:** Trace — agent execution debugger with graph legibility, HITL correction, and checkpoint replay.

## Product / UX bar

Build for finance/ops **operators** working alongside a digital employee — not end consumers, not admins staring at spreadsheets.

**UI must show:**

- **Agent state** — `planning` → `running` → `awaiting_review`/`awaiting_approval` → `blocked` → `done`
- **Review gates** — pause before high-stakes actions; show evidence/diff
- **Audit trail** — tool calls, inputs, outputs, human overrides
- **Corrections** — operator edits update visible system state immediately

**Avoid:** generic CRUD dashboards, chat-only UI with no system visibility, visual polish without UX substance, feature breadth over one deep flow.

**Above and beyond = depth.** Pick one hard sub-problem and solve it well: review gates, provenance linking, checkpoint replay with superseded branches, execution graph legibility, graceful failure states, or demo reliability via fixtures.

**Reviewer journey:** empty/seed state → complete core flow in <3 min → see depth → README gets them running locally.

## Workflow

1. Check `06-open-decisions` before implementing
2. Follow `05-build-plan.md`
3. Before ending a turn where a decision was made, a preference was set, or a milestone was reached: `.claude/skills/curate-decisions/SKILL.md`, then `.claude/skills/sync-project-docs/SKILL.md`. Don't announce it — apply the edits directly.
4. **Archive high-value plans.** Claude Code overwrites a single file in `~/.claude/plans/` every planning session, so an approved plan is lost the moment the next one is written. After finishing work from a plan worth keeping, copy it to `personal-docs/plans/YYYY-MM-DD-slug.md` and add a row to that directory's `README.md`.
   - **Worth keeping:** phase plans, and any plan whose research doesn't survive into `decisions.md` or the code — version checks, hazards found, alternatives ruled out.
   - **Skip:** doc housekeeping, renames, wording passes — anything whose outcome is fully visible in the repo.
   - Add frontmatter (`plan`, `date`, `status`, `outcome`) and a **Result** section saying what actually happened, including what didn't work. A plan without its outcome is much less useful later.

## Stack

- Nuxt 4 + TypeScript + Nitro
- XState + composables (`useExecutionGraph`, `useReplay`)
- Vue Flow, `@vueuse/motion`, Postgres (Neon), fixture orchestrator
- Theme: Nuxt UI `app.config.ts` (cobalt/zinc — custom `--color-cobalt-*` scale in `main.css`), `@nuxt/fonts` (Geist + Geist Mono), Lucide icons (`@iconify-json/lucide`), hairline borders over shadows, two-tier radius (6px controls / 14px panels) — one scoped exception, the execution canvas, which uses the `--graph-*` tokens (10px node corner + resting shadow) because its cards float over a ground rather than sitting in a panel
- Deploy: Vercel or Netlify

Details: `05-build-plan.md`

## Frontend code standards (Nuxt + Vue)

- Vue 3 `<script setup>` + TypeScript; composables (`composables/use*.ts`) for reusable reactive logic
- Colocate feature components under `components/[feature]/`; shared primitives under `components/ui/`
- Server logic in `server/api/` and `server/utils/` — not in components
- XState for session lifecycle; Vue Flow (`@vue-flow/core`) for the execution graph — avoid hand-rolled canvas
- `runtimeConfig` for secrets — never expose API keys client-side
- Prefer `useFetch`/`$fetch` for API calls to Nitro routes; use Nuxt auto-imports
- Keyboard-navigable review flows and modals; focus management on state transitions; meaningful labels and live regions for agent status changes
- **An ARIA role is a promise.** Never claim a pattern whose other half isn't built — `role="tab"` needs a real `role="tabpanel"` and `aria-controls` (there are none in this app; `UiSegmentedControl` is a `radiogroup`), `aria-selected` on a row needs a `grid`/`treegrid` around it (the worklist uses `aria-current`), and anything focusable with `role="separator"` owes arrow keys **and** `aria-valuenow/min/max` (`PanelResizeHandle`, reading `LAYOUT_LIMITS`). Prefer the weaker claim you can keep over the stronger one you can't. The screen-reader path must not be worse than the visual one: if a surface maps a slug to a display name, its `sr-only` twin maps it too
- Avoid unnecessary reactive churn on graph/audit trail updates (Vue Flow node updates)
- Motion (`@vueuse/motion`, shared presets in `useMotionPresets.ts`): transform-only (`y`/`scale`), never `opacity`, on any element whose colors are AA-tuned — an opacity fade over a verified color is an unverified color at every other opacity value. Don't use `<Transition mode="out-in">` where a `nextTick()` focus call depends on the entering node existing immediately.
- Panel hierarchy: a panel states each fact **once**. Before adding a banner, heading, or lead-in above existing content, check whether the sentence is already on screen — the debug view carried the same decision three times because a banner, a heading and a headline were each added on their own terms. Structure with the established scale: `text-lg font-semibold` for the subject, `text-xs font-semibold uppercase tracking-wide text-muted` eyebrows for sections, a `rounded-panel border bg-muted` sub-panel for a group that reads as one unit (`components/home/VendorDetailCard.vue` is the reference). Panel padding is `p-4`; body prose gets a `max-w-[70ch]` measure. Radii come from the two tiers in `main.css` — `rounded-panel` (14px) or `rounded-[--ui-radius]` (6px), never a bare `rounded`. Graph nodes are the one exception and take `.graph-node` (`--graph-node-radius`); don't "correct" them back to a tier. Type sizes come from the ladder documented in `useAuditRows.ts`: `text-xs` / `text-control` (13.5px, controls only) / `text-sm` / `text-base` / `text-lg`. **No arbitrary `text-[Npx]`** — a size with no name is a rung nobody else knows about; declare a `--text-*` token in `main.css` and add a line to the ladder first.
- Status/tone colors and icons: read from `useStatusTone()` and render via `components/ui/StatusBadge.vue` or `UIcon` with `tone.icon`, not new hardcoded per-component `<span>` tone logic — it carries the axe-verified shade overrides so new call sites can't drift out of AA compliance. Graph nodes and the table share the same Lucide icons from `useStatusTone` (`i-lucide-circle-check`, `i-lucide-triangle-alert`, etc.).
- Tests: Vitest, deliberately scoped to eight core files — `replay`, `graph`, `correction-machine`, `session-status`, `fixtures`, `audit`, `challenge`, `generalize`. Presentation formatters, export payloads, historical-fixture prose, and DB-backed integration tests were cut on purpose (see `decisions.md`); don't reinstate that class of test, and don't add a test file for a new util unless it carries a stated depth claim. **There is no browser/E2E suite — Playwright was removed from this project, and it is not to be reintroduced.** Browser behaviour is verified by hand against `pnpm dev` (drive it with the `agent-browser` CLI). No token-coverage tests. **Never hardcode a dataset-derived count** in an assertion — derive it from the fixture module (`vendors.length`, `BLOCKED_VENDOR_IDS.length`, `PHASE_SEQUENCE.length`) so growing the demo data can't break a test that isn't about the data. Hardcoded counts are what made tests go stale on unrelated changes and cost a hand-edit per dataset change
- **Typechecking.** `pnpm typecheck:logic` is the fast gate (non-SFC surface, ~1s) and what the deploy workflow runs. `pnpm typecheck` (vue-tsc) is **not** dead, despite what this repo believed until 2026-08-09: it prints an unresolvable `vue-router/volar/sfc-route-blocks` plugin path and then compiles anyway, SFC templates included. Read its output rather than dismissing it — that is how a real template error sat unnoticed.
- **Verify once, then stop.** A clean `pnpm test` run is done — never re-run a suite "to confirm stability" or "for confidence." This is a demo project, not production: don't spin up a dev server per component/PR, and don't invoke a `code-review` skill call per unit if it's not enabled for model invocation in the session — check once, fall back to a manual read, move on. One pass over the app in a browser is the ceiling, not a floor to repeat per change. If parallel-agent worker prompts are used, bake this cap into the prompt itself rather than each agent rediscovering it.
- Browser automation: use the `agent-browser` CLI (installed via Homebrew) through Bash — `agent-browser skills get core --full` first, then `open` → `snapshot` → act on `@ref`s. Its ref-based accessibility tree is far cheaper on context than screenshot round-trips. Do **not** reach for the `mcp__claude-in-chrome__*` tools just because they're in the tool schema; they're only warranted when a flow needs the user's real logged-in Chrome session, which nothing in Trace does (localhost + fixtures). The verify-once rule above still caps how often you drive the app.
- **Formatting is Prettier's, not yours.** `.prettierrc.json` is the whole style guide — double quotes, semicolons, 80 columns, trailing commas. Run `pnpm format` before finishing; `pnpm format:check` gates the deploy workflow. Don't hand-format, don't argue with it in review, and don't reformat a file you aren't otherwise touching. Markdown is deliberately excluded (see `.prettierignore`): `decisions.md` and `README.md` are read by humans, and realigning every pipe table is a large diff settling a question nobody asked
- Smallest correct diff; no drive-by refactors or unrelated files; match existing naming and patterns

## Deliverables

Deployed URL, GitHub repo, root `decisions.md`, `README.md`, meaningful tests — see root `README.md` for current status.

## Standards

Minimize scope. Match conventions. No commits unless asked.
