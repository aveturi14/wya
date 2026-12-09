-- An event with money on it can't be deleted (issue #186, part of #98 and #41).
--
-- Deleting an event cascaded to its collections, debts and payment history, so a host could wipe the
-- record of a confirmed payment. Now the delete is refused while any debt on the event is outstanding,
-- reported or confirmed. Once every debt is waived (a cancelled bill or collection), it can go.
--
-- Dev only: the test suites delete events that still have debts (their clean-up relies on it). That is allowed
-- when wallet test mode is on AND the host is a @wya.test account; production has neither.
--
-- Safe to re-run.

create or replace function private.block_event_delete_with_money()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.obligations o
             where o.event_id = old.id and o.status in ('owed', 'excuse_pending', 'paid', 'disputed'))
     and not (coalesce((select c.test_mode from private.wallet_config c limit 1), false)
              and coalesce((select u.email from auth.users u where u.id = old.host_id), '') like '%@wya.test') then
    raise exception 'This event has payments on it, so it can''t be deleted. Everyone keeps their record of what was paid.'
      using errcode = 'P0001', hint = 'has_money';
  end if;
  return old;
end;
$$;
revoke execute on function private.block_event_delete_with_money() from public, anon, authenticated;

drop trigger if exists events_block_delete_with_money on public.events;
create trigger events_block_delete_with_money before delete on public.events
  for each row execute function private.block_event_delete_with_money();
