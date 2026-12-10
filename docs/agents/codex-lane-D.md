# Codex prompt: lane D, unit tests for lib/ (#259)

Paste this into Codex, on the branch `docs/overnight-lanes` of aveturi14/wya.

---

Read `docs/agents/README.md` (the shared brief) and follow it exactly. You are lane D.

Task: issue #259 (part of #193). Write `node:test` unit tests for the pure logic in `lib/`, as new files named `supabase/tests/unit_<name>.mjs` (one per lib file). Copy the import style of `supabase/tests/app_logic.mjs` (import the `.ts` file directly; Node strips types). Cover: `errors.ts` (friendlyError and errorHint: offline, expired sign-in, missing migration, technical text, database messages passed through), `links.ts`, `events.ts` (EVENT_COLUMNS has no `address`; withAddresses merges), `dues.ts`, `collections.ts` (pure helpers), `notifications.ts`, `payments/payid.ts` (formats and validation), `upload.ts` (type from the asset, never the URI), `album.ts` (sizes), `payidPrompt.ts`, `receipts.ts`, `realtime.ts`, plus table-driven money tests (rounding, the spare cent in uneven splits, $0, negative, the limits in `lib/` constants). If a file imports React Native or Expo modules at the top and can't load under plain Node, skip it and list it in the PR.

Only create `supabase/tests/unit_*.mjs` files. Touch nothing else: `npm test` already runs every `supabase/tests/*.mjs`. A test that shows a bug: don't fix the code; mark it `{ skip: 'BUG: …' }` and list it under "Bugs found" in the PR.

Run `npm ci`, then `npm test`, `npm run typecheck` and `npm run lint`. All must pass.

Then: branch `test/lib-units-259` from `docs/overnight-lanes`, commit, push, open a ready (not draft) PR against `main` with the template in `.github/pull_request_template.md`, `Closes #259`, the line "Merge #255 and the overnight docs PR first.", and the real `npm test` output under Evidence. Never merge.
