# Doc Sync File Map

Which files to update for each change type. Apply minimal diffs — only touch listed files.

## By change type

### New resolved decision (generic)

> **`decisions.md` curation:** owned by `.claude/skills/curate-decisions/SKILL.md` — run that first.

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `decisions.md` | Via **curate-decisions** skill |
| 2 | `docs/06-open-decisions.md` | Via **curate-decisions** skill |

### Product chosen (Trace)

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `docs/06-open-decisions.md` | Resolve relevant rows |
| 2 | `decisions.md` | Via **curate-decisions** skill |
| 3 | `docs/05-build-plan.md` | Product section + schedule |

### Product name chosen

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `docs/06-open-decisions.md` | Resolve blocking #2 |
| 2 | `decisions.md` | Via **curate-decisions** skill |
| 3 | `docs/05-build-plan.md` | Product name section for active track |

### Stack / tooling change

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `decisions.md` | Via **curate-decisions** skill |
| 2 | `docs/06-open-decisions.md` | Resolve relevant Stack row |
| 3 | `docs/05-build-plan.md` | Stack defaults table, repo layout, conventions |
| 4 | `AGENTS.md` | Stack (resolved) section, and Frontend code standards section if conventions change |

Examples: framework, styling, state management, DB, LLM provider, deploy target, agent backend mode.

### Scope cut or MVP boundary

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `decisions.md` | Entry: what was cut and why |
| 2 | `docs/02-requirements.md` | In scope / Out of scope sections |
| 3 | `docs/06-open-decisions.md` | If it resolves an open product-scope item |

### Architecture or schema change

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `decisions.md` | Via **curate-decisions** skill, if it's a real tradeoff |
| 2 | `docs/03-architecture.md` | Event schema, API contract, or replay mechanics sections |
| 3 | `docs/08-guide.md` | "How it works" section, only if the change is user-visible |

### New agent convention

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `AGENTS.md` | Relevant workflow or standards section — single source read by both Cursor and Claude Code |

### New skill added

| Priority | File | What to update |
| --- | --- | --- |
| 1 | `docs/README.md` | Skills table under Agent setup |
| 2 | `AGENTS.md` | If skill affects session workflow |
| 3 | `docs/06-open-decisions.md` | Resolved row if this was a planned addition |

### Staleness repair (no new decision)

| Priority | File | What to update |
| --- | --- | --- |
| 1 | File(s) with wrong info | Align to codebase or latest resolved decision |

Do not add a `decisions.md` entry for pure staleness fixes unless the fix reveals a missed decision.

## Consistency rules

After any sync:

- [ ] Resolved items are not still listed as Open in `06-open-decisions.md`
- [ ] `AGENTS.md` stack section matches `05-build-plan.md` stack table
- [ ] Every new `decisions.md` entry has a matching Resolved row in `06-open-decisions.md`
- [ ] New skills appear in `docs/README.md`

## File roles (quick reference)

| File | Audience | Updates when |
| --- | --- | --- |
| `decisions.md` | Outside reviewers | Any meaningful engineering decision |
| `docs/01-overview.md` | Agent + builder | Product framing changes (rare) |
| `docs/02-requirements.md` | Agent + builder | Scope, functional/non-functional requirement changes |
| `docs/03-architecture.md` | Agent + builder | Schema, API, or replay-mechanism changes |
| `docs/06-open-decisions.md` | Agent + builder | Decision made or reversed |
| `docs/05-build-plan.md` | Agent + builder | Stack, track, schedule changes |
| `AGENTS.md` | Cursor + Claude Code | Stack, workflow, conventions, new "always-on" instructions |
| `docs/README.md` | Agent + builder | New docs or skills |
| `.claude/skills/*/SKILL.md` (symlinked at `.cursor/skills/`) | Cursor + Claude Code | New doc-sync or workflow skills |
