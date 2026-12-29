-- Leaving, cancelling or expiring a collection keeps payment history (#470, ROLE-D6).
--
-- An unpaid or disputed share was deleted, and its obligation_events went with it. A share with
-- history is now kept as 'waived' (nothing owed) and detached from the collection, so counts, spots,
-- the page and joining again behave exactly as if it had gone. former_collection_id says what it was
-- for. A share with no history is deleted as before. Safe to re-run.

alter table public.obligations
  add column if not exists former_collection_id uuid references public.collections on delete set null;
alter table public.obligations drop constraint if exists obligations_collect_shape;
alter table public.obligations add constraint obligations_collect_shape check (
  case when kind = 'collect' then collection_id is not null or status = 'waived' else collection_id is null end);

-- Drops everyone's unpaid shares, or one person's
create or replace function private.release_collect_shares(p_collection_id uuid, p_guest uuid default null)
returns void language sql security definer set search_path = '' as $$
  update public.obligations o
  set status = 'waived', resolved_at = now(), former_collection_id = o.collection_id, collection_id = null
  where o.collection_id = p_collection_id and (p_guest is null or o.guest_id = p_guest) and o.status <> 'paid'
    and exists (select 1 from public.obligation_events e where e.obligation_id = o.id);
  delete from public.obligations
  where collection_id = p_collection_id and (p_guest is null or guest_id = p_guest) and status <> 'paid';
$$;
revoke execute on function private.release_collect_shares(uuid, uuid) from public, anon, authenticated;

create or replace function private.close_collection_shares(p_collection_id uuid)
returns void language sql security definer set search_path = '' as $$
  select private.release_collect_shares(p_collection_id);
  update public.obligations set refund_requested_at = coalesce(refund_requested_at, now())
  where collection_id = p_collection_id and status = 'paid' and refunded_at is null;
$$;
revoke execute on function private.close_collection_shares(uuid) from public, anon, authenticated;

create or replace function public.leave_collection(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.collections%rowtype;
  o public.obligations%rowtype;
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into v from public.collections where id = p_id for update;
  select * into o from public.obligations where collection_id = p_id and guest_id = v_uid;
  if v.id is null or o.id is null then
    raise exception 'You''re not in this one' using errcode = '42501';
  end if;
  if o.status <> 'paid' then
    perform private.release_collect_shares(v.id, v_uid);
    perform private.check_collection_funding(v.id);
    return 'left';
  end if;
  if o.refunded_at is not null then return 'refunded'; end if;
  if o.refund_requested_at is null then
    update public.obligations set refund_requested_at = now() where id = o.id;
    perform private.notify_collection(v.id, array[v.organiser_id], 'collect_refund_requested', v_uid,
      jsonb_build_object('obligation_id', o.id));
    perform private.check_collection_funding(v.id);
  end if;
  return 'refund_requested';
end;
$$;

create or replace function private.notify_obligation_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_title text := (select title from public.events where id = new.event_id);
  v_guest text := (select full_name from public.profiles where id = new.guest_id);
  v_host text := (select full_name from public.profiles where id = new.host_id);
  v_what text := coalesce((select description from public.split_bills where id = new.split_id),
                          (select title from public.collections where id = new.collection_id));
  v_type text; v_to uuid; v_actor uuid; v_actor_name text;
begin
  if tg_op = 'INSERT' then
    if new.kind = 'collect' then return new; end if;
    v_type := case when new.kind = 'split' then 'split_owed' else 'pledge_owed' end;
    v_to := new.guest_id; v_actor := new.host_id; v_actor_name := v_host;
  elsif new.status = old.status then
    return new;
  elsif new.status = 'paid' and new.paid_via = 'wallet' then
    v_type := 'wallet_paid'; v_to := new.host_id; v_actor := new.guest_id; v_actor_name := v_guest;
  elsif new.status = 'paid' then
    v_type := case when new.kind = 'collect' then 'collect_paid' else 'payment_claimed' end;
    v_to := new.host_id; v_actor := new.guest_id; v_actor_name := v_guest;
  elsif new.status = 'disputed' then
    v_type := 'payment_disputed'; v_to := new.guest_id; v_actor := new.host_id; v_actor_name := v_host;
  elsif new.status = 'excuse_pending' then
    v_type := 'excuse_submitted'; v_to := new.host_id; v_actor := new.guest_id; v_actor_name := v_guest;
  elsif old.status = 'excuse_pending' then
    v_type := 'excuse_resolved'; v_to := new.guest_id; v_actor := new.host_id; v_actor_name := v_host;
  elsif new.status = 'waived' and new.kind <> 'collect' then  -- leaving isn't being let off
    v_type := 'debt_waived'; v_to := new.guest_id; v_actor := new.host_id; v_actor_name := v_host;
  else
    return new;
  end if;

  insert into public.notifications (user_id, type, event_id, actor_id, data)
  values (v_to, v_type, new.event_id, v_actor, jsonb_build_object(
    'title', v_title, 'actor_name', v_actor_name, 'amount_cents', new.amount_cents,
    'reason', new.reason, 'accepted', new.status = 'waived', 'obligation_id', new.id,
    'kind', new.kind, 'description', v_what, 'paid_via', new.paid_via,
    'collection_id', new.collection_id, 'collection_title', case when new.kind = 'collect' then v_what end
  ));
  return new;
end;
$$;

-- As in 20261219000000, minus kept shares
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
      -- and nor is one that was left or closed (kept for its history, no collection_id)
      and (o.kind <> 'collect' or (o.collection_id is not null and o.refund_requested_at is null and o.refunded_at is null))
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

-- As in 20261021000000, minus kept shares
create or replace function public.get_my_obligations()
returns table (
  id uuid, event_id uuid, event_title text, event_theme text, event_date timestamptz, role text,
  other_user_id uuid, other_name text, amount_cents int, currency text, reason text, status text,
  reference text, excuse text, excuse_declined boolean, created_at timestamptz, paid_at timestamptz,
  kind text, split_id uuid, description text, paid_via text,
  collection_id uuid, confirmed_at timestamptz, refund_requested_at timestamptz, refunded_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.event_id, e.title, e.theme, e.date,
         case when o.guest_id = (select auth.uid()) then 'guest' else 'host' end,
         case when o.guest_id = (select auth.uid()) then o.host_id else o.guest_id end,
         p.full_name, o.amount_cents, o.currency, o.reason, o.status,
         o.reference, o.excuse, o.excuse_declined, o.created_at, o.paid_at,
         o.kind, o.split_id, coalesce(sb.description, c.title), o.paid_via,
         o.collection_id, o.confirmed_at, o.refund_requested_at, o.refunded_at
  from public.obligations o
  join public.events e on e.id = o.event_id
  left join public.split_bills sb on sb.id = o.split_id
  left join public.collections c on c.id = o.collection_id
  left join public.profiles p on p.id = case when o.guest_id = (select auth.uid()) then o.host_id else o.guest_id end
  where (o.guest_id = (select auth.uid()) or o.host_id = (select auth.uid()))
    and (o.kind <> 'collect' or o.collection_id is not null)  -- left or closed: history only
  order by o.created_at desc;
$$;

notify pgrst, 'reload schema';
