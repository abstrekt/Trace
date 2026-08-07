# Open Decisions

Mirror resolved calls in root `decisions.md`.

## Blocking

Trace scope resolved — no blocking items.

## Stack

| # | Decision | Status |
| --- | --- | --- |
| 4 | Framework — Nuxt 3/4 + TypeScript | Resolved |
| 5 | Styling — Tailwind + Nuxt UI or custom | Resolved |
| 6 | State — XState + composables | Resolved |
| 7 | Database — Postgres (Neon) | Resolved |
| 8 | LLM provider | Resolved — deferred, no live call in MVP |
| 9 | Agent backend — fixtures for graph | Resolved |
| 10 | Deploy — Vercel or Netlify | Resolved |

## Resolved

Mirrors real entries in root `decisions.md` — only add a row here if it has a matching decisions.md entry.

| Decision | Resolution | Date |
| --- | --- | --- |
| Framework | Nuxt 3/4 + TypeScript + Nitro | 2026-08-03 |
| Product direction | **Trace** — agent execution debugger | 2026-08-04 |
| Review gate | Between Decide and Act — before the irreversible step, not after | 2026-08-04 |
| Gate engagement | Pauses on low agent confidence, not on action type | 2026-08-05 |
| Styling | Tailwind + Nuxt UI | 2026-08-04 |
| Database | Postgres (Neon) over in-memory/SQLite/document/streaming alternatives | 2026-08-04 |
| State | XState statechart over plain ref / reducer / Pinia | 2026-08-04 |
| LLM provider | Deferred — no live call in MVP, fixture-authored reasoning | 2026-08-04 |
| Deploy | Confirmed Vercel/Netlify + Neon, not Railway/Render | 2026-08-04 |
| Build sequencing | Walking skeleton, phase-based — not top-down or bottom-up | 2026-08-05 |
| Event lineage | Active path = `superseded_by IS NULL`; upstream shared, not copied; downstream cascades on correction | 2026-08-05 |
| ORM | Drizzle + drizzle-kit over Prisma / Kysely / raw SQL | 2026-08-05 |
| Motion | `@vueuse/motion`, transform-only presets (no opacity) over hand-rolled Transition+Tailwind | 2026-08-05 |
| Accessibility | Global color-token override, not per-component patches; opacity de-emphasis removed | 2026-08-05 |
| Status-tone consolidation | One `useStatusTone` composable + `StatusBadge` primitive, reversing the motion-pass's "cut" call | 2026-08-05 |
| Visual identity | Teal accent (`#096B6B`, custom `--color-teal-*`) + Geist/Geist Mono, hairlines over shadows, two-tier radius — supersedes cobalt accent (2026-08-05) and the earlier indigo/zinc/Inter call | 2026-08-07 |
| Shape-encoded status | Status carried by silhouette (StatusShape) as well as color — the chosen accessibility depth problem, over a chrome-focused restyle | 2026-08-05 |
| Dark mode | Toggle added and exposed; axe suite parameterized over both color modes, which caught and fixed a real opacity-fade contrast bug | 2026-08-05 |
| Zamp-inspired enhancements | Policy/criteria visibility, provenance-linked corrections (`disputedCriterion`), "Needs attention" product language, audit-trail JSON export — additional HITL trigger types (threshold/anomaly) deliberately not modeled | 2026-08-06 |
| Homepage restructure | Vendor worklist (not a run-history list) as the primary table — **superseded**: the per-vendor history drill-in, the 9-run seed and the single-vendor route are all removed by *One route, two views* | 2026-08-06 |
| Operator language | Slugs/enums mapped to display text; evidence rendered as documents with inline citations; per-criterion `met`/`unmet`/`not-applicable` verdicts; identifiers demoted to tooltips, not deleted | 2026-08-06 |
| Test hardening | E2E back on parallel workers via a 15s expect timeout (cold-compile, not a DB race); `smoke.test.ts` deleted; accessibility matrix kept on evidence | 2026-08-06 |
| Fixture integrity | Fixture coherence enforced by invariants, not authoring care: citations must resolve to a real document, processor-scoped criteria are `not-applicable` below that tier, `disputedCriterion` must be a member of `CRITERIA`, and a closed run can't promise a date after the run that supersedes it | 2026-08-06 |
| Playwright E2E | **Removed entirely** — specs, config, `@playwright/test` and `@axe-core/playwright` deleted; browser behaviour checked by hand. Supersedes the earlier "disabled by default, opt-in" call | 2026-08-06 |
| Un-run phases | Dimmed, inert placeholder nodes in the columns a chain never reached — a gate reads as a stopping point, not an empty canvas | 2026-08-06 |
| Correction provenance | Operator corrections cite documents from the perceived record into `output.evidenceRefs` — same field and key space as an agent decision; file upload rejected as it would falsify what the run perceived | 2026-08-06 |
| Debug-view hierarchy | Decision stated once in a single header (banner + heading + headline merged); rationale and policy check become labelled sections; same header shape for gated and resolved steps — now the step detail panel on `/` | 2026-08-06 |
| Attention queue | Four vendors at the gate, each for a structurally different reason (ignored mitigation / all-met-but-unsure / wrong tier classification / absent evidence); session holds `blocked` until the queue drains — reverses the earlier "exactly one vendor needs a human" invariant | 2026-08-06 |
| Vitest scope | Cut to core files only (replay, graph, correction-machine, session-status, trimmed fixtures; `audit` added later with the activity log); label/export/history/DB-integration tests deleted — supersedes **Fixture integrity** and the DB half of **Event lineage**'s test split | 2026-08-06 |
| Navigation | Selection carried in `?vendor=`, never `router.back()` — **superseded** in part: the routes it navigated between are gone, and `?view=` now sits beside `?vendor=` | 2026-08-06 |
| Homepage as review queue | Attention-ordered rows, queue position + "next" handoff, keyboard-operable rows; per-vendor checkboxes and timeframe filter cut for one search input — header badge and `Review N` later removed | 2026-08-06 |
| Table columns + filter placement | Time column (one identical date per run) replaced by Confidence, the variable the gate keys on; Tier column cut; filters moved from the sidebar into a toolbar above the table with an "n of 15" count | 2026-08-06 |
| Graph as lanes | Variable-height lanes: clean chains collapse to a pip strip, gated/mid-flight/corrected expand and sort first; superseded branches shown by default; solid card fills, header bar above the canvas, `fitView` off for a full run | 2026-08-06 |
| Graph always expanded | Lane collapse removed — every vendor renders as full phase cards; `SummaryLaneNode` deleted; attention-first sort by review status retained | 2026-08-06 |
| Testing surface | Playwright deleted outright (specs, config, deps) — `pnpm test` is the whole suite; browser behaviour checked by hand | 2026-08-06 |
| Debugger panel chrome | Resizable panels with grip handles, panel-local collapse and filters, operator-first session header — `PanelShell`, `useDebuggerLayout` | 2026-08-07 |
| Graph UX Phase 3 | `GraphControls` toolbar, `useGraphKeyboardNav` + `graphNav.ts`, vendor label tooltips, `VendorStepper` — **deleted** with the `steps` view it hosted (`LaneNavigator` removed earlier) | 2026-08-07 |
| Lane navigator removed | `LaneNavigator` overlay deleted; attention queue stays on the worklist table, gutter labels, GraphControls focus-attention, and the Status facet | 2026-08-07 |
| Graph UX Phase 4 | Blocked-vendor eyebrow (now applies the Status facet, not a separate `attentionOnly` flag), confidence on gated decide cards, hide chevron when selected | 2026-08-07 |
| Audit trail differentiation | Chronological activity log with timestamps, outcome summaries, activity filters; no auto vendor scoping; Follow selection opt-in | 2026-08-07 |
| Worklist pan-on-select | Switching the centre column to the graph with a vendor selected frames that lane via `fitView`; graph/audit/gutter selection does not move the camera | 2026-08-07 |
| Step detail right column | Step detail in former audit slot; graph full centre height; audit hidden behind `SHOW_AUDIT_PANEL` flag (code preserved) | 2026-08-07 |
| Graph interaction mode | Pan-first defaults, pan/move toggles, comprehensive reset (layout + viewport), `UTooltip` on all `GraphControls` buttons — **superseded** by graph toolbar fullscreen pass | 2026-08-07 |
| Graph toolbar fullscreen | Vue Flow defaults restored; pan/move toggles removed; `rotate-ccw` reset; in-app fullscreen overlay with Escape exit; tooltips retained | 2026-08-07 |
| Vendor lane path-trail | Staggered dash animation along selected vendor's flow/pending edges — `LaneTrailEdge`; supersedes per-node border beam. Timings corrected (period via `pathLength`, literal keyframe endpoint, layered over a selection-independent `baseFlowEdges`), then given an eight-layer overlapping comet falloff (fixed per-layer alpha over a fully drawn base edge — mixing toward the canvas instead punched holes in it). **Refined:** fixed 24px comet via `getTotalLength()` + `pathLength=1`; per-edge `segment` duration; chain order from `activePath` not canvas sort | 2026-08-07 |
| Worklist summary tooltip | Styled `UTooltip` on clamped Summary column (hover scan aid); full text still in detail card for keyboard selection | 2026-08-07 |
| Superseded toggle placement | "Show superseded history" in `TableToolbar` (Graph view only), not panel header toolbar | 2026-08-07 |
| One route, two views | `/session/:id` and `/session/:id/vendor/:vendorId` deleted; `/` carries table / graph over one selection (`?vendor=`) and one filter model, with representation in `?view=`. "Debug this run" opens the graph framed on the vendor's lane rather than a third single-vendor view; `VendorStepper` deleted. Cross-run history (fixtures, seed, endpoint, util, panel) removed outright | 2026-08-07 |
| Header reports the run | `StatusBadge` and `Review N` dropped — header states `n of N decided · n at the review gate · n corrected`; gate counts apply the Status facet; wordmark separated from summary by a divider. Queue `Next: <vendor>` handoffs removed from header and detail card; detail panel auto-expands on row/node selection if collapsed | 2026-08-07 |
| Superseded edge routing | `top`/`bottom` handles on `PhaseNode`; supersedes edges route vertically instead of looping 340px backwards behind the cards; handle dots hidden, `nodes-connectable` off; `GENERATION_OFFSET` expressed as card height + gap | 2026-08-07 |
| Reset layout on drift | Toolbar reset icon removed; bottom-right **Reset layout** pill appears only when a phase node drifts off `buildGraph` positions (`layoutDrifted` in `graphNav.ts`); click snaps layout back | 2026-08-07 |
| Graph de-cluttered | Phase name and "Agent" dropped from cards (both already stated elsewhere); cards carry `output.summary` instead; chevron only where the popover has content; `GraphControls` teleported into the panel header; viewport clamped clear of the pinned lane labels (dot grid left at its original pitch) | 2026-08-07 |
| Fixed card heights | `h-16` / `h-24` pinned in `PhaseNode`/`PendingPhaseNode` and mirrored as `CARD_HEIGHT`/`GATED_CARD_HEIGHT`; cards centre on one line per lane with `LANE_PADDING` clear of the rules either side — replaces content-derived heights ranging 34–94px | 2026-08-07 |
| Audit trail restored | Renders in the agent panel below the run framing, filling space that was empty; `SHOW_AUDIT_PANEL` and its fourth column deleted, so FR9–FR11 are met again. Filters + vendor scope + JSON export kept, follow-selection cut; `useDebuggerLayout` trimmed of the state those layouts orphaned — **superseded** by *Activity beside the vendor decision* | 2026-08-07 |
| Activity beside vendor decision | Activity log in vendor Decision panel (table view only), auto-scoped to selected vendor; local timestamps in activity rows (UTC on hover); agent panel card-only; `taskWidth` 260 — **partly superseded** by *Activity rows open in graph* | 2026-08-07 |
| Activity open in graph | Rows not selectable; Open in graph button per row; warning chrome on superseded; vendor-scoped filter chip counts | 2026-08-07 |
| Needs attention tone | `blocked` / "Needs attention" uses warning amber, not error red; revoke/unmet/expired/low-confidence stay red | 2026-08-07 |
| Status typography | `StatusBadge` drops uppercase, collapses to one `text-xs` size, never wraps; tone labels sentence-cased at source; worklist body `text-sm` → `text-xs` so `whitespace-nowrap` can claim the 141px "Needs attention" needs. Rows now uniform at 57px | 2026-08-07 |
| Vendor / activity split | `border-t` divider; centered grip in Activity resizes vendor pane; vendor pane scrolls on overflow; `vendorPaneHeight` persisted in `useDebuggerLayout` | 2026-08-07 |
| Colour = attention | Decision drops red/green (icons carry retain vs revoke), Confidence swaps red for weight, `done` muted in `useStatusTone` so the graph's ~48 green discs go neutral too. Table left with two chromatic values, both amber, on 3 of 15 rows — measured collisions were exact pixel matches between Decision/Confidence and Decision/Status | 2026-08-07 |

