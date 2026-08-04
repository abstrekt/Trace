---
name: sync-project-docs
description: Syncs project docs when decisions, preferences, scope, or milestones change; detects stale docs vs codebase. Use after stack choices, problem selection, architecture calls, preference setup, scaffolding, deploy, or when docs contradict implementation.
---

# Sync Project Docs

Keep `docs/`, `AGENTS.md`, and `decisions.md` in sync with reality. Do not wait for the user to ask.

## Workflow

```
1. DETECT   — Decision, preference, milestone, or staleness this turn?
2. CLASSIFY — Change type (see file-map.md)
3. READ     — .claude/skills/sync-project-docs/file-map.md for targets
4. UPDATE   — Minimal diffs; keep files consistent with each other
5. VERIFY   — Open decisions match decisions.md; overview status accurate
6. REPORT   — Mention updates to user only if non-obvious
```

Do not announce "running skill" — just apply edits.

## When to sync

Sync **before ending the turn** if any of these occurred:

- User commits to a choice: "let's use X", "go with Y", "ok X it is", "I prefer Z"
- Item resolved in `docs/03-open-decisions.md` Blocking or Stack table
- MVP scope cut or boundary agreed
- New preference affecting future work (stack, deploy, styling, auth, testing, LLM provider)
- Milestone reached: scaffold, first deploy, E2E added
- Implementation contradicts docs (e.g. `nuxt.config.ts` exists but docs say Next.js)

**Session start:** spot-check `docs/03-open-decisions.md` against the repo for staleness.

## When NOT to sync

- Pure Q&A with no decision ("why is Nuxt good?")
- Bug fix that doesn't change architecture or conventions
- User says "don't update docs" this turn
- Typo fixes in code comments only

## Sync checklist

For every qualifying change:

1. **Decision-worthy?** → Run **`.claude/skills/curate-decisions/SKILL.md`** first (`decisions.md` + `03-open-decisions`)
2. **Type-specific files** — see [file-map.md](file-map.md)

## Staleness checks

| Signal | Fix |
| --- | --- |
| Resolved decision still in Blocking table | Move to Resolved |
| `AGENTS.md` stack section ≠ `docs/02-build-plan.md` | Align to latest decision |

## Self-update

Update these when doc-sync workflow itself changes:

| Change | Files |
| --- | --- |
| New skill | `docs/README.md`, add to `.claude/skills/` |
| New always-on instruction | Add a section directly to `AGENTS.md` (single source for both tools) |
| New doc file in `docs/` | `docs/README.md` index |
| Workflow change | This SKILL.md |

## Examples

| Conversation | Action |
| --- | --- |
| "ok nuxt it is" | **curate-decisions** → then sync `02-build-plan`, `AGENTS.md` |
| "product scope changed" | **curate-decisions** → then sync `02-build-plan` |
| "use Nuxt UI" | **curate-decisions** → then sync `02-build-plan` |
| Docs say Next.js, code is Nuxt | Staleness → fix `02-build-plan`, `AGENTS.md`, `03-open-decisions` |

## Additional resources

- File mapping by change type: [file-map.md](file-map.md)
- Decision curation: `.claude/skills/curate-decisions/SKILL.md`
