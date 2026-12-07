-- PayID for bills and splits, confirmed by the recipient (issue #40, decision PAY-1).
--
-- "I've paid" sets status 'paid' with confirmed_at null: reported, waiting for the recipient.
-- confirm_received sets confirmed_at. dispute_payment ("Not received") already clears it and
-- puts the debt back to owed ('disputed'). Collections already worked this way.
-- A wallet payment (dev only) is on the ledger, so it needs no confirmation.
--
-- Safe to re-run.

create or replace function public.claim_paid(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'guest');
begin
  if v.status = 'paid' then return; end if;  -- a double tap, or two devices: already done
  if v.status not in ('owed', 'disputed') then raise exception 'Nothing to pay here' using errcode = 'P0001'; end if;
  update public.obligations set status = 'paid', paid_at = now(), paid_via = 'payid', confirmed_at = null
  where id = v.id and status in ('owed', 'disputed');
end;
$$;

create or replace function public.confirm_received(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'host');
begin
  -- Lock the row, so a "Not received" on another device can't slip in between check and update
  select * into v from public.obligations where id = v.id for update;
  if v.status <> 'paid' then
    raise exception 'They haven''t said they''ve paid yet' using errcode = 'P0001', hint = 'not_claimed';
  end if;
  if v.confirmed_at is not null or v.paid_via = 'wallet' then return; end if;
  update public.obligations set confirmed_at = now() where id = v.id;
  if v.kind = 'collect' then
    perform private.notify_collection(v.collection_id, array[v.guest_id], 'collect_confirmed', v.host_id,
      jsonb_build_object('obligation_id', v.id));
    perform private.check_collection_funding(v.collection_id);
  end if;
end;
$$;
