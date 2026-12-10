---
name: feature
description: Run the spec-driven factory for one change (spec, approval, tests, code, gates, PR). Use when asked to add or change behaviour in this repo.
argument-hint: <what to build or change>
---

Build this change the way `docs/workflow.md` describes: $ARGUMENTS

1. **Understand.** Read `AGENTS.md`, `docs/workflow.md` and the spec for the area. Find the code it touches.
2. **Spec.** Use the `spec-writer` agent to write or update the spec and its acceptance criteria.
3. **Approval.** Show the owner the spec change (sections and criterion IDs) and the open questions. If it changes a rule, the network design or what players see, stop and wait for approval. Otherwise say you are continuing.
4. **Tests.** Use the `test-writer` agent with the criterion IDs. Check that the new tests fail.
5. **Code.** Use the `implementer` agent until `pnpm check` passes.
6. **Review.** Use the `spec-reviewer` agent. Send critical findings back to step 4 or 5. After two rounds with critical findings left, stop and report them to the owner.
7. **PR.** Commit spec, tests and code together and open one PR using `.github/pull_request_template.md`: link the spec sections, list the criteria covered, paste the reviewer's remaining important findings.

If a bug escaped the gates, add a row to the gate log in `docs/workflow.md` along with the new test or check.
