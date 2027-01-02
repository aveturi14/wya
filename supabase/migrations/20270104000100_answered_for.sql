-- "Still coming?" after a date change (#581, part 2 of 3).
-- rsvps.answered_for is the start a Going or Maybe answer was given for, kept from the first move until the
-- person answers again. Null: their answer is for the date as it is. The app asks if the two are another day,
-- or an hour or more, apart. Nobody's answer changes until they change it.
-- Read like the rest of the row (your own, or as the host). Nobody can write it: update is granted per column.
--
-- Otherwise as in the newest definition of both functions, notify_event_change and email_due (20270104000000).
-- Safe to re-run.

alter table public.rsvps add column if not exists answered_for timestamptz;

-- Any answer settles it, the same one again included ("Still in"). Saving a note sends the answer along, and
-- isn't one. Joining a collection makes someone Going, which is an answer too.
create or replace function private.rsvp_answers_date()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status or coalesce(new.additional_details, '') = coalesce(old.additional_details, '') then
    new.answered_for := null;
  end if;
  return new;
end;
$$;
revoke execute on function private.rsvp_answers_date() from public, anon, authenticated;

drop trigger if exists on_rsvp_answers_date on public.rsvps;
create trigger on_rsvp_answers_date before update of status on public.rsvps
  for each row execute function private.rsvp_answers_date();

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
      -- Kept over several moves, so the question is always about the date they said yes to
      update public.rsvps set answered_for = old.date
      where event_id = new.id and status in ('yes', 'maybe') and answered_for is null;
    end if;
    -- Someone who can't go hears only of a new start, which may suit them
    insert into public.notifications (user_id, type, event_id, actor_id, data)
    select r.user_id, 'event_updated', new.id, new.host_id,
           v_data || case
             when r.status = 'no' then '{"changes": ["time"]}'
             -- "Was" is the date they answered for, unless it has moved back to that
             when v_moved and r.status in ('yes', 'maybe') and r.answered_for <> new.date then jsonb_build_object('old_date', r.answered_for)
             else '{}' end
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
    -- Not someone who can't go (Activity tells them), or who has answered the new date. Of several new dates, only the latest is worth an email.
    when n.type = 'event_updated' then coalesce(n.data->'changes', '[]'::jsonb) ?| array['time', 'place']
      and exists (select 1 from public.rsvps r where r.event_id = n.event_id and r.user_id = n.user_id and r.status not in ('no', 'requested')
        and (r.status = 'invited' or r.answered_for is not null or not n.data ? 'date'))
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

notify pgrst, 'reload schema';
