# Testing wya

Epic [#190](https://github.com/aveturi14/wya/issues/190) is the plan. This page is how to test today, and where the plan will add more. Levels marked **planned** don't exist yet: don't write a test for them until their issue lands.

**The redesign comes first (#313).** Don't add component or end-to-end tests for a screen a redesign job replaces, or visual baselines: that job ships the new screen's tests. Database, access, Edge Function and unit tests are always worth writing. The list of screens is the freeze list in [`simplify/PLAN.md`](simplify/PLAN.md).

## The rule

A behaviour change ships with a test, or the PR says why not, in **Evidence** and **Not verified**. The `PR checks` job fails when Evidence is empty.

## Which level?

Use the lowest level that can catch the bug.

| The bug is in… | Write a… | Example from this repo |
|---|---|---|
| Pure logic: parsing, money, dates | Unit test | A bill line that parses wrong → `supabase/tests/app_logic.mjs` |
| Who may see or do something, or a money rule | Database test | The event-delete block → `supabase/tests/event_delete_money.py`, plus a one-line app check so the screen explains the refusal |
| A Postgres function or trigger's result | Database test | Payment history order → `supabase/tests/phase8/test_8_03_splits.py` |
| An Edge Function | Edge Function test (**planned**, #198) | `send-code` limits are covered by `code_limits.sql` for now |
| The app calling a function, table or column the database doesn't have | `npm run typecheck` (generated types, `lib/database.types.ts`) and the contract check (`scripts/check-contract.mjs`, grants and hints) | `select('*')` on events or `profiles.phone` → caught by the contract check; a renamed RPC argument → typecheck |
| A shared component or money screen | Component test (Jest with `jest-expo` and React Native Testing Library) | Only the person owed sees "Got it" → `tests/components/ConfirmPayments.test.tsx` |
| A whole journey in a browser | Web end-to-end test (Playwright, `tests/e2e/`) | A signed-out invite never sends the address → `tests/e2e/signed-out.spec.ts` |
| A flow that needs the iPhone | Simulator script (`supabase/tests/ios/split_bill.py`; more in #199) | |
| Real email, two phones, real bank app | Manual checklist (`docs/TWO_DEVICE_TEST.md`, `supabase/tests/phase8/manual_checklist.md`) | |

The database is the security boundary, so an app test never replaces an `rls_check.py` check.

## Run them

| Level | Command | Needs |
|---|---|---|
| Typecheck, lint | `npm run typecheck` · `npm run lint` | Node 22.18+ |
| Unit | `npm test` | Node 22.18+ |
| Component, with coverage | `npm run test:components` (one file: `npx jest tests/components/Button.test.tsx`) | Node 22.18+; report in `coverage/lcov-report/index.html` |
| Web end-to-end | `npm run test:e2e` (one test: `bash scripts/test-e2e.sh -- -g invite`; keep the stack between runs with `--reuse`) | Docker, `psql`, the Supabase CLI, `npx playwright install chromium`. Wipes the local database each run |
| Everything in the database, the way CI does it | `bash scripts/test-db.sh` | Docker, `psql`, the Supabase CLI. Wipes the local database each run |
| Event time lock racing with an edit | `python3 -I supabase/tests/lock_event_concurrency.py` | Local stack, seed and `SUPABASE_DB_URL`; included in `test-db.sh` |
| One database script on the local stack | `python3 -I supabase/tests/email_queue.py` (also `event_delete_money.py`, `code_only_account.py`) | The local stack from `test-db.sh`, and `WYA_TEST_PASSWORD` |
| Payment waiver race on the local stack | `python3 -I supabase/tests/waive_payment_concurrency.py` | `SUPABASE_DB_URL` for the local stack; `psql` |
| One Phase 8 item against `wya-dev` | `set -a; . ./.env; set +a; python3 -I supabase/tests/phase8/run.py --only 8.3` | `.env` with the test password |
| Access rules against `wya-dev` | `python3 -I supabase/tests/rls_check.py` | Same |
| Test PR-body rules | `bash .github/scripts/pr-checks.test.sh` | Nothing |

Run the database scripts one at a time: they share accounts. Scripts marked "local stack only" refuse to run anywhere else.

## Add a test

- **What to test next:** the coverage table at the end of each file in `docs/flows/` lists every path with its error ID and the test that covers it, or "none". Those "none" rows are the test plan for #190. Name the ID in the test (for example `# INV-E8`) and put the test's name in the row.
- **Unit:** add a case to `supabase/tests/app_logic.mjs`, or a new `supabase/tests/<name>.mjs` file (`npm test` runs every `.mjs` there). Import the code under test directly.
- **Component:** add `tests/components/<Name>.test.tsx` (never inside `app/`). Mock only at the seams: `@/lib/supabase`, `@/lib/alert`, and the data hook the component uses; name mock variables `mock…` (Jest requires it inside `jest.mock`). Native modules (Reanimated with `useReducedMotion` false, Worklets, AsyncStorage, safe area, gesture handler) are mocked once in `tests/components/setup.ts`; a test that needs another answer mocks or spies on it locally. Shared helpers live in `tests/components/support/`: `fixtures.ts` (synthetic people, events, money), `query.ts` (a chainable Supabase query stand-in), `sheet.tsx` (a plain Sheet) and `screens.tsx` (page chrome). Test each component in one file. SDK 57 pins Testing Library v13 (v14 and `expo-router/testing-library` changes come with SDK 58). Coverage has a floor in `jest.config.js`: raise it in the PR that adds tests, never lower it without a note.
- **Changed-code coverage (report only for now, target 85%):** CI reports, without failing, how many of the app lines a PR adds or changes (`app/`, `components/`, `hooks/`, `lib/`) run in a component or unit test, and the job summary lists the untested lines. Once the suites in #190 are written it becomes a hard rule: a PR fails below 85% (remove `continue-on-error` from that step in `ci.yml`). Check before pushing: `npm run test:components && npm run test:unit:lcov && npm run coverage:changed`. Comments, types and blank lines don't count. If a line truly can't be tested here (native-only code, for example), say so in the PR's Not verified section; the reviewer decides.
- **Web end-to-end:** add `tests/e2e/<journey>.spec.ts`; name the flow IDs it covers (`docs/flows/`). It runs against the web build on a fresh local stack with the seed accounts. Wait on what's visible, never on fixed sleeps; check what the network returns, not only the screen, for anything private. The web build is served by `scripts/serve-web.mjs` (deep links fall back to `index.html`, like EAS Hosting). Tests run one at a time (`workers: 1`): they share seed accounts, and parallel browsers starved the local stack. Gotchas (hidden screens in the DOM, reload races): `CLAUDE.md`.
- **A migration:** regenerate `lib/database.types.ts` in the same PR (`supabase gen types typescript --local --schema public > lib/database.types.ts` on a stack with every migration); CI's Database tests job fails if it's stale.
- **Database, new rule:** add checks to `rls_check.py` or the Phase 8 file for that item. A script that must not touch `wya-dev` goes in `supabase/tests/` and gets a line in `scripts/test-db.sh`, or CI never runs it.
- Confirm the migration is applied before trusting a "can't do X" check; use `h.refused()` in Phase 8 tests (see `supabase/CLAUDE.md`).
- **Fixtures are synthetic.** The repo is public: no real names, numbers, receipts or secrets.
- Show the test can fail: run it against the old behaviour, or break the code on purpose once.

## What CI runs

On every PR: Typecheck, Lint, Test (unit), Component tests (with a coverage floor and the numbers in the job summary), Web end-to-end (not required yet), Database tests, Build, Website (when `website/` changes), CodeQL, PR checks. The `main` ruleset requires all of them except Database tests, which is waiting for an admin to add it (#165). The per-PR run stays under about 10 minutes; a slower suite moves to a nightly run and the issue says so.

## Flaky tests and runner problems

- A red check is a real problem until shown otherwise. Do not rerun until green.
- If the failure is the runner (for example port 54322 already in use, or a container registry "Rate exceeded"), say so on the PR, then rerun the failed job once. Runner fixes are tracked in #192.
- If a test passes and fails on the same code, it is flaky. Within one working day: open an issue naming the test, an owner and a date to fix it, then skip or quarantine it with the issue number in the skip message. A quarantined test with no owner and date gets deleted.
