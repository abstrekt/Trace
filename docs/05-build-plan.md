# Build Plan

**Product:** Trace — Agent Execution Debugger

**One-liner:** Operator supervises a vendor compliance audit via a Perceive→Decide→Act→Observe graph, corrects reasoning at a checkpoint, replays from that state.

**Persona:** IT / governance ops supervising vendor access compliance.

Scope (in/out), functional and non-functional requirements: [`02-requirements.md`](./02-requirements.md). Event schema, API contract, replay mechanics: [`03-architecture.md`](./03-architecture.md).

---

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Nuxt 3/4 + TypeScript |
| API | Nitro (`server/api/sessions/`, `server/utils/`) |
| Styling | Tailwind + Nuxt UI |
| State | XState statechart + composables |
| Graph UI | Vue Flow (`@vue-flow/core`) |
| Motion | `@vueuse/motion` (transform-only presets — no `opacity`, keeps AA contrast verified at every frame) |
| Theme | Nuxt UI `app.config.ts` (`ui.colors.primary: cobalt`, custom scale in `main.css`; `neutral: zinc`), `@nuxt/fonts` (Geist + Geist Mono), `@iconify-json/lucide` icons, hairline borders over shadows, two-tier radius (6px controls / 14px panels), status shape-encoded via `StatusShape.vue` |
| DB | Postgres (Neon), Drizzle for schema + migrations |
| LLM | None in MVP — fixture-authored reasoning (stretch goal) |
| Deploy | Vercel (Node runtime, not edge) + Neon |
| Tests | Vitest + Playwright |

Rationale for each: [`../decisions.md`](../decisions.md).

## Repo layout

```
/
├── decisions.md
├── README.md
├── docker-compose.yml
├── .env.example
├── app/          # pages, components/debugger/, composables/
├── server/       # api/sessions/, utils/, db/schema.ts
├── shared/       # pure fns (replay, events, labels, graph) — auto-imported by app + server
├── fixtures/
└── tests/
```

## Nuxt conventions

- Pages: `pages/index.vue`, `pages/session/[id]/index.vue`, `pages/session/[id]/vendor/[vendorId].vue`
- Composables: `useAgentSession`, `useExecutionGraph`, `useReplay`, `useStatusTone`, `useMotionPresets`, `usePanelCollapse`
- Server: event store + correction APIs; fixture orchestrator

---

## Sequencing principle

Phases are ordered by **dependency and risk retirement**. The differentiating mechanic — fork-and-supersede replay — is the least-proven part of the design, so it gets built end-to-end through every layer first, in its ugliest possible form, before anything is broadened or polished.

This is a walking skeleton, not layer-by-layer construction: a thin vertical slice through UI → API → DB comes before a complete database or a complete interface. If the fork model turns out to be wrong, that surfaces in Phase 1 with room to react — not in the final stretch with a finished UI sitting on top of it.

---

## Phase 0 — Foundation

**Goal:** A running app skeleton with every tool wired up and nothing built on top of it yet.

**Build:** Nuxt + TypeScript scaffold. Tailwind + Nuxt UI. Drizzle + local Postgres via `docker-compose.yml`. `.env.example`. Vitest and Playwright configured.

**Exit criteria:**
- `pnpm dev` serves a page
- `pnpm test` runs green against a trivial test
- App connects to local Postgres

---

## Phase 1 — Walking skeleton (riskiest path first)

**Goal:** Prove the fork-and-supersede model works against a real database, through a real API, before building anything on top of it.

**Build:** One vendor. One hardcoded PDAO chain in the DB. `GET` session route. `POST .../correct` route implementing insert-new + set-`superseded_by`. Rendered as an unstyled list — no Vue Flow, no panels, no polish.

**Exit criteria:**
- A correction submitted through the real API produces a real forked branch in Postgres
- Both branches are visible in the raw output

**This is the phase that de-risks the project.** If the fork model is wrong, it's discovered here.

---

## Phase 2 — Replay mechanic depth

**Goal:** Harden what Phase 1 proved into the actual depth target.

**Build:** Full fork/supersede semantics. Branch-scoped queries. `act`/`observe` continuation under the new `branch_id`. Correct behavior when a correction targets an already-run downstream event. Unit tests land here, alongside the code.

