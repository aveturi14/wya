-- #561 (part of #400): report a message, photo or person, and hide a person for yourself. Safe to re-run.

------------------------------------------------------------------------------
-- Reports: only the wya team reads them (no client rights at all). No foreign keys, on purpose: a
-- report outlives the event, the item and both accounts, and never blocks deleting any of them.
-- So the text or file path is copied here when it's made (the file itself may be deleted later).
------------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null,
  kind text not null check (kind in ('message', 'photo', 'person')),
  target_id uuid not null,
  event_id uuid not null,
  reported_id uuid not null,
  type text not null check (type in ('spam', 'harassment', 'nudity', 'hate', 'other')),
  note text check (char_length(note) <= 500),
  content text,
  image_path text,
  reported_is_host boolean not null,
  serious boolean generated always as (type in ('nudity', 'hate')) stored,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  -- A person can be reported once at each event; a message or photo only has one
  unique (reporter_id, kind, target_id, event_id)
);
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;

-- People the caller hid. Read and written only through the functions, so the other person never knows.
create table if not exists public.hidden_people (
  user_id uuid not null references auth.users on delete cascade,
  hidden_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hidden_id),
  check (user_id <> hidden_id)
);
alter table public.hidden_people enable row level security;
revoke all on public.hidden_people from public, anon, authenticated;

