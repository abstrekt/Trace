# Requirements

## In scope (MVP)

1. Three-panel layout on a single route: agent framing, a centre column switching between worklist and execution graph, and a right panel that carries vendor decision + chronological activity log in table view or step detail in graph view
2. Vendor compliance audit demo: 15 vendors. Four stop at the review gate, each wrong in a structurally different way — mitigating evidence ignored (Meridian), criteria misapplied off a bad tier field (Ferrous), every criterion met and the decision still wrong (Ledgerline), absent evidence read as failed evidence (Solstice). At least one that did *not* stop is wrong too, and its act already executed — which is what the compensating-action path exists for
3. Vue Flow graph rendering the Perceive → Decide → Act → Observe phases per vendor as a live, inspectable structure
4. Node-level detail: opening a Decide node shows the evidence and reasoning behind it
5. Correction: change the outcome and reasoning at a Decide node and trigger **replay from here**
6. Postgres-backed event log; replay forks a new branch of events, original branch stays visible as superseded — not overwritten
7. Fixture orchestrator: graph structure and the four gated cases are scripted, not driven by a live model
8. Pre-seeded demo session, already at the blocked state, so a reviewer lands on something real instead of an empty screen
9. Challenge thread at the review gate: the operator argues with a Decide in plain language and the agent answers from the evidence it perceived, resolving into the same structured correction
10. Compensating actions: correcting a decision whose Act already executed appends a reversal rather than superseding the act
11. Correction generalisation: a landed correction reports where else in the run its defect applies, and never applies itself

## Out of scope (deliberately cut)

- Multi-agent fleet management — one agent, one workflow
- Automated process discovery from company data — the workflow is hand-scripted via fixtures, not learned
- Real vendor/ERP integrations — fixture data only
- Live LLM driving graph structure, seeding, lineage or replay — fixtures keep those deterministic. Exactly one live model call exists, at the challenge thread, and the app runs fully without it
- Learned generalisation rules — the rules that carry a correction across vendors are hand-authored per criterion, not inferred from corrections
- Auto-applying a correction to matched vendors — each match is opened and judged individually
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
- FR5: A Decide node can be opened and its outcome, disputed criterion, evidence and reasoning edited by the operator. The outcome control opens on what the decision already says, so leaving it alone means "same call, corrected reasoning" rather than a default nobody chose
- FR6: Submitting a correction creates a new event branch starting at that node; downstream events (Act, Observe) re-run from the corrected state **when they had not already run**
- FR6a: Correcting a decision whose Act *did* run supersedes the decision only. The executed Act and its Observe stay live, and a compensating Act is appended carrying `compensates` back to the one it reverses
- FR6b: The Observe recording a reversal states the interval, states what the reversal does not undo, and states any notice as owed rather than sent
- FR7: The pre-correction branch remains visible, explicitly marked superseded — never deleted, and never hidden by the system. The operator can collapse it from the canvas; nothing else can, and nothing removes it from the record
- FR8: Replay is scoped to the corrected vendor's case; it does not re-run unrelated vendors

### Audit trail
- FR9: Every event (agent-generated or human-corrected) appears in a flat, chronological audit view
- FR10: Each audit entry identifies its actor (agent vs. operator) and links back to its graph node
- FR11: Superseded events remain in the audit trail, marked as superseded, not removed

### Session / demo flow
- FR12: A visitor lands on a pre-seeded session already at the blocked state, opened on the first of four gated vendors — not an empty workspace
- FR13: The full flow — see the block, correct it, replay, reach done — completes without a page reload, and without leaving `/`

### Challenge thread
- FR14: Any live Decide can be challenged in natural language; the agent answers from the perceived record and may propose a correction
- FR15: A proposed correction may only cite documents present in that run's perceived record, and may only name a criterion the policy states. Anything else is dropped rather than passed through
- FR16: The operator edits and submits the proposal themselves — nothing is applied on their behalf
- FR17: Without a model API key the thread is disabled with an explanation; every other flow, including correction and replay, is unaffected
- FR18: A failed turn (rate limit, timeout, truncation) preserves the conversation and is retryable
- FR19: A submitted correction's `challengeTranscript` may only contain agent turns a live model call actually produced for that decision — an `"agent"` turn without a valid signature is dropped from the stored record, not trusted on the client's word (`server/utils/challengeSigning.ts`; see `docs/07-challenge-agent.md`)
- FR20: The operator can cite documents from the perceived record while arguing, not only in the form. The composer's chips write the same `evidenceRefs` the form does, so a citation picked mid-conversation survives into the correction

### Generalisation
- FR21: After a correction lands, the run is checked for other vendors exhibiting the defect the operator named, keyed on the criterion they disputed
- FR22: Matches are reported with whether each already executed; an empty result is stated rather than hidden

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
- The one live model call (the challenge thread) must degrade rather than block: without an API key that surface disables itself with an explanation, and a failed turn preserves the conversation instead of resetting it. Correction and replay never depend on it

### Security
- No authentication for the MVP (explicit non-goal, see above) — single demo workspace
- No API keys or secrets exposed client-side; all model/API calls happen server-side (Nitro routes)
- A stored audit record can't say the agent said something it didn't: agent-authored challenge turns are signed server-side at generation and verified before a correction can carry them (FR19). Not a general secrets story — this app has none — a narrower guarantee that the record's own provenance can't be forged client-side

## Success criteria

The MVP is done when: a visitor can land on the deployed URL, see a gated case, correct the agent's reasoning, trigger replay, watch the case resolve to done, and see both the original (superseded) and corrected branches — all within a few minutes, without setup, and backed by tests that actually exercise the replay/correction path (not just render smoke tests).
