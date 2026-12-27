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

## Current focus: launch (epic #313)

**Decided 2026-12-12 by the owner:** the redesign comes **before** the iOS launch. The app goes to the App Store only once the redesigned screens pass the testers' tasks. The order of everything is in epic [#105](https://github.com/aveturi14/wya/issues/105), "Start here".

**The redesign is built**, except one agreed rework: **sign-in, the invite link and the money link (epic [#436](https://github.com/aveturi14/wya/issues/436))**. The owner approved the drawings on 27 December 2026; build them exactly, from [`docs/redesign/SIGN-IN-AND-INVITES.md`](docs/redesign/SIGN-IN-AND-INVITES.md). After that: the owner's iPhone checks (#362), Phase 7 (two testers), the launch checks and release. **Start at [`docs/agents/README.md`](docs/agents/README.md)**: where things stand, what to do next and what's waiting on the owner.

Before changing or designing any screen:

- Read [`docs/redesign/README.md`](docs/redesign/README.md): the decisions and why, the rules screens follow, the owner's taste, the motion spec and a definition of done. The newest specs are [`SIGN-IN-AND-INVITES.md`](docs/redesign/SIGN-IN-AND-INVITES.md) (agreed, not built), [`EVENT-PAGE.md`](docs/redesign/EVENT-PAGE.md) and [`HOME-PAGE.md`](docs/redesign/HOME-PAGE.md).
- Don't guess where it is silent: make a mockup and ask the owner.
- The event page, the invite and "It's live" are plain, and Home has a plain card. Don't bring colour posters or blurred backdrops back. Phone sign-in still has moving posters in the code; the owner has since rejected them (decision 29), and #433 removes them.
- Use the shared pieces in `components/ui/` (listed in `CLAUDE.md`, convention 3); don't re-make them.

## Tests (epic #190)

`docs/flows/` lists every path and which ones have no test; epic [#190](https://github.com/aveturi14/wya/issues/190) lists the suites and its latest comment says where each stands. The tools: unit tests (`npm test`), component tests with coverage (`npm run test:components`, Jest with `jest-expo`), web end-to-end (`npm run test:e2e`, Playwright on a local Supabase) and the database tests (`bash scripts/test-db.sh`). How to add each kind: `docs/TESTING.md`.

- **Every screen is built**, so screen tests and visual baselines (#201) can be written; one Phase 7 sends back may still change. Leave sign-in, the invite and the money link until #433, #434 and #435 are merged: they're about to change.
- Write tests for existing behaviour first. If a test finds a bug, don't fix it in the test PR: check whether `docs/flows/README.md` already lists it, open or link its issue, and mark the test as expected to fail with the issue number.
- Changed-code coverage is **report only** until the suites exist; the owner will turn it into a hard 85% rule then (remove `continue-on-error` in `ci.yml`). Don't switch it on yourself.
- **Parallel lanes (Claude and Codex):** `docs/agents/README.md` has the rules, the stack lock and the coordinator's checks. Only the lock holder may use the local Supabase stack.
- Making checks required on `main` is an admin action (`aveturi14`); say what to add, don't try to do it.

## Working with agents

Large jobs here (mapping flows, writing a suite across many areas) are done with several agents in parallel. Do the same:

- **Every subagent runs on Sonnet 5.6** (`claude-sonnet-5-6`; in Claude Code, pass `model: "sonnet"` on each Agent call). Don't spawn subagents on a larger model unless the owner asks.
- **Split by files, one writer per file.** Give each agent its own area (for example one `docs/flows/` area and its matching test files). Two agents never edit the same file; shared files (`package.json`, `ci.yml`, `docs/TESTING.md`, READMEs) are edited only by the coordinating session, after the agents finish.
- **Write one shared brief** (rules, format, what "done" means, what to report) to a scratch file and point every agent at it, so they work the same way.
- **Agents report; the coordinator checks.** Before trusting a report, re-run its tests, spot-check its claims against the code, and render or lint what it wrote. Agents don't commit, push or touch a database other than the local stack.
- If an agent is cut off (usage limits), resume it with a message rather than starting over; its work so far is on disk.

## Expo has changed

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Where to look

`docs/README.md` (index of every doc), `docs/redesign/` (the redesign handoff), `README.md` (overview and setup), `docs/flows/` (every user path), `docs/PHASE8.md` (delivery spec), `docs/ACCESS_MATRIX.md` and `CONTRIBUTING.md`. `supabase/` and `website/` each have a `CLAUDE.md` with their own rules. Older plans and handoffs are only in git history; migrations and comments may still name them.
