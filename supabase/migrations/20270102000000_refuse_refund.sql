-- Refusing a refund, the database half (#553, part of #98). Pictures: docs/redesign/pages/19-refuse-a-refund.html.
-- A refund request is now answered: refunded, refused, or (never confirmed) not received.
-- Refused: refund_requested_at stays and refund_refused_at is set. The person is in again and counts.
-- App builds from before this keep working: get_collection's states are the same, a refused share reads "confirmed".
--
-- Safe to re-run. The other functions here are the current ones with only the refund rules changed.

alter table public.obligations add column if not exists refund_refused_at timestamptz;

alter table public.obligation_events drop constraint if exists obligation_events_event_check;
alter table public.obligation_events add constraint obligation_events_event_check
  check (event in ('reported', 'confirmed', 'disputed', 'refund_requested', 'refund_refused', 'refunded'));

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'joined', 'rsvp', 'event_updated', 'event_cancelled',
  'pledge_added', 'pledge_released', 'pledge_owed', 'payment_claimed', 'payment_disputed',
  'excuse_submitted', 'excuse_resolved', 'debt_waived', 'maybe_reminder', 'maybe_expired',
  'photos_added',
  'join_requested', 'join_approved',
  'split_owed',
  'rsvp_reminder', 'excuse_prompt',
  'event_locked',
  'direct_invite',
  'receipt_to_claim', 'receipt_ready', 'receipt_reopened',
  'wallet_paid',
  'collect_started', 'collect_paid', 'collect_confirmed', 'collect_funded', 'collect_unfunded', 'collect_booked',
  'collect_expired', 'collect_cancelled', 'collect_refund_requested', 'collect_refunded', 'collect_refund_refused', 'collect_reminder',
  'collect_requested', 'collect_approved', 'collect_declined'
));

-- In it, and counting towards the total. Asking for a refund takes someone out; a refusal puts them back.
create or replace function private.collect_share_active(o public.obligations)
returns boolean language sql immutable set search_path = '' as $$
  select o.refunded_at is null and (o.refund_requested_at is null or o.refund_refused_at is not null);
$$;

create or replace function private.collect_share_state(o public.obligations)
returns text language sql immutable set search_path = '' as $$
  select case when o.refunded_at is not null then 'refunded'
              when o.refund_requested_at is not null and o.refund_refused_at is null then 'refund_requested'
              when o.status = 'disputed' then 'disputed'
              when o.status = 'paid' and o.confirmed_at is not null then 'confirmed'
              when o.status = 'paid' then 'says_paid'
              else 'in' end;
$$;
revoke execute on function private.collect_share_state(public.obligations) from public, anon, authenticated;

-- One update can be two events: refusing a payment nobody confirmed also confirms it.
create or replace function private.log_obligation_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_events text[] := '{}';
  v_event text;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    v_events := array_append(v_events, 'reported');
  elsif new.status = 'paid' and new.confirmed_at is not null and old.confirmed_at is null then
    v_events := array_append(v_events, 'confirmed');
  elsif new.status = 'disputed' and old.status = 'paid' then
    v_events := array_append(v_events, 'disputed');
  end if;
  -- Only when they asked: cancelling and expiring flag shares for a refund too
  if new.refund_requested_at is not null and old.refund_requested_at is null and v_uid = new.guest_id then
    v_events := array_append(v_events, 'refund_requested');
  end if;
  if new.refund_refused_at is not null and old.refund_refused_at is null then
    v_events := array_append(v_events, 'refund_refused');
  end if;
  if new.refunded_at is not null and old.refunded_at is null then
    v_events := array_append(v_events, 'refunded');
  end if;
  -- clock_timestamp, so two from one update keep their order
  foreach v_event in array v_events loop
    insert into public.obligation_events (obligation_id, event, actor_id, paid_via, amount_cents, created_at)
    values (new.id, v_event, v_uid, new.paid_via, new.amount_cents, clock_timestamp());
  end loop;
  return new;
end;
$$;

