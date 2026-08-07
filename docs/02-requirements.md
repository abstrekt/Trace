# Requirements

## In scope (MVP)

1. Three-panel layout on a single route: agent framing, a centre column switching between worklist and execution graph, and a right panel that carries vendor decision + chronological activity log in table view or step detail in graph view
2. Vendor compliance audit demo: 15 vendors, agent incorrectly recommends revoking a compliant vendor's access (Meridian Data Services)
3. Vue Flow graph rendering the Perceive → Decide → Act → Observe phases per vendor as a live, inspectable structure
4. Node-level detail: opening a Decide node shows the evidence and reasoning behind it
5. Correction: edit the reasoning at a Decide node and trigger **replay from here**
6. Postgres-backed event log; replay forks a new branch of events, original branch stays visible as superseded — not overwritten
7. Fixture orchestrator: graph structure and the four gated cases are scripted, not driven by a live model
8. Pre-seeded demo session, already at the blocked state, so a reviewer lands on something real instead of an empty screen

## Out of scope (deliberately cut)

- Multi-agent fleet management — one agent, one workflow
- Automated process discovery from company data — the workflow is hand-scripted via fixtures, not learned
- Real vendor/ERP integrations — fixture data only
- Live LLM driving graph structure — fixtures keep the demo deterministic; an LLM may still generate reasoning *text* within a fixture-scripted flow, but doesn't control what phases run
- Multi-user collaboration — single operator, single session
- Authentication — single demo workspace, no login
- Full time-travel scrubber across arbitrary history — replay targets the specific corrected checkpoint, not free scrubbing

## Functional requirements

### Execution graph
- FR1: The graph renders one Perceive → Decide → Act → Observe sequence per vendor, laid out so all 15 vendors' progress is visible at once
- FR2: Each node shows its current status (pending / running / done / blocked) without requiring a click
- FR3: Opening a node shows its evidence/input, reasoning/output, and timestamp
- FR4: The graph reflects a correction or replay immediately — no manual refresh

### Correction & replay
- FR5: A Decide node can be opened and its reasoning edited by the operator
- FR6: Submitting a correction creates a new event branch starting at that node; downstream events (Act, Observe) re-run from the corrected state
- FR7: The pre-correction branch remains visible, explicitly marked superseded — never deleted or hidden
- FR8: Replay is scoped to the corrected vendor's case; it does not re-run unrelated vendors

### Audit trail
- FR9: Every event (agent-generated or human-corrected) appears in a flat, chronological audit view
- FR10: Each audit entry identifies its actor (agent vs. operator) and links back to its graph node
- FR11: Superseded events remain in the audit trail, marked as superseded, not removed

### Session / demo flow
- FR12: A visitor lands on a pre-seeded session already at the blocked state, opened on the first of four gated vendors — not an empty workspace
- FR13: The full flow — see the block, correct it, replay, reach done — completes without a page reload, and without leaving `/`

## Non-functional requirements

### Accessibility
- Review flows (node detail, correction form) are fully keyboard-operable: tab order, visible focus states, no mouse-only interactions
- Target **WCAG 2.1 AA** for the review/correction flows specifically — the highest-stakes interaction in the product
- Agent state changes and correction confirmations use ARIA live regions so status updates are announced, not just visually implied
- Focus moves deliberately on state transitions (e.g. opening a node, submitting a correction) rather than getting lost

### Performance
- No hard performance budget — data volume is fixture-bounded (15 vendors × 4 phases = 60 nodes max), not production scale
- Graph and audit-trail updates should not cause visible jank or unnecessary full-tree re-renders on correction/replay (see `AGENTS.md` frontend standards)

### Browser support
- Evergreen browsers only: current Chrome, Firefox, Safari, Edge — no legacy/IE support

### Reliability
- The demo path must be deterministic: fixture-driven graph structure and scripted failure mean the same demo session behaves the same way every time, independent of any live model call
- If an LLM call is used for reasoning text generation, its failure must degrade to a sensible fallback rather than blocking the demo flow

### Security
- No authentication for the MVP (explicit non-goal, see above) — single demo workspace
- No API keys or secrets exposed client-side; all model/API calls happen server-side (Nitro routes)

## Success criteria

The MVP is done when: a visitor can land on the deployed URL, see a gated case, correct the agent's reasoning, trigger replay, watch the case resolve to done, and see both the original (superseded) and corrected branches — all within a few minutes, without setup, and backed by tests that actually exercise the replay/correction path (not just render smoke tests).
