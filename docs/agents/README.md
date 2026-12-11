# Overnight lanes: the shared brief

> **Done (2026-12-11).** Every lane below merged (#268–#271, #274, #277–#279), and the follow-ups too (#281–#303). Keep this file as the template for the next parallel run: the rules still apply, the lane table and the `docs/overnight-lanes` base branch don't.

Several agents (Claude Code sessions and Codex) write tests at the same time, with nobody watching. This file is what every one of them follows. Read `AGENTS.md`, `CLAUDE.md` and `docs/TESTING.md` first; this brief wins where they differ for tonight.

## The rules

1. **Work only in your lane's files** (table below). Never edit a file another lane owns, or any shared file: `package.json`, `package-lock.json`, `jest.config.js`, `tests/components/setup.ts`, `.github/` (except lane A2), `docs/flows/`, `docs/TESTING.md`, `AGENTS.md`, `CLAUDE.md`, `README.md`. This is what keeps the pull requests free of merge conflicts.
2. **Tests only: no app code changes.** Don't touch `app/`, `components/`, `hooks/`, `lib/`, `supabase/migrations/`. If something can't be tested without changing app code, write down what and why in the PR's Not verified section.
3. **A test that finds a bug:** don't fix it. Check `docs/flows/README.md` for it, then mark the test expected to fail (`test.failing` in Jest, `test.todo`/`{ skip: 'BUG: …' }` in node:test, `test.fail` in Playwright) with a one-line reason naming the flow ID, and list it under "Bugs found" in the PR. Claude lanes open an issue for it (`gh issue create`, label `bug`) and put the number in the reason.
4. **Name the flow ID in each test** (`// EVT-E2` or in the test name) so the coverage rows can be filled in later. Don't edit `docs/flows/`: put a "Coverage rows" table in the PR body instead (ID → test name). The rows are updated in one pass after the merges.
5. **Local Supabase stack: lane A only.** `scripts/test-e2e.sh` and `scripts/test-db.sh` stop any running stack first, and the container names are fixed, so a second lane running them breaks lane A. Every other lane runs only `npm test`, `npm run test:components`, `npm run typecheck` and `npm run lint`.
6. **Fixtures are synthetic** (`@wya.test` addresses, made-up names and amounts). The repo is public.
7. **Before the PR:** run `npm run typecheck`, `npm run lint` and your suite. Paste the real output in Evidence. Zero lint errors (older warnings are fine). Show at least one test can fail (break the expectation once, see it red, put it back).
8. **Finish with a pull request, never a merge.** One branch per lane, cut from `docs/overnight-lanes` (the branch that adds this file), pushed to `origin`, PR against `main`, ready for review (not a draft), using `.github/pull_request_template.md`. The body must have `Closes #<your issue>` (the PR check fails without it) and the line "Merge #255 and the overnight docs PR first." Never push to `main`, never merge, never force-push someone else's branch.
9. **Stuck?** Write what's done and what's blocking in the PR's Not verified section and open the PR anyway with what passes. A half-done lane with green tests is worth more than nothing.
10. **Cost:** Claude lanes run on Sonnet (`model: "sonnet"`) and don't need further subagents for this size of work. Codex: use the cheapest coding model available.

## Lanes

| Lane | Who | Issue | Owns (only these files) | Suite to run |
|---|---|---|---|---|
| A1 | Claude | #256 (part of #195) | `tests/e2e/money*.spec.ts`, `tests/e2e/collect*.spec.ts`, `tests/e2e/helpers.ts` | `npm run test:e2e` (owns the local stack) |
| A2 | Claude, after A1 | #194 | `scripts/check-contract.mjs`, `supabase/tests/contract/`, `.github/workflows/ci.yml` (one new step) | `bash scripts/test-db.sh`, then the new check |
| B | Claude | #257 (part of #196) | `tests/components/cards/`, `tests/components/fixtures/` | `npm run test:components` |
| C | Codex | #258 (part of #196) | `tests/components/ui/` | `npm run test:components` |
| D | Codex | #259 (part of #193) | new files `supabase/tests/unit_*.mjs` | `npm test` |
| E | Claude | #260 (part of #196) | `tests/components/auth/` | `npm run test:components` |

Lane B owns `tests/components/fixtures/`; others put their fixtures inside their own folder.

## How each kind of test is written here

- **Component (B, C, E):** copy the pattern of `tests/components/ConfirmPayments.test.tsx`: mock only at the seams (`@/lib/supabase`, `@/lib/alert`, the data hook the component uses), with `jest.mock` inside the test file and mock variables named `mock…`. Reanimated, Worklets and AsyncStorage are already mocked in `setup.ts`; if you need another global mock, put it in your own file. Testing Library v13 (SDK 57). Jest finds `tests/components/**/*.test.tsx` by itself. Don't raise the coverage floor in `jest.config.js`; it's raised once after the merges.
- **Unit (D):** `node:test` and `node:assert/strict`, importing the `.ts` file directly as `supabase/tests/app_logic.mjs` does (Node strips the types). `npm test` runs every `supabase/tests/*.mjs`, so a new file needs no `package.json` change. A file that imports React Native can't run here: skip it and say so.
- **End-to-end (A1):** read `tests/e2e/helpers.ts` and `CLAUDE.md` → Gotchas (visible-only matching, wait for the write before a reload, one worker). Two people = two `browser.newContext()` in one test. Each test makes its own event and people with unique names. Check private data on the network response, not only the screen. Run the whole file 3 times (`--repeat-each=3`) before the PR; a test that fails once is flaky and doesn't go in.
- **Contract check (A2):** what #194 asks, reading the schema from the local stack that `scripts/test-db.sh` builds. Its own fixtures prove it catches a renamed argument, a missing function, a direct `events.address` select and an unknown hint.

## PR body extras

Besides the template, every lane's PR adds:

- **Coverage rows:** a table of flow ID → test name.
- **Bugs found:** each with its issue (or "none").
- **Merge order:** "Merge #255 and the overnight docs PR first." Lane PRs don't depend on each other.
