# Testing wya

Epic [#190](https://github.com/aveturi14/wya/issues/190) is the plan. This page is how to test today, and where the plan will add more. Levels marked **planned** don't exist yet: don't write a test for them until their issue lands.

## The rule

A behaviour change ships with a test, or the PR says why not, in **Evidence** and **Not verified**. The `PR checks` job fails when Evidence is empty.

## Which level?

Use the lowest level that can catch the bug.

| The bug is in… | Write a… | Example from this repo |
|---|---|---|
| Pure logic: parsing, money, dates | Unit test | A bill line that parses wrong → `supabase/tests/app_logic.mjs` |
| Who may see or do something, or a money rule | Database test | The event-delete block → `supabase/tests/event_delete_money.py`, plus a one-line app check so the screen explains the refusal |
| A Postgres function or trigger's result | Database test | Payment history order → `supabase/tests/phase8/test_8_03_splits.py` |
| An Edge Function | Edge Function test (`supabase/tests/unit_edgeFunctions.mjs`, part of `npm test`) | `send-code` refuses over the limit without asking Auth; the limits themselves are `code_limits.sql` |
| The app calling a function, table or column the database doesn't have | `npm run typecheck` (generated types, `src/lib/database.types.ts`) and the contract check (`scripts/check-contract.mjs`, grants and hints) | `select('*')` on events or `profiles.phone` → caught by the contract check; a renamed RPC argument → typecheck |
| A shared component or money screen | Component test (Jest with `jest-expo` and React Native Testing Library) | Only the person owed sees "Got it" → `tests/components/ConfirmPayments.test.tsx` |
| A whole journey in a browser | Web end-to-end test (Playwright, `tests/e2e/`) | A signed-out invite never sends the address → `tests/e2e/signed-out.spec.ts` |
| A flow that needs the iPhone | Simulator script (`supabase/tests/ios/split_bill.py`; more in #199) | |
| Real email, two phones, real bank app | Manual: step by step in `docs/USER_STORIES.md`, then the checklists (`docs/TWO_DEVICE_TEST.md`, `supabase/tests/phase8/manual_checklist.md`) | |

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
| What a failed database start-up retries | `bash supabase/tests/start_stack_retry.sh` | Nothing; included in `test-db.sh` |
| Test PR-body rules | `bash .github/scripts/pr-checks.test.sh` | Nothing |

Run the database scripts one at a time: they share accounts. Scripts marked "local stack only" refuse to run anywhere else.

## Add a test

- **What to test next:** the coverage table at the end of each file in `docs/flows/` lists every path with its error ID and the test that covers it, or "none". Those "none" rows are the test plan for #190. Name the ID in the test (for example `# INV-E8`) and put the test's name in the row.
- **Unit:** add a case to `supabase/tests/app_logic.mjs`, or a new `supabase/tests/<name>.mjs` file (`npm test` runs every `.mjs` there). Import the code under test directly. Coverage has a floor in `package.json` (`test:unit:lcov`): raise it in the PR that adds tests, never lower it without a note. It counts only the `src/` files a unit test loads, so removing a file's only test doesn't always trip it.
- **Component:** add `tests/components/<Name>.test.tsx` (never inside `src/app/`). Mock only at the seams: `@/lib/supabase`, `@/lib/alert`, and the data hook the component uses; name mock variables `mock…` (Jest requires it inside `jest.mock`). Native modules (Reanimated with `useReducedMotion` false, Worklets, AsyncStorage, safe area, gesture handler) are mocked once in `tests/components/setup.ts`; a test that needs another answer mocks or spies on it locally. Shared helpers live in `tests/components/support/`: `fixtures.ts` (synthetic people, events, money), `query.ts` (a chainable Supabase query stand-in), `sheet.tsx` (a plain Sheet) and `screens.tsx` (page chrome). Test each component in one file. SDK 57 pins Testing Library v13 (v14 and `expo-router/testing-library` changes come with SDK 58). Coverage has a floor in `jest.config.js`: raise it in the PR that adds tests, never lower it without a note.
- **Changed-code coverage (report only for now, target 85%):** CI reports, without failing, how many of the app lines a PR adds or changes (`src/app/`, `src/components/`, `src/hooks/`, `src/lib/`) run in a component or unit test, and the job summary lists the untested lines. Once the suites in #190 are written it becomes a hard rule: a PR fails below 85% (remove `continue-on-error` from that step in `ci.yml`). Check before pushing: `npm run test:components && npm run test:unit:lcov && npm run coverage:changed`. Comments, types and blank lines don't count. If a line truly can't be tested here (native-only code, for example), say so in the PR's Not verified section; the reviewer decides.
- **Web end-to-end:** add `tests/e2e/<journey>.spec.ts`; name the flow IDs it covers (`docs/flows/`). It runs against the web build on a fresh local stack with the seed accounts. Wait on what's visible, never on fixed sleeps; check what the network returns, not only the screen, for anything private. The web build is served by `scripts/serve-web.mjs` (deep links fall back to `index.html`, like EAS Hosting). Tests run one at a time (`workers: 1`): they share seed accounts, and parallel browsers starved the local stack. Gotchas: below.
- **A migration:** regenerate `src/lib/database.types.ts` in the same PR (`supabase gen types typescript --local --schema public > src/lib/database.types.ts` on a stack with every migration); CI's Database tests job fails if it's stale.
- **Database, new rule:** add checks to `rls_check.py` or the Phase 8 file for that item. A script that must not touch `wya-dev` goes in `supabase/tests/` and gets a line in `scripts/test-db.sh`, or CI never runs it.
- Confirm the migration is applied before trusting a "can't do X" check; use `h.refused()` in Phase 8 tests (see `supabase/CLAUDE.md`).
- **Fixtures are synthetic.** The repo is public: no real names, numbers, receipts or secrets.
- Show the test can fail: run it against the old behaviour, or break the code on purpose once.

## Edge Functions

`unit_edgeFunctions.mjs` runs the real handlers in Node, no Deno or Docker: it stubs `Deno.env` and `Deno.serve`, points `npm:@supabase/supabase-js` at the installed package and replaces `fetch`, so no call leaves the process and no email is sent. A call without a route fails the test. It doesn't check that Deno can load the functions, or the gateway's `verify_jwt`.

## What CI runs

On every PR: Typecheck, Lint, Test (unit), Component tests (with coverage floors for the component and unit tests, and the component numbers in the job summary), Web end-to-end, Database tests, Build, Website (when `website/` changes), CodeQL, PR checks. The `main` ruleset requires all of them except CodeQL. The per-PR run stays under about 10 minutes; a slower suite moves to a nightly run and the issue says so.

## Flaky tests and runner problems

- A red check is a real problem until shown otherwise. Do not rerun until green.
- If the failure is the runner and not the code, say so on the PR, then rerun the failed job once. The Database tests job already starts its database up to three times when a port can't be bound or the image registry says "Rate exceeded" (`scripts/start-stack.sh`). It never retries a failed test. Web end-to-end starts its own database without that retry.
- If a test passes and fails on the same code, it is flaky. Within one working day: open an issue naming the test, an owner and a date to fix it, then skip or quarantine it with the issue number in the skip message. A quarantined test with no owner and date gets deleted.

## Gotchas

- `npm test` runs `node --test`, which can't resolve `@/` imports: tests of code that imports `@/…` go in Jest (`tests/components/lib/`).
- **One local Supabase stack per machine:** `project_id = "wya"` fixes the container names and ports, and `test-e2e.sh` / `test-db.sh` start with `supabase stop`, so a second worktree running either kills the first one's stack. Parallel agents share it through a lock directory (`/private/tmp/wya-local-stack.lock`, rules in `docs/agents/PARALLEL.md`); only the lock holder may run either script.
- **Playwright on the web build:** the stack navigator keeps earlier screens in the DOM (hidden), so match with `.filter({ visible: true })` (`tests/e2e/helpers.ts`); Ionicons glyphs prefix button names, so `exact: true` misses icon buttons; the tab bar's + is also named "Create event". Run one worker (`workers: 1`): parallel browsers starved the stack (load 77 on 8 cores) and tests share seed accounts.
- **Realtime in e2e tests:** a channel isn't receiving database changes until its `system` frame "Subscribed to PostgreSQL" arrives, after the join reply; and a page can join its channel twice while it settles. Track the latest `phx_join` topic and wait for its `system` frame (`tests/e2e/collect.spec.ts`). Frames are arrays: `[joinRef, ref, topic, event, payload]`.
- **Waiting in e2e tests:** wait for a write's response (`waitForResponse` on the `PATCH`) before `reload()`, and let the first load settle before waiting on a reload's response, or the test reads the wrong request. `get_album` and `get_event_addresses` load with the event page, not when a tab opens.
- **Local Auth has email confirmation off** (CLI default), so a test can register with a password; `send-code` and an email catcher don't run locally: the web tests stub `send-code`, so a real emailed code is never tested there.
- **`npm test` needs Node 22 or later:** Node 20 can't expand the `node --test` glob and finds no files.
- **Testing in the browser pane:** while the pane reports `document.hidden`, CSS animations pause, so React Native Web `Modal`s never finish sliding/fading in or out, and screenshots can go stale. Use `zoom` captures (or nudge the viewport size) and check the DOM. On web the image picker opens its file input with a dispatched click event, which a test can intercept to supply files.

## Trying the app with local data

Take the stack lock first (rule 3 in [`agents/PARALLEL.md`](agents/PARALLEL.md)). These are the steps `scripts/test-e2e.sh` runs, without stopping the stack at the end.

```bash
supabase start -x studio,imgproxy,mailpit,logflare,vector,postgres-meta,supavisor
eval "$(supabase status -o env)"
export SUPABASE_DB_URL="$DB_URL" WYA_TEST_PASSWORD=pick-a-local-one
bash scripts/db-migrate.sh --fresh && bash scripts/db-seed.sh
```

Then, on the iOS Simulator (it reaches the Mac's `localhost`), sign in as `host@wya.test` or `guest@wya.test`:

```bash
EXPO_PUBLIC_SUPABASE_URL="$API_URL" EXPO_PUBLIC_SUPABASE_ANON_KEY="$ANON_KEY" CI=1 LANG=en_US.UTF-8 npx expo run:ios --configuration Release --no-bundler
```

Finish with `supabase stop --no-backup` and release the lock.

For screenshots alone, you don't need a database: build the web app and have Playwright answer the API calls itself with made-up data (`page.route`). That also works when the stack is someone else's.
