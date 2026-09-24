---
name: implement-ticket
description: Implement one MVP ticket from .scratch/restaurant-stock-mvp/issues end to end in this workspace. Usage: /implement-ticket <NN>
disable-model-invocation: true
---

Implement ticket `$ARGUMENTS` as a **tracer bullet**: the thinnest complete path through database, server and UI first, then widen it until every acceptance criterion holds.

1. **Gate.** Open `.scratch/restaurant-stock-mvp/issues/$ARGUMENTS-*.md`. For each ticket under "Blocked by", open its file: every one must say `Status: done`, and its work must be on this branch (`git log --oneline` shows it, or `git merge main` brings it in). If any blocker is not done, stop and report which.
2. **Load context.** Read `docs/architecture.md`, the spec sections and mock-data scenarios the ticket names, and the `.claude/rules/` files for the layers you will touch. If this worktree has no stack yet: `pnpm install && pnpm sb start && pnpm db:reset`. Set the ticket's status to `in-progress`.
3. **Tracer bullet.** Make one acceptance criterion pass end to end: migration → Postgres function → server action or route → screen → test. Work red-green (the `mattpocock-skills:tdd` skill): the test fails first for the right reason, then passes.
4. **Widen.** Repeat step 3 for each remaining acceptance criterion and each named scenario step, until every one has a passing test.
5. **Verify.** `pnpm db:reset && pnpm verify` is green, and `pnpm e2e` passes for the screens you touched. For UI, also screenshot the changed screens yourself.
6. **Review.** In one message, dispatch whichever apply: `ledger-reviewer` (stock moves), `access-reviewer` (tables, policies, functions, routes, auth), `design-reviewer` (screens). Fix every confirmed finding, then rerun step 5.
7. **Close.** Tick each acceptance criterion in the ticket file, set `Status: done`, and add a short "Notes" section listing any decision future tickets must know. Commit on this workspace's branch: `feat(<NN>): <ticket title>`.

Done when every acceptance criterion in the ticket file is ticked and each has a test that passed in step 5 after the review fixes.
