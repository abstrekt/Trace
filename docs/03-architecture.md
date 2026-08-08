# Architecture

Implementation-level detail behind the high-level description in root [`README.md`](../README.md#how-it-works). Stack rationale and repo layout live in [`05-build-plan.md`](./05-build-plan.md); this doc covers the event schema, API contract, and replay mechanics that the build follows.

## Data model

Two tables, event-sourced: state is derived by replaying events, never mutated in place.

```mermaid
erDiagram
    SESSIONS ||--o{ AGENT_EVENTS : contains
    AGENT_EVENTS ||--o| AGENT_EVENTS : "forked_from / superseded_by"

    SESSIONS {
        uuid id PK
        timestamptz created_at
    }
    AGENT_EVENTS {
        uuid id PK
        uuid session_id FK
        text vendor_id
        enum phase "perceive|decide|act|observe"
        int sequence
        enum status "pending|running|done|blocked"
        jsonb input
        jsonb output
        enum actor "agent|human"
        uuid branch_id
        uuid forked_from FK "nullable"
        uuid compensates FK "nullable"
        uuid superseded_by FK "nullable"
        timestamptz created_at
    }
```

### `sessions`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid, pk | |
| `created_at` | timestamptz | |

Deliberately no `status` column — see [Session status](#session-status).

### `agent_events`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid, pk | |
| `session_id` | uuid, fk → `sessions.id` | |
| `vendor_id` | text | which vendor case this event belongs to |
| `phase` | enum | `perceive`, `decide`, `act`, `observe` |
| `sequence` | int | order within the vendor's branch |
| `status` | enum | `pending`, `running`, `done`, `blocked` |
| `input` | jsonb | evidence/data going into this phase |
| `output` | jsonb | reasoning or result produced by this phase |
| `actor` | enum | `agent` \| `human` — who produced this event |
| `branch_id` | uuid | identifies which branch of history this event belongs to |
| `forked_from` | uuid, nullable, fk → `agent_events.id` | for a corrected event, the original event it replaces |
| `compensates` | uuid, nullable, fk → `agent_events.id` | for a compensating action, the act whose world effect it reverses. The compensated act stays **live** — it happened |
| `superseded_by` | uuid, nullable, fk → `agent_events.id` | set on the original event once a correction supersedes it |
| `created_at` | timestamptz | |

Nothing is ever deleted or overwritten. A correction always inserts new rows and sets `superseded_by` on the old one — the audit trail and the graph both read directly off this table, so "what actually happened" and "what's superseded" are the same query, not two systems that can drift.

## Replay / correction mechanics

The demo's review gate sits **between Decide and Act**: the agent proposes a decision, the session pauses before acting on it, and only a confirmed (or corrected) decision proceeds to Act. This means the common case — correcting a gated vendor — only ever supersedes a `decide` event; `act` and `observe` for that vendor haven't run yet, so there's nothing to re-run, only to run for the first time under the new branch.

```mermaid
flowchart LR
    P["Perceive<br/>gated vendor record"] --> D1

    subgraph sg1 [Original branch - superseded]
        D1["Decide (agent)<br/>revoke access - wrong"]
    end

    subgraph sg2 [Corrected branch - active]
        D2["Decide (human)<br/>retain access - corrected"] --> A2["Act"] --> O2["Observe"]
    end

    P -.-> D2
    D1 -. superseded_by .-> D2
    D2 -. forked_from .-> D1

    classDef superseded fill:#eee,stroke:#999,color:#888,stroke-dasharray: 3 3
    class D1 superseded
```

Both branches stay in `agent_events` — the diagram's dotted "superseded" link *is* the `superseded_by` foreign key, not a separate concept. The audit trail renders both, and so does the graph: the superseded branch is drawn by default and **hiding** it is what takes a deliberate act, because that branch is the one thing this canvas shows that a table cannot. The fork above is literal on screen — `Perceive` draws into both decisions, since both were made on the record it captured.

### Reconstruction rule

> **Active path for a vendor** = every event where `superseded_by IS NULL`, ordered by `sequence`.
> **Audit trail** = every event chronologically, superseded ones included and marked.

`branch_id` is lineage metadata for grouping and display — it does **not** determine what's current. Upstream events are shared across branches, never copied: in the diagram above, `Perceive` feeds both decisions because it genuinely happened once. A correction to a decision *parked at the gate* reuses the original's `sequence` so ordering stays stable across a fork; one to a decision whose act already ran appends from the live tail instead — unless nothing follows it, in which case it keeps the target's sequence too. See **Two correction modes** below.

| event | seq | branch | `superseded_by` | active? |
| --- | --- | --- | --- | --- |
| perceive | 1 | A | null | yes — shared, not copied |
| decide (agent, wrong) | 2 | A | → decide₂ | no — superseded |
| decide (human, corrected) | 2 | B | null | yes |

Reasoning and the alternatives rejected: [`../decisions.md`](../decisions.md).

### Sequence

1. Operator opens the blocked `decide` event and edits its reasoning
2. A new `agent_events` row is inserted: `phase=decide`, `actor=human`, `forked_from=<original decide event id>`, `branch_id=<new branch id>`, `output=<corrected reasoning>`
3. The original `decide` event is updated: `superseded_by=<new event id>` (only field ever written after insert)
4. `act` and `observe` proceed normally from the corrected decision, under the new `branch_id`
5. The graph renders the new branch as the active path; the superseded `decide` event stays visible in the audit trail, clearly marked, not hidden

### Two correction modes

A correction takes one of two shapes, decided by `correctionContext()` on whether a live `act` exists downstream of the target.

**`replay`** — the vendor is parked at the review gate. `act` and `observe` genuinely never ran, so there are no rows to replace: the corrected decision reuses `target.sequence` and the continuation creates them for the first time.

**`compensate`** — the act already executed. The world changed.

| event | seq | `superseded_by` | `compensates` | why |
| --- | --- | --- | --- | --- |
| decide (agent) | 2 | → decide₂ | — | the decision no longer stands |
| act (revoked) | 3 | null | — | **stays live** — it happened |
| observe | 4 | null | — | stays live — it observed something real |
| decide (human) | 5 | null | — | appended at the live tail |
| act (restored) | 6 | null | → act₃ | reverses the revocation |
| observe | 7 | null | — | records what the reversal cost |

Superseding the act was rejected once it meant something: it would make the audit record assert that a revocation which really happened never did. The decision is a *derivation* and can stop being true; the act is a *world effect* and can only be reversed. `compensates` is a separate pointer from `forked_from` for exactly that reason — and because `buildGraph` walks `forked_from` to draw superseded generations, so pointing it at a still-live event would render that event twice under one id.

Sequences append from the vendor's live tail in this mode rather than reusing `target.sequence`, which the original act and observe still occupy — **when a second pass actually follows**. A correction that reaches the same conclusion the executed act already carried out runs nothing at all (see the orphan rule below), so there is no second pass to number: it keeps the target's sequence and stands in the place of the decision it replaces. Appending it past the observe that closed the run instead made the graph read it as a pass of the loop that had begun and then stalled.

**The orphan rule** has four legitimate outcomes for a live downstream event: superseded by a step, compensated by a later act, an act the corrected decision still agrees with (the operator changed the reasoning, not the outcome — so nothing runs at all), or an `observe` recording an act excused by either. Anything else and the planner **refuses** rather than proceeding — silently dropping one would leave it active and orphaned.

### Drawing the lineage

`buildGraph()` and `supersededPlacements()` (`shared/utils/graph.ts`) turn the rules above into cards and edges. Three properties of that translation are worth stating, because each is a rule rather than a rendering detail:

| Property | Rule |
| --- | --- |
| `generation` | A superseded step's position in its correction chain, **counted from the original decision** (`1`), not backwards from the live tail. Counting forwards is what makes "Gen 1" mean the same card on every render: a further correction extends the count for the next generation instead of renumbering every existing one. `0` means live. |
| Reconnection | A superseded step that takes back its own column is rejoined to whatever occupies **the next column of its own cycle**, live or in-row. Pairing consecutive entries of the live path is correct for one correction and wrong for the second, where the pair straddling the vacated slot spans two passes of the loop. |
| `hasIncoming` / `hasOutgoing` | Derived from the finished edge list, never guessed from a card's phase. A superseded card stacked above its lane has no horizontal edge at all — only the vertical `supersedes` one — so a phase-position guess draws connector terminals on a card that connects to nothing. |

### Where the rules live

Lineage logic is a pure function, not handler code:

| Module | Responsibility |
| --- | --- |
| `shared/utils/replay.ts` | `planCorrection()` → `{ event, supersedes }[]`. All lineage rules. Pure. |
| `shared/utils/events.ts` | `activePath()`, `auditTrail()`, `perceivedRecord()`. Used by API *and* UI. |
| `server/utils/corrections.ts` | `applyCorrection()` — executes a plan in one transaction. |
| `server/api/.../correct.post.ts` | Validates input, maps failures to status codes. Nothing else. |

The plan type is the append-only guarantee made structural: it can insert an event and point an old one at it, but has **no field capable of expressing a content change**. Corrections cannot rewrite history for any input, not only the tested ones.

`shared/` is auto-imported into both the Vue app and Nitro and may not import Vue or Nitro code — which is what keeps these functions pure. `TraceEvent` is hand-written there rather than re-exported from Drizzle (that would leak the ORM into the client bundle); a compile-time assertion in `server/db/schema.ts` fails the build if the two drift.

## API contract

Nitro server routes, `server/api/`:

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Liveness/DB-connectivity check. Returns `{ status, database }` — `degraded`/`unreachable` on failure rather than throwing. |
| `/api/demo-session` | `GET` | The demo entry point: newest session, seeding one if the database is empty. Returns `{ id, seeded, challengeEnabled }` — the last rides along rather than costing a second request to learn whether the challenge surface can run. Kept out of `/api/sessions/*` so a static segment can't collide with `:id`. |
| `/api/sessions` | `POST` | Create a fresh seeded session |
| `/api/sessions/:id` | `GET` | Session + full event list, superseded included. Status is derived client-side from the events. |
| `/api/sessions/:id/events` | `GET` | Event list only, optionally filtered by `vendor_id` *(not yet built — `GET /:id` covers current needs)* |
| `/api/sessions/:id/events/:eventId/correct` | `POST` | Body: `{ reasoning, recommendation?, disputedCriterion?, evidenceRefs?, challengeTranscript? }` (`recommendation` defaults to `retain` and is checked against `RECOMMENDATIONS`; `disputedCriterion` names which policy criterion the operator is overriding and must be one the decision was actually assessed against; `evidenceRefs` are document types from the perceived record the operator is citing, same key space as an agent decision's `output.evidenceRefs`, non-string members filtered rather than rejected; `challengeTranscript` is the argument that produced the correction, stored as provenance on it — any `"agent"` turn in it is verified against the signature `/challenge` issued and dropped, not trusted, if it doesn't match; see `docs/07-challenge-agent.md`). Runs the fork-and-supersede sequence above, returns `{ corrected, created[], branchId }` |
| `/api/sessions/:id/events/:eventId/challenge` | `POST` | One turn of arguing with a decision. Body: `{ messages }` — the whole thread, which the client owns; the route is **stateless** and writes nothing, so a conversation that goes nowhere leaves no trace. Builds the model's context from the *event log* (`perceivedRecord`), never the fixture definition, and returns `{ reply, suggestedCorrection?, signature }` — `signature` proves this reply to a live call for this event, and is what `/correct` checks before trusting an agent turn |

Failure responses from `/correct`: **404** unknown event, **400** non-`decide` phase, empty reasoning, an unrecognised `recommendation`, or a `disputedCriterion` the decision was never assessed against (`not-a-criterion`), **409** target already superseded — including the case where a concurrent correction won first, which rolls the whole transaction back. `recommendation` is validated in the handler; the rest are `planCorrection` refusals the handler maps onto status codes, so the same rules hold whether a request comes from the UI or straight from `curl`.

Failure responses from `/challenge`: **404** unknown event, **400** non-`decide` phase, a thread not ending on an operator message, a superseded target, or a decide an *operator* already authored — there is no point arguing with the agent about a sentence a human wrote. The thread is capped at 12 messages and says so in the UI. A failed turn leaves the conversation intact and retryable: the banner changes, the state does not.

```mermaid
sequenceDiagram
    participant Op as Operator
    participant UI as Frontend (useReplay)
    participant API as POST /events/:id/correct
    participant DB as Postgres

    Op->>UI: edit reasoning, submit correction
    UI->>API: POST { reasoning }
    API->>DB: insert new decide event (forked_from, branch_id)
    API->>DB: update original event (superseded_by)
    DB-->>API: new event chain
    API-->>UI: 200 { events }
    UI-->>Op: graph + audit trail update
```

No separate "replay" endpoint for the MVP — correcting a decision and replaying from it is one operator action, so it's one API call. A general-purpose `/replay` endpoint (replay from an arbitrary superseded event, not just the current block) is explicitly out of scope; see [`02-requirements.md`](./02-requirements.md#out-of-scope-deliberately-cut).

## Seeding

`GET /api/demo-session` seeds the run when the database is empty, so a cold URL never shows a reviewer an empty page. Because a session row carries no identity beyond a timestamp, a *second* seed is indistinguishable from a legitimate next quarter, and no constraint can reject it — multiple runs over the same vendors is a valid shape for this schema.

So the check and the insert are made atomic rather than validated after the fact:

1. Unlocked read for an existing session — the fast path, taken by every request after the first
2. If none, open a transaction and take `pg_advisory_xact_lock`
3. Re-read inside the lock; the loser of a race finds the winner's session and returns it
4. Seed only if still empty

The lock is transaction-scoped, so it releases on rollback as well as commit — a failed seed can't strand it. Measured: eight concurrent cold requests produced eight full workspaces (72 sessions) before this, one after.

`POST /api/sessions` is unguarded by design — creating a session per call is its purpose. Ad-hoc calls accumulate audit runs; `pnpm db:reset` clears them.

## Session status

Derived from the events, never stored — `deriveSessionStatus()` in `shared/utils/session.ts`. See the reconstruction rule above; the same objection that ruled out an `is_active` flag applies to a `sessions.status` column.

| condition | status |
| --- | --- |
| no events | `planning` |
| any live event with `status: 'blocked'` | `blocked` |
| every vendor's active path reaches `observe` | `done` |
| otherwise | `running` |

`blocked` outranks `done`: one unresolved vendor holds the whole session.

There is no `awaiting_review`. Event statuses can't distinguish "paused and correct" from "paused and wrong" — both are `blocked`, and the confidence gate decides which.

## Correction machine

XState governs the correction *interaction*, not the session lifecycle — session status is a projection of data, so a statechart over it would restate a calculation rather than guard a transition. See the revision note on the **State** entry in `decisions.md`.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> editing: EDIT
    idle --> discussing: DISCUSS

    state discussing {
        [*] --> ready
        ready --> asking: MESSAGE
        asking --> ready: reply / failed turn
    }

    discussing --> editing: ACCEPT_PROPOSAL / SKIP_TO_FORM
    discussing --> idle: CANCEL
    editing --> idle: CANCEL
    editing --> submitting: SUBMIT
    submitting --> applied: success
    applied --> refreshing
    refreshing --> idle
    refreshing --> stale: reload failed
    submitting --> rejected: 400
    submitting --> conflict: 409
    submitting --> notFound: 404
    submitting --> failed: network
    rejected --> editing: RETRY
    failed --> editing: RETRY
    conflict --> idle: DISMISS
    notFound --> idle: DISMISS
    stale --> idle: DISMISS
```

Each failure is its own state because each needs different recovery. `conflict` offers no retry — resubmitting an already-superseded event can never succeed, so the only way out is back to idle for a fresh look.

`stale` is the same shape for the opposite reason: by the time `refreshing` runs, the correction is **committed**, and only the view is behind. It carries no `RETRY`, because retrying would resubmit a correction that landed and come back `409` — telling the operator someone corrected this first, when the someone was them.

`discussing` is the challenge thread, and it is **scratch work**: nothing reaches the event log until the operator submits through `editing`, so an argument that goes nowhere leaves no trace on the record. A failed turn returns to `ready` rather than to a failure state — the thread is intact and the operator can rephrase. `ACCEPT_PROPOSAL` carries the agent's proposal into the form as a *starting point* with every field still editable, and `SKIP_TO_FORM` is always available, because the conversation is an aid and never a required step. The operator signs the correction, not the agent.

## Frontend composables

| Composable | Responsibility |
| --- | --- |
| `useAgentSession` | Loads events; exposes derived status and per-vendor progress |
| `useAuditRows` | One row per vendor, plus every dimension the run can be narrowed by — the single filter model behind both the worklist table and the graph's lanes |
| `useExecutionGraph` | Reactive wrapper over pure `buildGraph()`; owns the superseded-branch toggle |
| `useReplay` | Drives the correction machine; exposes state, failure kind, and actions |
| `useDebuggerLayout` | Panel widths and collapse state, persisted to `localStorage` |
| `useGraphKeyboardNav` | Arrow/Home/End traversal over graph nodes, from pure `graphNav.ts` |
| `useStatusTone` | The one source of status colour, label and shape, so no call site can drift out of AA compliance |
| `useApiToast` | Raises API outcomes at the `useReplay` service boundary — human title, the server's own sentence as detail |
| `useLocalTimeDisplay` | Clock times in the browser's timezone, ISO on hover; calendar dates stay UTC |
| `useMotionPresets` | Shared transform-only motion presets — no `opacity`, so an AA-verified colour is never rendered at an unverified one |

The audit trail is not a composable: its chronology lives in pure `shared/utils/audit.ts` and is rendered by `components/debugger/AuditTrail.vue`.

Neither is the challenge: the grounding rules that bound what a model may cite are pure `shared/utils/challenge.ts`, the model call itself is `server/utils/challengeModel.ts`, and the conversation is driven by the `discussing` state of the correction machine above. Correction generalisation is the same shape — pure `shared/utils/generalize.ts`, four hand-authored rules, read off the event log.

## Deliberately not designed yet

- Multi-session concurrency / locking beyond seeding — corrections already resolve concurrently via the `409` path, and seeding is now guarded (see [Seeding](#seeding)). Nothing else contends.
- Migration strategy beyond `drizzle-kit` (or equivalent) generate/push for a single-environment demo deploy
- Any schema support for multi-agent or cross-session branching — out of scope per requirements
