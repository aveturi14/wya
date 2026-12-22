# Parallel lanes: the brief for the next run

> **Written 2026-12-22 for the run that takes over after Round 3.** A new coordinating session starts here. The earlier runs (the overnight test lanes, 2026-12-11; redesign Rounds 2 and 3, 2026-12-19 to 2026-12-22) are done and merged. Their rules are folded in below; their lane tables are in git history.

Read `AGENTS.md`, `CLAUDE.md`, `docs/redesign/README.md` and `docs/TESTING.md` first. This brief wins where they differ for the run.

## First moves for the new coordinator

1. **J8 [#365](https://github.com/aveturi14/wya/pull/365) is still a draft.** Its CI was running on 2026-12-22. When it's green, run `gh pr ready 365`. If something is red, send the fix to a lane working on `claude/322-j8-money-998e3f`.
2. **Ask the owner** for these, each as its own question:
   - OK to apply `20261219120000_link_declines.sql` to `wya-dev` (#362, #167). Use the Supabase MCP `apply_migration` on project `gvfcjxldokhodgnmmqar`, then run `rls_check.py` against `wya-dev`.
   - The same for J8's `20261219000000_dues_include_collections.sql`, once #365 merges.
   - The four decisions in #334, which unblock J4.
3. **Start lanes 2 and 3** from the table below. Each lane gets its own session and worktree.
4. The Round 3 lane sessions (J7, J11, J3, J8) are finished. The owner can archive them.

## Where things stand

- **Merged:** J0 (#337), Round 2 (J1 #340, J6 #341, J2 #343, J9 #342) and Round 3 (J7 #355, J11 #354, J3 #356). The record is `docs/redesign/ROUND-3-HANDOFF.md`.
- **In review:** J8 #322 (Money tab and one person) is [#365](https://github.com/aveturi14/wya/pull/365), on branch `claude/322-j8-money-998e3f`.
  - Its code review is done and the fixes are in.
  - The lane ran: `test-db.sh` (483 passed), 19 e2e tests, 158 unit tests and 1,091 component tests. The coordinator re-ran typecheck, lint and the component tests.
  - Lane 1 is whatever the owner's merge of it leaves: fixes from CI or the owner, then the `wya-dev` migration once the owner OKs it.
- **Blocked on the owner:**
  - J4 #318, J5 #319, J10 #324 and J12 #326 wait on the four decisions in **#334**. Each has a recommended option.
  - Ask the owner to settle #334 before starting any of those four. Don't guess.
- **Needs the owner's OK:** migrations on `wya-dev` (#167). These are pending:
  - `20261219120000_link_declines.sql` (J3, merged).
  - J8's `20261219000000_dues_include_collections.sql`, once it merges.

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

## Lanes

Start the unblocked rows now. Start the rest once #334 is decided and the row each one depends on has merged.

| Lane | Issue | Needs first | Owns (only these files) | Database |
|---|---|---|---|---|
| 1 · J8 finish | #322 (PR #365) | nothing (in review) | its branch's files: `app/(tabs)/money.tsx`, `app/money/`, `components/money/`, `lib/dues.ts`, its migration | yes: `get_my_dues` |
| 2 · J13 leftovers | #327 | nothing | `app/(auth)/welcome.tsx`, `app/+not-found.tsx` | no |
| 3 · Follow-ups | #351, #361 | nothing | only the files each checklist item names. Don't touch lane 1's or lane 2's files | maybe (`invite_people` rate limit) |
| 4 · J4 guest event page and tabs | #318 | #334 decided | `app/event/[id].tsx` (split it), `components/event/EventHero.tsx`, `components/event/RsvpBar.tsx`, new `components/event/*` it creates | no |
| 5 · J5 host page, Who's coming, Manage | #319 | J4 merged | `components/event/HostTools.tsx`, `components/GuestList.tsx`, `components/InviteSettings.tsx`, `app/event/edit/[id].tsx` | no |
| 6 · J12 chats, albums, viewer, Activity | #326 | J4 merged | `app/(tabs)/chats.tsx`, `components/event/EventChat.tsx`, `app/(tabs)/photos.tsx`, `components/album/*`, `app/activity.tsx` | no |
| 7 · J10 asking for money, receipts, event Money tab | #324 | J4 and J8 merged | `components/collect/CollectForm.tsx`, `components/receipts/*`, the event's Money tab | maybe (#334 decision 4) |

- **Order:** 1, 2 and 3 start now. 4 starts once #334 is decided. 5, 6 and 7 start once J4 merges, at the same time, because their files don't overlap.
- **Test lanes:** test lanes from epic #190 can run alongside, as long as they don't touch the screens being rebuilt (the "Write now" list in `AGENTS.md`).
- **After the build:** J13 is the last redesign job. Then Phase 7 (the owner's two testers), then the launch checks in #105.

## Each lane's report

When a lane finishes, it reports:
- its PR link;
- the check results, pasted;
- whether the screenshots match the mockups;
- what wasn't verified (a real iPhone, VoiceOver, Reduce Motion, Android);
- any "Owner decision" items;
- "For the coordinator": anything that needs a shared-file change.
