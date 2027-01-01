-- When an answer stops changing (#519, EVT-E24). Nobody can back out of sharing the cost
-- of something they're at:
--   * once the event has started, Going stays Going, and Maybe can only become Going
--   * once it's over, no answer changes. "Over" is check-in's rule: the end time, or 6 hours
--     after the start without one
-- An open event hasn't started until its time is set (#308). Someone who never answered can
-- still answer once, and a note can still be edited (the status stays the same).
-- Only for people changing their own row. Joining a collection still makes someone Going
-- (ROLE-D2), even after the event: that runs as the function's owner, not as 'authenticated',
-- which is why this function must stay security invoker.
-- Safe to re-run.

create or replace function private.rsvp_answer_closes()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  v_event public.events%rowtype;
begin
  if current_user <> 'authenticated' or old.status not in ('yes', 'maybe', 'no') or new.status is not distinct from old.status then
    return new;
  end if;
  select e.date, e.end_date, e.kind into v_event.date, v_event.end_date, v_event.kind
  from public.events e where e.id = old.event_id;
  if v_event.kind = 'open' then
    return new;
  end if;
  if now() > coalesce(v_event.end_date, v_event.date + interval '6 hours') then
    raise exception 'This event is over, so your answer can''t change.' using errcode = 'P0001', hint = 'event_over';
  end if;
  if now() >= v_event.date and (old.status = 'yes' or (old.status = 'maybe' and new.status = 'no')) then
    raise exception 'This event has started, so you can''t back out now. Talk to the host.' using errcode = 'P0001', hint = 'event_started';
  end if;
  return new;
end;
$$;
revoke execute on function private.rsvp_answer_closes() from public, anon, authenticated;

drop trigger if exists on_rsvp_answer_closes on public.rsvps;
create trigger on_rsvp_answer_closes before update of status on public.rsvps
  for each row execute function private.rsvp_answer_closes();
