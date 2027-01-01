-- An answer can't change once the event is over (#519, EVT-E24). "Over" is check-in's rule:
-- the end time, or 6 hours after the start without one. An open event isn't over until its
-- time is set (#308). Someone who never answered can still answer once, and a note can still
-- be edited (the status stays the same).
-- Only for people changing their own row. Joining a collection still makes someone Going
-- (ROLE-D2), even after the event: that runs as the function's owner, not as 'authenticated',
-- which is why this function must stay security invoker.
-- Safe to re-run.

create or replace function private.rsvp_event_over()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user = 'authenticated' and old.status in ('yes', 'maybe', 'no') and new.status is distinct from old.status
     and exists (select 1 from public.events e
                 where e.id = old.event_id and e.kind <> 'open'
                   and now() > coalesce(e.end_date, e.date + interval '6 hours')) then
    raise exception 'This event is over, so your answer can''t change.' using errcode = 'P0001', hint = 'event_over';
  end if;
  return new;
end;
$$;
revoke execute on function private.rsvp_event_over() from public, anon, authenticated;

drop trigger if exists on_rsvp_event_over on public.rsvps;
create trigger on_rsvp_event_over before update of status on public.rsvps
  for each row execute function private.rsvp_event_over();
