# wya docs: where to look

One line per doc: what it is and when to read it. GitHub issues are the live copy of what's planned; epic [#105](https://github.com/aveturi14/wya/issues/105) has the order to work in.

## Start here

| Doc | Read it when |
|---|---|
| [README.md](../README.md) | You're new: what wya is, setup, how the pieces fit |
| [AGENTS.md](../AGENTS.md) | Before planning anything: scope, what not to build, how we work |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Before opening a PR: branches, commits, PRs, code review |
| [SECURITY.md](../SECURITY.md) | You found a security problem |

## Working on the code

| Doc | Read it when |
|---|---|
| [CLAUDE.md](../CLAUDE.md) | Writing app code: stack, commands, security model, design system, code map, gotchas |
| [supabase/CLAUDE.md](../supabase/CLAUDE.md) | Writing a migration, an Edge Function or a database test |
| [website/CLAUDE.md](../website/CLAUDE.md) | Changing the marketing site |
| [redesign/](redesign/README.md) | Changing or designing any screen: decisions, rules, owner's taste, motion, definition of done (mockups in `redesign/index.html`) |
| [redesign/EVENT-PAGE.md](redesign/EVENT-PAGE.md) | Changing the event page: the agreed layout it was built to (#394) |
| [redesign/HOME-PAGE.md](redesign/HOME-PAGE.md) | Changing Home or All events: the agreed design they were built to (#402, #392); findings in [redesign/REVIEW-2026-12-24.md](redesign/REVIEW-2026-12-24.md) |
| [redesign/SIGN-IN-AND-INVITES.md](redesign/SIGN-IN-AND-INVITES.md) | **Building sign-in, the invite link or the money link** (epic #436): the approved design, with every size, word and edge case. Sign-in and the invite are built; the money link isn't |
| [agents/README.md](agents/README.md) | **Picking up the work:** where things stand, what's next, owner decisions, and how to run several agents in parallel |
| [simplify/PLAN.md](simplify/PLAN.md) | History of what the redesign cut and why, and the hallway tasks for Phase 7 |
| [TESTING.md](TESTING.md) | Adding or running a test: which level, exact commands, flaky-test policy |
| [PHASE8.md](PHASE8.md) | Building or testing a coordination feature: contracts, secrets, open decisions |
| [flows/](flows/README.md) | Planning tests or checking what a change touches: every user path as a diagram, with IDs and coverage |
| [ACCESS_MATRIX.md](ACCESS_MATRIX.md) | Deciding who may see or do something |
| [GUEST_ACCESS.md](GUEST_ACCESS.md) | How guests sign in with an email code (#96) |
| [TRY_IT.md](TRY_IT.md) | Testing by hand: watch the browser tests run, put the app on your iPhone, the checklist before launch |
| [TWO_DEVICE_TEST.md](TWO_DEVICE_TEST.md) | Hand-run checklist: a host and a guest on two devices (#96, run under #99) |

## Archive (don't plan from these)

| Doc | What it is |
|---|---|
| [archive/split-app/](archive/split-app/) | The parked bill-splitting brand and group card research, and the historical build plans and results for collections (stage 1.1, 1.1b). Code comments and two migrations still cite the old `docs/split-app/` path; the file names are unchanged |

Older phase plans and handoffs (Phases 3–9) were removed on 2026-12-08 and live in git history.
