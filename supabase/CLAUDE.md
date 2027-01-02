# supabase/: notes for Claude

Read the root `CLAUDE.md` (stack and security model) and `AGENTS.md` (scope) first. This file holds the rules for the database, Edge Functions and the database tests.

## Migrations

- **Database changes = a new file in `supabase/migrations/`** (timestamp prefix, e.g. `20261011000000_name.sql`).
  - **Write migrations to be safe to re-run:** `if not exists`, `drop … if exists` before `create`, `on conflict do nothing`, `create or replace`.
  - Apply to `wya-dev` with the Supabase MCP `apply_migration` (its recorded versions don't match the file names, so `supabase db push` would try to re-run old files). Then add checks to `supabase/tests/rls_check.py` and run it.
  - **Check it on staging after applying:** each function's `md5(prosrc)` matches the file, its grants (`proacl`) are right, and a `do` block that tries the new rule ends in `raise exception`, so nothing is saved.
  - **`src/lib/database.sql` is outdated**, kept for reference only. The migrations are the source of truth.
- Never change an applied migration's SQL; add a new file. A new `events` column also needs the column grant and `EVENT_COLUMNS` in `src/lib/events.ts`.

## send-emails (#100): off by default

Sends the queued emails through Gmail: reminders, and one to `SMTP_USER` itself for each report (#566). The database calls it every 10 minutes (cron job `wya-send-emails`, `private.call_send_emails`), and only when an email is waiting. Each run takes up to 10.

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

**Before switching on:** staging has test accounts with made-up addresses, which would bounce from the wya Gmail. Emails already waiting go out too: anything from the last 3 days that is still due (still unpaid, unanswered or unconfirmed, and the person hasn't opted out), at most 3 per person per hour, 5 tries each. Every waiting report email goes too, however old. Addresses on reserved test domains (`.test`, `.example`, `.invalid`, `.localhost`, `example.com`/`.org`/`.net`) are skipped.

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
| `stuck` | mail has waited 90 minutes and nothing has picked it up | is `job_last_run` recent? If not, re-run the timer migrations in order (`20261231000100`, `20270101000100`, `20270103000400`, `20270104000000`, then `20270104000100`, which have the newest `claim_emails` and `email_due`); if so, read the function's logs |

For `failing`, look at what it counted:

- `failures_7d` has `535` (`EAUTH`): wrong Gmail app password. Set `SMTP_PASSWORD` again.
- `failures_7d` has `550` or `454`: likely Gmail's daily limit (or, for one `550`, an address that doesn't exist). Wait a day; if it keeps happening, switch off.
- `timer_answers_recent` has `401`: the Vault's `send_emails_secret` differs from `EMAIL_CRON_SECRET`.
- it has `404`: the function isn't deployed (`bash scripts/deploy-functions.sh staging`), or `send_emails_url` is wrong.
- it has `no answer` or `500`: read the function's logs.

`timer_answers_recent` covers only the last few hours: pg_net drops its answers. Emails that used all 5 tries stay in `given_up`.

Off, or missing any of `SMTP_USER`, `SMTP_PASSWORD` or `APP_URL`, it claims nothing and answers 503 `sending_off`. A run that dies between a send and its mark sends that email again after 10 minutes.

## Reports (#400): review within 24 hours

Each report emails the team once, while sending is on. It carries no words, pictures or names, and an email that failed 5 times isn't tried again, so also look here (Dashboard → SQL Editor, **daily**, on production):

```sql
select r.id, r.created_at, r.kind, r.type, r.serious, r.reported_is_host, r.note, r.content, r.image_path,
       e.title as event, rp.full_name as reporter, ru.email as reporter_email,
       p.full_name as reported, u.email as reported_email, r.event_id, r.target_id, r.reporter_id, r.reported_id
from public.reports r
left join public.events e on e.id = r.event_id
left join public.profiles rp on rp.id = r.reporter_id
left join auth.users ru on ru.id = r.reporter_id
left join public.profiles p on p.id = r.reported_id
left join auth.users u on u.id = r.reported_id
where r.reviewed_at is null
order by r.serious desc, r.created_at;
```

`image_path` is a file in Storage: bucket `album` for a photo, `event-images` for a chat picture. The host never learns who reported, and hears nothing at all if `reported_is_host`.

Mark one reviewed:

```sql
update public.reports set reviewed_at = now() where id = '<report id>';
```

## auth-email (#541): off until switched on

Supabase Auth's Send Email hook. While it's on, Auth sends no email itself: `auth-email` checks wya's limits and sends through the wya Gmail, with 5 an hour per inbox for each kind (sign-in codes, password reset, password-setting code, and each side of an address change) and 500 a day in all. One account gets 10 password and address change requests a day. A sign-in code is only sent for a request `send-code` counted. Notices about a changed password or address have their own limit, 5 a day per inbox, outside the 500; over it they're skipped, and if the limit can't be checked they're sent. Invites from the dashboard are refused: wya has none. Addresses on reserved test domains (`@wya.test`, `example.com`) get no email, as it would bounce (#570); everything else answers the same, so sign in to those accounts with their password. Supabase's own limits (one a minute per address, and the project's hourly email cap) still apply.

Edge Function secrets, per project:

| Name | What |
|---|---|
| `SEND_EMAIL_HOOK_SECRET` | the hook's secret, `v1,whsec_…`, as the dashboard generates it. Missing or wrong refuses everyone |
| `SMTP_USER` | the Gmail address it sends from (same as send-emails) |
| `SMTP_PASSWORD` | that account's app password (same as send-emails) |

**Switch on**, staging first, then production:

1. Apply `20270101000200_auth_email_limits.sql`. Without it the hook sends but doesn't limit.
2. Check the function is deployed (`bash scripts/deploy-functions.sh staging --check-only`) and set `SMTP_USER` and `SMTP_PASSWORD`.
3. Dashboard → Authentication → Hooks → add the **Send Email** hook, type HTTPS, URL `https://<project-ref>.supabase.co/functions/v1/auth-email`. Generate the secret there, set it as `SEND_EMAIL_HOOK_SECRET`, and only then save the hook.

Leave the dashboard's SMTP settings and email templates as they are: they're what switching off goes back to.

**Check it:** with your own address, sign in with a code, change your email address and back, set a password, and use "Forgot password". The function's logs show fixed words and codes only.

**Switch off fast** if sign-in breaks: Dashboard → Authentication → Hooks → disable Send Email. Auth sends its own emails again at once; nothing needs deploying.

## Blocking an account from all of wya (#564)

Only the wya team, in the project's Dashboard → SQL Editor. Find the id under Authentication → Users.

```sql
select private.block_account('<user id>');    -- refuses sign-in and codes, ends sessions, refuses database requests at once
select private.unblock_account('<user id>');  -- they sign in again
```

Nothing of theirs is deleted: events, debts and payment history stay. A blocked person can't delete their own account, so do that for them if they ask. The dashboard's "Ban user" refuses the same things but leaves their sessions.

The ban is also checked by row-level security (Storage, and every table Realtime sends; a new one needs the "Blocked accounts get nothing" policy) and by `hooks.refuse_blocked` before every database request (`pgrst.db_pre_request` on `authenticator`). PostgREST has one such slot: add to that function rather than replacing it. **Switch that check off**, if it ever breaks the API:

```sql
alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
```

## Tests

`rls_check.py` logs in as the seed accounts and refuses to run against anything but `wya-dev` or a local stack (`bash scripts/test-db.sh`, which CI runs too). It's safe to re-run: anything it changes, it restores or deletes. **Run it after every database change.**

The database tests need `WYA_TEST_PASSWORD` (see `.env.example`). Test scripts clear their own Activity items with `clear_test_notifications`.

- Confirm a migration is applied before trusting its checks: a missing column or function can make "can't do X" checks pass by accident. Use `h.refused()` in the Phase 8 tests, not `h.denied()`.
- `supabase/tests/phase8/run.py` imports every `test_*.py` in its folder and finds an item by its migration slug or function folder. Keep standalone scripts one level up.
- Standalone scripts one level up: `delete_account.py` (wya-dev or the local stack, throwaway accounts), and `code_only_account.py`, `email_queue.py`, `email_timer.py`, `event_delete_money.py` (local stack only; `email_queue.py` needs the local service key and `psql`, `email_timer.py` needs `psql`). `scripts/test-db.sh` runs them all in CI. Add a new script there too.
- Migrations applied with the MCP are not recorded in `private.wya_migrations`; `npm run db:status` may list them as missing, and `npm run db:migrate` re-applies them safely.
- The contracts in `docs/PHASE8.md` are what the tests check: change both together.
- Server secrets go in **Supabase Edge Function secrets** or EAS credentials (table in `docs/PHASE8.md` §3). **Never** in `EXPO_PUBLIC_*`, `app.json`, migrations, tests or git. `.env` is local and git-ignored: it may hold your own dev secrets (see `.env.example`), never prefixed `EXPO_PUBLIC_`. A function with a missing secret answers 503 `not_configured`.

## Gotchas

- Supabase auth triggers run with the auth service's `search_path`. **Always schema-qualify** (`public.profiles`) and set `search_path = ''` on `security definer` functions.
- In PL/pgSQL, `text[] || 'literal'` is a *malformed array literal*. Use `array_append`.
- Changing a function's `returns table (...)` columns needs `drop function` first (`create or replace` fails).
- **Storage only deletes files you can also see** (the select policy applies to deletes). That's why the album's select policy lets uploaders see their own files even without access to the event, except someone the host removed from photos (#562): they can't see or delete them. So `delete-account` reads a person's photo rows with the service key. Deleting rows from `storage.objects` in SQL is blocked (it would orphan the real files).
- Storage policies see every bucket's rows, so never cast a path segment straight to `uuid` in a policy. Use `private.album_event(name)`, which returns null instead of erroring.
