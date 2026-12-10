-- #233: a waiver must re-check the debt after an in-flight payment settles. Safe to re-run.
create or replace function public.waive_obligation(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'host');
begin
  -- Confirmation and disputes take this same lock before checking the current state.
  select * into v from public.obligations where id = v.id for update;
  if v.kind = 'collect' then
    raise exception 'Cancel the collection, or mark the share refunded, instead' using errcode = 'P0001', hint = 'collect_not_waivable';
  end if;
  if v.status not in ('owed', 'excuse_pending', 'disputed') then raise exception 'This is already settled' using errcode = 'P0001'; end if;
  update public.obligations set status = 'waived', resolved_at = now() where id = v.id;
end;
$$;

notify pgrst, 'reload schema';
