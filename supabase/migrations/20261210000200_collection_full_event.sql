-- Letting someone into a collection on a full event (#223, COL-E12 in docs/flows/collections.md).
-- Since #212 a collection seat on an event also means going, and the RSVP trigger refused that once
-- the event hit its guest limit, with a message about the event. Decision (2026-12-10): the host's
-- limit holds, because any guest who's going can start a collection. Now the join is refused before
-- any debt is made, with a message about the collection. rsvp_capacity stays as the guard.
-- Safe to re-run.

create or replace function private.add_collect_share(p public.collections, p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_ob uuid;
begin
  select id into v_ob from public.obligations where collection_id = p.id and guest_id = p_user;
  if v_ob is not null then return v_ob; end if;
  if p.status <> 'open' or p.deadline <= now() then
    raise exception 'This collection isn''t taking people any more' using errcode = 'P0001', hint = 'not_open';
  end if;
  if p.max_people is not null and cardinality(private.collection_members(p.id)) >= p.max_people then
    raise exception 'It''s full' using errcode = 'P0001', hint = 'full';
  end if;
  perform private.make_collection_guest(p, p_user);  -- first, so a full event refuses before the debt
  insert into public.obligations (event_id, guest_id, host_id, amount_cents, reason, kind, collection_id)
  values (p.event_id, p_user, p.organiser_id, p.per_person_cents, 'collection', 'collect', p.id)
  returning id into v_ob;
  perform private.check_collection_funding(p.id);
  return v_ob;
end;
$$;
revoke execute on function private.add_collect_share(public.collections, uuid) from public, anon, authenticated;

create or replace function private.make_collection_guest(p public.collections, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_max int;
begin
  if p.standalone
     or exists (select 1 from public.events e where e.id = p.event_id and (e.host_id = p_user or e.kind = 'collection'))
     or exists (select 1 from public.event_removed_guests r where r.event_id = p.event_id and r.user_id = p_user)
     or exists (select 1 from public.rsvps r where r.event_id = p.event_id and r.user_id = p_user and r.status = 'yes') then
    return;
  end if;
  -- Locked as rsvp_capacity locks it, so two approvals can't both take the last spot
  select e.max_guests into v_max from public.events e where e.id = p.event_id for update;
  if v_max is not null
     and (select count(*) from public.rsvps r where r.event_id = p.event_id and r.status = 'yes') >= v_max then
    raise exception 'The event is full, so no one else can join this collection' using errcode = 'P0001', hint = 'event_full';
  end if;
  insert into public.rsvps (event_id, user_id, status) values (p.event_id, p_user, 'invited')
  on conflict (event_id, user_id) do nothing;
  update public.rsvps set status = 'yes' where event_id = p.event_id and user_id = p_user and status <> 'yes';
end;
$$;
revoke execute on function private.make_collection_guest(public.collections, uuid) from public, anon, authenticated;
