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
| Visual identity | Cobalt accent + Geist/Geist Mono, hairlines over shadows, two-tier radius — supersedes the earlier indigo/zinc/Inter call | 2026-08-05 |
| Shape-encoded status | Status carried by silhouette (StatusShape) as well as color — the chosen accessibility depth problem, over a chrome-focused restyle | 2026-08-05 |
| Dark mode | Toggle added and exposed; axe suite parameterized over both color modes, which caught and fixed a real opacity-fade contrast bug | 2026-08-05 |
| Zamp-inspired enhancements | Policy/criteria visibility, provenance-linked corrections (`disputedCriterion`), "Needs attention" product language, audit-trail JSON export — additional HITL trigger types (threshold/anomaly) deliberately not modeled | 2026-08-06 |
| Homepage restructure | Vendor worklist (not a run-history list) as the primary table; per-vendor history as a drill-in; 9-run seed (8 historical + live), all LLM-plausible; new single-vendor route reused across every run | 2026-08-06 |
| Operator language | Slugs/enums mapped to display text; evidence rendered as documents with inline citations; per-criterion `met`/`unmet`/`not-applicable` verdicts; identifiers demoted to tooltips, not deleted | 2026-08-06 |
| Test hardening | E2E back on parallel workers via a 15s expect timeout (cold-compile, not a DB race); `smoke.test.ts` deleted; accessibility matrix kept on evidence | 2026-08-06 |
| Fixture integrity | Fixture coherence enforced by invariants, not authoring care: citations must resolve to a real document, processor-scoped criteria are `not-applicable` below that tier, `disputedCriterion` must be a member of `CRITERIA`, and a closed run can't promise a date after the run that supersedes it | 2026-08-06 |
| Playwright E2E | **Removed entirely** — specs, config, `@playwright/test` and `@axe-core/playwright` deleted; browser behaviour checked by hand. Supersedes the earlier "disabled by default, opt-in" call | 2026-08-06 |
| Un-run phases | Dimmed, inert placeholder nodes in the columns a chain never reached — a gate reads as a stopping point, not an empty canvas | 2026-08-06 |
| Correction provenance | Operator corrections cite documents from the perceived record into `output.evidenceRefs` — same field and key space as an agent decision; file upload rejected as it would falsify what the run perceived | 2026-08-06 |
| Debug-view hierarchy | Decision stated once in a single header (banner + heading + headline merged); rationale and policy check become labelled sections; same header shape for gated and resolved steps | 2026-08-06 |
| Attention queue | Four vendors at the gate, each for a structurally different reason (ignored mitigation / all-met-but-unsure / wrong tier classification / absent evidence); session holds `blocked` until the queue drains — reverses the earlier "exactly one vendor needs a human" invariant | 2026-08-06 |
| Vitest scope | Cut to 5 core files / 70 tests (replay, graph, correction-machine, session-status, trimmed fixtures); label/export/history/DB-integration tests deleted — supersedes **Fixture integrity** and the DB half of **Event lineage**'s test split | 2026-08-06 |
| Navigation | Vendor debug view returns to the worklist it is entered from, with the selection carried in `?vendor=` — not `/session/:id`, and not `router.back()` | 2026-08-06 |
| Homepage as review queue | Run state in the header, attention-ordered rows, queue position + "next" handoff, keyboard-operable rows; per-vendor checkboxes and timeframe filter cut for one search input | 2026-08-06 |
| Table columns + filter placement | Time column (one identical date per run) replaced by Confidence, the variable the gate keys on; Tier column cut; filters moved from the sidebar into a toolbar above the table with an "n of 15" count | 2026-08-06 |
| Graph as lanes | Variable-height lanes: clean chains collapse to a pip strip, gated/mid-flight/corrected expand and sort first; superseded branches shown by default; solid card fills, header bar above the canvas, `fitView` off for a full run | 2026-08-06 |
| Graph always expanded | Lane collapse removed — every vendor renders as full phase cards; `SummaryLaneNode` deleted; attention-first sort by review status retained | 2026-08-06 |
| Testing surface | Playwright deleted outright (specs, config, deps) — `pnpm test` is the whole suite; browser behaviour checked by hand | 2026-08-06 |
| Debugger panel chrome | Resizable panels with grip handles, panel-local collapse and filters, operator-first session header — `PanelShell`, `useDebuggerLayout` | 2026-08-07 |
| Graph UX Phase 3 | `GraphControls` toolbar, `useGraphKeyboardNav` + `graphNav.ts`, vendor label tooltips, `VendorStepper` on single-vendor page (`LaneNavigator` removed — task panel + gutter labels + focus-attention cover navigation) | 2026-08-07 |
| Lane navigator removed | `LaneNavigator` overlay deleted; attention queue stays on task panel, gutter labels, GraphControls focus-attention, `attentionOnly` filter | 2026-08-07 |
| Graph UX Phase 4 | Blocked-vendor eyebrow + `attentionOnly` action, confidence on gated decide cards, hide chevron when selected, vendor graph height transition on `showHistory` | 2026-08-07 |
| Audit trail differentiation | Chronological activity log with timestamps, outcome summaries, activity filters; no auto vendor scoping; Follow selection opt-in; vendor route audit collapsed by default | 2026-08-07 |
| TaskPanel pan-on-select | Worklist vendor click frames the full lane via `fitView`; graph/audit/gutter selection does not move the camera | 2026-08-07 |
| Step detail right column | Step detail in former audit slot; graph full center height; audit hidden behind `SHOW_AUDIT_PANEL` flag (code preserved) | 2026-08-07 |
| Graph interaction mode | Pan-first defaults, pan/move toggles, comprehensive reset (layout + viewport), `UTooltip` on all `GraphControls` buttons — **superseded** by graph toolbar fullscreen pass | 2026-08-07 |
| Graph toolbar fullscreen | Vue Flow defaults restored; pan/move toggles removed; `rotate-ccw` reset; in-app fullscreen overlay with Escape exit; tooltips retained | 2026-08-07 |
| Vendor lane path-trail | Staggered dash animation along selected vendor's flow/pending edges — `LaneTrailEdge`; supersedes per-node border beam | 2026-08-07 |

Stack row 9 (agent backend — fixtures) has no standalone entry: it's covered inside **Product direction** (fixtures keep the demo deterministic) and **LLM provider** (no live call in MVP).
