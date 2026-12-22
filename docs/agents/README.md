# Parallel lanes: the brief for the next run

> **Written 2026-12-22 (evening) for the session that finishes the redesign.** Start here. One job is in review (J5) and one is left to build (J10). Earlier lane tables are in git history.

Read `AGENTS.md`, `CLAUDE.md`, `docs/redesign/README.md` and `docs/TESTING.md` first. This brief wins where they differ for the run.

## First moves for the new coordinator

1. **J5 #319 is [#375](https://github.com/aveturi14/wya/pull/375).** Check its CI and its "Not verified" and "Owner decision" sections. Send any fix to branch `claude/319-j5-host` (worktree `.claude/worktrees/319-j5-host`). The owner merges.
2. **Then build J10 #324**, from the brief below, on a new branch from `main`.
3. **Then the clean-up list** below, as one small PR with its own issue.
4. **Then Phase 7** (the owner's two testers) and the launch checks in #105.

One agent at a time is enough now: J10 touches the host page J5 built, so they can't run together.

## Where things stand

- **Merged:** J0 (#337), J1 #340, J6 #341, J2 #343, J9 #342, J7 #355, J11 #354, J3 #356, J8 #365, J13 #367, follow-ups #370, J4 #372, ask for a name #373, J12 #374.
- **In review:** J5 ([#375](https://github.com/aveturi14/wya/pull/375)).
- **Not started:** J10 #324.
- **Databases:** every migration on `main` is on `wya-dev` (the last three on 2026-12-22; `rls_check.py` passed there, 313 checks). Production gets them with the next `v*` tag, and is still on `v1.0.3`.
- **Never tried on a real iPhone:** anything in the redesign. See #350 and #362.
- **Parked by the owner:** the event poster's fade (#371).

## Brief for J10 (#324)

Read the issue, mockups M5, M6 (`pages/07-home-money.html`), E1, E2 (`pages/08-chats-photos-activity.html`), and decisions 15 to 18 in `docs/redesign/README.md`.

- **One "Ask for money" sheet, two kinds:** before (a deposit) and after (a bill). "Split evenly" sits inside after. The three backends stay.
- `/split` and `/bill` open that sheet, already filled in.
- **Only the host collects before an event.** Remove the guest's "Collect money" row in `components/event/DetailsTab.tsx`. Anyone Going can add a bill after. If the database has to enforce this, that's a migration: ask the owner first.
- **The event's Money tab** (`components/event/MoneyTab.tsx`, which still shows `components/receipts/BillsTab.tsx`): one card per ask, with progress and your one action.
- **The chat's "+" menu** gets "Ask for money" (J12 left it out on purpose).
- **Home's Needs you:** decide with the owner whether collection items stay there or live only in the Money tab (#361).
- **Manage** (`app/event/manage/[id].tsx`) shows "Collect money before booking: Off" but it can't be tapped yet. Make it open the sheet.
- Receipt claims use motion M19.
- **Owns:** `components/collect/CollectForm.tsx`, `components/receipts/*`, `components/event/MoneyTab.tsx`, `components/event/useMoneyRows.tsx`, the money rows in `DetailsTab.tsx` and `HostTools.tsx`, `lib/commands.ts`.

## Clean-up list

Tracked in [#376](https://github.com/aveturi14/wya/issues/376).

- Delete `components/pledges/PledgeNote.tsx` and `PledgesPanel.tsx`, `components/ui/EventHeader.tsx`, the helpers in `lib/pledges.ts` that nothing uses any more, and the `onPaid` prop `MoneyTab` passes and `BillsTab` ignores. Check each has no caller first.
- The You page should trim a name and refuse a blank one, as the name sheet does.
- `docs/flows/journeys.md` and the counts in `docs/flows/README.md` still describe some old paths.
- `invite_note` can move into `EVENT_COLUMNS` once production has `20261213120000_public_invite_note.sql` (#351).
- A very long title wraps awkwardly in the desktop poster (`components/ui/PosterField.tsx`).
- Motion not built: the Create poster growing into It's live (M14, it crossfades today), the photo growing from its thumbnail (M16), and pull to close on chat images.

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
- **Test the open PRs combined** before telling the owner to merge several. That caught a failure each PR's own CI couldn't see.

## Each lane's report

When a lane finishes, it reports:
- its PR link;
- the check results, pasted;
- whether the screenshots match the mockups;
- what wasn't verified (a real iPhone, VoiceOver, Reduce Motion, Android);
- any "Owner decision" items;
- "For the coordinator": anything that needs a shared-file change.
