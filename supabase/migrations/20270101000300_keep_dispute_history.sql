-- A payment that was ever disputed keeps its event (#543, part of #98).
--
-- The delete block only looked at what a debt is now. Disputed, then cancelled, left nothing owed, so the
-- host could delete the event and the debt and its history went with it. Now any 'disputed' row in
-- obligation_events refuses the delete too. The @wya.test exemption is unchanged from 20261209000500.
--
-- event_delete_block lets the host's app say why before asking. It has to be a function: the host can't
-- read debts or history between two guests. Safe to re-run.

create or replace function private.event_delete_block(p_event_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.obligations o
                 join public.obligation_events e on e.obligation_id = o.id
                 where o.event_id = p_event_id and e.event = 'disputed') then 'disputed'
    when exists (select 1 from public.obligations o
                 where o.event_id = p_event_id and o.status in ('owed', 'excuse_pending', 'paid', 'disputed')) then 'money'
  end;
$$;
revoke execute on function private.event_delete_block(uuid) from public, anon, authenticated;

create or replace function private.block_event_delete_with_money()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.event_delete_block(old.id) is not null
     and not (coalesce((select c.test_mode from private.wallet_config c limit 1), false)
              and coalesce((select u.email from auth.users u where u.id = old.host_id), '') like '%@wya.test') then
    raise exception 'This event has payments on it, so it can''t be deleted. Everyone keeps their record of what was paid.'
      using errcode = 'P0001', hint = 'has_money';
  end if;
  return old;
end;
$$;
revoke execute on function private.block_event_delete_with_money() from public, anon, authenticated;

-- 'disputed', 'money' or null. Null for anyone but the host.
create or replace function public.event_delete_block(p_event_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select private.event_delete_block(p_event_id)
  where exists (select 1 from public.events where id = p_event_id and host_id = (select auth.uid()));
$$;
revoke execute on function public.event_delete_block(uuid) from public, anon;
grant execute on function public.event_delete_block(uuid) to authenticated;

notify pgrst, 'reload schema';
