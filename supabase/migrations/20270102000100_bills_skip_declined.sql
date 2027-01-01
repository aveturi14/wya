-- Don't ask people who said Can't go to claim a bill (#518, SYS-E15). They get no
-- receipt_to_claim alert and the bill isn't in Home's "Needs you", but they can still
-- open it from the event and pick items. People who haven't answered are still asked.
-- Otherwise unchanged from 20261019000000_bills_everyone_album_anytime.sql (send_receipt)
-- and 20261017001000_receipts.sql (get_my_open_receipts).
-- Safe to re-run.

create or replace function public.send_receipt(p_receipt_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_receipt public.receipts%rowtype;
  v_items bigint;
  v_lines bigint;
  v_n int;
  v_title text;
  v_payer text;
begin
  v_receipt := private.receipt_for_payer(p_receipt_id, array['draft']);
  select coalesce(sum(amount_cents) filter (where kind = 'item'), 0), coalesce(sum(amount_cents), 0),
         count(*) filter (where kind = 'item')
    into v_items, v_lines, v_n
  from public.receipt_items where receipt_id = p_receipt_id;
  if v_n = 0 then
    raise exception 'Add at least one item' using errcode = '22023', hint = 'receipt_empty';
  end if;
  if v_receipt.printed_subtotal_cents is not null and v_items <> v_receipt.printed_subtotal_cents then
    raise exception 'The items add up to $%, but the receipt says $%. Check the lines.',
      to_char(v_items / 100.0, 'FM999,990.00'), to_char(v_receipt.printed_subtotal_cents / 100.0, 'FM999,990.00')
      using errcode = '22023', hint = 'receipt_unbalanced';
  end if;
  if v_lines <> v_receipt.total_cents then
    raise exception 'The lines add up to $%, but the total is $%. Check the lines.',
      to_char(v_lines / 100.0, 'FM999,990.00'), to_char(v_receipt.total_cents / 100.0, 'FM999,990.00')
      using errcode = '22023', hint = 'receipt_unbalanced';
  end if;
  if v_receipt.total_cents not between 1 and 1000000 then
    raise exception 'The total must be between $0.01 and $10,000' using errcode = '22023';
  end if;
  -- The payer must still be going (they could have been marked a no-show since)
  if not private.is_going(v_receipt.event_id, v_receipt.payer_id) then
    raise exception 'Only people on this event can split a bill here' using errcode = '42501';
  end if;

  -- No chat card: bills live in the event's Bills tab, so the chat stays for talking
  update public.receipts set status = 'claiming', updated_at = now() where id = p_receipt_id;

  select title into v_title from public.events where id = v_receipt.event_id;
  select full_name into v_payer from public.profiles where id = v_receipt.payer_id;
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select g.uid, 'receipt_to_claim', v_receipt.event_id, v_receipt.payer_id, jsonb_build_object(
    'title', v_title, 'actor_name', v_payer, 'description', v_receipt.description,
    'total_cents', v_receipt.total_cents, 'receipt_id', p_receipt_id)
  from private.bill_people(v_receipt.event_id) g
  where g.uid <> v_receipt.payer_id
    and not exists (select 1 from public.rsvps r
                    where r.event_id = v_receipt.event_id and r.user_id = g.uid and r.status = 'no');
end;
$$;

create or replace function public.get_my_open_receipts()
returns table (receipt_id uuid, event_id uuid, event_title text, description text, payer_name text,
               total_cents int, share_cents int, claimed boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.event_id, e.title, r.description, p.full_name, r.total_cents, s.share_cents, s.user_id is not null
  from public.receipts r
  join public.events e on e.id = r.event_id
  left join public.profiles p on p.id = r.payer_id
  left join lateral (
    select x.user_id, x.share_cents from private.receipt_shares(r.id) x
    where x.user_id = (select auth.uid())
      and exists (select 1 from public.receipt_claims c where c.receipt_id = r.id and c.user_id = x.user_id)
  ) s on true
  where r.status = 'claiming'
    and r.payer_id <> (select auth.uid())
    and private.is_going(r.event_id, (select auth.uid()))
    -- Said Can't go: not asked, unless they ticked something because they turned up after all
    and (s.user_id is not null
         or not exists (select 1 from public.rsvps x
                        where x.event_id = r.event_id and x.user_id = (select auth.uid()) and x.status = 'no'))
    and not exists (select 1 from public.receipt_confirmations c
                    where c.receipt_id = r.id and c.user_id = (select auth.uid()) and c.share_cents = s.share_cents)
  order by r.created_at desc;
$$;
