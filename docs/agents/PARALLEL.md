# Running several agents at once

Only needed when more than one agent works at the same time. For one job at a time, [the handover](README.md) and [`AGENTS.md`](../../AGENTS.md) are enough. The **stack lock** (rule 3) applies whenever two sessions share a machine.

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
   - Regenerate `src/lib/database.types.ts` in the same PR.
   - Apply only to the local stack. `wya-dev` and production need the owner's OK, and that happens after merge, not in the lane.
7. **Cost:** subagents run on Sonnet 5.6 (`model: "sonnet"`). If a lane hits its usage limit, resume it with a message once the limit resets; its work is on disk and in its worktree.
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
- Keep epic #105 current: "In progress" with a name when a job is claimed, the pull request's number when it's open, ticked when it's merged. Only the coordinator edits it.
- After merges:
  - Tell the open lanes to merge `origin/main` before their final test run.
  - Ask the owner before applying the merged migrations to `wya-dev`. Apply them one at a time in file order, then check on staging that each function matches its file and each new rule refuses what it should.
  - Update "Where things stand" in [the handover](README.md), `docs/CODE_MAP.md` and epic #105.

## Lessons from the last run

- **What worked for #436:** one Sonnet build agent per issue, each in its own worktree, then two read-only reviewers (spec and standards) per change. The reviewers found real bugs that green tests had missed, such as a laptop "Sign in" that could add someone to a collection. It costs a lot of usage; the owner ran low, so skip it for small jobs.
- **After a squash merge**, move the next branch with `git rebase --onto origin/main <previous branch> <branch>`. It was clean every time.
- **Don't push more commits to a PR you've said is ready.** The merge can happen first, and the commit is left behind.
- **Squash merges conflict with stacked branches.** A branch built on another lane's commits conflicts with `main` after that lane is squash-merged. If `main`'s version of a file is identical to the lane's (`git rev-parse origin/main:<file>` against the lane's branch), keep yours; otherwise merge by hand.
- **PR titles are 72 characters at most**, or the PR check fails.
- **Component tests time out on a busy machine.** Use `--maxWorkers=3` and rerun a timed-out suite alone before calling it a failure.
- **Apply migrations with the Supabase MCP one at a time.** Two sent together clash on the version number and one is refused.
- **Don't stack PRs for the owner to merge.** A stacked PR merged after its base goes into the base branch, not `main` (#383, redone as #384). Open the second one against `main` after the first lands.
- **Test the open PRs combined** before telling the owner to merge several. That caught a failure each PR's own CI couldn't see. A detached checkout (`git checkout --detach`, then merge each branch) leaves nothing to clean up.
- **A green check can be for the previous commit.** After a push, match the run's commit (`gh run list --branch <b>`) before saying CI passed.
- **Check the simulator runs your change.** Look at the date on `main.jsbundle` in the built app before judging a fix.
- **Try iOS gestures on a simulator.** Swipe-back left the event from inside Chat although the component tests passed.

- **Two lanes that both change the database** both touch `src/lib/database.types.ts` and `supabase/tests/rls_check.py`. Merge one, then have the other merge `main`, regenerate the types and rerun the database tests.
- **Pictures come before new screens.** The lane draws them, the coordinator looks at every one, the owner approves, and only then is there a pull request to build.
- **Put what the next session needs on the issue**, such as build notes and approvals. Anything left in a chat or an agent's report is lost.

## Each lane's report

When a lane finishes, it reports:
- its PR link;
- the check results, pasted;
- whether the screenshots match the mockups;
- what wasn't verified (a real iPhone, VoiceOver, Reduce Motion, Android);
- any "Owner decision" items;
- "For the coordinator": anything that needs a shared-file change.
