-- A date change says the new and the old date, in Activity and in the email (#581, part 1 of 3).
-- wya stores no time zone, so update_event takes the host's as p_event.time_zone. It isn't a column: it goes
-- into the note, and the email writes both dates as the host sees them. Without it the email gives no date.
-- Also: people who said they can't go are told a new date, in Activity only.
-- An older app keeps working: it sends no time zone.
--
-- Everything not about dates is as in the newest definition of each function: update_event (20261207000400),
-- notify_event_change (20261017000700), email_due (20270102000000) and claim_emails (20270103000400).
--
-- Safe to re-run.

create or replace function public.update_event(p_event_id uuid, p_event jsonb, p_link jsonb, p_release_pledges boolean default false)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_cols text;
  v_rows int;
begin
  select string_agg(quote_ident(k), ',') into v_cols from jsonb_object_keys(p_event - 'id' - 'host_id' - 'time_zone') k;
  -- For notify_event_change, in this transaction only. A zone Postgres doesn't know is left out.
  perform set_config('wya.time_zone', coalesce((select z.name from pg_catalog.pg_timezone_names z where z.name = p_event->>'time_zone'), ''), true);
  execute format('update public.events set (%1$s) = (select %1$s from jsonb_populate_record(null::public.events, $1)) where id = $2', v_cols)
    using p_event, p_event_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'Only the host can edit this event' using errcode = '42501'; end if;
  perform public.set_invite_limits(p_event_id, (p_link->>'expires_at')::timestamptz, (p_link->>'max_uses')::int, (p_link->>'requires_approval')::boolean);
  if p_release_pledges then perform public.release_pledges(p_event_id); end if;
end;
$$;

create or replace function private.notify_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changes text[] := '{}';
  v_moved boolean := false;
  v_data jsonb;
begin
  if tg_op = 'DELETE' then
    insert into public.notifications (user_id, type, event_id, actor_id, data)
    select r.user_id, 'event_cancelled', old.id, old.host_id,
           jsonb_build_object('title', old.title, 'actor_name', (select full_name from public.profiles where id = old.host_id))
    from public.rsvps r where r.event_id = old.id and r.status not in ('no', 'requested');
    return old;
  end if;

  -- An open event's date is only its earliest candidate: moving it (adding times,
  -- or locking, which sends its own "It's on") isn't news
  if (new.date is distinct from old.date or new.end_date is distinct from old.end_date) and old.kind = 'fixed' and new.kind = 'fixed' then
    v_changes := array_append(v_changes, 'time');
    v_moved := new.date is distinct from old.date;
  end if;
  if new.address is distinct from old.address or new.venue_name is distinct from old.venue_name then v_changes := array_append(v_changes, 'place'); end if;
  if new.title is distinct from old.title then v_changes := array_append(v_changes, 'name'); end if;

  if array_length(v_changes, 1) > 0 then
    v_data := jsonb_build_object('title', new.title, 'changes', to_jsonb(v_changes), 'actor_name', (select full_name from public.profiles where id = new.host_id));
    if v_moved then
      v_data := v_data || jsonb_build_object('date', new.date, 'old_date', old.date, 'time_zone', nullif(current_setting('wya.time_zone', true), ''));
    end if;
    -- Someone who can't go hears only of a new start, which may suit them
    insert into public.notifications (user_id, type, event_id, actor_id, data)
    select r.user_id, 'event_updated', new.id, new.host_id,
           case when r.status = 'no' then v_data || '{"changes": ["time"]}' else v_data end
    from public.rsvps r where r.event_id = new.id and r.status <> 'requested' and (r.status <> 'no' or v_moved);
  end if;
  return new;
end;
$$;

create or replace function private.email_due(n public.notifications)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when n.created_at < now() - interval '3 days' then false  -- never a backlog
    when n.type = 'event_cancelled' then true
    -- Not someone who can't go (Activity tells them). Of several new dates, only the latest is worth an email.
    when n.type = 'event_updated' then coalesce(n.data->'changes', '[]'::jsonb) ?| array['time', 'place']
      and exists (select 1 from public.rsvps r where r.event_id = n.event_id and r.user_id = n.user_id and r.status not in ('no', 'requested'))
      and not (n.data ? 'date' and exists (
        select 1 from public.notifications later
        where later.user_id = n.user_id and later.event_id = n.event_id and later.type = 'event_updated'
          and later.data ? 'date' and later.created_at > n.created_at))
    when n.type = 'rsvp_reminder' then exists (
      select 1 from public.rsvps r where r.event_id = n.event_id and r.user_id = n.user_id and r.status in ('invited', 'maybe'))
    -- The debtor: only while it is outstanding (a report pauses it, "not received" brings it back)
    when n.type in ('split_owed', 'payment_disputed') then exists (
      select 1 from public.obligations o
      where o.id::text = n.data->>'obligation_id' and o.guest_id = n.user_id and o.status in ('owed', 'disputed'))
    -- The person owed: a task while a report waits for them
    when n.type in ('payment_claimed', 'collect_paid') then exists (
      select 1 from public.obligations o
      where o.id::text = n.data->>'obligation_id' and o.host_id = n.user_id and o.status = 'paid' and o.confirmed_at is null)
    -- Unless it was sent back, or cancelled so it's due back, since
    when n.type = 'collect_refund_refused' then exists (
      select 1 from public.obligations o
      where o.id::text = n.data->>'obligation_id' and o.guest_id = n.user_id
        and o.refund_refused_at is not null and o.refunded_at is null)
    when n.type = 'collect_reminder' then exists (
      select 1 from public.obligations o
      where o.collection_id::text = n.data->>'collection_id'
        and ((o.guest_id = n.user_id and o.status in ('owed', 'disputed'))
          or (o.host_id = n.user_id and o.status = 'paid' and o.confirmed_at is null)))
    else false
  end;
