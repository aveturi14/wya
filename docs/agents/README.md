# Handover and parallel lanes: start here

> **Written 2026-12-24.** Where the work stands, what to do next, and the rules for running several agents. Earlier briefs are in git history.

Read `AGENTS.md`, `CLAUDE.md`, `docs/redesign/README.md` and `docs/TESTING.md` first. This brief wins where they differ for the run.

## Where things stand (24 December 2026, evening)

**Merged and on staging:** #396 (the new event page, which carries all of #395) and #397 (camera permission). CI and the staging deploy passed on `main` at `34c0500`. No database change. Production is still on `v1.0.4`.

**Agreed, not built:** a new Home and an All events page: [`../redesign/HOME-PAGE.md`](../redesign/HOME-PAGE.md). A design review filed #402 to #408: [`../redesign/REVIEW-2026-12-24.md`](../redesign/REVIEW-2026-12-24.md). Recorded under #401.

## Your first moves: the two stuck pull requests, before any UI work

1. `gh pr list --state open`, and check what has changed since this was written.
2. **[#395](https://github.com/aveturi14/wya/pull/395) conflicts, and needs no fixing.** Its head is an ancestor of #396's, which was squash-merged first, so all of it is already on `main`. Don't resolve the conflicts: close it without merging (with the owner's OK).
3. **[#398](https://github.com/aveturi14/wya/pull/398) conflicts in `docs/flows/README.md` only.** Merge `origin/main` into `test/390-everyday-web-tests`; keep `main`'s `home.md` and `bills.md` rows and the branch's `invite.md`, `create.md`, `chat.md` and `account.md` rows. Rerun `npm run test:e2e`, break each of its 8 tests once to see it fail, then mark it ready. The owner merges.

## Then, in this order

1. **The docs pull request for #401**, if the owner hasn't merged it (this file is in it).
2. **#392, the All events page**, then **#402, the new Home**. Show the laptop Home with the plain card first, and ask the "Not decided" points in the spec.
3. **Review fixes**, once the owner says yes: #403 and #404 (P1), #399, then #405, #406, #407 (P2). #408 (tall posters) needs the owner's decision.
4. **The owner's checks** on a real iPhone: #350, #362 (real email, Secure password change, the new event page), #167, #216.
5. **Phase 7:** the two testers, with the tasks in the review. A failed task sends that screen back.
6. **Launch checks** and the release: #105, "Start here". #399 and #400 belong before submission.

Every migration on `main` is on `wya-dev` (`rls_check.py` passed there on 2026-12-22, 313 checks); the next `v*` tag applies them to production.

## Waiting on the owner

Ask before building any of these.

- **The new Home:** the laptop layout with the plain card; the haze behind "Plans that actually happen"; date blocks in Chats, Manage, Ask for money and Money's person view; renaming the laptop event page's "All events" button to "Home".
- **Tall posters** (#408).
- **Two bits of wording on the event page** (#396): the Money row when several people owe or a payment waits for a yes, and "For people who are coming" on a locked Chat row.
- **Report and block** in chat and photos (#400).
- **Do collection items stay in Home's Needs you?** (#361). Unchanged for now.
- The points under "Owner decision" in [#382](https://github.com/aveturi14/wya/pull/382): the + button, the Money screen's "Ask for money" button, the extra sheet fields, who is told about a deposit.
- The wider list: #148.
- **Don't reopen:** the new event page; the colour posters on the invite and "It's live"; the plain Home card (the colour card was tried as a drawing and dropped).

Two Dependabot PRs ([#360](https://github.com/aveturi14/wya/pull/360), [#379](https://github.com/aveturi14/wya/pull/379)) also wait for the owner. `feat/392-design-draft` is a rejected draft: **never merge it or build from it**. A git stash on the owner's machine ("home colour card with photo, parked") is superseded: don't apply it.

## How the owner likes to work

- Short, plain explanations. No jargon.
- See a picture and agree before anything new is built.
- Phone and desktop designed together, light and dark, **with and without a photo**.
- Base advice on what the latest pull requests actually look like, not on `main` or old mockups.
- Agents may commit, push and open PRs when asked; the owner merges. Ask before applying a migration or deploying.

## Known gaps without their own issue

- Not tried anywhere: VoiceOver and Reduce Motion on a device, Android, and a real iPhone for the new event page and the hiding bar.
- On the web, the browser's back button inside an event's Chat, Money or Photos leaves the event: they aren't addresses of their own.
- `README.md`'s screenshots are from before the redesign.
- Motion not built: the photo growing from its thumbnail (M16), and pull to close on chat images. (M14 is noted in #351.)
- Database tests 8.7 and 8.9 fail now and then on timestamps (last comment on #361).
- The long-title desktop poster on the invite hasn't been looked at in a browser.
- The time on a poll card wraps onto two lines on iPhone.
- A web test once failed with "Can't reach wya right now" under load and passed alone.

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
   - Follow `docs/redesign/README.md`, including "Definition of done", `docs/redesign/MOTION.md` and the job's row in `docs/simplify/PLAN.md` (what it deletes, its freeze list).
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
  - Update `AGENTS.md` "Where it stands", `CLAUDE.md`'s code map, `docs/redesign/README.md` and the epics (#313, #105).

## Lessons from the last run

- **Squash merges conflict with stacked branches.** A branch built on another lane's commits conflicts with `main` after that lane is squash-merged. If `main`'s version of a file is identical to the lane's (`git rev-parse origin/main:<file>` against the lane's branch), keep yours; otherwise merge by hand.
- **PR titles are 72 characters at most**, or the PR check fails.
- **Component tests time out on a busy machine.** Use `--maxWorkers=3` and rerun a timed-out suite alone before calling it a failure.
- **Apply migrations with the Supabase MCP one at a time.** Two sent together clash on the version number and one is refused.
- **Don't stack PRs for the owner to merge.** A stacked PR merged after its base goes into the base branch, not `main` (#383, redone as #384). Open the second one against `main` after the first lands.
- **Test the open PRs combined** before telling the owner to merge several. That caught a failure each PR's own CI couldn't see. A detached checkout (`git checkout --detach`, then merge each branch) leaves nothing to clean up.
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