| Follow-up names its cause | `retainFollowUp(vendor, disputedCriterion)` replaces one hardcoded "pending SOC 2 renewal" sentence emitted for every retained override — false for 3 of 4 gated vendors against their own document records. Six branches, tier/scope checked first; fallback names no cause. Revoke path states the notice as owed, not sent | 2026-08-07 |
| Challenge thread at the gate | Operator argues with a decide in plain language; agent defends, concedes, proposes a correction that pre-fills the existing form. Groq `openai/gpt-oss-120b` behind `server/utils/challengeModel.ts`; picked by probe — the only candidate that refused an invented citation. Transcript stored on the corrected decide. **Narrows** row 8 (LLM provider): no model in the execution path, one call at the challenge surface; no key ⇒ surface disabled, correction path unaffected | 2026-08-07 |
| Corrections generalise | `shared/utils/generalize.ts` — four hand-authored rules; a landed correction reports where else in the run its defect applies, read off the event log and keyed on the criterion the operator named. Solstice's absent-DPA correction surfaces Orillion (96% confident, already executed). Never auto-applies; empty result is stated, not hidden | 2026-08-07 |
| Compensating actions | Correcting an executed decision no longer supersedes its act. `correctionContext()` picks `replay` (at the gate) vs `compensate` (act ran); in compensate mode the decision is superseded, act + observe stay live, and a second pass appends from the live tail with a `compensates` FK. Graph moves to phase-derived columns + a cycle row so the second pass draws below the live row. **Revises** *Review gate — before Act* ("post-hoc reversal" was cut for a pre-Act gate; the shipped Challenge button invalidated that) | 2026-08-07 |
| Problem statement named | README states this answers brief #2 (conversational agent), read as a relationship rather than a chat widget, with the conversation scoped to the review gate; #3 and #1 named as deliberate non-picks. Five Zamp quotes placed where they do argumentative work — all re-fetched and diffed against source, two of which turned out to be summarizer paraphrase | 2026-08-07 |
| Typecheck split | `pnpm typecheck` (vue-tsc) is dead on a Nuxt/vue-router toolchain mismatch — it crashed on config resolution before compiling anything, so it had been silently passing while checking nothing. `pnpm typecheck:logic` added for the non-SFC surface; SFC templates stay hand-verified | 2026-08-07 |
| Production deploy | Vercel (`samiran2/trace` → [trace-one-mauve.vercel.app](https://trace-one-mauve.vercel.app)) + Neon (`Trace`, `aws-ap-southeast-1`, pooled `DATABASE_URL` for Build + Production); **auto-deploy on push to `main`** via `.github/workflows/deploy.yml` (`VERCEL_TOKEN` secret). Each deploy: `drizzle-kit push` + wipe/reseed via `vercel.json` buildCommand; `/api/demo-session` cold-seed retained as fallback; `vercel deploy --prod` still works manually | 2026-08-07 |
| Paper-aligned UI polish | Graph controls on canvas (neutral overlays); `--ui-bg-canvas`; `UiSegmentedControl` for view + audit filters; status/decision/confidence pills via `useStatusTone`; stronger selected-node ring + scale pulse — **partly superseded** by *Paper component fidelity* | 2026-08-07 |
| Paper component fidelity | Track-style `UiSegmentedControl` (`#F2F2EF` track, white elevated active segment); Paper status chips (6px radius, solid fill/text tokens); decision/confidence text-only metrics; `UiFilterChip`; form token tuning — **supersedes** separate filled pills, UTabs segmented control, metric chips, and full-capsule badges from prior pass | 2026-08-07 |
| Graph selection contrast | Solid `--graph-*` lane/label/node-ring tokens; blocked `PhaseNode` keeps amber fill on select (ring only) — replaces opacity washes that read disabled on canvas | 2026-08-07 |
| Gated Act pending chrome | Pending Act after blocked Decide uses dashed accented border like Observe; gate signal is label + lock only — no cobalt border or primary pending edges. Default flow/pending edge strokes use `--ui-border-accented` without opacity wash | 2026-08-07 |
| Challenge demo script | Seven probed challenge flows written into `README.md` — four at the gate, three on completed runs (the only route to the compensating-action path from the UI) — plus what will *not* work, since the refusal to cite an unperceived document reads as breakage without warning. Prompt loosening to make the first turn concede was probed and measured as no change, so it was reverted | 2026-08-07 |

Stack row 9 (agent backend — fixtures) has no standalone entry: it's covered inside **Product direction** (fixtures keep the demo deterministic) and **LLM provider** (no live call in MVP).
