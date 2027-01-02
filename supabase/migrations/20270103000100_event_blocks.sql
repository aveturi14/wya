-- The host removes someone from one event's chat or photos, and can let them back (#562, part of #400).
-- What they already posted stays; they keep the rest of the event, money included.
-- The block hangs on the event and the account, not on the RSVP: someone removed from the event who
-- comes back is still out of chat or photos until the host lets them back.
-- The Chats list (get_my_chats, also the event page's Chat line and unread counts) follows
-- private.can_chat in #561: merge this after it.
-- Safe to re-run.

create table if not exists public.event_blocks (
  event_id uuid not null references public.events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  place text not null check (place in ('chat', 'photos')),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id, place)
);
-- No policies and no grants: read and written only through the functions below
alter table public.event_blocks enable row level security;
revoke all on public.event_blocks from anon, authenticated;

create or replace function private.is_blocked(p_event_id uuid, p_user_id uuid, p_place text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.event_blocks where event_id = p_event_id and user_id = p_user_id and place = p_place
  );
$$;
revoke execute on function private.is_blocked(uuid, uuid, text) from public, anon;
-- The album's storage policies run as the signed-in person
grant execute on function private.is_blocked(uuid, uuid, text) to authenticated;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'joined', 'rsvp', 'event_updated', 'event_cancelled',
  'pledge_added', 'pledge_released', 'pledge_owed', 'payment_claimed', 'payment_disputed',
  'excuse_submitted', 'excuse_resolved', 'debt_waived', 'maybe_reminder', 'maybe_expired',
  'photos_added',
  'join_requested', 'join_approved',
  'split_owed',
  'rsvp_reminder', 'excuse_prompt',
  'event_locked',
  'direct_invite',
  'receipt_to_claim', 'receipt_ready', 'receipt_reopened',
  'wallet_paid',
  'collect_started', 'collect_paid', 'collect_confirmed', 'collect_funded', 'collect_unfunded', 'collect_booked',
  'collect_expired', 'collect_cancelled', 'collect_refund_requested', 'collect_refunded', 'collect_refund_refused', 'collect_reminder',
  'collect_requested', 'collect_approved', 'collect_declined',
  'event_blocked'
));

