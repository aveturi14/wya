-- #230: refuse a candidate that has passed, checked after waiting for any host edit. Safe to re-run.
create or replace function public.lock_event(p_event_id uuid, p_slot_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events%rowtype;
  v_slot public.event_slots%rowtype;
begin
  -- A concurrent edit can hold this row until the candidate has expired.
  select * into v_event from public.events where id = p_event_id for update;
  if (select auth.uid()) is null or v_event.id is null or v_event.host_id <> (select auth.uid()) then
    raise exception 'Only the host can lock in the time' using errcode = '42501';
  end if;
  if v_event.kind <> 'open' then
    raise exception 'The time is already locked in' using errcode = 'P0001', hint = 'not_open';
  end if;
  select * into v_slot from public.event_slots where id = p_slot_id and event_id = p_event_id;
  if v_slot.id is null then
    raise exception 'That time isn''t on this plan' using errcode = '22023';
  end if;
  if v_slot.starts_at <= clock_timestamp() then
    raise exception 'That time has passed. Choose a future time.' using errcode = '22023';
  end if;
  update public.events set date = v_slot.starts_at, end_date = v_slot.ends_at, kind = 'fixed' where id = p_event_id;
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select r.user_id, 'event_locked', p_event_id, v_event.host_id, jsonb_build_object(
    'title', v_event.title, 'starts_at', v_slot.starts_at,
    'actor_name', (select full_name from public.profiles where id = v_event.host_id))
  from public.rsvps r where r.event_id = p_event_id and r.status not in ('no', 'requested');
end;
$$;

notify pgrst, 'reload schema';
