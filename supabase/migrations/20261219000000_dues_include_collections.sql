-- Money tab (J8, #322): get_my_dues counts collections too.
--
-- The collections migration left collect shares out ("kind <> 'collect'") because every
-- dues row then offered "Pay from your wallet". The wallet is gone and the Money tab's
-- two totals must count everything (docs/redesign/README.md, B5), so collect shares are
-- back in as kind 'collect', described by the collection's title and carrying
-- collection_id. A share on its way back to the payer (refund asked for or done) is
-- left out: the money is no longer owed to the organiser, and the refund is handled on
-- the collection's page. Otherwise as in 20261021000000_collections.sql. Safe to re-run.
create or replace function public.get_my_dues(p_event_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_out jsonb;
begin
  if v_uid is null then
    return '[]'::jsonb;
  end if;

  with debts as (
    -- Every debt the caller is part of (the owed side is `host_id`: host for a pledge, payer for a split)
    select o.id as obligation_id, o.event_id, o.kind as debt_kind, o.reason, o.status, o.amount_cents, o.created_at,
           o.paid_at, o.excuse_declined, o.paid_via,
           case when o.guest_id = v_uid then 'owe' else 'owed' end as direction,
           case when o.guest_id = v_uid then o.host_id else o.guest_id end as other_id,
           o.guest_id as debtor_id, o.split_id, sb.description as split_description,
           r.id as receipt_id, r.merchant, o.collection_id, c.title as collection_title
    from public.obligations o
    left join public.split_bills sb on sb.id = o.split_id
    left join public.receipts r on r.split_id = o.split_id and o.split_id is not null
    left join public.collections c on c.id = o.collection_id
    where (o.guest_id = v_uid or o.host_id = v_uid)
      -- A collect share being refunded isn't owed to the organiser any more
      and (o.kind <> 'collect' or (o.refund_requested_at is null and o.refunded_at is null))
      and (p_event_id is null or o.event_id = p_event_id)
  ),
  debt_rows as (
    select jsonb_build_object(
      'key', 'debt:' || d.obligation_id,
      'kind', case when d.receipt_id is not null then 'bill' when d.debt_kind in ('split', 'collect') then d.debt_kind else 'pledge' end,
      'direction', d.direction,
      'state', d.status,
      'amount_cents', d.amount_cents,
      'other_id', d.other_id,
      'other_name', p.full_name,
      'other_avatar', p.avatar_url,
      'description', coalesce(d.split_description, d.collection_title,
                              case d.reason when 'no_show' then 'Pledge: didn''t show'
                                            when 'late_cancel' then 'Pledge: cancelled after the cutoff'
                                            else 'Pledge' end),
      'merchant', d.merchant,
      'event_id', d.event_id, 'event_title', e.title, 'event_date', e.date, 'venue_name', e.venue_name, 'event_theme', e.theme,
      'obligation_id', d.obligation_id, 'receipt_id', d.receipt_id, 'split_id', d.split_id, 'collection_id', d.collection_id,
      'created_at', d.created_at, 'paid_at', d.paid_at, 'paid_via', d.paid_via,
      'split_people', case when d.debt_kind = 'split' and d.receipt_id is null
                           then (select count(*) + 1 from public.obligations x where x.split_id = d.split_id) end,
      'items', case when d.receipt_id is not null then private.receipt_person_items(d.receipt_id, d.debtor_id) end,
      'extras_cents', case when d.receipt_id is not null
                           then (select s.adjust_cents from private.receipt_shares(d.receipt_id) s where s.user_id = d.debtor_id) end
    ) as row
    from debts d
    join public.events e on e.id = d.event_id
    left join public.profiles p on p.id = d.other_id
  ),
  open_bills as (
    -- Bills still being claimed that the caller is part of
    select r.* from public.receipts r
    where r.status = 'claiming'
      and (p_event_id is null or r.event_id = p_event_id)
      and (r.payer_id = v_uid or private.is_going(r.event_id, v_uid))
  ),
  pending_rows as (
    -- My share so far, owed to the payer (an estimate until it's locked)
    select jsonb_build_object(
      'key', 'pending:' || b.id || ':' || v_uid,
      'kind', 'bill', 'direction', 'owe', 'state', 'pending',
      'amount_cents', coalesce(s.share_cents, 0),
      'other_id', b.payer_id, 'other_name', p.full_name, 'other_avatar', p.avatar_url,
      'description', b.description, 'merchant', b.merchant,
      'event_id', b.event_id, 'event_title', e.title, 'event_date', e.date, 'venue_name', e.venue_name, 'event_theme', e.theme,
      'receipt_id', b.id, 'created_at', b.created_at,
      'claimed', exists (select 1 from public.receipt_claims c where c.receipt_id = b.id and c.user_id = v_uid),
      'confirmed', exists (select 1 from public.receipt_confirmations c
                           where c.receipt_id = b.id and c.user_id = v_uid and c.share_cents = s.share_cents),
      'items', private.receipt_person_items(b.id, v_uid),
      'extras_cents', s.adjust_cents
    ) as row
    from open_bills b
    join public.events e on e.id = b.event_id
    left join public.profiles p on p.id = b.payer_id
    left join lateral (select x.share_cents, x.adjust_cents from private.receipt_shares(b.id) x where x.user_id = v_uid) s on true
    where b.payer_id <> v_uid
    union all
    -- The payer: what each person's share is so far
    select jsonb_build_object(
      'key', 'pending:' || b.id || ':' || s.user_id,
      'kind', 'bill', 'direction', 'owed', 'state', 'pending',
      'amount_cents', s.share_cents,
      'other_id', s.user_id, 'other_name', p.full_name, 'other_avatar', p.avatar_url,
      'description', b.description, 'merchant', b.merchant,
      'event_id', b.event_id, 'event_title', e.title, 'event_date', e.date, 'venue_name', e.venue_name, 'event_theme', e.theme,
      'receipt_id', b.id, 'created_at', b.created_at,
      'claimed', true,
      'confirmed', exists (select 1 from public.receipt_confirmations c
                           where c.receipt_id = b.id and c.user_id = s.user_id and c.share_cents = s.share_cents),
      'items', private.receipt_person_items(b.id, s.user_id),
      'extras_cents', s.adjust_cents
    ) as row
    from open_bills b
    join public.events e on e.id = b.event_id
    cross join lateral private.receipt_shares(b.id) s
    left join public.profiles p on p.id = s.user_id
    where b.payer_id = v_uid and s.user_id <> v_uid and s.share_cents > 0
  )
  select coalesce(jsonb_agg(x.row order by (x.row->>'created_at') desc), '[]'::jsonb) into v_out
  from (select row from debt_rows union all select row from pending_rows) x;
  return v_out;
end;
$$;

revoke execute on function public.get_my_dues(uuid) from public, anon;
grant execute on function public.get_my_dues(uuid) to authenticated;
