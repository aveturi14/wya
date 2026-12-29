-- A claimer who is removed or marked absent no longer blocks a bill for good
-- (#472, BILL-E36). They can't confirm, and a split can't include them, so their
-- ticks come off bills still being claimed. Their lines become unclaimed, and
-- anyone whose share moves has to confirm again, so nobody is charged for
-- something they didn't agree to. Locked bills stay as they are until reopened.
-- Safe to re-run.

create or replace function private.drop_gone_claimers(p_event_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.receipt_confirmations c using public.receipts r
  where r.id = c.receipt_id and r.event_id = p_event_id and r.status = 'claiming'
    and c.user_id <> r.payer_id and not private.is_going(p_event_id, c.user_id);
  delete from public.receipt_claims c using public.receipts r
  where r.id = c.receipt_id and r.event_id = p_event_id and r.status = 'claiming'
    and c.user_id <> r.payer_id and not private.is_going(p_event_id, c.user_id);
end;
$$;
revoke execute on function private.drop_gone_claimers(uuid) from public, anon, authenticated;

create or replace function private.drop_gone_claimers_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.drop_gone_claimers(old.event_id);
  else
    perform private.drop_gone_claimers(new.event_id);
  end if;
  return null;
end;
$$;
revoke execute on function private.drop_gone_claimers_trigger() from public, anon, authenticated;

drop trigger if exists rsvps_drop_gone_claimers on public.rsvps;
create trigger rsvps_drop_gone_claimers after delete or update of status, attended on public.rsvps
  for each row execute function private.drop_gone_claimers_trigger();

-- Reopened bills: the person may have left while it was locked
drop trigger if exists receipts_drop_gone_claimers on public.receipts;
create trigger receipts_drop_gone_claimers after update of status on public.receipts
  for each row when (new.status = 'claiming') execute function private.drop_gone_claimers_trigger();

-- Bills already stuck
select private.drop_gone_claimers(event_id) from (select distinct event_id from public.receipts where status = 'claiming') r;
