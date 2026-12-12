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

## Current focus: the test suites (epic #190)

The beta's next job is tests. `docs/flows/` lists every path and which ones have no test (the "none" rows); epic [#190](https://github.com/aveturi14/wya/issues/190) lists the suites in order, and its latest comment says where each one stands. The tools are in place: unit tests (`npm test`), component tests with coverage (`npm run test:components`, Jest with `jest-expo`), web end-to-end (`npm run test:e2e`, Playwright on a local Supabase), and the database tests (`bash scripts/test-db.sh`). How to add each kind: `docs/TESTING.md`.

- Write tests for existing behaviour first. If a test finds a bug, don't fix it in the test PR: check whether `docs/flows/README.md` already lists it, open or link its issue, and mark the test as expected to fail with the issue number.
- Changed-code coverage is **report only** until the suites exist; the owner will turn it into a hard 85% rule then (remove `continue-on-error` in `ci.yml`). Don't switch it on yourself.
- **Parallel lanes (Claude and Codex):** `docs/agents/README.md` is the brief from the first overnight run (its lanes are done and merged); copy its rules for the next run and rewrite the lane table. Only one lane at a time may use the local Supabase stack.
- **Where it stands (2026-12-11):** every bug the suites found is fixed (#263, #264, #265, #272, #273, #275, #276, #291), no test is marked expected to fail, and the client is typed from the migrations (#296). Next: the rest of #190 (#192, #193, #195, #196 acceptance items, then #197–#204), and the launch blockers #216 and #217.
- Making checks required on `main` is an admin action (`aveturi14`); say what to add, don't try to do it.

## The redesign (epic #313): read the handoff first

A full UI/UX redesign (phone and desktop) is designed, signed off by the owner and filed as jobs #314–#327, to build **after the iOS launch**. Before touching any of those jobs, or designing any new screen, read `docs/redesign/README.md` and open `docs/redesign/index.html` in a browser. They hold the decisions and why, the rules every screen follows, the owner's taste, the process to copy, the motion spec (`docs/redesign/MOTION.md`) and a definition of done. Don't guess where a mockup is silent: make a mockup and ask the owner, as the handoff describes.

- **Where it stands (2026-12-12):** design is finished and signed off, motion included. PR #331 (the signed-off motion and interactive demos) is open for the owner to merge. Nothing gets built until the launch blockers are closed and the owner says go; then J0 (#314) first. The handoff's "Pick up here" has the detail.

## Working with agents

Large jobs here (mapping flows, writing a suite across many areas) are done with several agents in parallel. Do the same:

- **Every subagent runs on Sonnet 5.5** (`claude-sonnet-5-5`; in Claude Code, pass `model: "sonnet"` on each Agent call). Don't spawn subagents on a larger model unless the owner asks.
- **Split by files, one writer per file.** Give each agent its own area (for example one `docs/flows/` area and its matching test files). Two agents never edit the same file; shared files (`package.json`, `ci.yml`, `docs/TESTING.md`, READMEs) are edited only by the coordinating session, after the agents finish.
- **Write one shared brief** (rules, format, what "done" means, what to report) to a scratch file and point every agent at it, so they work the same way.
- **Agents report; the coordinator checks.** Before trusting a report, re-run its tests, spot-check its claims against the code, and render or lint what it wrote. Agents don't commit, push or touch a database other than the local stack.
- If an agent is cut off (usage limits), resume it with a message rather than starting over; its work so far is on disk.

## Expo has changed

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Where to look

`docs/README.md` (index of every doc), `docs/redesign/` (the redesign handoff), `README.md` (overview and setup), `docs/flows/` (every user path), `docs/PHASE8.md` (delivery spec), `docs/ACCESS_MATRIX.md` and `CONTRIBUTING.md`. `supabase/` and `website/` each have a `CLAUDE.md` with their own rules. Older plans and handoffs are only in git history; migrations and comments may still name them.
