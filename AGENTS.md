# wya: read this first

A **free iOS app** for people organising gatherings with friends: invites, RSVPs, date voting, chat, polls, photos, receipt splitting, and collecting money by PayID. Guests can also take part in a browser, and sign in with an emailed code. wya never holds or moves money, and only the person being paid confirms a payment.

**Everything is built except reporting and blocking (#400). Emails are built but switched off (#100). Both wait in the epic. The work now is checking, fixing and releasing.** Don't redesign, restructure or add features.

## What to work on

1. Read [`docs/agents/README.md`](docs/agents/README.md) (where things stand).
2. Run `gh issue view 105`. **Epic [#105](https://github.com/aveturi14/wya/issues/105) is the only ordered list of work.** If any document disagrees with it, the epic wins.
3. Take the **first unticked job in "Agent queue"** that nobody is assigned to and that has no open pull request (`gh pr list`). **Claim it before you start:** `gh issue edit <number> --add-assignee @me`. Do that one job, and nothing beside it.
   - Assigned to someone else? Take the next one. Never remove another person's name.
   - Already assigned to the person you work for? Ask them before starting: another of their sessions may have it.
   - Stopping without finishing? Take the name off (`--remove-assignee @me`) and say on the issue where you got to.
4. Open a pull request, report, and stop. The next job starts after the merge.

If the job is blocked by a decision, say so and take the next one. The milestones: [Free beta](https://github.com/aveturi14/wya/milestone/3) is needed for launch, [After launch](https://github.com/aveturi14/wya/milestone/4) isn't. Leave the second alone until the app is out.

## How to do a job

- **One issue, one branch, one small pull request**, under about 400 changed lines. If it needs more, split it and say how.
- **Reproduce first.** For a bug, write the failing test before the fix. If it doesn't happen, say so on the issue.
- **Fix the cause in the smallest place.** No drive-by clean-up, renames, new dependencies or new abstractions. Something else you notice goes in the report or a new issue.
- **Check before saying it works:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:components`, and the database tests if the database changed. Read the output, not only the exit code. Say plainly what you didn't check.
- A behaviour change ships with a test, or the pull request says why not ([`docs/TESTING.md`](docs/TESTING.md)). A change to a path updates its diagram in [`docs/flows/`](docs/flows/README.md).
- Write plainly: sentence case, no jargon, in the app and in reports.

## Never without asking

- **Never merge, never push to `main`, never push a tag.** A tag releases to production.
- **Never apply a migration or deploy without the owner's OK, and never write to production by hand.** `npm run dev` applies new migrations to staging.
- **Never build on an open decision.** They are the issues labelled [`discuss`](https://github.com/aveturi14/wya/issues?q=is%3Aopen+label%3Adiscuss), listed in [#148](https://github.com/aveturi14/wya/issues/148).
- **The repo is public:** no secrets, personal data or receipt photos. Security problems go through private reporting ([SECURITY](.github/SECURITY.md)).

**Who's who:** "the owner" in these docs is `AbhiramYanamandra`, who made the product and design calls recorded here. Repository settings need the admin, `aveturi14`.

## Do not build or extend

- the in-app wallet, cards and top-ups, no-show fines and pledge blocks (switched off in the database)
- the OpenAI receipt scan (#139)
- the assistant, lookups, push, widgets and live location (Phase 8.10 to 8.17)
- anything Android-only (#141)
- the parked bill-splitting brand and group card (`docs/archive/split-app/`)

Old code for some of these is still in the repo. That is not a reason to build on it.

## Access rules ([`docs/ACCESS_MATRIX.md`](docs/ACCESS_MATRIX.md))

- Someone who declined can't see the address or photos, or share invites. They can see who's going.
- Nobody can see another person's phone number.
- Signed-out visitors get only the invite and collection previews.

## Changing a screen

The design is approved and built. Read [`docs/redesign/README.md`](docs/redesign/README.md) and the spec for that screen first. Where they're silent, make a picture and ask. Pages are plain: no colour headers, posters or blurred photos behind them. Phone and laptop, light and dark, with and without a photo. If what people tap or read changes, update its story in [`docs/USER_STORIES.md`](docs/USER_STORIES.md).

## Changing the database

A new, re-runnable file in `supabase/migrations/`, never an edit to an old one, with checks and regenerated types in the same pull request. Read [`supabase/CLAUDE.md`](supabase/CLAUDE.md). From the first App Store build on, old app versions keep running, so a migration must not break them ([CONTRIBUTING](.github/CONTRIBUTING.md)).

## Working with several agents

One job at a time is the default. If the owner asks for parallel work, or another session is using this machine's local Supabase, follow [`docs/agents/PARALLEL.md`](docs/agents/PARALLEL.md). Subagents run on Sonnet 5.6 (`model: "sonnet"`). The prompt for starting them is in [the handover](docs/agents/README.md#starting-several-agents-at-once).

## Expo has changed

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code that uses an Expo API.
