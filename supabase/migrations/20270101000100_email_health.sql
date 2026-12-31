-- Email health (#534, part of #100): one read-only look at whether reminder emails are going.
--   select jsonb_pretty(private.email_health());      (Supabase SQL Editor; supabase/CLAUDE.md says what to do)
-- Totals and fixed codes only: never an address, name, title, id or setting's value.
--
-- The timer now also notes each request's id, so its HTTP answers can be told from anything else using pg_net.
-- Otherwise call_send_emails is as in 20261231000100.
--
-- Safe to re-run.

create table if not exists private.email_timer_requests (
  request_id bigint primary key,
  requested_at timestamptz not null default now()
);
revoke all on private.email_timer_requests from public, anon, authenticated, service_role;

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

  delete from private.email_timer_requests where requested_at < now() - interval '1 day';
  -- the id is how email_health finds this job's answers among pg_net's
  insert into private.email_timer_requests (request_id)
  select net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wya-webhook-secret', v_secret),
    timeout_milliseconds := 150000  -- a whole batch; the default 2 seconds would give up early
  )
  on conflict (request_id) do update set requested_at = now();
end;
$$;
revoke execute on function private.call_send_emails() from public, anon, authenticated, service_role;

-- The verdict is the first rule that matches:
--   off      a Vault setting is missing, or the timer's latest answer was "sending_off"
--   failing  the job's last run failed, or its latest answer was not 200,
--            or an email failed in the last 24 hours and none has gone since
--   stuck    an email could go now, was queued over 90 minutes ago, and none has been picked up for 90 minutes
--            (90, so someone held back by the 3 an hour cap doesn't count)
--   ok       anything else, a quiet queue included
create or replace function private.email_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_url_set boolean := exists (select 1 from vault.decrypted_secrets where name = 'send_emails_url' and coalesce(decrypted_secret, '') <> '');
  v_secret_set boolean := exists (select 1 from vault.decrypted_secrets where name = 'send_emails_secret' and coalesce(decrypted_secret, '') <> '');
  v_run record;
  v_answer record;
  v_answers jsonb;
  v_now int; v_oldest timestamptz; v_retry int; v_given_up int; v_sent int; v_failed int; v_unsent boolean;
  v_picked timestamptz;
  v_failures jsonb;
  v_verdict text;
begin
  select d.status, d.start_time into v_run
  from cron.job_run_details d join cron.job j on j.jobid = d.jobid
  where j.jobname = 'wya-send-emails' order by d.start_time desc limit 1;

  select h.status_code as code, coalesce(h.content like '%"sending_off"%', false) as off into v_answer
  from private.email_timer_requests r join net._http_response h on h.id = r.request_id
  order by h.created desc, h.id desc limit 1;

  select coalesce(jsonb_object_agg(k, n), '{}') into v_answers from (
    select coalesce(h.status_code::text, 'no answer') as k, count(*) as n
    from private.email_timer_requests r join net._http_response h on h.id = r.request_id group by 1
  ) a;

  -- what claim_emails would hand out now: the same tests, the hourly cap included
  with cands as (
    select o.created_at, o.user_id, row_number() over (partition by o.user_id order by o.created_at, o.id) as rn
    from private.email_outbox o
    join public.notifications n on n.id = o.notification_id
    join public.profiles p on p.id = o.user_id
    where o.sent_at is null and o.skipped_at is null and o.attempts < 5
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
      and p.email_reminders and private.email_due(n)
  )
  select count(*), min(c.created_at) into v_now, v_oldest from cands c
  where c.rn + (select count(*) from private.email_outbox r
                where r.user_id = c.user_id and r.claimed_at > now() - interval '1 hour') <= 3;

  select count(*) filter (where o.sent_at is null and o.skipped_at is null and o.attempts between 1 and 4),
         count(*) filter (where o.sent_at is null and o.attempts >= 5),
         count(*) filter (where o.sent_at > now() - interval '24 hours'),
         count(*) filter (where o.sent_at is null and o.last_error is not null and o.claimed_at > now() - interval '24 hours'),
         max(o.claimed_at)
    into v_retry, v_given_up, v_sent, v_failed, v_picked
  from private.email_outbox o;

  v_unsent := exists (
    select 1 from private.email_outbox o
    where o.sent_at is null and o.last_error is not null and o.claimed_at > now() - interval '24 hours'
      and o.claimed_at > coalesce((select max(s.sent_at) from private.email_outbox s), '-infinity'));

  -- only the sender's fixed words and numbers get out; anything else is counted as "other"
  select coalesce(jsonb_object_agg(k, n), '{}') into v_failures from (
    select case when o.last_error ~ '^send_failed( [A-Z]{1,20})?( [0-9]{3})?$' then o.last_error else 'other' end as k, count(*) as n
    from private.email_outbox o
    where o.sent_at is null and o.last_error is not null and o.claimed_at > now() - interval '7 days'
    group by 1
  ) f;

  v_verdict := case
    when not (v_url_set and v_secret_set) or v_answer.off then 'off'
    when v_run.status = 'failed' or v_answer.code <> 200 or (v_answer.off is false and v_answer.code is null) or v_unsent then 'failing'
    when v_now > 0 and v_oldest < now() - interval '90 minutes'
      and coalesce(v_picked, '-infinity') < now() - interval '90 minutes' then 'stuck'
    else 'ok'
  end;

  return jsonb_build_object(
    'verdict', v_verdict,
    'vault_url_set', v_url_set,
    'vault_secret_set', v_secret_set,
    'job_last_run', v_run.start_time,
    'job_last_result', v_run.status,
    'waiting_now', v_now,
    'oldest_waiting_minutes', floor(extract(epoch from now() - v_oldest) / 60),
    'waiting_for_retry', v_retry,
    'given_up', v_given_up,
    'sent_24h', v_sent,
    'failed_24h', v_failed,
    'failures_7d', v_failures,
    -- pg_net keeps answers for a few hours only
    'timer_answers_recent', v_answers
  );
end;
$$;
revoke execute on function private.email_health() from public, anon, authenticated, service_role;
