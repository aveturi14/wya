-- #498: the host decides who joins. Re-runnable.
-- 1. A removed guest, signed in, can't send "Can't go" through the invite link.
-- 2. Someone the host hasn't let in, waiting or (when the event needs approval) never asked, becomes
--    Going through a collection only when the host approves them (ROLE-D2).

create or replace function public.decline_invite(p_code text, p_name text default null, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_event uuid;
  v_status text;
  v_cap int;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_code is null or char_length(p_code) > 64 then
    raise exception 'This invite link is no longer valid.' using errcode = 'P0001', hint = 'invite_invalid';
  end if;
  select p.event_id, p.link_status into v_event, v_status from public.get_invite_preview(p_code) p;
  -- A full event can still hear "no"; an expired or used-up link can't
  if v_event is null or v_status not in ('open', 'full') then
    raise exception 'This invite link is no longer valid.' using errcode = 'P0001', hint = 'invite_invalid';
  end if;
  -- For people with no place on the event: the host and anyone with an RSVP row (member, declined,
  -- asking) answer on the event itself, so this can't stand in for or add to their answer
  if (select auth.uid()) is not null and (
       private.is_event_host(v_event)
       or exists (select 1 from public.rsvps r where r.event_id = v_event and r.user_id = (select auth.uid()))) then
    raise exception 'You''re already on this event. Answer on the event page.' using errcode = 'P0001', hint = 'already_member';
  end if;
  -- Removed people have no RSVP row left, so they need their own check. Doesn't say why (invite screen rule)
  if exists (select 1 from public.event_removed_guests r where r.event_id = v_event and r.user_id = (select auth.uid())) then
    raise exception 'You can''t answer this invite. Ask the host if you think that''s wrong.' using errcode = 'P0001', hint = 'already_member';
  end if;
  if char_length(v_name) > 60 or char_length(v_note) > 280 then
    raise exception 'That''s a bit long. Keep the name under 60 characters and the note under 280.' using errcode = 'P0001', hint = 'too_long';
  end if;

  -- One decline at a time per link, so the cap can't be raced past
  perform pg_advisory_xact_lock(hashtextextended('link_decline:' || p_code, 0));
  perform private.hit_rate_limit('link_decline:' || p_code, 10, interval '10 minutes');

  select coalesce(
           (select least(i.max_uses, 50) from public.event_invites i where i.code = p_code and i.max_uses is not null),
           (select 1 from public.event_personal_invites pi where pi.code = p_code),
           50)
    into v_cap;
  if (select count(*) from public.link_declines d where d.code = p_code) >= v_cap then
    raise exception 'This invite has had all the answers it can take. Let the host know another way.' using errcode = 'P0001', hint = 'decline_cap';
  end if;

  insert into public.link_declines (event_id, code, name, note) values (v_event, p_code, v_name, v_note);
end;
$$;
revoke execute on function public.decline_invite(text, text, text) from public;
grant execute on function public.decline_invite(text, text, text) to anon, authenticated;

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
  -- Joining a collection never gets round the host's approval (#498)
  if not private.is_event_host(p.event_id)
     and not exists (select 1 from public.rsvps r where r.event_id = p.event_id and r.user_id = p_user and r.status <> 'requested')
     and (exists (select 1 from public.rsvps r where r.event_id = p.event_id and r.user_id = p_user)
          or exists (select 1 from public.event_invites i where i.event_id = p.event_id and i.requires_approval)) then
    raise exception 'The host needs to let them in first' using errcode = 'P0001', hint = 'join_pending';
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