create or replace function private.check_collection_funding(p_collection_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.collections%rowtype;
  v_count int;
  v_cents bigint;
  v_met boolean;
begin
  select * into v from public.collections where id = p_collection_id for update;
  if v.id is null or v.status not in ('open', 'funded') then return; end if;
  select count(*), coalesce(sum(o.amount_cents), 0) into v_count, v_cents
  from public.obligations o
  where o.collection_id = v.id and o.status = 'paid' and o.confirmed_at is not null and private.collect_share_active(o);
  v_met := v_count >= v.min_people and v_cents >= private.collection_target(v);

  if v.status = 'open' and v_met then
    update public.collections set status = 'funded', funded_at = now() where id = v.id;
    -- Once per person: a refund request can drop it below the line, and a refusal bring it back
    perform private.notify_collection(v.id, array(
      select u from unnest(array_append(private.collection_members(v.id), v.organiser_id)) u
      where not exists (select 1 from public.notifications n where n.user_id = u and n.type = 'collect_funded'
                        and n.event_id = v.event_id and n.data->>'collection_id' = v.id::text)
    ), 'collect_funded', null);
    perform private.sync_collect_card(v.id);
  elsif v.status = 'funded' and not v_met and not v.go_ahead_short then
    -- A "Not received" or a refund request dropped it below the line before booking
    update public.collections set status = 'open', funded_at = null where id = v.id;
    perform private.notify_collection(v.id, array[v.organiser_id], 'collect_unfunded', null);
    perform private.sync_collect_card(v.id);
  end if;
end;
$$;

-- "No refund": they stay in, it counts again, and they're told. It can still be marked refunded later.
create or replace function public.refuse_refund(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'host');
begin
  -- The collection first, as leaving and cancelling do, so none of them can change this in between
  perform 1 from public.collections where id = v.collection_id for update;
  select * into v from public.obligations where id = v.id for update;
  if v.refunded_at is not null then
    raise exception 'You''ve already refunded this one' using errcode = 'P0001', hint = 'already_refunded';
  end if;
  if v.refund_refused_at is not null then
    raise exception 'You''ve already said no to this one' using errcode = 'P0001', hint = 'already_refused';
  end if;
  if v.kind <> 'collect' or v.status <> 'paid' or v.refund_requested_at is null then
    raise exception 'Nobody is asking for a refund on this one' using errcode = 'P0001', hint = 'not_requested';
  end if;
  if exists (select 1 from public.collections where id = v.collection_id and status in ('cancelled', 'expired')) then
    raise exception 'This one didn''t go ahead, so the money is due back' using errcode = 'P0001', hint = 'refund_due';
  end if;
  -- Keeping the money says it arrived
  update public.obligations set refund_refused_at = now(), confirmed_at = coalesce(confirmed_at, now()) where id = v.id;
  perform private.notify_collection(v.collection_id, array[v.guest_id], 'collect_refund_refused', v.host_id,
    jsonb_build_object('obligation_id', v.id));
  perform private.check_collection_funding(v.collection_id);
end;
$$;
revoke execute on function public.refuse_refund(uuid) from public, anon;
grant execute on function public.refuse_refund(uuid) to authenticated;

-- "Not received" now also answers a request on a payment that was never confirmed: there's nothing to send back,
-- so the request closes and they owe again. Not after a cancel or a missed deadline, where the money is due back.
create or replace function public.dispute_payment(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'host');
begin
  -- The collection first, as leaving and cancelling do, so none of them can change this in between
  perform 1 from public.collections where id = v.collection_id for update;
  -- Re-read after locking: another device may have confirmed while this request waited.
  select * into v from public.obligations where id = v.id for update;
  if v.status <> 'paid' then raise exception 'Only a payment marked as paid can be disputed' using errcode = 'P0001'; end if;
  if v.paid_via = 'wallet' then
    raise exception 'This was paid from their wya wallet, so it''s already in yours' using errcode = 'P0001', hint = 'wallet_paid';
  end if;
  if v.kind = 'collect' and v.refunded_at is not null then
    raise exception 'You''ve already refunded this one' using errcode = 'P0001', hint = 'already_refunded';
  end if;
  if v.refund_requested_at is not null
     and exists (select 1 from public.collections where id = v.collection_id and status in ('cancelled', 'expired')) then
    raise exception 'This one is waiting for a refund' using errcode = 'P0001', hint = 'refund_requested';
  end if;
  if v.confirmed_at is not null then
    raise exception 'This payment has already been confirmed' using errcode = 'P0001', hint = 'payment_confirmed';
  end if;
  update public.obligations set status = 'disputed', paid_at = null, confirmed_at = null, refund_requested_at = null
  where id = v.id;
  if v.kind = 'collect' then
    perform private.check_collection_funding(v.collection_id);
  end if;
end;
$$;

-- Unchanged, except that it takes the locks in the same order as the others, so two devices can't deadlock
create or replace function public.confirm_received(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'host');
begin
  -- The collection first, as leaving and cancelling do, so none of them can change this in between
  perform 1 from public.collections where id = v.collection_id for update;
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

-- Same rule; it now locks, because "Not received" can land on a requested refund at the same moment
create or replace function public.mark_refunded(p_obligation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.obligations%rowtype := private.obligation_for(p_obligation_id, 'host');
  v_status text;
begin
  -- The collection first, as leaving and cancelling do, so none of them can change this in between
  perform 1 from public.collections where id = v.collection_id for update;
  select * into v from public.obligations where id = v.id for update;
  if v.kind <> 'collect' then
    raise exception 'Only collection payments are refunded here' using errcode = 'P0001', hint = 'not_collect';
  end if;
  if v.refunded_at is not null then return; end if;
  select status into v_status from public.collections where id = v.collection_id;
  if v.status <> 'paid' or (v.refund_requested_at is null and v_status not in ('expired', 'cancelled')) then
    raise exception 'There''s nothing to refund on this one' using errcode = 'P0001', hint = 'not_refundable';
  end if;
  update public.obligations set refunded_at = now(), refund_requested_at = coalesce(refund_requested_at, now()) where id = v.id;
  perform private.notify_collection(v.collection_id, array[v.guest_id], 'collect_refunded', v.host_id,
    jsonb_build_object('obligation_id', v.id));
  perform private.check_collection_funding(v.collection_id);
end;
$$;

-- Someone who hasn't paid can leave until it's booked. Someone who has can ask for a refund, once per payment.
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
    if v.status = 'booked' then
      raise exception 'It''s already booked, so talk to the organiser' using errcode = 'P0001', hint = 'booked';
    end if;
    perform private.release_collect_shares(v.id, v_uid);
    perform private.check_collection_funding(v.id);
    return 'left';
  end if;
  if o.refunded_at is not null then return 'refunded'; end if;
  if o.refund_refused_at is not null then
    raise exception 'The organiser already said no to a refund. Talk to them' using errcode = 'P0001', hint = 'refund_refused';
  end if;
  if o.refund_requested_at is null then
    update public.obligations set refund_requested_at = now() where id = o.id;
    perform private.notify_collection(v.id, array[v.organiser_id], 'collect_refund_requested', v_uid,
      jsonb_build_object('obligation_id', o.id));
    perform private.check_collection_funding(v.id);
  end if;
  return 'refund_requested';
end;
$$;

-- It didn't go ahead, so everyone who paid is owed it back, including anyone who was told no
create or replace function private.close_collection_shares(p_collection_id uuid)
returns void language sql security definer set search_path = '' as $$
  select private.release_collect_shares(p_collection_id);
  update public.obligations set refund_requested_at = coalesce(refund_requested_at, now()), refund_refused_at = null
  where collection_id = p_collection_id and status = 'paid' and refunded_at is null;
$$;

create or replace function public.join_collection(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.collections%rowtype;
  v_existing public.obligations%rowtype;
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into v from public.collections where id = p_id for update;
  if v.id is null or v.standalone or not private.is_event_guest(v.event_id) then
    raise exception 'Ask the organiser for the link' using errcode = '42501', hint = 'not_a_guest';
  end if;
  if v.organiser_id = v_uid then
    raise exception 'You''re collecting this one' using errcode = 'P0001', hint = 'is_organiser';
  end if;
  select * into v_existing from public.obligations where collection_id = v.id and guest_id = v_uid;
  if v_existing.id is not null then
    if not private.collect_share_active(v_existing) then
      raise exception 'You''ve asked for your money back on this one' using errcode = 'P0001', hint = 'left';
    end if;
    return v_existing.id;
  end if;
  return private.add_collect_share(v, v_uid);
end;
$$;

create or replace function public.get_collection(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.collections%rowtype;
  v_org boolean;
  v_mine public.obligations%rowtype;
  v_req text;
  v_out jsonb;
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into v from public.collections where id = p_id;
  if v.id is null or not private.can_see_collection(v) then
    raise exception 'Ask the organiser for the link' using errcode = '42501', hint = 'not_a_guest';
  end if;
  v_org := v.organiser_id = v_uid;
  select * into v_mine from public.obligations where collection_id = v.id and guest_id = v_uid;
  select status into v_req from public.collection_requests where collection_id = v.id and user_id = v_uid;

  v_out := jsonb_build_object(
    'id', v.id, 'event_id', v.event_id,
    'event_title', (select e.title from public.events e where e.id = v.event_id),
    'event_date', (select e.date from public.events e where e.id = v.event_id),
    'event_theme', (select e.theme from public.events e where e.id = v.event_id),
    -- Only for people who can open the event (never the hidden one)
    'can_open_event', not v.standalone and (v_org or private.is_event_host(v.event_id) or private.is_event_guest(v.event_id)),
    'standalone', v.standalone,
    'link_code', case when v_org then v.link_code end,
    'link_enabled', v.link_enabled,
    'organiser_id', v.organiser_id,
    'organiser_name', (select p.full_name from public.profiles p where p.id = v.organiser_id),
    'organiser_avatar', (select p.avatar_url from public.profiles p where p.id = v.organiser_id),
    'title', v.title, 'merchant_note', v.merchant_note,
    'per_person_cents', v.per_person_cents, 'min_people', v.min_people, 'max_people', v.max_people,
    'target_cents', private.collection_target(v), 'deadline', v.deadline, 'status', v.status,
    'funded_at', v.funded_at, 'booked_at', v.booked_at, 'closed_at', v.closed_at,
    'go_ahead_short', v.go_ahead_short, 'created_at', v.created_at,
    'is_organiser', v_org,
    'can_join', not v_org and not v.standalone and v.status = 'open' and v.deadline > now() and private.is_event_guest(v.event_id)
                and v_mine.id is null
                and (v.max_people is null or cardinality(private.collection_members(v.id)) < v.max_people),
    'counts', (
      select jsonb_build_object(
        'joined', count(*) filter (where private.collect_share_active(o)),
        'claimed', count(*) filter (where private.collect_share_active(o) and o.status = 'paid'),
        'confirmed', count(*) filter (where private.collect_share_active(o) and o.status = 'paid' and o.confirmed_at is not null),
        'claimed_cents', coalesce(sum(o.amount_cents) filter (where private.collect_share_active(o) and o.status = 'paid'), 0),
        'confirmed_cents', coalesce(sum(o.amount_cents) filter (where private.collect_share_active(o) and o.status = 'paid' and o.confirmed_at is not null), 0),
        'to_confirm', count(*) filter (where o.status = 'paid' and o.confirmed_at is null and o.refunded_at is null),
        'refunds_due', count(*) filter (where private.collect_share_state(o) = 'refund_requested'),
        'requests', (select count(*) from public.collection_requests r where r.collection_id = v.id and r.status = 'requested')
      ) from public.obligations o where o.collection_id = v.id
    ),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', o.guest_id, 'name', p.full_name, 'avatar_url', p.avatar_url,
        'state', private.collect_share_state(o),
        'amount_cents', o.amount_cents,
        'obligation_id', case when v_org or o.guest_id = v_uid then o.id end,
        -- Between the two of them: everyone else just sees a confirmed payment
        'refund_refused', (v_org or o.guest_id = v_uid) and o.refund_refused_at is not null and o.refunded_at is null,
        'joined_at', o.created_at, 'paid_at', o.paid_at, 'confirmed_at', o.confirmed_at
      ) order by o.created_at)
      from public.obligations o left join public.profiles p on p.id = o.guest_id
      where o.collection_id = v.id
    ), '[]'::jsonb),
    -- The organiser decides on these
    'requests', case when v_org then coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'name', p.full_name, 'avatar_url', p.avatar_url,
                                          'requested_at', r.created_at) order by r.created_at)
      from public.collection_requests r left join public.profiles p on p.id = r.user_id
      where r.collection_id = v.id and r.status = 'requested'
    ), '[]'::jsonb) else '[]'::jsonb end,
    'my_request', v_req,
    'my_obligation_id', v_mine.id,
    'my_state', case when v_mine.id is not null then private.collect_share_state(v_mine) end,
    'my_refund_refused', v_mine.refund_refused_at is not null and v_mine.refunded_at is null,
    -- They asked for this money back and it turned out not to have arrived: they can still leave once it's funded
    'my_refund_closed', v_mine.status in ('owed', 'disputed') and exists (
      select 1 from public.obligation_events e where e.obligation_id = v_mine.id and e.event = 'refund_requested'),
    'my_reference', v_mine.reference
  );

  -- Only a request (not the organiser, a member or an event guest): no names, no states, nothing of the event.
  -- "Says paid" and refunds are payment states, so the totals count confirmed money only.
  if not (v_org or v_mine.id is not null or (not v.standalone and private.is_event_guest(v.event_id))) then
    v_out := v_out || jsonb_build_object(
      'event_title', null, 'event_date', null, 'event_theme', null,
      'people', '[]'::jsonb,
      'counts', jsonb_build_object(
        'joined', v_out->'counts'->'joined',
        'confirmed', v_out->'counts'->'confirmed', 'confirmed_cents', v_out->'counts'->'confirmed_cents',
        'claimed', v_out->'counts'->'confirmed', 'claimed_cents', v_out->'counts'->'confirmed_cents',
        'to_confirm', 0, 'refunds_due', 0, 'requests', 0
      )
    );
  end if;
  return v_out;
