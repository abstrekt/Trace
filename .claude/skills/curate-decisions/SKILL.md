---
name: curate-decisions
description: Curates root decisions.md for outside reviewers — detects decision-worthy moments including user overrides of agent suggestions, writes high-quality entries, syncs with docs/06-open-decisions. Use when choices are made, alternatives rejected, scope cut, user directs a different path than agent proposed, or before submitting.
---

# Curate decisions.md

`decisions.md` is **reviewer-facing** — readers use it to judge engineering judgment. Not a changelog.

Full format reference: `docs/04-decisions-guide.md`
Examples: [examples.md](examples.md)

## Workflow

```
1. DETECT   — Decision-worthy moment this turn?
2. DRAFT    — Four fields: Decision / Alternatives / Reasoning / Deliberately cut
3. QUALITY  — Run checklist below; rewrite if weak
4. APPEND   — Add to root decisions.md (after intro, newest entries at bottom)
5. SYNC     — Update docs/06-open-decisions.md Resolved table
6. HANDOFF  — Then run sync-project-docs for other docs if needed
```

Do not announce "curating decisions" — just write the entry.

## Decision-worthy signals

Sync **before ending the turn** if any occurred:

- User commits: "let's use X", "go with Y", "ok X it is", "I prefer Z"
- **User overrides agent** — user directs a specific flow, decision, or answer that **differs from what the agent proposed**; log agent's suggestion under Alternatives considered
- Agent chooses between real alternatives (not obvious defaults)
- MVP scope cut or boundary agreed
- Architecture or tooling call with tradeoffs
- Deliberate omission ("no auth for demo", "fixtures only")

## NOT decision-worthy

- Bug fixes, refactors, typos
- Implementing an already-resolved decision
- Pure Q&A ("why is Nuxt good?")
- User confirming agent's own suggestion without change ("yes, do that")
- Changelog items ("added upload page", "fixed lint")

## User override pattern

When the user steers away from the agent's recommendation:

| Field | What to write |
| --- | --- |
| **Decision** | What the user chose |
| **Alternatives considered** | What the agent suggested or other paths discussed |
| **Reasoning** | Why the user's call won — include their stated reason if given |
| **Deliberately cut** | What the agent's path would have implied |

Example: Agent recommends Next.js → user says "nuxt it is" → see [examples.md](examples.md).

## Entry format

Template and title conventions: `docs/04-decisions-guide.md`.

## Quality checklist

Before appending, verify:

- [ ] **Alternatives** lists real options (including agent's suggestion if overridden)
- [ ] **Reasoning** includes at least one tradeoff
- [ ] **Deliberately cut** names what was left out and why
- [ ] Not a changelog ("we added X today")
- [ ] Specific enough that a stranger understands the judgment call

## Sync obligation

After each new entry:

1. Add matching row to **Resolved** in `docs/06-open-decisions.md` (if maps to a numbered open item)
2. Meta/tooling decisions (e.g. new skill) get a `—` row in Resolved, not necessarily a Blocking/Stack row
3. Then invoke **sync-project-docs** for `docs/05-build-plan.md`, etc. if applicable

## Relationship to sync-project-docs

| Skill | Owns |
| --- | --- |
| **curate-decisions** (this) | `decisions.md` quality + `06-open-decisions` sync |
| **sync-project-docs** | `docs/*`, `AGENTS.md`, milestones |

Decision detected → **curate first**, then sync other docs.
