## Summary

<!-- One or two sentences: what this PR does. -->

## Why

Closes #

<!-- One issue per PR (`PR checks` fails without "Closes #N"). Say why the change is needed if the issue doesn't. -->

## What changed

<!-- The main changes, grouped by area. -->

## Architecture

<!-- Required when the change touches a flow, a structure or the schema: add a Mermaid diagram.
     Otherwise write "Not applicable". -->

```mermaid
flowchart LR
  A[Before] --> B[After]
```

## Screenshots

<!-- Before and after for anything visual: phone and desktop, light and dark.
     Otherwise write "Not applicable". -->

## How to test

1.

## Evidence

<!-- Required (PR checks fails if this is empty). Output of typecheck, lint and tests, or a short recording. Paste the result, not "passes". A behaviour change ships with a test; if it has none, say why here. See docs/TESTING.md. -->

## Not verified

<!-- What you did not run or check (for example Android, real device, dark mode). Write "Nothing" only if true. -->

## Risk and rollback

<!-- What could break, who is affected, and how to undo it. For a migration, say how to reverse it. -->

## Checklist

- [ ] `npm run typecheck`, `npm run lint` and `npm test` pass
- [ ] Database changed: new migration, safe to re-run, and `python3 -I supabase/tests/rls_check.py` passes
- [ ] One issue per PR, under about 400 changed lines where possible
- [ ] No secrets, passwords or personal data
- [ ] I reviewed my own diff first
- [ ] The reviewer is a person other than me (and other than whoever ran the Claude session that wrote this). See "Code review" in `CONTRIBUTING.md`