end;
$$;

create or replace function public.get_my_collections()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row order by (row->>'deadline')), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', c.id, 'event_id', c.event_id, 'event_title', e.title, 'title', c.title, 'status', c.status,
      'standalone', c.standalone,
      'deadline', c.deadline, 'per_person_cents', c.per_person_cents, 'min_people', c.min_people,
      'target_cents', private.collection_target(c),
      'organiser_id', c.organiser_id, 'organiser_name', op.full_name,
      'role', case when c.organiser_id = (select auth.uid()) then 'organiser'
                   when o.id is not null then 'member'
                   when r.status = 'requested' then 'requested'
                   else 'can_join' end,
      'my_obligation_id', o.id,
      'my_state', case when o.id is not null then private.collect_share_state(o) end,
      'joined', (select count(*) from public.obligations x where x.collection_id = c.id and private.collect_share_active(x)),
      'confirmed', (select count(*) from public.obligations x where x.collection_id = c.id and x.status = 'paid'
                    and x.confirmed_at is not null and private.collect_share_active(x)),
      'confirmed_cents', (select coalesce(sum(x.amount_cents), 0) from public.obligations x where x.collection_id = c.id
                          and x.status = 'paid' and x.confirmed_at is not null and private.collect_share_active(x)),
      'to_confirm', (select count(*) from public.obligations x where x.collection_id = c.id and x.status = 'paid'
                     and x.confirmed_at is null and x.refunded_at is null),
      'refunds_due', (select count(*) from public.obligations x where x.collection_id = c.id and private.collect_share_state(x) = 'refund_requested'),
      -- The part of refunds_due the organiser can still answer: someone asked, and it isn't cancelled or expired
      'refund_requests', coalesce(q.n, 0), 'refund_requester_name', q.name,
      'requests', case when c.organiser_id = (select auth.uid())
                       then (select count(*) from public.collection_requests q where q.collection_id = c.id and q.status = 'requested')
                       else 0 end
    ) as row
    from public.collections c
    join public.events e on e.id = c.event_id
    left join public.profiles op on op.id = c.organiser_id
    left join public.obligations o on o.collection_id = c.id and o.guest_id = (select auth.uid())
    left join public.collection_requests r on r.collection_id = c.id and r.user_id = (select auth.uid())
    left join lateral (
      select count(*) as n, (array_agg(p.full_name order by x.refund_requested_at))[1] as name
      from public.obligations x left join public.profiles p on p.id = x.guest_id
      where c.organiser_id = (select auth.uid()) and c.status in ('open', 'funded', 'booked')
        and x.collection_id = c.id and private.collect_share_state(x) = 'refund_requested'
    ) q on true
    where c.organiser_id = (select auth.uid())
       or o.id is not null
       or r.status = 'requested'
       or (c.status = 'open' and c.deadline > now() and not c.standalone and private.is_event_guest(c.event_id))
  ) x;
