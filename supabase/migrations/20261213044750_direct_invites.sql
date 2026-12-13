-- Redesign J6 (#320): one call to invite people.
--
-- Inviting people used to be three round trips built for the assistant:
-- propose_action → approve_action → (share only) mark_action_executed. The invite
-- sheet now makes one call, invite_people(event, people), which does in a single
-- transaction exactly what approve_action's 'invite_people' branch does:
--   * the caller must be allowed to invite (private.can_invite: the host, or a
--     guest who hasn't declined or only asked to join, while the host allows
--     guest invites) -- the same rule as get_invite_code;
--   * each person is skipped, with a reason, if they're already on the event,
--     were removed from it, muted the caller (reported as 'unavailable' so the
--     mute stays private) or share no event with the caller;
--   * everyone else gets an 'invited' RSVP and one 'direct_invite' notification
--     (the host isn't also told "Gary opened your invite": wya.direct_invite);
--   * at most 50 invites a day per person (private.hit_rate_limit), 1 to 50
--     people per call.
-- Everything happens in one transaction, so a refusal or the rate limit leaves
-- no half-sent invites.
--
-- Sharing the link needs no new function: get_invite_code already applies the
-- same rule (private.can_invite), and the app builds the message itself.
--
-- propose_action, approve_action, cancel_action and mark_action_executed are NOT
-- changed, so older app builds and the assistant keep working. Safe to re-run.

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
      perform private.hit_rate_limit('direct_invite:' || v_uid, 50, interval '1 day');
      -- Another invite (or a link accept) may add this RSVP after the check above.
      -- Only the transaction that inserts the unique RSVP sends the notification.
      insert into public.rsvps (event_id, user_id, status) values (v_event.id, v_person, 'invited')
      on conflict (event_id, user_id) do nothing
      returning user_id into v_inserted;
      if v_inserted is null then
        v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'already_on');
      else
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
