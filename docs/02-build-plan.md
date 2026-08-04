# Build Plan

**Product:** Trace — Agent Execution Debugger

**Stack:** see [`03-open-decisions.md`](03-open-decisions.md)

---

## Shared foundation

### Stack

| Layer | Choice |
| --- | --- |
| Framework | Nuxt 3/4 + TypeScript |
| API | Nitro (`server/api/sessions/`, `server/utils/`) |
| Styling | Tailwind + Nuxt UI or custom primitives |
| State | XState + composables; Pinia if needed |
| Graph UI | Vue Flow (`@vue-flow/core`) |
| DB | Postgres (Neon) |
| Deploy | Vercel or Netlify |
| Tests | Vitest + Playwright |

### Repo layout

```
/
├── decisions.md
├── README.md
├── docker-compose.yml
├── .env.example
├── app/          # pages, components/debugger/, composables/
├── server/       # api/sessions/, utils/, db/schema.sql
├── fixtures/
└── tests/
```

### Nuxt conventions

- Pages: `pages/index.vue`, `pages/session/[id].vue`
- Composables: `useAgentSession`, `useExecutionGraph`, `useReplay`, `useAuditTrail`
- Server: event store + replay APIs; fixture orchestrator

---

## Trace

**One-liner:** Operator supervises a vendor compliance audit via a Perceive→Decide→Act→Observe graph, corrects reasoning at any checkpoint, replays from that state.

**Persona:** IT / governance ops supervising vendor access compliance.

### MVP scope

1. Three-panel layout: chat + execution graph + audit trail
2. Vendor compliance audit (5 vendors; agent errs on vendor #3)
3. Vue Flow graph of PDAO phases per vendor checkpoint
4. Decide node → correct reasoning → **Replay from here**
5. Postgres event log with superseded branches visible
6. Fixture orchestrator; pre-seeded session at blocked state

### Cut from MVP

- Multi-agent fleet management
- Automated process discovery from company data
- Real vendor/ERP integrations
- Live LLM driving graph structure
- Multi-user collaboration

### 5-day schedule

| Day | Focus |
| --- | --- |
| **1** | Scaffold Nuxt, docker-compose + schema + seed, layout shell |
| **2** | EventStore API, fixture orchestrator, seed at blocked vendor #3 |
| **3** | Vue Flow graph, node detail panel, XState session machine |
| **4** | Correction + replay fork API, superseded branches, audit trail |
| **5** | Polish, Vitest + Playwright E2E, deploy, README |

### Depth target

Checkpoint correction + replay with superseded branches.

### Tests

- `replay.test.ts` — fork/supersede sequence (unit)
- `session-machine.test.ts` — blocked → running → done (unit)
- `vendor-audit.spec.ts` — seed → correct → replay → done (E2E)