**Exit criteria:**
- `replay.test.ts` covers fork, supersede, and branch isolation
- Corrections never mutate or delete prior events

**Requirements covered:** FR6, FR7, FR8

---

## Phase 3 — Fixture breadth

**Goal:** Turn one hardcoded vendor into the full deterministic demo dataset.

**Build:** Fixture orchestrator. All 15 vendors. The deliberate Meridian failure. Seed script producing a session pre-parked at `blocked`.

**Exit criteria:**
- A fresh DB + seed lands the demo at the blocked state deterministically and repeatably

**Requirements covered:** FR12; in-scope items 2, 7, 8

---

## Phase 4 — Interface layer

**Goal:** The real product surface, on top of a proven backend.

**Build:** Three-panel layout. Vue Flow graph of PDAO per vendor. Node status visible without a click. Node detail panel. Correction form. Audit trail with actor and superseded markers. XState session machine wired to real state.

**Exit criteria:**
- Full flow — see block → correct → replay → done — is clickable end-to-end with no page reload

**Requirements covered:** FR1–FR5, FR9–FR11, FR13

---

## Phase 5 — Journey + accessibility

**Goal:** Make the flow usable by the person it's for, not just functional.

**Build:** Keyboard operability of review flows. Focus management on state transitions. ARIA live regions for status changes. WCAG 2.1 AA pass on the correction path. First-run, empty, loading, and error states.

**Exit criteria:**
- The whole correction flow is completable keyboard-only
- Status changes are announced, not just visually implied

**Requirements covered:** Non-functional accessibility block

---

## Phase 6 — Hardening + ship

**Goal:** A stranger can run it, and the deployed URL works.

**Build:** Playwright E2E for the reviewer journey. `session-machine.test.ts`. Deploy to Vercel + Neon. README setup and demo URL filled in. `.env.example` verified against a clean clone.

**Exit criteria:**
- A stranger can clone → run → reach the demo state from the README alone
- Deployed URL works

**Requirements covered:** Success criteria in [`02-requirements.md`](./02-requirements.md#success-criteria)

---

## Depth target

Checkpoint correction + replay with superseded branches — proven in Phase 1, hardened in Phase 2.

## Tests

Tests land with the code they cover, not in a separate pass at the end:

| Test | Phase | Covers |
| --- | --- | --- |
| `replay.test.ts` | 2 | fork/supersede/cascade rules (unit) |
| `correct.db.test.ts` | 2 | row-level immutability against real Postgres (integration, skips without a DB) |
| `fixtures.test.ts` | 3 | fifteen vendors, one block, deterministic seed, plus the fixture invariants — citations resolve to a real document, tier-scoped criteria are `not-applicable` below that tier (unit) |
| `history.test.ts` | 3 | the eight closed historical runs: Meridian's document lifecycle across all nine runs, the correction's shape, promised-vs-actual review dates (unit) |
| `seed.db.test.ts` | 3 | the three-session workspace in real Postgres — backdating, the Q2 fork/supersede, and the chronology unit tests can't see (integration, skips without a DB) |
| `auditExport.test.ts` | 4 | audit-trail export payload (unit) |
| `session-status.test.ts` | 4 | derived session status and per-vendor progress (unit) |
| `graph.test.ts` | 4 | node layout, superseded stacking, edges (unit) |
| `correction-machine.test.ts` | 4 | every failure branch and recovery path (unit) |
| `vendor-audit.spec.ts` | 4 | reviewer journey in a real browser: seed → correct → replay → done, history toggle, keyboard-only path (E2E) |
| `accessibility.spec.ts` | 5 | automated WCAG 2A/AA check (axe-core) across five real states: at rest, correction form open, warning alert, error alert, superseded history expanded (E2E) |

`session-machine.test.ts` was originally listed for Phase 6. XState now governs the correction flow rather than the session lifecycle, so it ships as `correction-machine.test.ts` alongside that code in Phase 4.

`vendor-audit.spec.ts` also moved forward to Phase 4: the exit criterion there is "clickable end to end", which only a real browser can prove. Running it early paid for itself — it caught a superseded node still labelled "blocked" in the graph.

Playwright needs its browser binary once: `npx playwright install chromium`.
