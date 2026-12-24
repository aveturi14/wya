# Handover: start here

> **Written 2026-12-24, after #410 and #411.** Where the work stands, what to do next, what the owner has and hasn't approved, and the rules for running several agents. Earlier briefs are in git history.

Read `AGENTS.md`, `CLAUDE.md`, `docs/redesign/README.md` and `docs/TESTING.md` first. The live order of work is [epic #105](https://github.com/aveturi14/wya/issues/105), "Start here": if this file disagrees with it, the epic wins.

## Where things stand (24 December 2026, night)

- **Every redesign screen is built and merged**, including the new event page (#396), All events (#410) and the new Home (#411). What's left of the redesign is fixes, the owner's device checks and Phase 7.
- **Staging** (`wya--staging.expo.app`) has everything on `main` at `d787d45`; CI, CodeQL and Deploy passed there.
- **Production** (`wya.expo.app`) is on `v1.0.4`, from before the redesign. Eight migrations on `main` wait for the next `v*` tag. `delete-account` and `send-code` answer there (checked 24 December).
- **`wya-dev`** has every migration on `main` (`rls_check.py` passed there on 2026-12-22, 313 checks).
- **Nothing is half done.** The only open PRs when this was written are two Dependabot ones ([#360](https://github.com/aveturi14/wya/pull/360), [#379](https://github.com/aveturi14/wya/pull/379)): checks passed, the owner decides.
- **Tests on `main`:** 156 unit, 1,124 component, 49 web end-to-end.
- **Not tried on a real iPhone:** the new event page, All events, the new Home. Nowhere: VoiceOver, Reduce Motion on a device, Android.

## What to do next

Run `gh pr list --state open` first, and check what changed since this was written.

**1. Review fixes. Ask the owner before starting: they haven't been approved.** (Proposed on 24 December: the three P1s first. No answer yet.) One issue, one branch, one PR each.

| Order | Issue | What's wrong | Start in | Done when |
|---|---|---|---|---|
| 1 | [#403](https://github.com/aveturi14/wya/issues/403) P1 | Very large iPhone text cuts off money and breaks the bottom bar | `components/nav/AppTabBar.tsx`, `components/NeedsYou.tsx`, `components/ui/AmountTotal.tsx`, `components/ui/ListRow.tsx` | At the largest text sizes no amount is cut and the bar holds, checked on the simulator |
| 2 | [#404](https://github.com/aveturi14/wya/issues/404) P1 | A photo invite on a laptop breaks words in the title | `components/ui/PosterField.tsx`, `components/invite/InviteView.tsx` | "Gallery" stays whole at 1024, 1280 and 1440 wide |
| 3 | [#399](https://github.com/aveturi14/wya/issues/399) P1 | Someone waiting to be let in sees "Event not found" | `hooks/useEventPage.ts`, `app/event/[id].tsx`, `app/invite/[code].tsx` | They see that they're waiting. **Don't widen database access.** The issue has a choice for the owner |
| 4 | [#405](https://github.com/aveturi14/wya/issues/405) P2 | "$0.00" bill prompt; "Address after you RSVP" to someone who declined | `components/money/MoneyNeeds.tsx`, `components/event/DetailsTab.tsx` | The wording in the issue, agreed with the owner |
| 5 | [#406](https://github.com/aveturi14/wya/issues/406) P2 | The iPhone bottom bar is see-through | `components/nav/AppTabBar.tsx`, `bar` in `constants/theme.ts` | Nothing shows through it, light and dark |
| 6 | [#407](https://github.com/aveturi14/wya/issues/407) P2 | "It's live" on a laptop hides the logo and tucks the photo under the top bar | `components/create/ItsLive.tsx`, `components/nav/AppTabBar.tsx` | Logo readable, photo clear of the bar |

For each: a test, screenshots of anything visible (phone and laptop, light and dark, with and without a photo), and the flow file if a path changes.

**2. The owner's checks** (only the owner can do these; help them and record the results): [`../TRY_IT.md`](../TRY_IT.md) on a real iPhone, then #350, #362 (Secure password change, real email), #216 (delete a throwaway account on production), #167.

**3. Phase 7:** the owner's two testers, with the tasks in [`../redesign/REVIEW-2026-12-24.md`](../redesign/REVIEW-2026-12-24.md) and `../simplify/PLAN.md`. A failed task sends that screen back.

**4. Launch checks:** #400 (report and block, needs the owner's decision first), #99, #101, #102, #103, #150.

**5. Release:** the first `v*` tag after the above (it changes production: ask), then the App Store submission.

## Waiting on the owner

Ask before building any of these.

- **Starting the review fixes** (step 1).
- **Report and block** in chat and photos (#400). Needed before App Store submission.
- **Tall posters** (#408): they crop to the middle everywhere for now.
- **Date blocks elsewhere** (Chats, Manage, Ask for money, a person in Money): same rule as Home, or keep colour tiles.
- **Two bits of wording on the event page** (#396): the Money row when several people owe or a payment waits for a yes, and "For people who are coming" on a locked Chat row.
- **Collection items in Home's Needs you** (#361): unchanged for now.
- The points under "Owner decision" in [#382](https://github.com/aveturi14/wya/pull/382): the + button, the Money screen's "Ask for money" button, the extra sheet fields, who is told about a deposit.
- The poster fade (#371) is on the shelf. The wider list is #148.

**Don't reopen:** the new event page; the colour posters on the invite and "It's live"; the plain Home card with no haze (a colour card was tried and dropped). `feat/392-design-draft` is a rejected draft: **never merge it or build from it**. A git stash on the owner's machine ("home colour card with photo, parked") is superseded: don't apply it.

## How the owner likes to work

- Short, plain explanations. No jargon.
- See a picture and agree before anything new is built.
- Phone and desktop designed together, light and dark, **with and without a photo**.
- Base advice on what the app looks like now on `main`, not on old mockups.
- Run commands yourself instead of handing them over.
- Agents may commit, push and open PRs when asked; the owner merges. Ask before applying a migration or deploying.

## Known gaps without their own issue

- On a phone "Hey Noor, nothing planned" wraps onto two lines (the drawing shows one), and a very long single word can still break inside Home's next-up card on a 320pt phone.
- Past events on All events has no paging.
- On the web, the browser's back button inside an event's Chat, Money or Photos leaves the event: they aren't addresses of their own.
- `README.md`'s screenshots are from before the redesign, and so are `TWO_DEVICE_TEST.md`'s screen names.
- Motion not built: the photo growing from its thumbnail (M16), pull to close on chat images, and the poster expanding into "It's live" (M14, noted in #351).
- Database tests 8.7 and 8.9 fail now and then on timestamps (#361).
- The long-title desktop poster on the invite hasn't been looked at in a browser. The time on a poll card wraps onto two lines on iPhone.
- Two web tests have failed once under heavy load and passed alone: the stranger's collection link ("Can't reach wya right now") and "Can't go needs no account" (30s timeout).
- The owner's machine has many old worktrees and merged branches, and an untracked `docs/review-2026-12-24/` with the review's working files. Don't remove any of it without asking.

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
  - Update "Where things stand" above, `CLAUDE.md`'s code map, `docs/redesign/README.md` and the epics (#313, #105).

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
