# <Area or feature name>

<!-- Copy this file to docs/<name>.md for a new area, or copy the sections you need into an existing spec.
     Keep it short. Plain words, rules as lists, examples where a rule is subtle. See docs/workflow.md. -->

One paragraph: what this is, who it is for, and what it must not do.

## Scope

- In: …
- Out (and where it is handled instead): …

## Requirements and rules

State the behaviour, not the implementation. Name types and functions only where other parts depend on them (a seam, a wire format, a hash).

## Acceptance criteria

<!-- One observable fact per criterion. IDs: AC-<AREA>-<n>, never reused. Mark unbuilt ones (planned).
     Each criterion not planned needs a test that mentions its ID; `pnpm trace` checks this. -->

- **AC-XYZ-1** (planned) Given …, when …, then ….
- **AC-XYZ-2** (planned) …

## Edge cases and examples

| Input | Expected |
|---|---|
| | |

## Open questions

- … (owner decides; link the thread or PR)
