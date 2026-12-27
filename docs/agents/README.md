# Handover: start here

> **Updated 2026-12-27.** Where the work stands, what to do next, what the owner has and hasn't approved, and the rules for running several agents. Earlier briefs are in git history.

Read `AGENTS.md`, `CLAUDE.md`, `docs/redesign/README.md` and `docs/TESTING.md` first. The live order of work is [epic #105](https://github.com/aveturi14/wya/issues/105), "Start here": if this file disagrees with it, the epic wins.

## Where things stand

- **The redesign is built and merged, except one rework**: sign-in, the invite link and the money link. The owner approved the drawings on 27 December 2026 (epic [#436](https://github.com/aveturi14/wya/issues/436)). **Sign-in (#433) and the invite (#434) are built**; the database (#432) and the money link (#435) are separate jobs: check their issues.
- The event page, the invite and "It's live" are plain (no colour header or blurred photo); Home has a plain card. The review fixes are in: #414, #416, #420, #423 (wording), #424 (solid bars), #425 (tall photos whole).
- **Staging** (`wya--staging.expo.app`) follows `main`. Check the latest Deploy and CI runs before building on it.
- **Production** (`wya.expo.app`) is on `v1.0.4`, from before the redesign. Eight migrations on `main` wait for the next `v*` tag. `delete-account` and `send-code` answer there (checked 24 December).
- **`wya-dev`** has every migration on `main` (`rls_check.py` passed there on 2026-12-22, 313 checks).
- **Nothing is half done:** no open code pull requests when this was written.
- **The sign-in screens** weren't tried with a real emailed code, on a real iPhone, with VoiceOver, very large text or Reduce Motion. #433 replaces them, so check the new ones instead.
- **Never checked on purpose on a real iPhone.** Nowhere: VoiceOver, Reduce Motion on a device, Android.

## What to do next

Run `gh pr list --state open` first, and check what changed since this was written.

**1. Build the approved sign-in and invite design**, epic #436. Read [`../redesign/SIGN-IN-AND-INVITES.md`](../redesign/SIGN-IN-AND-INVITES.md) first, with [the drawing](../redesign/pages/16-sign-in-and-invites.html) open beside it.

| Issue | Job | Waits for |
|---|---|---|
| #432 | Database: deposit on the invite preview, photo on the money link preview | nothing |
| #433 | Sign-in | nothing |
| #434 | Invite, and what follows an answer | #432 and #433 merged |
| #435 | Money link | #432 and #434 merged |

   - **Match the drawing exactly.** The design is settled: don't restyle it, suggest options or redraw it.
   - #432 and #433 share no files, so two agents can do them at once. Then #434, then #435, each against `main`.
   - Where nothing was drawn, use the spec's "Not drawn" table. Its three "Owner questions" have defaults: build those and list them in the PR.
   - Ask the owner before applying #432's migration to `wya-dev`.

**2. The owner's checks** (after the rework is on staging, or they'd test screens that are about to go; only the owner can do these; help and record the results): [`../TRY_IT.md`](../TRY_IT.md) on a real iPhone, then #362 (one checklist for the redesign), #216 (delete a throwaway account on production), #167.

**3. Phase 7:** the owner's two testers, with the tasks in [`../redesign/pages/03-structure.html`](../redesign/pages/03-structure.html) and the hallway tasks in [`../simplify/PLAN.md`](../simplify/PLAN.md). A failed task sends that screen back.

**4. Launch checks:** #400 (report and block, needs the owner's decision first), #99, #101, #102, #103, #150.

**5. Release:** the first `v*` tag after the above (it changes production: ask), then the App Store submission.

## Waiting on the owner

Ask before building any of these.

- **Report and block** in chat and photos (#400). Needed before App Store submission.
- **Collection items in Home's Needs you** (#361).
- **Date blocks elsewhere** (Chats, Manage, Ask for money, a person in Money): same rule as Home, or keep colour tiles.
- **Two bits of wording on the event page** (#396): the Money row when several people owe or a payment waits for a yes, and "For people who are coming" on a locked Chat row.
- The points under "Owner decision" in [#382](https://github.com/aveturi14/wya/pull/382): the + button, the Money screen's "Ask for money" button, the extra sheet fields, who is told about a deposit.
- The wider list is #148.

**Don't reopen:** the approved sign-in and invite design (#436): no posters behind sign-in, no very large logo; the event page; the plain invite and "It's live" (don't bring the colour posters or blurred backdrops back); the plain Home card with no haze; tall photos shown whole. `feat/392-design-draft` is a rejected draft: **never merge it or build from it**. A git stash on the owner's machine ("home colour card with photo, parked") is superseded: don't apply it.

## How the owner likes to work

- Short, plain explanations. No jargon.
- See a picture and agree before anything new is built.
- Phone and desktop designed together, light and dark, **with and without a photo**.
- Base advice on what the app looks like now on `main`, not on old mockups.
- Run commands yourself instead of handing them over.
- Agents may commit, push and open PRs when asked; the owner merges. Ask before applying a migration or deploying.

## Known gaps without their own issue

- On a laptop, a person on the Money tab can still show "≈ $0.00 you owe" (seen while fixing #405; no issue).
- At the largest text size, chat, sheets, the create and edit forms, Activity, Chats, All events, receipts and sign-in weren't checked.
- The plain invite and "It's live" weren't tried on an iPhone, the simulator, Safari or Firefox. Tall photos weren't tried on an iPhone or Android, and "It's live" with a tall photo was never pictured. The page shifts once when a tall photo loads.
- A very long event title ends in "…" on a phone. On a 320pt phone a very long word can still break inside Home's next-up card.
- On a phone "Hey Noor, nothing planned" wraps onto two lines (the drawing shows one).
- Past events on All events has no paging.
- On the web, the browser's back button inside an event's Chat, Money or Photos leaves the event: they aren't addresses of their own.
- Motion not built: the photo growing from its thumbnail (M16) and pull to close on chat images.
- The time on a poll card wraps onto two lines on iPhone.
- A few web tests have failed once under heavy load and passed on a rerun: the stranger's collection link, "Can't go needs no account", the chat list.
- GitHub shows Dependabot alerts on `main`; the owner said "not now" (24 December). Don't describe them in this public repo.
- The owner's machine still has some old worktrees, unmerged branches and stashes (the finished ones were cleared on 24 December), and an untracked `docs/review-2026-12-24/` with the review's working files. Don't remove any of it without asking.

## Trying the app with local data

Take the stack lock first (rule 3 below). These are the steps `scripts/test-e2e.sh` runs, without stopping the stack at the end.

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

## The rules

1. **Agents never merge and never push to `main`.**
   - Each lane works on its own branch in its own worktree, pushes to `origin`, and opens a PR against `main` using `.github/pull_request_template.md`.
   - The body says `Closes #<issue>`; the PR check fails without it.
   - The owner merges.
2. **One writer per file.**
   - Each lane owns the files in its row of the table.
   - Shared files are edited only by the coordinator, after the lanes finish: `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/redesign/README.md`, `docs/agents/`, `package.json`, `package-lock.json`, `jest.config.js`, `tests/components/setup.ts`, `.github/`.
   - A lane that needs a change to a shared file writes it under "For the coordinator" in its report.
   - `tests/e2e/helpers.ts` and `tests/e2e/navigation.spec.ts` are shared too. A lane that must change them says so, and the coordinator tells the other lanes to merge `main` after it lands.
3. **One local Supabase stack, shared through a lock.** `project_id = "wya"` fixes the container names and ports, and `scripts/test-db.sh` and `scripts/test-e2e.sh` start with `supabase stop`.
   - **Take the lock:** `until mkdir /private/tmp/wya-local-stack.lock 2>/dev/null; do sleep 60; done`. Run it in the background or with Monitor, never as a long foreground sleep.
   - **Release it:** `rmdir /private/tmp/wya-local-stack.lock`, the moment your `test-db.sh`, `test:e2e` or `supabase gen types` run is done.
   - Hold the lock only while you use the stack. Never `supabase stop` while someone else holds it.
   - Our stack's database container is exactly `supabase_db_wya`. Check it with `docker ps --filter name=^supabase_db_wya$`. Other stacks on the machine (for example Codex's `wya-r2-resume`, on ports 563xx) aren't ours: leave them alone.
   - **A stale lock:** if a lane stopped while holding the lock and nothing is using the stack (no `supabase_db_wya` container, no Playwright or `test-db` process), the coordinator may remove it. Lanes may not.
4. **Before saying a lane is done**, run and paste the real output:
   - `npm run typecheck`: 0 errors.
   - `npm run lint`: 0 errors. Old warnings are fine.
   - `npm test`: needs Node 22 or later, because Node 20 can't expand the test glob.
   - `npm run test:components`.
   - `bash scripts/test-db.sh` if the database changed.
   - The e2e specs that touch the screens you changed.

   Then:
   - Revert-proof each new test: break it once, see it fail, put it back.
   - Render any flow file you changed (`docs/flows/README.md` has the command).
5. **Redesign jobs**:
   - Follow `docs/redesign/README.md`, including "Definition of done", `docs/redesign/MOTION.md`.
   - Put screenshots in `docs/redesign/previews/<job>-phone.jpg` and `<job>-desktop.jpg`, light and dark side by side, and link them in the PR by their raw GitHub URL.
   - Look at them yourself against the mockup before saying they match.
   - Where a mockup is silent, don't invent: list it under "Owner decision" in the PR.
6. **Database changes**:
   - Make each one a new, re-runnable migration with checks in `rls_check.py` (`supabase/CLAUDE.md`).
   - Regenerate `lib/database.types.ts` in the same PR.
   - Apply only to the local stack. `wya-dev` and production need the owner's OK, and that happens after merge, not in the lane.
7. **Cost:** subagents run on Sonnet (`model: "sonnet"`). If a lane hits its usage limit, resume it with a message once the limit resets; its work is on disk and in its worktree.
8. **Public repo:** no secrets, personal data or receipt photos. Use synthetic fixtures (`@wya.test`, made-up names). Never print `.env` values.

## The coordinator's job

- Start each lane with a short brief: its issue, the files it owns, what done means, and a pointer to this file.
- When a lane reports, check it yourself before telling the owner it's ready:
  - Review it on two axes (standards and spec) with two Sonnet subagents per PR, and verify each finding against the code before passing it on. Subagents have reported false findings.
  - Re-run typecheck, lint and the component tests in the lane's worktree.
  - Look at its screenshots.
  - Check CI.
- Send each fix back to the lane that owns the file; don't edit lane files yourself.
- Mark a PR ready only when CI is green and your checks pass.
- After merges:
  - Tell the open lanes to merge `origin/main` before their final test run.
  - Ask the owner before applying the merged migrations to `wya-dev`.
  - Update "Where things stand" above, `CLAUDE.md`'s code map, `docs/redesign/README.md` and the epics (#313, #105).

## Lessons from the last run

- **Squash merges conflict with stacked branches.** A branch built on another lane's commits conflicts with `main` after that lane is squash-merged. If `main`'s version of a file is identical to the lane's (`git rev-parse origin/main:<file>` against the lane's branch), keep yours; otherwise merge by hand.
- **PR titles are 72 characters at most**, or the PR check fails.
- **Component tests time out on a busy machine.** Use `--maxWorkers=3` and rerun a timed-out suite alone before calling it a failure.
- **Apply migrations with the Supabase MCP one at a time.** Two sent together clash on the version number and one is refused.
- **Don't stack PRs for the owner to merge.** A stacked PR merged after its base goes into the base branch, not `main` (#383, redone as #384). Open the second one against `main` after the first lands.
- **Test the open PRs combined** before telling the owner to merge several. That caught a failure each PR's own CI couldn't see. A detached checkout (`git checkout --detach`, then merge each branch) leaves nothing to clean up.
- **A green check can be for the previous commit.** After a push, match the run's commit (`gh run list --branch <b>`) before saying CI passed.
- **Check the simulator runs your change.** Look at the date on `main.jsbundle` in the built app before judging a fix.
- **Try iOS gestures on a simulator.** Swipe-back left the event from inside Chat although the component tests passed.

## Each lane's report

When a lane finishes, it reports:
- its PR link;
- the check results, pasted;
- whether the screenshots match the mockups;
- what wasn't verified (a real iPhone, VoiceOver, Reduce Motion, Android);
- any "Owner decision" items;
- "For the coordinator": anything that needs a shared-file change.