$$;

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
      -- A collect share being refunded isn't owed (a refused one counts again) to the organiser any more
      -- and nor is one that was left or closed (kept for its history, no collection_id)
      and (o.kind <> 'collect' or (o.collection_id is not null and private.collect_share_active(o)))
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

-- The pay page needs the refusal too. A new column means dropping it first.
drop function if exists public.get_my_obligations();
create or replace function public.get_my_obligations()
returns table (
  id uuid, event_id uuid, event_title text, event_theme text, event_date timestamptz, role text,
  other_user_id uuid, other_name text, amount_cents int, currency text, reason text, status text,
  reference text, excuse text, excuse_declined boolean, created_at timestamptz, paid_at timestamptz,
  kind text, split_id uuid, description text, paid_via text,
  collection_id uuid, confirmed_at timestamptz, refund_requested_at timestamptz, refunded_at timestamptz,
  refund_refused_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.event_id, e.title, e.theme, e.date,
         case when o.guest_id = (select auth.uid()) then 'guest' else 'host' end,
         case when o.guest_id = (select auth.uid()) then o.host_id else o.guest_id end,
         p.full_name, o.amount_cents, o.currency, o.reason, o.status,
         o.reference, o.excuse, o.excuse_declined, o.created_at, o.paid_at,
         o.kind, o.split_id, coalesce(sb.description, c.title), o.paid_via,
         o.collection_id, o.confirmed_at, o.refund_requested_at, o.refunded_at, o.refund_refused_at
  from public.obligations o
  join public.events e on e.id = o.event_id
  left join public.split_bills sb on sb.id = o.split_id
  left join public.collections c on c.id = o.collection_id
  left join public.profiles p on p.id = case when o.guest_id = (select auth.uid()) then o.host_id else o.guest_id end
  where (o.guest_id = (select auth.uid()) or o.host_id = (select auth.uid()))
    and (o.kind <> 'collect' or o.collection_id is not null)  -- left or closed: history only
  order by o.created_at desc;
$$;
revoke execute on function public.get_my_obligations() from public, anon;
grant execute on function public.get_my_obligations() to authenticated;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  -- Things other people are counting on: the person ends them first, so nothing vanishes silently
  if exists (select 1 from public.events where host_id = v_uid and kind <> 'collection' and (kind = 'open' or date >= now())) then
    raise exception 'Delete your upcoming events first' using errcode = 'P0001', hint = 'has_upcoming_events';
  end if;
  if exists (select 1 from public.collections where organiser_id = v_uid and status in ('open', 'funded')) then
    raise exception 'Book or cancel your open collections first' using errcode = 'P0001', hint = 'has_open_collections';
  end if;
  if exists (select 1 from public.obligations where host_id = v_uid and kind = 'collect' and status = 'paid'
             and refund_requested_at is not null and refund_refused_at is null and refunded_at is null) then
    raise exception 'Send the refunds you owe first' using errcode = 'P0001', hint = 'refunds_due';
  end if;

  -- Money they owe has to be settled first. A reported payment isn't settled until it's confirmed
  -- (a wallet payment needs no confirmation).
  if exists (select 1 from public.obligations where guest_id = v_uid
             and (status in ('owed', 'disputed', 'excuse_pending')
                  or (status = 'paid' and confirmed_at is null and paid_via is distinct from 'wallet' and refunded_at is null))) then
    raise exception 'Settle what you owe first. A payment counts once the other person confirms it'
      using errcode = 'P0001', hint = 'has_debts';
  end if;

  -- Nobody can pay or confirm to a deleted person
  update public.obligations set status = 'waived', resolved_at = now()
  where host_id = v_uid and kind <> 'collect' and status in ('owed', 'disputed', 'excuse_pending');
  update public.obligations set excuse = null where guest_id = v_uid;

  delete from public.chat_messages where user_id = v_uid and kind in ('text', 'image');
  delete from public.photos where user_id = v_uid;
  delete from public.rsvps r using public.events e
  where r.event_id = e.id and r.user_id = v_uid and e.host_id <> v_uid and (e.kind = 'open' or e.date >= now());
  update public.rsvps set additional_details = null where user_id = v_uid;
  delete from public.collection_requests where user_id = v_uid and status = 'requested';
  delete from public.notifications where user_id = v_uid or actor_id = v_uid;
  delete from public.payment_methods where user_id = v_uid;
  delete from public.wallet_methods where user_id = v_uid;
  delete from public.circles where owner_id = v_uid;
  delete from public.circle_members where user_id = v_uid;
  delete from public.host_mutes where user_id = v_uid or host_id = v_uid;
  delete from public.agent_actions where user_id = v_uid;
  delete from public.agent_grants where user_id = v_uid;
  delete from public.chat_reads where user_id = v_uid;
  delete from private.collection_link_views where user_id = v_uid;
  delete from private.collection_reminders where user_id = v_uid;
  update public.event_personal_invites set used_by = null where used_by = v_uid;

  update public.profiles set full_name = 'Deleted user', avatar_url = null, phone = null where id = v_uid;
  delete from auth.sessions where user_id = v_uid;
  delete from auth.identities where user_id = v_uid;
  update auth.users set email = 'deleted-' || v_uid || '@deleted.invalid', phone = null, encrypted_password = '',
    raw_user_meta_data = '{}'::jsonb, banned_until = '9999-12-31 00:00:00+00' where id = v_uid;
end;
$$;

create or replace function private.email_type(p_type text)
returns boolean language sql immutable set search_path = '' as $$
  select p_type in ('rsvp_reminder', 'event_updated', 'event_cancelled', 'split_owed', 'payment_disputed',
                    'payment_claimed', 'collect_paid', 'collect_reminder', 'collect_refund_refused');
$$;

create or replace function private.email_due(n public.notifications)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when n.created_at < now() - interval '3 days' then false  -- never a backlog
    when n.type = 'event_cancelled' then true
    when n.type = 'event_updated' then n.event_id is not null and coalesce(n.data->'changes', '[]'::jsonb) ?| array['time', 'place']
    when n.type = 'rsvp_reminder' then exists (
      select 1 from public.rsvps r where r.event_id = n.event_id and r.user_id = n.user_id and r.status in ('invited', 'maybe'))
    -- The debtor: only while it is outstanding (a report pauses it, "not received" brings it back)
    when n.type in ('split_owed', 'payment_disputed') then exists (
      select 1 from public.obligations o
      where o.id::text = n.data->>'obligation_id' and o.guest_id = n.user_id and o.status in ('owed', 'disputed'))
    -- The person owed: a task while a report waits for them
    when n.type in ('payment_claimed', 'collect_paid') then exists (
      select 1 from public.obligations o
      where o.id::text = n.data->>'obligation_id' and o.host_id = n.user_id and o.status = 'paid' and o.confirmed_at is null)
    -- Unless it was sent back, or cancelled so it's due back, since
    when n.type = 'collect_refund_refused' then exists (
      select 1 from public.obligations o
      where o.id::text = n.data->>'obligation_id' and o.guest_id = n.user_id
        and o.refund_refused_at is not null and o.refunded_at is null)
    when n.type = 'collect_reminder' then exists (
      select 1 from public.obligations o
      where o.collection_id::text = n.data->>'collection_id'
        and ((o.guest_id = n.user_id and o.status in ('owed', 'disputed'))
          or (o.host_id = n.user_id and o.status = 'paid' and o.confirmed_at is null)))
    else false
  end;
$$;

notify pgrst, 'reload schema';
