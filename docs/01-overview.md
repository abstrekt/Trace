# Overview

## The problem

AI agents that take real actions — revoking access, approving payments, escalating a case — are only trustworthy if the person supervising them can see *why* the agent did what it did, and correct it without starting the whole run over. A chat transcript doesn't provide that: it's a stream of text, not a structure a person can inspect, branch from, or verify against evidence.

## What Trace is

Trace is an execution debugger for AI agents. It renders an agent's work as a structural graph — **Perceive → Decide → Act → Observe** per unit of work — instead of a conversation. An operator can open any step, see the evidence and reasoning behind it, correct a wrong decision, and replay execution from that exact checkpoint. The original run stays visible as a superseded branch, so correcting the agent never erases what actually happened.

## Who it's for

IT / governance operators running compliance-sensitive workflows — people who need to *supervise* an agent, not just chat with one. The concrete scenario built here is a vendor access compliance audit: the agent reviews fifteen vendors' compliance documentation and decides whether to retain or revoke each vendor's access. Four cases stop at the review gate, each for a structurally different reason, so there's a real correction to make rather than a scripted happy path.

## Why this shape, not a chatbot

A chat-only interface hides the thing that actually matters for this kind of work: the decision structure. Two operators looking at the same chat transcript can walk away with different guesses about what the agent actually checked before acting. Trace forces every step into a schema — phase, evidence, reasoning, outcome — so the graph is the same regardless of who's reading it, and a correction targets one exact node instead of a fuzzy point in a scrollback.

## Status

Not yet deployed — in active development. See root [`README.md`](../README.md) for the current build status and [`decisions.md`](../decisions.md) for the engineering judgment log.

## Where to go next

- [`02-requirements.md`](./02-requirements.md) — functional and non-functional requirements, in/out of scope
- [`03-architecture.md`](./03-architecture.md) — event schema, API contract, replay mechanics
- [`05-build-plan.md`](./05-build-plan.md) — stack, repo layout, schedule
