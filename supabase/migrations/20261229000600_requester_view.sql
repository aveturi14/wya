-- #474 (ROLE-D17): a request through the link no longer shows who's in a collection or who has paid.
-- Waiting, declined and withdrawn requesters still open the page to see where their own request
-- stands, with only the totals the link preview already shows. Safe to re-run.

-- Also behind the collections row policy: a declined or withdrawn request no longer reads it
create or replace function private.has_collection_request(p_collection_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.collection_requests where collection_id = p_collection_id and user_id = (select auth.uid())
                 and status in ('requested', 'approved'));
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
        'refunds_due', count(*) filter (where o.status = 'paid' and o.refund_requested_at is not null and o.refunded_at is null),
        'requests', (select count(*) from public.collection_requests r where r.collection_id = v.id and r.status = 'requested')
      ) from public.obligations o where o.collection_id = v.id
    ),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', o.guest_id, 'name', p.full_name, 'avatar_url', p.avatar_url,
        'state', case when o.refunded_at is not null then 'refunded'
                      when o.refund_requested_at is not null then 'refund_requested'
                      when o.status = 'disputed' then 'disputed'
                      when o.status = 'paid' and o.confirmed_at is not null then 'confirmed'
                      when o.status = 'paid' then 'says_paid'
                      else 'in' end,
        'amount_cents', o.amount_cents,
        'obligation_id', case when v_org or o.guest_id = v_uid then o.id end,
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
    'my_state', case when v_mine.id is null then null
                     when v_mine.refunded_at is not null then 'refunded'
                     when v_mine.refund_requested_at is not null then 'refund_requested'
                     when v_mine.status = 'disputed' then 'disputed'
                     when v_mine.status = 'paid' and v_mine.confirmed_at is not null then 'confirmed'
                     when v_mine.status = 'paid' then 'says_paid'
                     else 'in' end,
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
