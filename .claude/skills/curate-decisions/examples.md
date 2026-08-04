# decisions.md Examples

## Good entries

Root `decisions.md` is itself the canonical set of good examples (user-override framework choice, tooling/meta decisions, scope-cut entries) — read it directly instead of a copy here, so this file can't drift out of sync with the real log.

## Illustrative — stack tradeoff (hypothetical, not a logged decision)

Shows the bar for a stack/tooling entry with a real tradeoff. Not present in `decisions.md` — use as a template only.

```markdown
## Agent backend — fixtures over live LLM for demo flow — YYYY-MM-DD

**Decision:** Fixture-backed agent orchestrator for the demo flow; optional LLM for freeform chat only.

**Alternatives considered:** Full LLM tool-use for every step; fully mocked UI with no backend.

**Reasoning:** Reviewers need a reliable demo URL — live LLM can flake or rate-limit during evaluation. Fixtures let us script review gates and audit trail deterministically. Tradeoff: less impressive "live AI" feel; mitigated by honest UX and optional chat.

**Deliberately cut:** Real ERP integration, streaming tool calls for all steps.
```

## Bad — too vague

```markdown
## Framework — 2026-08-03

**Decision:** Used Vue.

**Reasoning:** Vue is good.
```

Missing: alternatives, tradeoffs, deliberately cut.

## Bad — changelog not decision

```markdown
## Upload page — 2026-08-03

**Decision:** Added upload page.

**Reasoning:** Needed for PDF upload.
```

This is implementation log, not judgment under ambiguity.

## Bad — user confirmed agent, not override

Agent proposed Next.js; user said "use Nuxt instead."

**Do not log** — no real alternative was rejected; agent and user aligned.

## Edge case — decision to NOT build

```markdown
## Auth — omitted for MVP — 2026-08-03

**Decision:** Single demo workspace with no login.

**Alternatives considered:** Magic link auth; GitHub OAuth.

**Reasoning:** Anyone testing the demo URL needs zero friction. Auth adds scope and doesn't demonstrate the core HITL agent surface. Tradeoff: not production-ready; acceptable for a bounded five-day build.

**Deliberately cut:** Multi-tenant workspaces, session persistence across devices.
```

## Edge case — defer not cut

```markdown
## OCR — deferred, honest failure UX instead — 2026-08-03

**Decision:** Detect scanned PDFs (no text layer) and show actionable error; do not run OCR.

**Alternatives considered:** Tesseract sidecar; cloud OCR API.

**Reasoning:** OCR pipeline is a multi-day sub-project. Better to handle the edge gracefully than ship brittle extraction. Tradeoff: one scanned fixture won't extract; demo uses digital PDFs.

**Deliberately cut:** Handwriting support, image-only receipt photos.
```
