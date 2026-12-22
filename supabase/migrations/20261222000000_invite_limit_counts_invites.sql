-- #351: invite_people counted someone already on the event against the 50-a-day limit.
--
-- The plain case was already skipped before the limit, but a person added between that
-- check and the insert (another invite, or a link accept) was skipped as already_on
-- after being counted. The limit is now counted only for a row this call inserted.
-- Same signature, results and grants as 20261213044750. Safe to re-run.

create or replace function public.invite_people(p_event_id uuid, p_user_ids uuid[])
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_event public.events%rowtype;
  v_ids uuid[];
  v_person uuid;
  v_inserted uuid;
  v_invited uuid[] := '{}';
  v_skipped jsonb := '[]'::jsonb;
  v_name text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  v_ids := array(select distinct u from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u where u is not null);
  if cardinality(v_ids) not between 1 and 50 then
    raise exception 'Pick between 1 and 50 people' using errcode = '22023';
  end if;
  select * into v_event from public.events where id = p_event_id;
  -- One message for "no such event" and "not yours to invite to", so ids can't be probed
  if v_event.id is null or not private.can_invite(v_event.id) then
    raise exception 'You can''t invite people to this event' using errcode = '42501';
  end if;
  v_name := (select full_name from public.profiles where id = v_uid);

  perform set_config('wya.direct_invite', 'on', true);
  foreach v_person in array v_ids loop
    if v_person = v_uid or v_person = v_event.host_id
       or exists (select 1 from public.rsvps where event_id = v_event.id and user_id = v_person) then
      v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'already_on');
    elsif exists (select 1 from public.event_removed_guests where event_id = v_event.id and user_id = v_person) then
      v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'removed');
    elsif exists (select 1 from public.host_mutes where user_id = v_person and host_id = v_uid) then
      v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'unavailable');
    elsif not private.shares_event_with(v_person) then
      v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'not_connected');
    else
      -- Another invite (or a link accept) may add this RSVP after the check above.
      -- Only the transaction that inserts the unique RSVP sends the notification.
      insert into public.rsvps (event_id, user_id, status) values (v_event.id, v_person, 'invited')
      on conflict (event_id, user_id) do nothing
      returning user_id into v_inserted;
      if v_inserted is null then
        v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'already_on');
      else
        -- Counted only once a row was really added; a refusal here still rolls the whole call back
        perform private.hit_rate_limit('direct_invite:' || v_uid, 50, interval '1 day');
        insert into public.notifications (user_id, type, event_id, actor_id, data)
        values (v_person, 'direct_invite', v_event.id, v_uid,
                jsonb_build_object('title', v_event.title, 'actor_name', v_name));
        v_invited := array_append(v_invited, v_person);
      end if;
      v_inserted := null;
    end if;
  end loop;
  perform set_config('wya.direct_invite', '', true);
  return jsonb_build_object('invited', to_jsonb(v_invited), 'skipped', v_skipped);
end;
$$;

revoke execute on function public.invite_people(uuid, uuid[]) from public, anon;
grant execute on function public.invite_people(uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';
