# Round 3 record · 19 to 22 December 2026

The owner merged J7, J11 and J3 after review. **J8 (#322) is in review as [#365](https://github.com/aveturi14/wya/pull/365).** Anything left on it is lane 1 in [`docs/agents/README.md`](../agents/README.md).

The jobs are under [epic #313](https://github.com/aveturi14/wya/issues/313). Round 2's record is [ROUND-2-HANDOFF.md](ROUND-2-HANDOFF.md).

## Verification

| Job | PR | Unit | Component | Database | Browser (e2e) |
|---|---|---:|---:|---|---|
| J7 · #321 · Home | [#355](https://github.com/aveturi14/wya/pull/355) | 158 | 1,097 | no change | full suite in CI ✓ |
| J11 · #325 · You and code sign-in | [#354](https://github.com/aveturi14/wya/pull/354) | 158 | 1,093 | no change | locally 30 of 31; CI ✓ |
| J3 · #317 · Can't go without an account | [#356](https://github.com/aveturi14/wya/pull/356) | 158 | 1,102 | `test-db.sh` ✓, 19 new access checks | invite and guest 5 of 5; CI ✓ |
| J8 · #322 · Money tab and one person | [#365](https://github.com/aveturi14/wya/pull/365) | 158 | 1,091 | `test-db.sh` ✓ (483), refund check added | money, pay, collect, navigation 19 of 19 |

How each was checked:
- Each lane ran typecheck (0 errors) and lint (0 errors).
- The coordinator re-ran typecheck, lint and the component tests in each worktree after the review fixes, and compared the screenshots in `previews/` (j7, j11 and j3) with the mockups in light and dark.
- Each PR was reviewed on two axes: standards and security, and spec.

The single local e2e failure is in `money.spec.ts`. A second browser gets stuck on `/login` while the machine is busy, and the test passes in CI (#361).

## What the reviews changed

**J7**
- The next-up card no longer vibrates.
- First names come from the shared helper.
- `EVENT_THUMB_SIZE` is now exported.
- A reported "blank Home" bug wasn't real: open polls and maybes show as rows, and a test now covers it.

**J11**
- An empty code is refused.
- The remembered email is cleared on sign-out (web) and on Delete account.
- Styles moved into `makeStyles`.
- `secure_password_change` is on in `supabase/config.toml`.

**J3**
- `decline_invite` refuses anyone already on the event (`already_member`, with checks in `rls_check.py`).
- The kit's `Chip` and `Avatar` replace hand-rolled pieces.
- The known limits are written into `docs/ACCESS_MATRIX.md`.

**J8**
- One money formatter.
- A refund check in `rls_check.py`.
- Two owner decisions are listed for its PR:
  - Totals are netted per person.
  - Shares where a refund was asked for leave dues.

## Decisions made in this round

- **Can't go on a link that needs approval tells the host** (owner, 2026-12-20, #351). J3's signed-out decline replaces J2's "No worries" screen.

## Still open

- **Owner** ([#362](https://github.com/aveturi14/wya/issues/362)):
  - Turn on Secure password change in both Supabase projects.
  - OK `20261219120000_link_declines.sql` on `wya-dev` (#167).
  - The phone and real-email checks.
- **Follow-ups** ([#361](https://github.com/aveturi14/wya/issues/361) and [#351](https://github.com/aveturi14/wya/issues/351)):
  - A name for code-only accounts.
  - Needs you shows at most three items.
  - Removing a no-account decline.
  - The M20 fade-out.
  - The Photos tab highlight.
  - The others listed there.
- **Unblocked 2026-12-22:** the four decisions in [#334](https://github.com/aveturi14/wya/issues/334) are made. J4 can start; J5, J10 and J12 follow it.
