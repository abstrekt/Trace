# decisions.md Guide

`decisions.md` lives at the **repository root** (not in `/docs`). Reviewers read this to understand how we think.

Curation workflow: **`.claude/skills/curate-decisions/SKILL.md`** (symlinked at `.cursor/skills/` for Cursor)

## When to log

- Real choice under ambiguity (stack, scope, architecture, omissions)
- User overrides agent's proposed approach
- Deliberate scope cut with rationale

Do **not** log: changelog items, bug fixes, pure Q&A.

## Format

```markdown
## [Decision title] — YYYY-MM-DD

**Decision:** ...

**Alternatives considered:** ...

**Reasoning:** ...

**Deliberately cut:** ...
```

## Good vs bad

### Bad

> **Decision:** Used Vue. **Reasoning:** Vue is popular.

### Good

> **Decision:** Nuxt 3/4 + TypeScript + Nitro.
> **Alternatives considered:** Next.js 15 App Router.
> **Reasoning:** Execution speed for a bounded scope; less boilerplate for reactive multi-panel UI; Nitro single deploy. Tradeoff: fewer Vue LLM chat examples — acceptable with fixtures.
> **Deliberately cut:** Next.js + shadcn/ui.

More examples: `.claude/skills/curate-decisions/examples.md`

## Tone

Honest, specific, tradeoffs admitted. This file is often more revealing than the code.
