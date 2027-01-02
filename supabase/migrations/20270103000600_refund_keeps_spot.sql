-- A waiting refund request keeps its spot until the organiser answers (#578). Before, the spot opened as soon as
-- someone asked. If another person took it and the answer was "No refund" or "Not received", a collection for two
-- had three people in it.
-- Safe to re-run.

-- Who holds a spot: everyone with a share until it's refunded. Joining, can_join, the link's count and the event
-- invite's collection all ask this, so they agree.
create or replace function private.collection_members(p_collection_id uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(o.guest_id), '{}') from public.obligations o
  where o.collection_id = p_collection_id and o.refunded_at is null;
$$;

-- Who counts towards the total, and hears that it's funded or booked: not someone waiting for their money back
create or replace function private.collection_active_members(p_collection_id uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(o.guest_id), '{}') from public.obligations o
  where o.collection_id = p_collection_id and private.collect_share_active(o);
$$;
revoke execute on function private.collection_active_members(uuid) from public, anon, authenticated;

-- The three that send those messages, otherwise unchanged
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
      select u from unnest(array_append(private.collection_active_members(v.id), v.organiser_id)) u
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

create or replace function public.go_ahead_anyway(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.collections%rowtype := private.collection_for_organiser(p_id);
begin
  if v.status <> 'open' then
    raise exception 'This collection isn''t open' using errcode = 'P0001', hint = 'not_open';
  end if;
  if not exists (select 1 from public.obligations o where o.collection_id = v.id and o.status = 'paid'
                 and o.confirmed_at is not null and private.collect_share_active(o)) then
    raise exception 'Confirm at least one payment first' using errcode = 'P0001', hint = 'none_confirmed';
  end if;
  update public.collections set go_ahead_short = true, status = 'funded', funded_at = now() where id = v.id;
  perform private.notify_collection(v.id, private.collection_active_members(v.id), 'collect_funded', v.organiser_id,
    jsonb_build_object('short', true));
  perform private.sync_collect_card(v.id);
end;
$$;

create or replace function public.mark_booked(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.collections%rowtype := private.collection_for_organiser(p_id);
begin
  if v.status = 'booked' then return; end if;
  if v.status <> 'funded' then
    raise exception 'It has to be funded before you book' using errcode = 'P0001', hint = 'not_funded';
  end if;
  update public.collections set status = 'booked', booked_at = now() where id = v.id;
  perform private.notify_collection(v.id, private.collection_active_members(v.id), 'collect_booked', v.organiser_id);
  perform private.sync_collect_card(v.id);
end;
$$;
