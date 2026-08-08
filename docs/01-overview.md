# Overview

## The problem

AI agents that take real actions — revoking access, approving payments, escalating a case — are only trustworthy if the person supervising them can see *why* the agent did what it did, argue with it, and correct it without starting the whole run over. A chat transcript gives you the argument and not the structure: it's a stream of text, not something a person can inspect, branch from, or verify against evidence — and once the agent has actually done something, a transcript has no way to say what was undone and what wasn't.

## What Trace is

Trace is an execution debugger for AI agents. It renders an agent's work as a structural graph — **Perceive → Decide → Act → Observe** per unit of work — and puts the conversation where it earns its place rather than everywhere. An operator opens any step, sees the evidence and reasoning behind it, argues with the agent in plain language at the review gate, and turns that argument into a structured correction that replays from the exact checkpoint. The original run stays visible as a superseded branch. When the action had already executed, the correction appends a compensating action instead — so the record says what was reversed, and what the reversal did not buy back.

## Who it's for

IT / governance operators running compliance-sensitive workflows — people who need to *supervise* an agent, not just talk to one. The concrete scenario built here is a quarterly vendor access compliance audit: the agent reviews fifteen vendors' compliance documentation and decides whether to retain or revoke each vendor's access. Four cases stop at the review gate, each for a structurally different reason. A fifth did *not* stop, was wrong anyway, and had already executed — which is what the compensating-action path exists for.

## Why this shape, not a chat log

This is not an argument against talking to the agent — the review gate is a conversation. It is an argument against the *transcript* being the artefact. Two operators reading the same scrollback walk away with different guesses about what the agent actually checked before acting, and neither can fork it. Trace forces every step into a schema — phase, evidence, reasoning, outcome — so the graph reads the same regardless of who opens it, and a correction targets one exact node rather than a fuzzy point in a conversation.

The conversation is kept where it helps and bounded where it would hurt: it happens at one node, it may only cite evidence the run actually perceived, and it ends in the same structured form an operator would otherwise have filled in by hand. What it produces is stored *on* the correction as provenance, so the reasoning behind a decision is legible without the transcript becoming the record.

## Status

Deployed — [live demo](https://trace-one-mauve.vercel.app) on Vercel + Neon. See root [`README.md`](../README.md) for setup and the probed challenge flows to drive it with, and [`decisions.md`](../decisions.md) for the engineering judgment log.

## Where to go next

- [`02-requirements.md`](./02-requirements.md) — functional and non-functional requirements, in/out of scope
- [`03-architecture.md`](./03-architecture.md) — event schema, API contract, replay mechanics
- [`05-build-plan.md`](./05-build-plan.md) — stack, repo layout, schedule
- [`07-challenge-agent.md`](./07-challenge-agent.md) — the one live-model surface: request flow, prompt rules, validators, accepted risks
