-- Being let into a collection that belongs to an event means going to it (#212).
-- Before, approving a request or taking a share left the person with no RSVP: no event on their
-- Home, no address or chat, and "0 going" for the organiser. This reverses decision L-2 for event
-- collections only. Standalone collections keep their hidden event and give no event access.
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
  insert into public.obligations (event_id, guest_id, host_id, amount_cents, reason, kind, collection_id)
  values (p.event_id, p_user, p.organiser_id, p.per_person_cents, 'collection', 'collect', p.id)
  returning id into v_ob;
  perform private.make_collection_guest(p, p_user);
  perform private.check_collection_funding(p.id);
  return v_ob;
end;
$$;
revoke execute on function private.add_collect_share(public.collections, uuid) from public, anon, authenticated;

-- An RSVP of yes on the collection's event. The row is made first and then moved to yes so the
-- guest limit and pledge rules apply, as they do for any RSVP. A removed guest is not added back.
create or replace function private.make_collection_guest(p public.collections, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p.standalone
     or exists (select 1 from public.events e where e.id = p.event_id and (e.host_id = p_user or e.kind = 'collection'))
     or exists (select 1 from public.event_removed_guests r where r.event_id = p.event_id and r.user_id = p_user) then
    return;
  end if;
  insert into public.rsvps (event_id, user_id, status) values (p.event_id, p_user, 'invited')
  on conflict (event_id, user_id) do nothing;
  update public.rsvps set status = 'yes' where event_id = p.event_id and user_id = p_user and status <> 'yes';
end;
$$;
revoke execute on function private.make_collection_guest(public.collections, uuid) from public, anon, authenticated;

-- People already in an event collection (not refunded) become guests too
do $$
declare r record;
begin
  for r in
    select c, o.guest_id
    from public.obligations o
    join public.collections c on c.id = o.collection_id
    where o.kind = 'collect' and o.refunded_at is null and o.refund_requested_at is null
      and o.status in ('owed', 'paid')
  loop
    -- a full event shouldn't stop the migration; that person simply stays as they were
    begin
      perform private.make_collection_guest(r.c, r.guest_id);
    exception when others then
      raise notice 'skipped %: %', r.guest_id, sqlerrm;
    end;
  end loop;
end;
$$;