------------------------------------------------------------------------------
-- Report
------------------------------------------------------------------------------
create or replace function public.report_item(p_kind text, p_target uuid, p_event uuid, p_type text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_reported uuid;
  v_content text;
  v_path text;
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;

  if p_kind = 'message' then
    select c.user_id, c.content, c.image_path into v_reported, v_content, v_path from public.chat_messages c
    where c.id = p_target and c.event_id = p_event and c.kind in ('text', 'image') and private.can_chat(p_event);
  elsif p_kind = 'photo' then
    select p.user_id, p.path into v_reported, v_path from public.photos p
    where p.id = p_target and p.event_id = p_event and private.can_view_photos(p_event);
  elsif p_kind = 'person' then
    -- Only the host sees who's asking to join, so only they can report them
    select p_target into v_reported from public.events e
    where e.id = p_event and (private.is_event_host(p_event) or private.is_event_guest(p_event))
      and (e.host_id = p_target or exists (
        select 1 from public.rsvps r
        where r.event_id = e.id and r.user_id = p_target and (r.status <> 'requested' or e.host_id = v_uid)));
  end if;

  -- One answer for "no such thing" and "not yours to see"
  if v_reported is null then
    raise exception 'You can''t report that' using errcode = '42501', hint = 'cant_report';
  end if;
  if v_reported = v_uid then
    raise exception 'You can''t report yourself' using errcode = 'P0001', hint = 'own_item';
  end if;

  insert into public.reports (reporter_id, kind, target_id, event_id, reported_id, type, note, content, image_path, reported_is_host)
  select v_uid, p_kind, p_target, p_event, v_reported, p_type, nullif(btrim(p_note), ''), v_content, v_path, e.host_id = v_reported
  from public.events e where e.id = p_event
  on conflict (reporter_id, kind, target_id, event_id) do nothing;
  if not found then
    raise exception 'You''ve already reported this' using errcode = 'P0001', hint = 'already_reported';
  end if;
  perform private.hit_rate_limit('report:' || v_uid, 20, interval '1 hour');
end;
$$;

create or replace function public.get_my_reports(p_event uuid)
returns table (kind text, target_id uuid) language sql stable security definer set search_path = '' as $$
  select r.kind, r.target_id from public.reports r
  where r.reporter_id = (select auth.uid()) and r.event_id = p_event;
$$;

------------------------------------------------------------------------------
-- Hide. Messages and photos stay readable (the app covers them with "Show").
------------------------------------------------------------------------------
create or replace function public.hide_person(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  if p_user is not distinct from v_uid or not coalesce(private.shares_event_with(p_user), false) then
    raise exception 'You can''t hide this person' using errcode = '42501', hint = 'cant_hide';
  end if;
  insert into public.hidden_people (user_id, hidden_id) values (v_uid, p_user) on conflict do nothing;
end;
$$;

create or replace function public.unhide_person(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.hidden_people where user_id = (select auth.uid()) and hidden_id = p_user;
$$;

create or replace function public.get_hidden_people()
returns table (user_id uuid, full_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select h.hidden_id, p.full_name, p.avatar_url
  from public.hidden_people h
  left join public.profiles p on p.id = h.hidden_id
  where h.user_id = (select auth.uid())
  order by h.created_at desc;
$$;

revoke execute on function public.report_item(text, uuid, uuid, text, text) from public, anon;
revoke execute on function public.get_my_reports(uuid) from public, anon;
revoke execute on function public.hide_person(uuid) from public, anon;
revoke execute on function public.unhide_person(uuid) from public, anon;
revoke execute on function public.get_hidden_people() from public, anon;
grant execute on function public.report_item(text, uuid, uuid, text, text) to authenticated;
grant execute on function public.get_my_reports(uuid) to authenticated;
grant execute on function public.hide_person(uuid) to authenticated;
grant execute on function public.unhide_person(uuid) to authenticated;
grant execute on function public.get_hidden_people() to authenticated;

------------------------------------------------------------------------------
-- The Chats list skips what you hid or reported
------------------------------------------------------------------------------
create or replace function public.get_my_chats()
returns table (
  event_id uuid, title text, theme text, cover_image text, date timestamptz,
  last_message text, last_sender_id uuid, last_sender_name text, last_message_at timestamptz, unread int
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select e.id, e.title, e.theme, e.cover_image, e.date
    from (
      select id from public.events where host_id = (select auth.uid())
      union
      select event_id from public.rsvps where user_id = (select auth.uid())
    ) k
    join public.events e on e.id = k.id
    where e.kind <> 'collection' and private.can_chat(e.id)
  ),
  -- What the caller hid or reported never shows as the latest line or counts as unread
  skipped as (
    select c.id from public.chat_messages c
    join public.hidden_people h on h.user_id = (select auth.uid()) and h.hidden_id = c.user_id
    union
    select r.target_id from public.reports r where r.reporter_id = (select auth.uid()) and r.kind = 'message'
  )
  select m.id, m.title, m.theme, m.cover_image, m.date,
         case lm.kind
           when 'image' then '📷 Photo'
           when 'poll' then '📊 Poll' || coalesce(': ' || (lm.data->>'question'), '')
           when 'split' then '💸 Split' || coalesce(': ' || (lm.data->>'description'), '')
           when 'receipt' then '🧾 Bill' || coalesce(': ' || (lm.data->>'description'), '')
           when 'collect' then '💰 Collecting' || coalesce(': ' || (lm.data->>'title'), '')
           when 'plan' then '🗓 Plan'
           when 'bot' then 'wya: ' || lm.content
           else coalesce(lm.content, case when lm.image_path is not null then '📷 Photo' end)
         end,
         lm.user_id, lp.full_name, lm.created_at,
         (
           select count(*)::int from public.chat_messages c
           where c.event_id = m.id
             -- `is distinct from`, so messages with no sender (wya's replies) count too
             and c.user_id is distinct from (select auth.uid())
             and not exists (select 1 from skipped s where s.id = c.id)
             and c.created_at > coalesce(cr.last_read_at, '-infinity'::timestamptz)
         )
  from mine m
  left join lateral (
    select c.content, c.image_path, c.user_id, c.created_at, c.kind, c.data from public.chat_messages c
    where c.event_id = m.id and not exists (select 1 from skipped s where s.id = c.id)
    order by c.created_at desc limit 1
  ) lm on true
  left join public.profiles lp on lp.id = lm.user_id
  left join public.chat_reads cr on cr.event_id = m.id and cr.user_id = (select auth.uid())
  -- Most recent conversations first; chats nobody has written in yet go last
  order by lm.created_at desc nulls last, m.date;
$$;

------------------------------------------------------------------------------
-- Deleting your account clears your hidden list and you from others'; the export has both lists.
-- Reports stay.
------------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  -- Things other people are counting on: the person ends them first, so nothing vanishes silently
  if exists (select 1 from public.events where host_id = v_uid and kind <> 'collection' and (kind = 'open' or date >= now())) then
    raise exception 'Delete your upcoming events first' using errcode = 'P0001', hint = 'has_upcoming_events';
  end if;
  if exists (select 1 from public.collections where organiser_id = v_uid and status in ('open', 'funded')) then
    raise exception 'Book or cancel your open collections first' using errcode = 'P0001', hint = 'has_open_collections';
  end if;
  if exists (select 1 from public.obligations where host_id = v_uid and kind = 'collect' and status = 'paid'
             and refund_requested_at is not null and refund_refused_at is null and refunded_at is null) then
    raise exception 'Send the refunds you owe first' using errcode = 'P0001', hint = 'refunds_due';
  end if;

  -- Money they owe has to be settled first. A reported payment isn't settled until it's confirmed
  -- (a wallet payment needs no confirmation).
  if exists (select 1 from public.obligations where guest_id = v_uid
             and (status in ('owed', 'disputed', 'excuse_pending')
                  or (status = 'paid' and confirmed_at is null and paid_via is distinct from 'wallet' and refunded_at is null))) then
    raise exception 'Settle what you owe first. A payment counts once the other person confirms it'
      using errcode = 'P0001', hint = 'has_debts';
  end if;

  -- Nobody can pay or confirm to a deleted person
  update public.obligations set status = 'waived', resolved_at = now()
  where host_id = v_uid and kind <> 'collect' and status in ('owed', 'disputed', 'excuse_pending');
  update public.obligations set excuse = null where guest_id = v_uid;

  delete from public.chat_messages where user_id = v_uid and kind in ('text', 'image');
  delete from public.photos where user_id = v_uid;
  delete from public.rsvps r using public.events e
  where r.event_id = e.id and r.user_id = v_uid and e.host_id <> v_uid and (e.kind = 'open' or e.date >= now());
  update public.rsvps set additional_details = null where user_id = v_uid;
  delete from public.collection_requests where user_id = v_uid and status = 'requested';
  delete from public.notifications where user_id = v_uid or actor_id = v_uid;
  delete from public.payment_methods where user_id = v_uid;
  delete from public.wallet_methods where user_id = v_uid;
  delete from public.circles where owner_id = v_uid;
  delete from public.circle_members where user_id = v_uid;
  delete from public.host_mutes where user_id = v_uid or host_id = v_uid;
  delete from public.hidden_people where user_id = v_uid or hidden_id = v_uid;  -- the account row stays, so no cascade
  delete from public.agent_actions where user_id = v_uid;
  delete from public.agent_grants where user_id = v_uid;
  delete from public.chat_reads where user_id = v_uid;
  delete from private.collection_link_views where user_id = v_uid;
  delete from private.collection_reminders where user_id = v_uid;
  update public.event_personal_invites set used_by = null where used_by = v_uid;

  update public.profiles set full_name = 'Deleted user', avatar_url = null, phone = null where id = v_uid;
  delete from auth.sessions where user_id = v_uid;
  delete from auth.identities where user_id = v_uid;
  update auth.users set email = 'deleted-' || v_uid || '@deleted.invalid', phone = null, encrypted_password = '',
    raw_user_meta_data = '{}'::jsonb, banned_until = '9999-12-31 00:00:00+00' where id = v_uid;
end;
$$;

create or replace function public.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'email', (select email from auth.users where id = v_uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'payment_methods', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.payment_methods x where x.user_id = v_uid),
    'events_hosted', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.events x where x.host_id = v_uid),
    'rsvps', (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('event_title', e.title, 'event_date', e.date)), '[]')
              from public.rsvps r join public.events e on e.id = r.event_id where r.user_id = v_uid),
    'chat_messages', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.chat_messages x where x.user_id = v_uid),
    'photos', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.photos x where x.user_id = v_uid),
    'receipt_claims', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('item', i.name)), '[]')
                       from public.receipt_claims c join public.receipt_items i on i.id = c.item_id where c.user_id = v_uid),
    'collections_organised', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.collections x where x.organiser_id = v_uid),
    'collection_requests', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.collection_requests x where x.user_id = v_uid),
    'poll_votes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.poll_votes x where x.user_id = v_uid),
    'slot_votes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.slot_votes x where x.user_id = v_uid),
    'circles', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('member_ids',
                  (select coalesce(jsonb_agg(m.user_id), '[]') from public.circle_members m where m.circle_id = c.id))), '[]')
                from public.circles c where c.owner_id = v_uid),
    'host_mutes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.host_mutes x where v_uid in (x.user_id, x.host_id)),
    'hidden_people', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.hidden_people x where x.user_id = v_uid),
    -- What they sent, not the copy of someone else's words or anything the team added
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'target_id', x.target_id, 'event_id', x.event_id,
                       'type', x.type, 'note', x.note, 'created_at', x.created_at)), '[]') from public.reports x where x.reporter_id = v_uid),
    'bills_paid_for', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.split_bills x where x.payer_id = v_uid),
    'receipts_scanned', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.receipts x where x.payer_id = v_uid),
    'debts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.obligations x where v_uid in (x.guest_id, x.host_id))
  );
end;
$$;

notify pgrst, 'reload schema';
