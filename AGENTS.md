# wya: read this first

## What we are building

A **free beta, released as an iOS app on the App Store**, for people organising gatherings with friends:

- invites, RSVPs, date voting, chat, polls and photos
- guests verified by email, without a password (built, #96; the two-device run is still open on #99)
- receipt splitting: the phone reads the receipt, the payer checks every line
- collecting money before a booking, and splitting bills afterwards
- PayID transfers outside wya; only the person being paid confirms them

**Platforms (decided 2026-12-08, #141):** the iOS app on the App Store, plus the browser: guests who open an invite link can take part without installing. Android isn't a focus for now; don't build Android-only work until it's picked up, based on download numbers.

wya never holds or moves money. There are no real users yet. The live list of work is [epic #105](https://github.com/aveturi14/wya/issues/105). If a document disagrees with it, the epic wins.

## Do not build or extend

- the in-app wallet, cards and top-ups (an old hackathon demo)
- no-show fines and pledge blocks (switched off in the database)
- the OpenAI receipt scan (being replaced, #139)
- the assistant, lookups, push, widgets and live location (Phase 8.10 to 8.17)
- the separate bill-splitting brand and group card in `docs/archive/split-app/` (parked 2026-12-08)

Old code for some of these is still in the repo. That is not a reason to build on it.

## Not decided: do not guess

Open decisions are the [issues labelled `discuss`](https://github.com/aveturi14/wya/issues?q=is%3Aopen+label%3Adiscuss). Ask before building anything that depends on one.

## Access rules (`docs/ACCESS_MATRIX.md`)

- Someone who declined cannot see the address or photos, or share invites. They can see who's going.
- Nobody can see another person's phone number.
- Signed-out visitors get only the invite and collection previews.

## How we work

- Every change starts from an issue: a branch, a pull request using the template, squash merge (`CONTRIBUTING.md`).
- **Agents never merge and never push to `main`.**
- The repo is public: no secrets, personal data or receipt photos. Report security problems privately (`SECURITY.md`).
- Two databases: `wya-dev` is staging (`wya--staging.expo.app`, plus every test and `npm run dev`); `wya-production` is the live site (`wya.expo.app`, live since `v1.0.0`). **Ask before applying a migration or deploying, and never write to production by hand.**
- How a migration reaches each database: a `v*` tag applies new ones to production automatically. A merge to `main` deploys staging's app code but **not** its migrations, until `STAGING_DB_URL` is set (#167); until then, apply them to `wya-dev` by hand (with the owner's OK) right after the PR merges.
- A database change is a new, re-runnable file in `supabase/migrations/`, with a check.
- A behaviour change ships with a test, or the PR says why not. Which kind, and how to run it: `docs/TESTING.md`.
- Before saying something works: `npm run typecheck`, `npm run lint`, `npm test`, and `rls_check.py` if the database changed. Read the output, not only the exit code. Run database test scripts one at a time.
- Write plainly: sentence case, no jargon.

## User flows and the skills that draw them

Every path a user can take is drawn in `docs/flows/` (one Mermaid file per area, each error or edge case with an ID like `INV-E8`, and a coverage table: which test covers each path, or "none"). Use it to plan tests, to see what a change touches, and to find bugs: possible bugs found while drawing are listed in `docs/flows/README.md`, each with its issue.

The diagrams were made with two skills. Install them before adding or changing a diagram:

```bash
npx skills add https://github.com/owl-listener/designer-skills --skill user-flow-diagram -g -y
npx skills add https://github.com/softaworks/agent-toolkit --skill mermaid-diagrams -g -y
```

- `user-flow-diagram`: the method. Happy path first, then decisions, error paths and recovery, exits and background system actions; label every arrow.
- `mermaid-diagrams`: the syntax. Read its `references/flowcharts.md`.

Both are instructions only (no scripts). When a change alters a path, update its diagram and coverage row in the same PR, and check the file still renders (command in `docs/flows/README.md`).

## Expo has changed

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Where to look

`docs/README.md` (index of every doc), `README.md` (overview and setup), `docs/flows/` (every user path), `docs/PHASE8.md` (delivery spec), `docs/ACCESS_MATRIX.md` and `CONTRIBUTING.md`. `supabase/` and `website/` each have a `CLAUDE.md` with their own rules. Older plans and handoffs are only in git history; migrations and comments may still name them.
