# Contributing to wya

Thanks for helping. This page is the short version of how work gets into `main`.

## Setup

Follow the setup steps in the [README](../README.md). Copy `.env.example` to `.env` and fill in the publishable values. Ask a maintainer for access to the shared dev project and test accounts. Never commit `.env` or any password.

## Start from an issue

Every change starts from an issue. If there isn't one, open it first using the Task or Bug form. Security problems are different: report them privately through [GitHub's private reporting](https://github.com/aveturi14/wya/security/advisories/new), not in a public issue.

## Branches

Branch from `main` as `type/issue-short-name`:

- `fix/44-duplicate-events`
- `feat/52-poll-reminders`
- `docs/31-templates-and-contributing`

Types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, in the imperative, 72 characters or fewer.

- `fix(rsvp): stop duplicate rows on double tap`
- `docs: add contributing guide`
- `feat(db): add collection expiry`

## Pull requests

- One issue per PR. Put `Closes #<issue>` in the description.
- Keep it under about 400 changed lines where you can. Split larger work.
- Fill in the PR template. It asks for a summary, the reason, what changed, a Mermaid diagram when the change touches a flow, structure or the schema, screenshots for anything visual (phone and desktop, light and dark), how to test, evidence, what you did not verify, and risk and rollback.
- Merges are squash merges, so the PR title should be a valid Conventional Commit message.
- Say plainly what you did not verify.

## Environments and releases

A merge to `main` deploys **staging** (`wya-dev`, "wya Staging"). Pushing a tag like `v1.0.0` deploys **production** (`wya-production`). Details and rollback: [docs/RELEASING.md](../docs/RELEASING.md). Agents never push tags.

From the first App Store build on, old app versions keep running after a release, so a database change must not break them:
- Add columns as nullable or with a default.
- Add a new function instead of changing an existing function's arguments or what it returns.
- Drop or rename something only in a later release, once no supported app version uses it.

## Database changes

- Add a new file in `supabase/migrations/` with a timestamp prefix. Never edit an applied migration.
- Write it to be safe to re-run: `if not exists`, `drop ... if exists` before `create`, `on conflict do nothing`, `create or replace`.
- Schema-qualify names and set `search_path = ''` on `security definer` functions.
- Add checks to the test scripts and run `python3 -I supabase/tests/rls_check.py` before you open the PR. Paste the result in Evidence.
- If a new `events` column is added, add it to the column grant and to `EVENT_COLUMNS`.

## Tests and checks

**A behaviour change ships with a test, or the PR says why not** (in Evidence and Not verified). `PR checks` fails when Evidence is empty. Which kind of test, how to run it and how to add one: [docs/TESTING.md](../docs/TESTING.md).

```bash
npm run typecheck                          # keep at zero errors
npm run lint                               # ESLint (warnings are the baseline, errors fail CI)
npm test                                   # parsers, receipt rows, money helpers
python3 -I supabase/tests/rls_check.py     # access control, after any database change
python3 -I supabase/tests/phase8/run.py    # Phase 8 checks (--only <item>)
bash scripts/test-db.sh                    # all database tests on a throwaway local Supabase (what CI runs)
```

Run the stress and RLS scripts one at a time, because they share a test account. For UI changes, also look at the web app at phone and desktop widths in light and dark, and on the iOS simulator when native APIs, layout or text are involved.

## Code conventions

- Use the kit in `src/components/ui/` and the tokens in `src/constants/theme.ts`. No raw hex values in screens.
- Read the versioned [Expo SDK 57 docs](https://docs.expo.dev/versions/v57.0.0/) before using an Expo API.
- Use `src/lib/alert.ts` (`showAlert`, `confirmAction`), not `Alert.alert`, which does nothing on web.
- Use `theme.type.*` for text styles.
- Write copy in plain, friendly sentence case.
- Never put secrets in `EXPO_PUBLIC_*`, `app.json`, migrations, tests or git. `.env` is local and git-ignored. See `AGENTS.md` for how we work and `CLAUDE.md` for code conventions.

## Code review

Every change reaches `main` through a reviewed PR. This follows the [Microsoft Code-With Engineering Playbook](https://microsoft.github.io/code-with-engineering-playbook/code-reviews/). CI does what a machine can check: typecheck, lint, tests, build, CodeQL, and `PR checks` (title, `Closes #N`, size). People review what CI can't: whether the change does what the issue asks, whether it's correct and safe, and whether it's easy to change later.

**Who reviews.** `CODEOWNERS` requests the other founders automatically. The reviewer is a person other than the author. When Claude wrote the change, the reviewer is someone other than the person who ran that Claude session, and Claude never approves or merges.

**Turnaround.** Give a first review within one working day. If you can't, say so on the PR so someone else takes it. Don't let a PR go stale: rebase or close it.

**Authors**
- Open the PR when it's ready to merge; use a draft for early feedback.
- Self-review the diff first, and fill in every template section.
- Keep one goal per PR. Put the tests in the same PR as the code.
- Answer every comment: change the code, or reply with the reason you won't. An in-scope request isn't deferred with "later". Out-of-scope ideas become a new issue.
- Resolve a thread once it's addressed. If a thread goes back and forth more than twice, talk it through, then write the outcome in the PR.

**Reviewers**
- Read the issue and the PR description first, then every changed line. Check out the branch if you need the context.
- Check, in order: it does what the issue asks; database rules are in migrations and covered by `rls_check.py`; nothing leaks an address, PayID, email or secret; errors are handled; edge cases are tested; screenshots match for UI changes; docs are updated.
- Leave style to the linters.
- Comment kindly and specifically: ask questions, explain why, suggest a change rather than order it, and say whether it's a must-fix or a preference. Prefix small things with `Nit:`. Use GitHub's suggestion feature for concrete edits.
- Approve when what's left is nits. Request changes only for a real problem.

**Merging.** Squash merge once CI is green, conversations are resolved and a reviewer has approved. The `main` ruleset enforces squash merges, resolved conversations and the required checks (Typecheck, Lint, Test, Build, Website, PR checks). It does not require an approving review, so waiting for the reviewer is on the author. `Database tests`, `Component tests` and `Web end-to-end` still need adding by an admin (#192).
