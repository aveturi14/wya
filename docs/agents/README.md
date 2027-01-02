# Handover: start here

> **Updated 2 January 2027.** Where wya stands and how to start. The ordered list of work is [epic #105](https://github.com/aveturi14/wya/issues/105); this page doesn't repeat it.

## Where things stand

- **Every screen for the first release is built and merged**, on phone and laptop, except one: asking people again when the date changes (#581). It's drawn and the card was chosen, but `aveturi14` has to agree first. Don't build it before that; the order to build it in is on the issue.
- **Reporting and blocking is built** (#400). The app promises a review within 24 hours, so once people use wya, someone has to check for reports every day, even with report emails on (a failed one isn't retried forever). How, and how to block an account: [supabase/CLAUDE.md](../../supabase/CLAUDE.md#reports-400-review-within-24-hours).
- **Emails are built but switched off** until the wya Gmail's app password is added (#167): reminders and the team's report emails (`send-emails`, #100), and wya's own limits on sign-in emails (`auth-email`, #541). Sign-in codes work today, sent by Supabase through the wya Gmail.
- **Fair-use limits** for uploads and chat messages are on in staging, and reach production with the next tag (#538). What everything allows and costs: [BUDGET.md](../BUDGET.md).
- **Staging** ([wya--staging.expo.app](https://wya--staging.expo.app)) runs `main`, and its database has every migration.
- **Production** ([wya.expo.app](https://wya.expo.app)) still runs `v1.0.4`, from **before the redesign**. Every migration since then waits for the next `v*` tag.
- **The marketing site** was rebuilt on 27 December (`website/`).
- **CI** runs typecheck, lint, unit, component, web and database tests on every pull request, and all of them must pass before a merge. It also scans for secrets and vulnerable packages.
- **Crash reports are built but switched off** until someone makes the Sentry account (#56).
- **Nobody has tried the finished app** on a real iPhone on purpose, with a real emailed code, or with VoiceOver. That's the biggest unknown (#362). What to tap and what should happen: [USER_STORIES.md](../USER_STORIES.md).
- **The App Store side hasn't started:** the Apple Developer account and App Store Connect steps are still open (#167).

## If you've been away

What changed since October, so old habits don't trip you:

| Then | Now |
|---|---|
| Wallet, top-ups, pledges and no-show fines | Switched off. People pay by PayID outside wya, and the person paid confirms |
| Sign up with a password | An emailed code. Guests answer an invite first and sign in after |
| Colourful "Glow" screens, tabs inside an event | Redesigned: plain pages, Chat, Money and Photos as full pages |
| One Supabase project | Two: `wya-dev` (staging) and `wya-production` |
| Big feature branches | An issue first, a small pull request, CI, a review by someone else, then a squash merge |
| `app/`, `components/`, `lib/`… at the top level | Inside `src/`. An old local branch will conflict: start new ones from `main` |

## Your first hour

1. **Get the latest code.** Set aside any old local work, then:

   ```bash
   git switch main && git pull && npm ci
   ```

2. **Fix your `.env`.** Compare it with `.env.example`. Ask the owner privately for the publishable key and the test password.
3. **Run it:** `npm run web`, and sign in as `host@wya.test`. Don't use `npm run dev` until you've read what it does to staging ([README](../../README.md#run-it)).
4. **Use staging on your phone** for ten minutes: follow US-4 and US-7 in [USER_STORIES.md](../USER_STORIES.md).
5. **Read [#105](https://github.com/aveturi14/wya/issues/105)**, then [#148](https://github.com/aveturi14/wya/issues/148), the decisions that need both of you.
6. **Start your agent** with this, for one job at a time:

   ```text
   Read AGENTS.md and docs/agents/README.md, then run `gh issue view 105`.
   Take the first unticked job in "Agent queue" that nobody is assigned to and that has no open pull request.
   Assign it to me before you start.
   Tell me in a few plain sentences what you'll change and how you'll prove it, then wait for my OK.
   Do only that job, in one small pull request. Don't merge, apply migrations or deploy.
   ```

## Starting several agents at once

Use this when the agent queue has two or more jobs that are free. It costs far more usage than one job at a time.

```text
Read AGENTS.md, docs/agents/README.md and docs/agents/PARALLEL.md, then run `gh issue view 105`.
You are the coordinator. Take every job in "Agent queue" that is free: unticked, nobody assigned, no open pull request, not waiting for an answer.
If none is free, tell me who each one waits for, and stop.
Assign each job to me and mark it in progress on the epic.
Give each job its own Sonnet 5.6 agent (model "sonnet") in its own worktree, with a brief: the issue, the files it owns, and what done means.
Jobs that touch the same files run one after the other.
Check every pull request yourself before you call it ready, and keep the epic current: in progress, pull request open, merged.
Don't merge, apply migrations, deploy or push tags. I do the merging, and I'll say when to apply a migration to staging.
```

## Two people at once

- **Claim the issue first** by assigning it to yourself. The rule is in [`AGENTS.md`](../../AGENTS.md#what-to-work-on).
- **Take different areas**, such as one person on the database and the other on screens.
- **Open a draft pull request early**, so the other person sees which files you're changing.
- **Start from the latest `main`**, and merge it into your branch after the other person's work lands.
- **Staging's database is shared.** Agree who applies a migration, one at a time and after it's merged. Use `npm run web` day to day, because `npm run dev` applies new migrations.
- **If CI fails on `main` after a merge**, fix that before merging anything else.

## How the owner likes to work

- Short, plain explanations. No jargon.
- The epic updated as each job is claimed, put up for review and merged.
- See a picture and agree before anything new is built.
- Phone and laptop together, light and dark, with and without a photo.
- Advice based on what `main` looks like now, not on old mockups.
- The agent runs commands itself instead of handing them over.

**Settled, don't reopen:** the event page, the plain invite and "It's live", the plain Home card, tall photos shown whole, and sign-in (#436). `feat/392-design-draft` is a rejected draft: never merge it or build from it.

## Good to know

- If "Database tests" or "Web end-to-end" fails because it can't bind a port, that's the CI machine. "Database tests" already retries that by itself; if it still fails, rerun the failed job once.
- A pull request title is 72 characters at most, and the description needs "Closes #…" and something under Evidence.
- Don't stack pull requests: open the second after the first has merged.
- Don't push more commits to a pull request you've said is ready.
- Small known flaws that don't block launch are in [#361](https://github.com/aveturi14/wya/issues/361).

## Keeping this page true

Whoever finishes a job ticks it in #105. Update "Where things stand" only when one of its lines stops being true, and replace the line instead of adding a dated note.
