-- Who has answered a new date, and reminding the rest (#581, part 3 of 3).
-- rsvps.reanswered_for is the event's date when someone last answered "Still coming?". The host's count is
-- these against answered_for. Read like the rest of the row, and written by nobody, as with answered_for.
-- Otherwise rsvp_answers_date is as in 20270104000100. Safe to re-run.

alter table public.rsvps add column if not exists reanswered_for timestamptz;

create or replace function private.rsvp_answers_date()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status or coalesce(new.additional_details, '') = coalesce(old.additional_details, '') then
    if old.answered_for is not null then
      new.reanswered_for := (select e.date from public.events e where e.id = new.event_id);
    end if;
    new.answered_for := null;
  end if;
  return new;
end;
$$;
revoke execute on function private.rsvp_answers_date() from public, anon, authenticated;

-- The host's Remind beside that count. p_user_ids are the people the host was shown, since only the app knows
-- whether a date is another day where they are; anyone with nothing to answer is left out here.
-- Each gets their own note about the new date again, so Activity, its Answer button and the email work as before.
create or replace function public.remind_new_date(p_event_id uuid, p_user_ids uuid[])
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events%rowtype;
  v_n int;
begin
  select * into v_event from public.events where id = p_event_id;
  if (select auth.uid()) is null or v_event.id is null or v_event.host_id <> (select auth.uid()) then
    raise exception 'Only the host can send reminders' using errcode = '42501';
  end if;
  if v_event.kind <> 'fixed' or v_event.date <= now() then return 0; end if;
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select r.user_id, 'event_updated', p_event_id, v_event.host_id,
         n.data || jsonb_build_object('title', v_event.title, 'changes', jsonb_build_array('time'), 'reminder', true)
  from public.rsvps r
  cross join lateral (
    select l.data from public.notifications l
    where l.user_id = r.user_id and l.event_id = p_event_id and l.type = 'event_updated' and l.data ? 'date'
    order by l.created_at desc limit 1
  ) n
  where r.event_id = p_event_id and r.user_id = any (p_user_ids)
    and r.status in ('yes', 'maybe') and r.answered_for <> v_event.date;
  get diagnostics v_n = row_count;
  -- After, so reminding nobody doesn't use it up; over the limit, nothing above is saved
  if v_n > 0 then perform private.hit_rate_limit('remind_date:' || p_event_id, 1, interval '12 hours'); end if;
  return v_n;
end;
$$;
revoke execute on function public.remind_new_date(uuid, uuid[]) from public, anon;
grant execute on function public.remind_new_date(uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';
