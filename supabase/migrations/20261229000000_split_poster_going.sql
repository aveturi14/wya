-- Only the host and Going guests can post a split (#457, ROLE-D3). With custom
-- shares, any guest on the event's bills could: Maybe, unanswered and declined too.
-- Checked here and not in private.create_split_core, because lock_receipt uses that
-- too, and any guest may be the payer of an itemised bill.
-- Safe to re-run.

create or replace function public.create_split(
  p_event_id uuid, p_description text, p_total_cents int,
  p_participants uuid[] default null, p_shares jsonb default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not exists (select 1 from public.events e where e.id = p_event_id and e.host_id = v_uid)
    and not exists (
      select 1 from public.rsvps r
      where r.event_id = p_event_id and r.user_id = v_uid and r.status = 'yes' and r.attended is not false
    ) then
    raise exception 'Only people going can split a bill on this event' using errcode = '42501';
  end if;
  return private.create_split_core(v_uid, p_event_id, p_description, p_total_cents,
                                   p_participants, p_shares, true);
end;
$$;
