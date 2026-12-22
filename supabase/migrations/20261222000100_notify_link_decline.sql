-- #351: tell the host when someone says "Can't go" without an account (owner, 2026-12-22).
--
-- The same Activity item as a signed-in Can't go (type 'rsvp', status 'no'), with no actor. The note
-- stays on the guest list. 'rsvp' is not an email type, so nothing is emailed. A trigger, so
-- decline_invite is unchanged and the visitor still gets nothing back. Re-runnable.

create or replace function private.notify_link_decline()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, event_id, data)
  select e.host_id, 'rsvp', e.id,
         jsonb_build_object('title', e.title, 'status', 'no', 'actor_name', new.name)
  from public.events e where e.id = new.event_id;
  return new;
exception when others then
  -- The answer matters more than the notice: keep the decline
  raise warning 'link decline notification failed: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function private.notify_link_decline() from public, anon, authenticated;

drop trigger if exists on_link_decline_notify on public.link_declines;
create trigger on_link_decline_notify after insert on public.link_declines
  for each row execute function private.notify_link_decline();
