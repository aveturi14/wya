-- A full event refuses new people through its invite links (#228, INV-E8 in docs/flows/invite.md).
-- get_invite_preview already showed "full", but accept_invite only checked expiry and uses, so a
-- signed-in stranger still got an invited row and with it the address, photos and chat.
-- Decision (2026-12-10): refuse, like an expired or used-up link. The host and people already on
-- the event still get through, as before. "Full" matches the preview: Going count >= max_guests.
-- Safe to re-run.

create or replace function public.accept_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.event_invites%rowtype;
  v_personal public.event_personal_invites%rowtype;
  v_event public.events%rowtype;
  v_status text := 'invited';
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  -- Row locks: two people can't both take the last use of a link
  select * into v_invite from public.event_invites where code = p_code for update;
  if v_invite.event_id is null then
    select * into v_personal from public.event_personal_invites where code = p_code for update;
    if v_personal.event_id is null then
      return null;
    end if;
  end if;
  select * into v_event from public.events where id = coalesce(v_invite.event_id, v_personal.event_id);

  if exists (select 1 from public.event_removed_guests where event_id = v_event.id and user_id = v_uid) then
    raise exception 'You were removed from this event' using errcode = '42501';
  end if;
  if v_event.host_id = v_uid
     or exists (select 1 from public.rsvps where event_id = v_event.id and user_id = v_uid) then
    return v_event.id;
  end if;

  -- Before any use is counted or a one-person link is claimed
  if v_event.max_guests is not null
     and (select count(*) from public.rsvps where event_id = v_event.id and status = 'yes') >= v_event.max_guests then
    raise exception 'This event is full. Ask the host to make room.' using errcode = 'P0001', hint = 'invite_full';
  end if;

  if v_personal.code is not null then
    if v_personal.used_by is not null and v_personal.used_by <> v_uid then
      raise exception 'This one-time link has already been used.' using errcode = 'P0001', hint = 'invite_used_up';
    end if;
    update public.event_personal_invites set used_by = v_uid, used_at = now() where code = v_personal.code;
  else
    if v_invite.expires_at is not null and now() >= v_invite.expires_at then
      raise exception 'This invite link has expired. Ask the host for a new one.' using errcode = 'P0001', hint = 'invite_expired';
    end if;
    if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
      raise exception 'This invite link has been used as many times as the host allowed.' using errcode = 'P0001', hint = 'invite_used_up';
    end if;
    update public.event_invites set uses = uses + 1 where event_id = v_invite.event_id;
    if v_invite.requires_approval then
      v_status := 'requested';
    end if;
  end if;

  insert into public.rsvps (event_id, user_id, status)
  values (v_event.id, v_uid, v_status)
  on conflict (event_id, user_id) do nothing;
  return v_event.id;
end;
$$;
