# Open Decisions

Mirror resolved calls in root `decisions.md`.

## Blocking

Trace scope resolved — no blocking items.

## Stack

| #   | Decision                               | Status                                   |
| --- | -------------------------------------- | ---------------------------------------- |
| 4   | Framework — Nuxt 3/4 + TypeScript      | Resolved                                 |
| 5   | Styling — Tailwind + Nuxt UI or custom | Resolved                                 |
| 6   | State — XState + composables           | Resolved                                 |
| 7   | Database — Postgres (Neon)             | Resolved                                 |
| 8   | LLM provider                           | Resolved — Groq at the challenge surface only |
| 9   | Agent backend — fixtures for graph     | Resolved                                 |
| 10  | Deploy — Vercel or Netlify             | Resolved                                 |

## Resolved

Mirrors real entries in root `decisions.md` — only add a row here if it has a matching decisions.md entry.

| Decision | Resolution | Date |
| --- | --- | --- |
| Framework | Nuxt 3/4 + TypeScript + Nitro; Nuxt UI as the component layer for its accessible primitives (WCAG 2.1 AA bar on the review flows) | 2026-08-03 |
| Product direction | **Trace** — agent execution debugger; Temporal rejected (durable execution vs. product-visible replay are different problems) | 2026-08-04 |
| Review gate | Between Decide and Act — before the irreversible step, not after | 2026-08-04 |
| Database | Postgres (Neon) over in-memory/SQLite/document/streaming alternatives | 2026-08-04 |
| State | XState over plain ref / reducer / Pinia — **revised 08-05**: the machine governs the correction flow, not the (now derived) session lifecycle | 2026-08-04 |
| Deploy | Vercel (Node serverless) + Neon pooled; every deploy wipes/reseeds via `vercel.json`, cold-seed as fallback; auto-deploy on `main` via GitHub Actions — fails fast on a missing token, gates on tests, after every early run died silently on an empty secret | 2026-08-04 → 08-08 |
| Build sequencing | Walking skeleton, phase-based — not top-down or bottom-up | 2026-08-05 |
| Gate engagement | Pauses on low agent confidence, not on action type; fixture-embodied, not an engine; further HITL trigger types rejected as breadth without depth | 2026-08-05 |
| Event lineage | Active path = `superseded_by IS NULL`; upstream shared, not copied; downstream cascades on correction; `planCorrection()` makes immutability structural; session status derived, `sessions.status` dropped | 2026-08-05 |
| ORM | Drizzle + drizzle-kit over Prisma / Kysely / raw SQL — the schema is the type source, and the event schema is the product | 2026-08-05 |
| Accessibility and motion | Global color-token override, not per-component patches; `opacity-60` de-emphasis removed; motion presets transform-only — an opacity fade over an AA-tuned color is unverified at every other opacity; ARIA claims lowered to what the markup keeps | 2026-08-05 → 08-08 |
| Visual identity | Cobalt (`#0044CC`) + Geist/Geist Mono, hairlines over shadows, two-tier radius; tone/icons centralised in `useStatusTone`; colour reserved for "act on this" (amber gate, muted done, icon-carried decision direction); "Needs attention" on warning, not error | 2026-08-05 → 08-08 |
| Provenance an operator can read | Labels, not storage keys; citations resolve into the perceived record; three-state `criteriaResults`; operator corrections cite evidence and name a disputed criterion — file upload rejected, it would falsify what the run perceived | 2026-08-06 |
| Four gates, four reasons | Four vendors at the gate, each for a structurally different reason (unweighed mitigation / all-met-but-out-of-scope / wrong tier classification / absent evidence) — reverses the "exactly one vendor needs a human" invariant | 2026-08-06 |
| Seeding idempotency | Advisory-lock transaction after a measured cold-start race (8 concurrent requests → 72 sessions); no unique constraint can exist — multiple runs over the same vendors is the intended model | 2026-08-06 |
| Test suite | Vitest cut to the files that carry a depth claim (replay, graph, correction-machine, session-status, fixtures); Playwright deleted outright — the tests were reporting on the harness more often than on the app; automated axe checking lost, stated plainly | 2026-08-06 |
| Execution graph legibility | Lanes over the grid ("a table with rounded corners"); placeholders as a separate array, never synthesized events; three lineage edge kinds; the fork drawn; superseded steps take back their column; generations count forward; phase hue on a state-free channel, amber for gates | 2026-08-06 → 08-09 |
| One route, two views | `/session/*` routes deleted; `/` carries table + graph over `?vendor=` / `?view=` with one filter model (narrowing the table narrows the canvas); cross-run history removed — a real loss, named as one | 2026-08-07 |
| The operator argues with the agent | One live Groq call (`gpt-oss-120b`, picked by probe — the only candidate that refused invented evidence); transcript stored on the corrected decide; **narrows** the no-live-call call: no model in the execution path, one at the gate; no key ⇒ surface disabled | 2026-08-07 |
| A correction is a signal | `generalize.ts` — four hand-authored rules read off the event log, keyed on the criterion the operator named; Solstice's absent-DPA correction surfaces Orillion (96% confident, already executed); never auto-applies | 2026-08-07 |
| Reversal is a second action | Replay vs compensate via `correctionContext()`: the decision is superseded, act + observe stay live, a second pass appends with a `compensates` FK; outcome control seeded from the decision; a correction that runs nothing takes the target's sequence | 2026-08-07 → 08-08 |
| Follow-up names its cause | `retainFollowUp(vendor, disputedCriterion)` — six branches, tier/scope first, fallback names no cause; revocation stated as owed, not sent; the same principle killed a fabricated "run duration" stat | 2026-08-07 |
| The challenge surface, hardened | Verified scripts ship in the README (prompt loosening probed, measured no change, reverted); bare-override hold floor added; adversarial pass — wrong-direction proposals and fabricated exceptions closed in the prompt, forged transcripts closed with HMAC-signed agent turns | 2026-08-07 → 08-08 |
| Problem statement named | README states this answers brief #2 (conversational as a relationship, not a chat widget); #3/#1 named as deliberate non-picks; quotes diffed against source — two were summarizer paraphrase. **Amended 08-09**: framing moved off the README's first screen — the accumulation read as a pitch | 2026-08-07 |
| `pnpm typecheck` was never dead | The vue-router Volar plugin warning is non-fatal; vue-tsc checks SFCs — proven by the real `Recommendation` looseness it caught; `typecheck:logic` stays the fast CI gate | 2026-08-09 |
| Session isolation for multi-reviewer demo | URL-based session IDs (`?session=<id>`) — each reviewer gets isolated session by default; shareable/bookmarkable URLs | 2026-08-09 |

Stack row 9 (agent backend — fixtures) has no standalone entry: it's covered inside **Product direction** (fixtures keep the demo deterministic) and **The operator argues with the agent** (no model in the execution path).
