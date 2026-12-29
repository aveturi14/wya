-- #471: "Not received" can't clear a refund request and make the share owed again.
-- Safe to re-run. Keeps the existing RPC signature and permissions.
create or replace function public.dispute_payment(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'host');
begin
  -- Re-read after locking: another device may have confirmed while this request waited.
  select * into v from public.obligations where id = v.id for update;
  if v.status <> 'paid' then raise exception 'Only a payment marked as paid can be disputed' using errcode = 'P0001'; end if;
  if v.paid_via = 'wallet' then
    raise exception 'This was paid from their wya wallet, so it''s already in yours' using errcode = 'P0001', hint = 'wallet_paid';
  end if;
  if v.kind = 'collect' and v.refunded_at is not null then
    raise exception 'You''ve already refunded this one' using errcode = 'P0001', hint = 'already_refunded';
  end if;
  if v.refund_requested_at is not null then
    raise exception 'This one is waiting for a refund' using errcode = 'P0001', hint = 'refund_requested';
  end if;
  if v.confirmed_at is not null then
    raise exception 'This payment has already been confirmed' using errcode = 'P0001', hint = 'payment_confirmed';
  end if;
  update public.obligations set status = 'disputed', paid_at = null, confirmed_at = null
  where id = v.id;
  if v.kind = 'collect' then
    perform private.check_collection_funding(v.collection_id);
  end if;
end;
$$;

notify pgrst, 'reload schema';