create or replace function public.set_event_block(p_event uuid, p_user uuid, p_place text, p_blocked boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if not private.is_event_host(p_event) then
    raise exception 'Only the host can do this' using errcode = '42501';
  end if;
  if p_place is null or p_place not in ('chat', 'photos') or p_blocked is null then
    raise exception 'Choose chat or photos' using errcode = '22023';
  end if;

  if not p_blocked then
    delete from public.event_blocks where event_id = p_event and user_id = p_user and place = p_place;
    return;
  end if;

  if p_user = v_uid or not exists (
    select 1 from public.rsvps where event_id = p_event and user_id = p_user and status <> 'requested'
  ) then
    raise exception 'They aren''t a guest of this event' using errcode = '22023', hint = 'not_a_guest';
  end if;
  insert into public.event_blocks (event_id, user_id, place) values (p_event, p_user, p_place)
  on conflict do nothing;
  if found then
    insert into public.notifications (user_id, type, event_id, actor_id, data)
    select p_user, 'event_blocked', e.id, v_uid,
           jsonb_build_object('title', e.title, 'actor_name', p.full_name, 'place', p_place)
    from public.events e left join public.profiles p on p.id = v_uid
    where e.id = p_event;
  end if;
end;
$$;

-- The host sees every block on the event; a guest sees only their own
create or replace function public.get_event_blocks(p_event uuid)
returns table (user_id uuid, place text) language sql stable security definer set search_path = '' as $$
  select b.user_id, b.place from public.event_blocks b
  where b.event_id = p_event
    and (private.is_event_host(p_event) or (b.user_id = (select auth.uid()) and private.is_event_guest(p_event)))
  order by b.created_at;
$$;

revoke execute on function public.set_event_block(uuid, uuid, text, boolean) from public, anon;
revoke execute on function public.get_event_blocks(uuid) from public, anon;
grant execute on function public.set_event_block(uuid, uuid, text, boolean) to authenticated;
grant execute on function public.get_event_blocks(uuid) to authenticated;

------------------------------------------------------------------------------
-- Chat. can_chat is only about chat (messages, polls, the plan), so money, the address and the
-- rest of the event are untouched.
------------------------------------------------------------------------------
create or replace function private.can_chat(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (private.is_event_host(p_event_id) or exists (
    select 1 from public.rsvps
    where event_id = p_event_id and user_id = (select auth.uid()) and status in ('yes', 'maybe')
  )) and not private.is_blocked(p_event_id, (select auth.uid()), 'chat');
$$;

-- Splits and bills still work for someone removed from chat; only their card isn't posted
-- (split_bills.message_id and receipts.message_id stay null)
create or replace function private.post_message(
  p_event_id uuid, p_user_id uuid, p_kind text, p_content text, p_data jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if private.is_blocked(p_event_id, p_user_id, 'chat') then
    return null;
  end if;
  insert into public.chat_messages (event_id, user_id, kind, content, data)
  values (p_event_id, p_user_id, p_kind, p_content, p_data)
  returning id into v_id;
  return v_id;
end;
$$;

-- These two let the author change a chat card without asking can_chat
create or replace function public.close_poll(p_message_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_poll public.chat_messages%rowtype;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  select * into v_poll from public.chat_messages where id = p_message_id and kind = 'poll';
  if v_poll.id is null or not (v_poll.user_id = v_uid or private.is_event_host(v_poll.event_id))
     or private.is_blocked(v_poll.event_id, v_uid, 'chat') then
    raise exception 'Only the person who started the poll, or the host, can close it' using errcode = '42501';
  end if;
  update public.chat_messages set data = jsonb_set(data, '{closed}', 'true'::jsonb) where id = p_message_id;
end;
$$;

create or replace function public.remove_plan_item(p_item_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_item public.plan_items%rowtype;
begin
  select * into v_item from public.plan_items where id = p_item_id;
  if v_item.id is null or not (v_item.created_by = (select auth.uid()) or private.is_event_host(v_item.event_id))
     or private.is_blocked(v_item.event_id, (select auth.uid()), 'chat') then
    raise exception 'Only whoever added it, or the host, can remove it' using errcode = '42501';
  end if;
  delete from public.plan_items where id = p_item_id;
end;
$$;

-- The plan is posted in the chat, and any guest can read it without can_chat
drop policy if exists "Event people see the plan" on public.plan_items;
create policy "Event people see the plan" on public.plan_items for select to authenticated
  using ((private.is_event_host(event_id) or private.is_event_guest(event_id))
         and not private.is_blocked(event_id, (select auth.uid()), 'chat'));

create or replace function public.get_plan(p_event_id uuid)
returns table (id uuid, item_order int, title text, duration_minutes int, fixed_start timestamptz,
               starts_at timestamptz, ends_at timestamptz, conflict boolean, created_by uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cursor timestamptz;
  v_item record;
  v_first boolean := true;
begin
  if not (private.is_event_host(p_event_id) or private.is_event_guest(p_event_id))
     or private.is_blocked(p_event_id, (select auth.uid()), 'chat') then
    return;
  end if;
  select e.date into v_cursor from public.events e where e.id = p_event_id;
  for v_item in
    select p.id, p.position, p.title, p.duration_minutes, p.fixed_start, p.created_by
    from public.plan_items p where p.event_id = p_event_id order by p.position
  loop
    id := v_item.id; item_order := v_item.position; title := v_item.title;
    duration_minutes := v_item.duration_minutes; fixed_start := v_item.fixed_start; created_by := v_item.created_by;
    if v_item.fixed_start is not null then
      -- A booking keeps its time; it clashes if the previous thing runs past it
      conflict := not v_first and v_cursor > v_item.fixed_start;
      starts_at := v_item.fixed_start;
    else
      conflict := false;
      starts_at := v_cursor;
    end if;
    ends_at := starts_at + make_interval(mins => v_item.duration_minutes);
    v_cursor := ends_at;
    v_first := false;
    return next;
  end loop;
end;
$$;

------------------------------------------------------------------------------
-- Photos: no seeing or adding, and what they added stays (so they can't delete it either)
------------------------------------------------------------------------------
create or replace function private.can_view_photos(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (private.is_event_host(p_event_id) or exists (
    select 1 from public.rsvps where event_id = p_event_id and user_id = (select auth.uid())
      and status not in ('requested', 'no')
  )) and not private.is_blocked(p_event_id, (select auth.uid()), 'photos');
$$;

create or replace function private.can_add_photos(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id
      and now() < e.date + interval '30 days'
      and (
        e.host_id = (select auth.uid())
        or exists (
          select 1 from public.rsvps r
          where r.event_id = e.id and r.user_id = (select auth.uid())
            and r.status = 'yes' and r.attended is not false
        )
      )
  ) and not private.is_blocked(p_event_id, (select auth.uid()), 'photos');
$$;

-- Your own files stay visible without access to the event, except when the host removed you
drop policy if exists "Album: viewers can read" on storage.objects;
create policy "Album: viewers can read" on storage.objects for select to authenticated
  using (
    bucket_id = 'album'
    and (
      private.can_view_photos(private.album_event(name))
      or (split_part(name, '/', 2) = (select auth.uid())::text
          and not private.is_blocked(private.album_event(name), (select auth.uid()), 'photos'))
    )
  );
drop policy if exists "Album: owner or host can delete" on storage.objects;
create policy "Album: owner or host can delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'album'
    and (
      private.is_event_host(private.album_event(name))
      or (split_part(name, '/', 2) = (select auth.uid())::text
          and not private.is_blocked(private.album_event(name), (select auth.uid()), 'photos'))
    )
  );

create or replace function public.delete_photo(p_photo_id uuid)
returns table (path text, thumb_path text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
    with gone as (
      delete from public.photos p
      where p.id = p_photo_id
        and (private.is_event_host(p.event_id)
             or (p.user_id = (select auth.uid()) and not private.is_blocked(p.event_id, p.user_id, 'photos')))
      returning p.path, p.thumb_path
    )
    select gone.path, gone.thumb_path from gone;
  if not found then
    raise exception 'Photo not found' using errcode = '42501';
  end if;
end;
$$;

-- As before, and nothing about the album to someone removed from it
create or replace function private.notify_photo_added()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_title text := (select title from public.events where id = new.event_id);
  v_name text := (select full_name from public.profiles where id = new.user_id);
begin
  -- The host and everyone Going, except whoever added the photo
  with recipients as (
    select r.uid from (
      select host_id as uid from public.events where id = new.event_id
      union
      select user_id from public.rsvps where event_id = new.event_id and status = 'yes'
    ) r
    where not private.is_blocked(new.event_id, r.uid, 'photos')
  ),
  bumped as (
    update public.notifications n
    set actor_id = new.user_id,
        created_at = now(),
        data = n.data || jsonb_build_object(
          'actor_name', v_name,
          'count', coalesce((n.data->>'count')::int, 0) + 1,
          'uploaders', (
            select jsonb_agg(distinct u)
            from jsonb_array_elements_text(coalesce(n.data->'uploaders', '[]'::jsonb) || to_jsonb(new.user_id::text)) u
          )
        )
    where n.type = 'photos_added' and n.event_id = new.event_id and n.read_at is null
      and n.user_id in (select uid from recipients where uid <> new.user_id)
    returning n.user_id
  )
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select uid, 'photos_added', new.event_id, new.user_id,
         jsonb_build_object('title', v_title, 'actor_name', v_name, 'count', 1, 'uploaders', jsonb_build_array(new.user_id::text))
  from recipients
  where uid <> new.user_id and uid not in (select user_id from bumped);
  return new;
end;
$$;

notify pgrst, 'reload schema';
