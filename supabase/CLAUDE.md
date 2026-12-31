# supabase/: notes for Claude

Read the root `CLAUDE.md` (stack and security model) and `AGENTS.md` (scope) first. This file holds the rules for the database, Edge Functions and the database tests.

## Migrations

- **Database changes = a new file in `supabase/migrations/`** (timestamp prefix, e.g. `20261011000000_name.sql`).
  - **Write migrations to be safe to re-run:** `if not exists`, `drop … if exists` before `create`, `on conflict do nothing`, `create or replace`.
  - Apply to `wya-dev` with the Supabase MCP `apply_migration` (its recorded versions don't match the file names, so `supabase db push` would try to re-run old files). Then add checks to `supabase/tests/rls_check.py` and run it.
  - **`src/lib/database.sql` is outdated**, kept for reference only. The migrations are the source of truth.
- Never change an applied migration's SQL; add a new file. A new `events` column also needs the column grant and `EVENT_COLUMNS` in `src/lib/events.ts`.

## send-emails (#100): off by default

Sends the queued emails through Gmail. The database calls it every 10 minutes (cron job `wya-send-emails`, `private.call_send_emails`), and only when an email is waiting. Each run takes up to 10.

Edge Function secrets, per project:

| Name | What |
|---|---|
| `EMAIL_SENDING` | the switch: only `on` sends |
| `EMAIL_CRON_SECRET` | the only thing that lets a caller in (`x-wya-webhook-secret` header). Make one per project: `openssl rand -hex 32` |
| `SMTP_USER` | the Gmail address it sends from |
| `SMTP_PASSWORD` | that account's app password |
| `APP_URL` | the web app of that environment, used for the link in the email |

Vault entries, per project (Dashboard → SQL Editor, never in a migration or git):

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-emails', 'send_emails_url');
select vault.create_secret('<the EMAIL_CRON_SECRET value>', 'send_emails_secret');
```

**Before switching on:** staging has test accounts with made-up addresses, which would bounce from the wya Gmail. Emails already waiting go out too: anything from the last 3 days that is still due (still unpaid, unanswered or unconfirmed, and the person hasn't opted out), at most 3 per person per hour, 5 tries each.

**Switch on**, after the migration and the function are there:

1. Set `EMAIL_CRON_SECRET`, `SMTP_USER`, `SMTP_PASSWORD` and `APP_URL` (`npx supabase secrets set NAME=value --project-ref <ref>`, or the dashboard).
2. Add the two Vault entries.
3. Last, set `EMAIL_SENDING=on`.

**Switch off fast:** `npx supabase secrets unset EMAIL_SENDING --project-ref <ref>`. Nothing more is claimed; the timer gets a harmless 503. To stop the calls as well: `delete from vault.secrets where name like 'send_emails%';`.

**Is it working?** Run this in the SQL Editor after switching on (wait 10 minutes for the first run), then weekly in the beta:

```sql
select jsonb_pretty(private.email_health());
```

| `verdict` | Means | Do |
|---|---|---|
| `off` | a Vault entry is missing, or the function says sending is off | nothing, unless it should be on: check the two `vault_*_set` lines, then the function secrets |
| `ok` | nothing looks wrong; a quiet queue is `ok`, and so is a switched-off project with nothing waiting | nothing |
| `failing` | the job or its request failed, or mail failed and none has gone since | see below |
| `stuck` | mail has waited 90 minutes and nothing has picked it up | is `job_last_run` recent? If not, re-run the timer migration; if so, read the function's logs |

For `failing`, look at what it counted:

- `failures_7d` has `535` (`EAUTH`): wrong Gmail app password. Set `SMTP_PASSWORD` again.
- `failures_7d` has `550` or `454`: likely Gmail's daily limit (or, for one `550`, an address that doesn't exist). Wait a day; if it keeps happening, switch off.
- `timer_answers_recent` has `401`: the Vault's `send_emails_secret` differs from `EMAIL_CRON_SECRET`.
- it has `404`: the function isn't deployed (`bash scripts/deploy-functions.sh staging`), or `send_emails_url` is wrong.
- it has `no answer` or `500`: read the function's logs.

`timer_answers_recent` covers only the last few hours: pg_net drops its answers. Emails that used all 5 tries stay in `given_up`.

Off, or missing any of `SMTP_USER`, `SMTP_PASSWORD` or `APP_URL`, it claims nothing and answers 503 `sending_off`. A run that dies between a send and its mark sends that email again after 10 minutes.

## Tests

`rls_check.py` logs in as the seed accounts and refuses to run against anything but `wya-dev` or a local stack (`bash scripts/test-db.sh`, which CI runs too). It's safe to re-run: anything it changes, it restores or deletes. **Run it after every database change.**

The database tests need `WYA_TEST_PASSWORD` (see `.env.example`). Test scripts clear their own Activity items with `clear_test_notifications`.

- Confirm a migration is applied before trusting its checks: a missing column or function can make "can't do X" checks pass by accident. Use `h.refused()` in the Phase 8 tests, not `h.denied()`.
- `supabase/tests/phase8/run.py` imports every `test_*.py` in its folder and finds an item by its migration slug or function folder. Keep standalone scripts one level up.
- Standalone scripts one level up: `delete_account.py` (wya-dev or the local stack, throwaway accounts), and `code_only_account.py`, `email_queue.py`, `email_timer.py`, `event_delete_money.py` (local stack only; `email_queue.py` needs the local service key, `email_timer.py` needs `psql`). `scripts/test-db.sh` runs them all in CI. Add a new script there too.
- Migrations applied with the MCP are not recorded in `private.wya_migrations`; `npm run db:status` may list them as missing, and `npm run db:migrate` re-applies them safely.
- The contracts in `docs/PHASE8.md` are what the tests check: change both together.
- Server secrets go in **Supabase Edge Function secrets** or EAS credentials (table in `docs/PHASE8.md` §3). **Never** in `EXPO_PUBLIC_*`, `app.json`, migrations, tests or git. `.env` is local and git-ignored: it may hold your own dev secrets (see `.env.example`), never prefixed `EXPO_PUBLIC_`. A function with a missing secret answers 503 `not_configured`.

## Gotchas

- Supabase auth triggers run with the auth service's `search_path`. **Always schema-qualify** (`public.profiles`) and set `search_path = ''` on `security definer` functions.
- In PL/pgSQL, `text[] || 'literal'` is a *malformed array literal*. Use `array_append`.
- Changing a function's `returns table (...)` columns needs `drop function` first (`create or replace` fails).
- **Storage only deletes files you can also see** (the select policy applies to deletes). That's why the album's select policy always lets uploaders see their own files. Deleting rows from `storage.objects` in SQL is blocked (it would orphan the real files).
- Storage policies see every bucket's rows, so never cast a path segment straight to `uuid` in a policy. Use `private.album_event(name)`, which returns null instead of erroring.
