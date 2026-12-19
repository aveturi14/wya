# Round 2 handoff · 13 December 2026

**Merged on 19 December 2026** after review: #340, #341, #343, then #342. This page is now the verification record. Open checks moved to #350 (iPhone, VoiceOver, Reduce Motion, real email) and #351 (review follow-ups). New work goes on new branches from `main`, not the old `codex/*` branches.

J0 merged in #337. The four Round 2 jobs are under [epic #313](https://github.com/aveturi14/wya/issues/313). See the [approved HTML](index.html), [design rules](README.md), [motion](MOTION.md) and [simplification plan](../simplify/PLAN.md).

## Verification

| Job | Draft and branch | Unit | Component | Chromium |
|---|---|---:|---:|---:|
| J1 · #315 · Navigation | [#340](https://github.com/aveturi14/wya/pull/340) · `codex/315-j1-navigation` | 157 | 968 | 8 |
| J2 · #316 · Invite | [#343](https://github.com/aveturi14/wya/pull/343) · `codex/316-j2-invite` | 158 | 1,000 | 9 |
| J6 · #320 · Create | [#341](https://github.com/aveturi14/wya/pull/341) · `codex/320-j6-create` | 157 | 984 | 2 |
| J9 · #323 · Payment | [#342](https://github.com/aveturi14/wya/pull/342) · `codex/323-j9-pay` | 157 | 963 | 7 |

Typecheck and lint passed on each lane. Lint reported warnings. All changed flow diagrams rendered. The combined checkout passed 158 unit tests, 1,086 component tests and 18 Chromium checks, including signed-out `/dues`, legacy event `?tab=bills`, the public note, and recipient-only settlement. The invite browser test stubbed email and verified that reloading the event no longer repeats the arrival. The phone and desktop comparisons use Chromium at 390px and 1280px in both themes. The payment mockup is phone-sized.

## Public invite note and migration order

- Create step 2 and Edit show the optional field “Visible to anyone with the invite”. Blank input saves as null. Open invite previews show the note when filled in, alongside the poster and RSVP counts. The description, address, guest notes and guest names stay private.
- J2 and J6 carry the same `20261213120000_public_invite_note.sql` file so both draft branches can pass the database checks on a fresh schema. It adds one nullable field and `get_invite_preview_v2`. Previously shared codes work in both versions. J2 falls back to v1 when v2 is unavailable. J6 also owns `20261213044750_direct_invites.sql`. Both files ran twice on a disposable local stack, generated types matched, and the full database suite passed. It checked that concurrent invites send one notification and that pending requesters cannot invite.
- Approval covered disposable local testing only. Coordinate the two migration files before rolling out J6. Shared databases still require owner approval.

## Before marking ready

- Review current CI and recheck overlapping changes to the event page, account and tests when the branches land. The combined checkout was for testing.
- Review the refreshed comparison images in the draft PRs. Signed-out previews use counts for guest privacy. Create keeps the existing tab-switch path. J4 owns the redesigned event Details screen used after invite acceptance. Verify the answer-to-status collapse and address transition there. J7 and J8 own the full Home and Money redesigns.
- Verify on a physical iPhone with VoiceOver and Reduce Motion, check the haptics and record the new motion. Use two real email inboxes for the invite journey. Keep the jobs open for those checks and independent review.
