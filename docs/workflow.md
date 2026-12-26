# Workflow: the spec-driven agent factory

How work moves from an idea to a merged PR in this repo, for people and coding agents alike. It is a small version of the "agentic software factory" pattern: a person writes or approves the spec, agents write tests and code against it, and deterministic gates (not the agent's own say-so) decide whether the result is acceptable.

## Why this shape

The pattern, as described by [O'Reilly](https://www.oreilly.com/radar/the-agentic-software-factory-hierarchy-of-needs/), [alexop.dev](https://alexop.dev/posts/the-software-factory/) and [freeCodeCamp](https://www.freecodecamp.org/news/how-to-build-software-factory-with-claude-code/), has four layers: a harness the agent can run and test in, project context (rules, docs, skills), automation that starts work, and a learning loop that turns escaped bugs into new checks. The full versions add story writers, backend/frontend builders, orchestrator agents, scheduled feedback agents and merge queues.

This repo is a one-person hobby project with three design docs and fast tests, so it keeps only what pays for itself:

| Layer | What we use | Left out, for now |
|---|---|---|
| Harness | `pnpm check` (Biome, tsc, Vitest, trace, build), the same in CI | Preview deploys per PR |
| Context | `AGENTS.md`, the specs in `docs/`, four subagents, one `/feature` skill | Per-area builder agents, MCP doc fetchers |
| Gates | Tests and types, the trace check, the PR spec-link check, one review agent, the owner's review | Merge queue, auto-merge |
| Learning | The gate log below | Scheduled agents that mine failures |

Add a piece from the right-hand column only when the work keeps stalling for lack of it.

## Stages

1. **Spec.** Write or update the spec in `docs/` before changing behaviour: requirements, rules and numbered acceptance criteria (see "Acceptance criteria"). New areas start from [`spec-template.md`](spec-template.md). Agent: `spec-writer`.
2. **Spec approval.** The owner reads the spec change. For anything that changes a rule, the network design or what the player sees, stop here until they approve. Typos and pure refactors can skip this.
3. **Tests.** Write tests from the acceptance criteria, each naming the criterion it checks. They should fail before the code exists. Agent: `test-writer`.
4. **Code.** Make the tests pass without editing them or the spec. If the spec turns out wrong, go back to stage 1 and say why. Agent: `implementer`.
5. **Verify.** `pnpm check` must pass. Then the `spec-reviewer` agent compares the diff with the spec and reports gaps by severity. Critical gaps go back to stage 3 or 4, at most two rounds; after that, hand the problem to the owner.
6. **PR.** One PR holds the spec, tests and code together. Its description links the spec sections and lists the criteria it covers (the PR template asks for both). The owner reviews the spec and the outcome rather than every line.

The `/feature` skill in `.claude/skills/feature/` runs these stages in order.

## Acceptance criteria

A spec states what must be true as numbered criteria, so tests can point at them and a script can check the links.

- **Definition.** A list item that starts with the ID in bold: `- **AC-ENG-7** A run has at least 3 tiles.` IDs are `AC-<AREA>-<n>`, where AREA is upper-case letters (ENG, NET, UI, WF, …) and n is a number. Never reuse or renumber an ID; retire one by deleting it.
- **Planned criteria.** A criterion not built yet adds `(planned)` right after the ID: `- **AC-NET-3** (planned) …`.
- **Coverage.** A test covers a criterion by containing its ID, usually in the test name: `it('AC-ENG-7: rejects a two-tile run', …)`.

`pnpm trace` (part of `pnpm check`) reads `docs/**/*.md`, every `*.test.ts` and the browser tests in `e2e/*.spec.ts`, prints coverage and enforces:

- **AC-WF-1** Every criterion ID is defined at most once across `docs/`.
- **AC-WF-2** Every criterion ID that a test mentions is defined in `docs/`.
- **AC-WF-3** Every criterion not marked `(planned)` is mentioned by at least one test.
- **AC-WF-4** A criterion marked `(planned)` that a test already mentions is reported, so the marker gets removed. It is a warning, not a failure.
- **AC-WF-5** Any failure exits non-zero and names the file and line of each problem.
- **AC-WF-6** `docs/spec-template.md` is a template: the example IDs in it are not criteria, so they are neither counted nor checked.

Text without an ID is still the spec: background, parts not built yet, or a rule no test names. Add IDs when you build or change it.

## Gates

| Gate | Where | Fails when |
|---|---|---|
| Lint, types, tests, build | `pnpm check`, CI | Any of them fails |
| Trace | `pnpm trace`, inside `pnpm check` | AC-WF-1 to AC-WF-3 |
| Spec link | CI job `spec-link` on PRs | The PR changes `src/` but its description links no `docs/` file |
| Spec review | `spec-reviewer` agent | Reports critical gaps (advisory: an agent, not a script) |
| Owner review | GitHub | The owner says no |

Two Claude Code hooks in `.claude/settings.json` make the local loop deterministic: every edited TypeScript file is formatted with Biome, and an agent can't finish a turn with changed code while `pnpm verify` (lint, types, tests, trace; no build) fails. It gets the failure back, once per turn. The build is left to `pnpm check` and CI so the hook stays fast as the app grows.

## Gate log

When a bug gets past every gate, fix it, then ask why no gate caught it and add the missing test, criterion, rule or check. Record it here, newest first, so the factory improves rather than repeating the miss.

| Date | What escaped | Gate added |
|---|---|---|
| 2026-12-24 | The AC-UI-15 browser test passed on the PR and failed on main: it clicked within the 50 ms after a drop, when dnd-kit ignores clicks | The test waits that time out. In `e2e/`, wait 100 ms after a drop before clicking |
