-- Email timer (#531, part of #100): every 10 minutes, ask send-emails to work through the queue.
--
-- It does nothing until two Vault entries exist, added by hand per project (supabase/CLAUDE.md):
--   send_emails_url     the function's address
--   send_emails_secret  the same value as its EMAIL_CRON_SECRET
-- Neither is created here: no address or secret belongs in git.
--
-- pg_net keeps the request, header included, in net.http_request_queue until it is sent. Supabase grants that
-- schema to anon and authenticated, and the migration role can't revoke it. They can't log in, and the API
-- doesn't expose `net` (checked in email_timer.py).
--
-- Safe to re-run.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function private.call_send_emails()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'send_emails_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'send_emails_secret');
begin
  if coalesce(v_url, '') = '' or coalesce(v_secret, '') = '' then return; end if;
  -- Nothing waiting, no request. Caps are claim_emails' job; this only asks whether anything could go.
  if not exists (
    select 1 from private.email_outbox o
    join public.notifications n on n.id = o.notification_id
    join public.profiles p on p.id = o.user_id
    where o.sent_at is null and o.skipped_at is null and o.attempts < 5
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
      and p.email_reminders and private.email_due(n)
  ) then return; end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wya-webhook-secret', v_secret),
    timeout_milliseconds := 150000  -- a whole batch; the default 2 seconds would give up early
  );
end;
$$;
revoke execute on function private.call_send_emails() from public, anon, authenticated, service_role;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'wya-send-emails';
  perform cron.schedule('wya-send-emails', '*/10 * * * *', 'select private.call_send_emails()');
end $$;
