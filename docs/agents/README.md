# Parallel lanes: the brief for the next run

> **Written 2026-12-23, after the last redesign job merged.** Start here. Earlier lane tables and job briefs are in git history.

Read `AGENTS.md`, `CLAUDE.md`, `docs/redesign/README.md` and `docs/TESTING.md` first. This brief wins where they differ for the run.

## Next job: the new event page (read this first)

**[#394](https://github.com/aveturi14/wya/issues/394). Agreed with the owner on 2026-12-23, not built.** The spec is [`docs/redesign/EVENT-PAGE.md`](../redesign/EVENT-PAGE.md), the drawing [`docs/redesign/pages/12-event-page.html`](../redesign/pages/12-event-page.html). Build what they show; don't redesign it.

- **One lane, one writer:** `app/event/[id].tsx`, `app/event/_layout.tsx`, `components/event/`, `components/nav/AppTabBar.tsx`, `components/receipts/BillsTab.tsx` and their tests.
- **Done means** the checklist at the end of the spec.
- **The owner wants** short, plain explanations, and to see a picture and agree before anything new is built. Screenshots in the PR.

### Unmerged branches

| Branch | What | State | Issue |
|---|---|---|---|
| `feat/393-hide-tab-bar` | The phone bottom bar hides on scroll down and returns on scroll up; the Home heading is readable; this write-up | Done and checked, not tried on an iPhone. **Start the event page from this branch until it's on `main`** | [#393](https://github.com/aveturi14/wya/issues/393), [#391](https://github.com/aveturi14/wya/issues/391) |
| `fix/389-camera-permission` | "Scan a receipt" asks for the camera | Done and checked. Without it, scanning fails on an iPhone | [#389](https://github.com/aveturi14/wya/issues/389) |
| `test/390-everyday-web-tests` | 8 web tests, coverage rows, `docs/TRY_IT.md` | Passed; not revert-proofed | [#390](https://github.com/aveturi14/wya/issues/390) |
| `feat/392-design-draft` | An early, rejected attempt at the colour and past-events changes | **Do not merge.** The event page spec replaces it | [#392](https://github.com/aveturi14/wya/issues/392), [#371](https://github.com/aveturi14/wya/issues/371) |

`docs/handover-2026-12-23` is folded into `feat/393-hide-tab-bar`. The camera and web-test branches edit neighbouring rows of the table in `docs/flows/README.md`: keep both sets of numbers.

### Also from the phone test

- **Past events on their own page** ([#392](https://github.com/aveturi14/wya/issues/392)): the owner asked for it; no design is agreed yet. Show one first.
- **Colour blobs:** the owner later called the colour posters and gradients "nice and correct". The problem was the backdrop behind uploaded photos, which the event page spec removes. Leave Home and the invite as they are.
- No report or block option was found for chat or photos; App Review expects one for user content. No issue yet: ask the owner.
- Small: the time on a poll card wraps onto two lines on iPhone.
- **On an iPhone:** `docs/TRY_IT.md` (on the web-test branch). After a permission change, run `npx expo prebuild --clean -p ios` again.

## Where things stand

- **The redesign is built.** Every job is merged, J10 #324 last ([#382](https://github.com/aveturi14/wya/pull/382)), then the clean-up ([#384](https://github.com/aveturi14/wya/pull/384)).
- **Databases:** every migration on `main` is on `wya-dev` (`rls_check.py` passed there on 2026-12-22, 313 checks). Production gets them with the next `v*` tag. The latest tag, `v1.0.4`, is from before the redesign.
- **Barely tried on a real iPhone:** one short run on 2026-12-23 (see the handover above). #350 and #362 are still open. Check that the camera opens from inside the "Ask for money" sheet.
- **Parked by the owner:** the event poster's fade (#371).

## What's left, in order

First, build the new event page (top of this file), so the testers see it. Then:

1. **The owner's checks:** #350, #362 (Secure password change, a real iPhone, real email), #167 (reset the production database password), #216 (prove Delete account on production).
2. **Phase 7:** the owner's two testers. A failed task sends that screen back.
3. **Launch checks** and the release: #105, "Start here".

## Waiting on the owner

Ask before building any of these.

- **Do collection items stay in Home's Needs you?** (#361). Unchanged for now.
- The other points under "Owner decision" in [#382](https://github.com/aveturi14/wya/pull/382): the + button, the Money screen's "Ask for money" button, the extra sheet fields, and who gets notified about a deposit.

## Leftovers without an issue

- Motion not built: the photo growing from its thumbnail (M16), and pull to close on chat images. (M14 is noted in #351.)
- Two database tests (8.7 and 8.9) fail now and then on timestamps (last comment on #324).
- The long-title desktop poster fix hasn't been looked at in a browser.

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
- **Test the open PRs combined** before telling the owner to merge several. That caught a failure each PR's own CI couldn't see.

## Each lane's report

When a lane finishes, it reports:
- its PR link;
- the check results, pasted;
- whether the screenshots match the mockups;
- what wasn't verified (a real iPhone, VoiceOver, Reduce Motion, Android);
- any "Owner decision" items;
- "For the coordinator": anything that needs a shared-file change.
