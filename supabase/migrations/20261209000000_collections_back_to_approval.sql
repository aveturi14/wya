-- #140: people join a collection by approval. Decided 2026-12-09.
--
-- wya-dev had a change that never reached main (auto-join for people the organiser already knows,
-- plus "Let everyone in"). This puts those functions back to what 20261022000000_collection_links.sql
-- defines, so wya-dev, production and a fresh database behave the same. A no-op everywhere else.
-- The old change is kept on the local branch backup/collect-auto-join.
--
-- The notifications type 'collect_joined' stays allowed on wya-dev (nothing sends it any more).
-- Safe to re-run.

-- Same as collection_links: no 'known' field
create or replace function public.get_collection_preview(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.collections%rowtype;
  v_req text;
  v_ob public.obligations%rowtype;
begin
  select * into v from public.collections where link_code = p_code;
  if v.id is null then return null; end if;
  if not v.link_enabled then
    return jsonb_build_object('link_status', 'off', 'title', v.title,
      'organiser_name', (select full_name from public.profiles where id = v.organiser_id));
  end if;
  insert into private.collection_link_views (collection_id, user_id) values (v.id, v_uid);
  if v_uid is not null then
    select status into v_req from public.collection_requests where collection_id = v.id and user_id = v_uid;
    select * into v_ob from public.obligations where collection_id = v.id and guest_id = v_uid;
  end if;
  return jsonb_build_object(
    'link_status', 'open',
    'id', v.id, 'title', v.title, 'merchant_note', v.merchant_note,
    'per_person_cents', v.per_person_cents, 'min_people', v.min_people, 'max_people', v.max_people,
    'target_cents', private.collection_target(v), 'deadline', v.deadline, 'status', v.status,
    'organiser_name', (select full_name from public.profiles where id = v.organiser_id),
    'organiser_avatar', (select avatar_url from public.profiles where id = v.organiser_id),
    'joined', cardinality(private.collection_members(v.id)),
    'confirmed', (select count(*) from public.obligations o where o.collection_id = v.id and o.status = 'paid'
                  and o.confirmed_at is not null and private.collect_share_active(o)),
    -- Signed in: where the caller stands
    'me', case when v_uid is null then null
               when v.organiser_id = v_uid then 'organiser'
               when v_ob.id is not null then 'member'
               when not v.standalone and private.is_event_guest(v.event_id) then 'guest'
               else coalesce(v_req, 'none') end
  );
end;
$$;

revoke execute on function public.get_collection_preview(text) from public;
grant execute on function public.get_collection_preview(text) to anon, authenticated;

-- "I'm in" from the link: a request (people on the event join straight away, L-3).
-- Returns { collection_id, state } with state 'requested' | 'member' | 'organiser'.
create or replace function public.request_to_join(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.collections%rowtype;
  v_req public.collection_requests%rowtype;
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into v from public.collections where link_code = p_code for update;
  if v.id is null or not v.link_enabled then
    raise exception 'This link doesn''t work any more. Ask the organiser for a new one.' using errcode = 'P0001', hint = 'link_off';
  end if;
  if v.organiser_id = v_uid then
    return jsonb_build_object('collection_id', v.id, 'state', 'organiser');
  end if;
  if exists (select 1 from public.obligations where collection_id = v.id and guest_id = v_uid) then
    return jsonb_build_object('collection_id', v.id, 'state', 'member');
  end if;
  if not v.standalone and private.is_event_guest(v.event_id) then
    perform private.add_collect_share(v, v_uid);
    return jsonb_build_object('collection_id', v.id, 'state', 'member');
  end if;
  if v.status <> 'open' or v.deadline <= now() then
    raise exception 'This collection isn''t taking people any more' using errcode = 'P0001', hint = 'not_open';
  end if;

  select * into v_req from public.collection_requests where collection_id = v.id and user_id = v_uid;
  if v_req.status = 'declined' then
    raise exception 'The organiser said no to this one' using errcode = 'P0001', hint = 'declined';
  end if;
  if v_req.status = 'requested' then
    return jsonb_build_object('collection_id', v.id, 'state', 'requested');
  end if;
  perform private.hit_rate_limit('collect_request:' || v_uid, 30, interval '1 hour');
  -- New, withdrawn, or approved but left before paying: ask again
  insert into public.collection_requests (collection_id, user_id) values (v.id, v_uid)
  on conflict (collection_id, user_id) do update set status = 'requested', created_at = now(), decided_at = null;
  perform private.notify_collection(v.id, array[v.organiser_id], 'collect_requested', v_uid);
  return jsonb_build_object('collection_id', v.id, 'state', 'requested');
end;
$$;

revoke execute on function public.request_to_join(text) from public, anon;
grant execute on function public.request_to_join(text) to authenticated;

drop function if exists public.approve_all_requests(uuid);
drop function if exists private.organiser_knows(uuid, uuid);

notify pgrst, 'reload schema';
