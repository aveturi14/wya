-- Declined guests and phone numbers (access matrix, #102).
--
-- "Can't go" keeps the event and who's going (so they can change their mind) but not the address or
-- the album. Nobody reads another person's phone number; you read your own through get_my_phone().
--
-- Safe to re-run.

create or replace function private.can_view_photos(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_event_host(p_event_id) or exists (
    select 1 from public.rsvps where event_id = p_event_id and user_id = (select auth.uid())
      and status not in ('requested', 'no')
  );
$$;

create or replace function public.get_event_addresses(p_event_ids uuid[])
returns table (event_id uuid, address text) language sql stable security definer set search_path = '' as $$
  select e.id, e.address from public.events e
  where e.id = any(p_event_ids) and (
    e.host_id = (select auth.uid())
    or exists (
      select 1 from public.rsvps r
      where r.event_id = e.id and r.user_id = (select auth.uid()) and r.status not in ('requested', 'no')
        and (e.deposit_mode <> 'pledge' or r.status in ('yes', 'maybe'))
    )
  );
$$;

-- Column grants: a table-wide select would include phone
revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, avatar_url, created_at) on public.profiles to anon, authenticated;

create or replace function public.get_my_phone()
returns text language sql stable security definer set search_path = '' as $$
  select phone from public.profiles where id = (select auth.uid());
$$;
revoke execute on function public.get_my_phone() from public, anon;
grant execute on function public.get_my_phone() to authenticated;

-- Declined guests can't invite: link, one-person link or direct invite
create or replace function private.can_invite(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_event_host(p_event_id) or exists (
    select 1 from public.rsvps r join public.events e on e.id = r.event_id
    where r.event_id = p_event_id and r.user_id = (select auth.uid())
      and r.status not in ('requested', 'no') and e.allow_guest_invites
  );
$$;

create or replace function public.get_invite_code(p_event_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select i.code from public.event_invites i where i.event_id = p_event_id and private.can_invite(p_event_id);
$$;

create or replace function public.create_personal_invite(p_event_id uuid, p_label text default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if not private.can_invite(p_event_id) then
    raise exception 'You can''t invite people to this event' using errcode = '42501';
  end if;
  perform private.hit_rate_limit('personal_invite:' || v_uid, 50, interval '1 day');
  insert into public.event_personal_invites (event_id, created_by, label)
  values (p_event_id, v_uid, nullif(left(btrim(coalesce(p_label, '')), 40), ''))
  returning code into v_code;
  return v_code;
end;
$$;

create or replace function public.approve_action(p_action_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_action public.agent_actions%rowtype;
  v_event public.events%rowtype;
  v_person uuid;
  v_invited uuid[] := '{}';
  v_skipped jsonb := '[]'::jsonb;
  v_result jsonb;
  v_code text;
  v_name text;
begin
  select * into v_action from public.agent_actions where id = p_action_id and user_id = v_uid for update;
  if v_action.id is null then
    raise exception 'Not found' using errcode = '42501';
  end if;
  if v_action.status <> 'proposed' then
    raise exception 'This has already been handled' using errcode = 'P0001', hint = 'already_handled';
  end if;
  if now() > v_action.expires_at then
    raise exception 'This suggestion has expired' using errcode = 'P0001', hint = 'expired';
  end if;
  select * into v_event from public.events where id = v_action.event_id;
  v_name := (select full_name from public.profiles where id = v_uid);

  if v_action.kind = 'invite_people' then
    if not private.can_invite(v_event.id) then
      raise exception 'Only the host can invite people to this event' using errcode = '42501';
    end if;
    perform set_config('wya.direct_invite', 'on', true);
    for v_person in select (jsonb_array_elements_text(v_action.payload->'user_ids'))::uuid loop
      if v_person = v_uid or v_person = v_event.host_id
         or exists (select 1 from public.rsvps where event_id = v_event.id and user_id = v_person) then
        v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'already_on');
      elsif exists (select 1 from public.event_removed_guests where event_id = v_event.id and user_id = v_person) then
        v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'removed');
      elsif exists (select 1 from public.host_mutes where user_id = v_person and host_id = v_uid) then
        -- Reported like any other "can't", so the mute stays private
        v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'unavailable');
      elsif not private.shares_event_with(v_person) then
        v_skipped := v_skipped || jsonb_build_object('user_id', v_person, 'reason', 'not_connected');
      else
        perform private.hit_rate_limit('direct_invite:' || v_uid, 50, interval '1 day');
        insert into public.rsvps (event_id, user_id, status) values (v_event.id, v_person, 'invited');
        insert into public.notifications (user_id, type, event_id, actor_id, data)
        values (v_person, 'direct_invite', v_event.id, v_uid,
                jsonb_build_object('title', v_event.title, 'actor_name', v_name));
        v_invited := array_append(v_invited, v_person);
      end if;
    end loop;
    perform set_config('wya.direct_invite', '', true);
    v_result := jsonb_build_object('invited', to_jsonb(v_invited), 'skipped', v_skipped);
    update public.agent_actions set status = 'executed', decided_at = now(), executed_at = now(), result = v_result where id = v_action.id;

  elsif v_action.kind = 'send_reminder' then
    v_result := jsonb_build_object('reminded', public.remind_unanswered(v_event.id));
    update public.agent_actions set status = 'executed', decided_at = now(), executed_at = now(), result = v_result where id = v_action.id;

  else
    -- share_link: the same rules as get_invite_code; the app adds its web address to `url`
    v_code := public.get_invite_code(v_event.id);
    if v_code is null then
      raise exception 'Only the host can share the link for this event' using errcode = '42501';
    end if;
    v_result := jsonb_build_object(
      'url', '/invite/' || v_code,
      'text', coalesce(split_part(v_name, ' ', 1), 'Someone') || ' invited you to ' || v_event.title,
      'channel', v_action.payload->>'channel');
    update public.agent_actions set status = 'approved', decided_at = now(), result = v_result where id = v_action.id;
  end if;
  return v_result;
end;
$$;