$$;

-- "Sat 20 Feb, 7:00 PM" in the host's time zone; null without one, or for a date that can't be written out
-- (the API takes any timestamp), so one odd event never stops everyone's emails
create or replace function private.host_time(p_at text, p_zone text)
returns text language plpgsql stable set search_path = '' as $$
begin
  return to_char(p_at::timestamptz at time zone p_zone, 'Dy FMDD Mon, FMHH12:MI AM');
exception when data_exception then
  return null;
end;
$$;
revoke execute on function private.host_time(text, text) from public, anon, authenticated;

-- The return columns change, so both are dropped first
drop function if exists public.claim_emails(int);
drop function if exists private.claim_emails(int);

create function private.claim_emails(p_limit int default 20)
returns table (outbox_id uuid, to_email text, type text, event_title text, actor_name text,
               event_id uuid, obligation_id text, collection_id text, obligation_kind text,
               report_id uuid, report_kind text, report_type text, serious boolean, about_host boolean,
               moved_to text, moved_from text, place_changed boolean, answer text)
language plpgsql security definer set search_path = '' as $$
begin
  -- Drop what is no longer due (opted out since, settled, answered, too old)
  update private.email_outbox o set skipped_at = now()
  from public.notifications n, public.profiles p
  where n.id = o.notification_id and p.id = o.user_id and o.sent_at is null and o.skipped_at is null
    and (not private.email_due(n) or not p.email_reminders);
  update private.email_outbox o set skipped_at = now()
  from auth.users u
  where u.id = o.user_id and o.sent_at is null and o.skipped_at is null and private.reserved_email(u.email);

  return query
  with cands as (
    select o.id, o.user_id, o.created_at, o.report_id,
           row_number() over (partition by o.user_id order by o.created_at, o.id) as rn
    from private.email_outbox o
    where o.sent_at is null and o.skipped_at is null and o.attempts < 5
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
  ), recent as (
    select o.user_id, count(*) as n from private.email_outbox o
    where o.claimed_at > now() - interval '1 hour' group by o.user_id
  ), picked as (
    select o.id from cands o left join recent r on r.user_id = o.user_id
    where o.report_id is not null or coalesce(r.n, 0) + o.rn <= 3  -- the cap is per person, not for the team
    order by o.created_at limit greatest(least(p_limit, 50), 0)
  ), got as (
    update private.email_outbox o set claimed_at = now(), attempts = o.attempts + 1
    where o.id in (select id from picked)
      and o.sent_at is null and o.skipped_at is null  -- re-checked after waiting on a run at the same moment
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
    returning o.id, o.notification_id, o.user_id, o.report_id
  )
  -- A report row has no address: the sender writes to the team's own Gmail
  select g.id, u.email::text, coalesce(n.type, 'report'), n.data->>'title', n.data->>'actor_name',
         n.event_id, n.data->>'obligation_id', n.data->>'collection_id', n.data->>'kind',
         rep.id, rep.kind, rep.type, rep.serious, rep.reported_is_host,
         private.host_time(n.data->>'date', n.data->>'time_zone'), private.host_time(n.data->>'old_date', n.data->>'time_zone'),
         n.data->'changes' ? 'place',
         (select r.status from public.rsvps r where r.event_id = n.event_id and r.user_id = n.user_id)
  from got g
  left join public.notifications n on n.id = g.notification_id
  left join auth.users u on u.id = g.user_id
  left join public.reports rep on rep.id = g.report_id;
end;
$$;

revoke execute on function private.claim_emails(int) from public, anon, authenticated;

create function public.claim_emails(p_limit int default 20)
returns table (outbox_id uuid, to_email text, type text, event_title text, actor_name text,
               event_id uuid, obligation_id text, collection_id text, obligation_kind text,
               report_id uuid, report_kind text, report_type text, serious boolean, about_host boolean,
               moved_to text, moved_from text, place_changed boolean, answer text)
language sql security definer set search_path = '' as $$ select * from private.claim_emails(p_limit); $$;
revoke execute on function public.claim_emails(int) from public, anon, authenticated;
grant execute on function public.claim_emails(int) to service_role;

notify pgrst, 'reload schema';
