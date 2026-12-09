-- Email queue (issue #187, part of #100): which Activity items become an email, and when one is still worth sending.
-- This only queues. Nothing is sent: a sender credential is needed first (owner action, #100 / #148).
--
-- One outbox row per notification (unique), so running a job twice can't queue or claim the same email twice.
-- Whether it is still due is checked again when it is claimed, so a payment report pauses the debtor's reminders,
-- "not received" resumes them, and confirmed, waived, cancelled or answered items drop out.
-- Email content is only: address, type, event title and the other person's name. No address, receipt or amount.
--
-- Safe to re-run.

alter table public.profiles add column if not exists email_reminders boolean not null default true;

create table if not exists private.email_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.notifications on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  attempts int not null default 0,
  sent_at timestamptz,
  skipped_at timestamptz,
  last_error text
);
create index if not exists email_outbox_open_idx on private.email_outbox (created_at) where sent_at is null and skipped_at is null;
revoke all on private.email_outbox from public, anon, authenticated;

-- The types that are worth an email
create or replace function private.email_type(p_type text)
returns boolean language sql immutable set search_path = '' as $$
  select p_type in ('rsvp_reminder', 'event_updated', 'event_cancelled', 'split_owed', 'payment_disputed',
                    'payment_claimed', 'collect_paid', 'collect_reminder');
$$;

-- Still worth sending right now? (Pause, resume and stop for payments live here.)
create or replace function private.email_due(n public.notifications)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when n.created_at < now() - interval '3 days' then false  -- never a backlog
    when n.type = 'event_cancelled' then true
    when n.type = 'event_updated' then n.event_id is not null and coalesce(n.data->'changes', '[]'::jsonb) ?| array['time', 'place']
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
    when n.type = 'collect_reminder' then exists (
      select 1 from public.obligations o
      where o.collection_id::text = n.data->>'collection_id'
        and ((o.guest_id = n.user_id and o.status in ('owed', 'disputed'))
          or (o.host_id = n.user_id and o.status = 'paid' and o.confirmed_at is null)))
    else false
  end;
$$;

-- Queue a row for every new Activity item that is email-worthy, unless the person opted out
create or replace function private.enqueue_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.email_type(new.type)
     and coalesce((select p.email_reminders from public.profiles p where p.id = new.user_id), false) then
    insert into private.email_outbox (notification_id, user_id) values (new.id, new.user_id)
    on conflict (notification_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists notifications_enqueue_email on public.notifications;
create trigger notifications_enqueue_email after insert on public.notifications
  for each row execute function private.enqueue_email();

-- What the sender calls: marks the rows it hands out, so a second run gets nothing new.
-- Retry after 10 minutes, at most 5 tries, at most 3 emails per person per hour.
create or replace function private.claim_emails(p_limit int default 20)
returns table (outbox_id uuid, to_email text, type text, event_title text, actor_name text)
language plpgsql security definer set search_path = '' as $$
begin
  -- Drop what is no longer due (opted out since, settled, answered, too old)
  update private.email_outbox o set skipped_at = now()
  from public.notifications n, public.profiles p
  where n.id = o.notification_id and p.id = o.user_id and o.sent_at is null and o.skipped_at is null
    and (not private.email_due(n) or not p.email_reminders);

  return query
  with cands as (
    select o.id, o.user_id, o.created_at,
           row_number() over (partition by o.user_id order by o.created_at, o.id) as rn
    from private.email_outbox o
    where o.sent_at is null and o.skipped_at is null and o.attempts < 5
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
  ), recent as (
    select o.user_id, count(*) as n from private.email_outbox o
    where o.claimed_at > now() - interval '1 hour' group by o.user_id
  ), picked as (
    select o.id from cands o left join recent r on r.user_id = o.user_id
    where coalesce(r.n, 0) + o.rn <= 3
    order by o.created_at limit greatest(least(p_limit, 50), 0)
  ), got as (
    update private.email_outbox o set claimed_at = now(), attempts = o.attempts + 1
    where o.id in (select id from picked)
      and o.sent_at is null and o.skipped_at is null  -- re-checked after waiting on a run at the same moment
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
    returning o.id, o.notification_id, o.user_id
  )
  select g.id, u.email::text, n.type, n.data->>'title', n.data->>'actor_name'
  from got g
  join public.notifications n on n.id = g.notification_id
  join auth.users u on u.id = g.user_id;
end;
$$;

create or replace function private.mark_email(p_id uuid, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update private.email_outbox
  set sent_at = case when p_error is null then now() end, last_error = left(p_error, 300)
  where id = p_id;
$$;

revoke execute on function private.email_type(text), private.email_due(public.notifications),
  private.enqueue_email(), private.claim_emails(int), private.mark_email(uuid, text) from public, anon, authenticated;

-- The sender is the service role, so these are the only doors in
create or replace function public.claim_emails(p_limit int default 20)
returns table (outbox_id uuid, to_email text, type text, event_title text, actor_name text)
language sql security definer set search_path = '' as $$ select * from private.claim_emails(p_limit); $$;
create or replace function public.mark_email(p_id uuid, p_error text default null)
returns void language sql security definer set search_path = '' as $$ select private.mark_email(p_id, p_error); $$;
revoke execute on function public.claim_emails(int), public.mark_email(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_emails(int), public.mark_email(uuid, text) to service_role;

-- The opt-out (a settings screen comes later)
create or replace function public.get_email_reminders()
returns boolean language sql stable security definer set search_path = '' as $$
  select email_reminders from public.profiles where id = (select auth.uid());
$$;
create or replace function public.set_email_reminders(p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  update public.profiles set email_reminders = coalesce(p_on, true) where id = (select auth.uid());
end;
$$;
revoke execute on function public.get_email_reminders(), public.set_email_reminders(boolean) from public, anon;
grant execute on function public.get_email_reminders(), public.set_email_reminders(boolean) to authenticated;

notify pgrst, 'reload schema';
