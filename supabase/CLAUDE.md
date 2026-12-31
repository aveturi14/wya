# supabase/: notes for Claude

Read the root `CLAUDE.md` (stack and security model) and `AGENTS.md` (scope) first. This file holds the rules for the database, Edge Functions and the database tests.

## Migrations

- **Database changes = a new file in `supabase/migrations/`** (timestamp prefix, e.g. `20261011000000_name.sql`).
  - **Write migrations to be safe to re-run:** `if not exists`, `drop … if exists` before `create`, `on conflict do nothing`, `create or replace`.
  - Apply to `wya-dev` with the Supabase MCP `apply_migration` (its recorded versions don't match the file names, so `supabase db push` would try to re-run old files). Then add checks to `supabase/tests/rls_check.py` and run it.
  - **`src/lib/database.sql` is outdated**, kept for reference only. The migrations are the source of truth.
- Never change an applied migration's SQL; add a new file. A new `events` column also needs the column grant and `EVENT_COLUMNS` in `src/lib/events.ts`.

## send-emails (#100): off by default

Sends the queued emails through Gmail. Its Edge Function secrets, per project:

| Name | What |
|---|---|
| `EMAIL_SENDING` | the switch: only `on` sends |
| `SMTP_USER` | the Gmail address it sends from |
| `SMTP_PASSWORD` | that account's app password |
| `APP_URL` | the web app of that environment, used as the link in the email |

Without all four it claims nothing and answers 503 `sending_off`. Only the service role key can call it, and nothing calls it yet: the schedule isn't decided. A run that dies between a send and its mark sends that email again after 10 minutes.

## Tests

`rls_check.py` logs in as the seed accounts and refuses to run against anything but `wya-dev` or a local stack (`bash scripts/test-db.sh`, which CI runs too). It's safe to re-run: anything it changes, it restores or deletes. **Run it after every database change.**

The database tests need `WYA_TEST_PASSWORD` (see `.env.example`). Test scripts clear their own Activity items with `clear_test_notifications`.

- Confirm a migration is applied before trusting its checks: a missing column or function can make "can't do X" checks pass by accident. Use `h.refused()` in the Phase 8 tests, not `h.denied()`.
- `supabase/tests/phase8/run.py` imports every `test_*.py` in its folder and finds an item by its migration slug or function folder. Keep standalone scripts one level up.
- Standalone scripts one level up: `delete_account.py` (wya-dev or the local stack, throwaway accounts), and `code_only_account.py`, `email_queue.py`, `event_delete_money.py` (local stack only; the email one needs the local service key). `scripts/test-db.sh` runs them all in CI. Add a new script there too.
- Migrations applied with the MCP are not recorded in `private.wya_migrations`; `npm run db:status` may list them as missing, and `npm run db:migrate` re-applies them safely.
- The contracts in `docs/PHASE8.md` are what the tests check: change both together.
- Server secrets go in **Supabase Edge Function secrets** or EAS credentials (table in `docs/PHASE8.md` §3). **Never** in `EXPO_PUBLIC_*`, `app.json`, migrations, tests or git. `.env` is local and git-ignored: it may hold your own dev secrets (see `.env.example`), never prefixed `EXPO_PUBLIC_`. A function with a missing secret answers 503 `not_configured`.

## Gotchas

- Supabase auth triggers run with the auth service's `search_path`. **Always schema-qualify** (`public.profiles`) and set `search_path = ''` on `security definer` functions.
- In PL/pgSQL, `text[] || 'literal'` is a *malformed array literal*. Use `array_append`.
- Changing a function's `returns table (...)` columns needs `drop function` first (`create or replace` fails).
- **Storage only deletes files you can also see** (the select policy applies to deletes). That's why the album's select policy always lets uploaders see their own files. Deleting rows from `storage.objects` in SQL is blocked (it would orphan the real files).
- Storage policies see every bucket's rows, so never cast a path segment straight to `uuid` in a policy. Use `private.album_event(name)`, which returns null instead of erroring.
