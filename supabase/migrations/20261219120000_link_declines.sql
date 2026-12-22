-- J3 (#317): "Can't go" without an account. A signed-out visitor with an invite link can tell the host
-- they can't make it, with an optional name and note. This loosens "signed-out visitors get only the
-- previews" on purpose (redesign decision 1): one more signed-out function, which writes a row and
-- returns nothing. Only the host reads the rows (in get_guest_list). Re-runnable.

create table if not exists public.link_declines (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  code text not null,
  name text check (name is null or char_length(name) between 1 and 60),
  note text check (note is null or char_length(note) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists link_declines_code_idx on public.link_declines (code);
create index if not exists link_declines_event_idx on public.link_declines (event_id);

alter table public.link_declines enable row level security;
revoke all on public.link_declines from public, anon, authenticated;
-- The host may read and clear their event's declines (spam, tests); nobody writes them directly
grant select, delete on public.link_declines to authenticated;
drop policy if exists "Hosts read their declines" on public.link_declines;
create policy "Hosts read their declines" on public.link_declines for select to authenticated
  using (private.is_event_host(event_id));
drop policy if exists "Hosts clear their declines" on public.link_declines;
create policy "Hosts clear their declines" on public.link_declines for delete to authenticated
  using (private.is_event_host(event_id));

-- Records "can't make it" for whoever holds a working link. Returns nothing, so it reveals no more than
-- get_invite_preview already does. Limits: 10 attempts per link per 10 minutes, and no more declines
-- than the link has places (its max_uses, a one-person invite's 1, else 50).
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
  -- asking, removed) answer on the event itself, so this can't stand in for or add to their answer
  if (select auth.uid()) is not null and (
       private.is_event_host(v_event)
       or exists (select 1 from public.rsvps r where r.event_id = v_event and r.user_id = (select auth.uid()))) then
    raise exception 'You''re already on this event. Answer on the event page.' using errcode = 'P0001', hint = 'already_member';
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

-- The host's guest list gains the no-account declines: status 'no', the decline's id as user_id (it is
-- never a profile), no_account true. Guests still get only Going/Maybe rows.
drop function if exists public.get_guest_list(uuid);
create function public.get_guest_list(p_event_id uuid)
returns table (user_id uuid, full_name text, avatar_url text, status text, additional_details text,
               pledge_cents int, attended boolean, reliability jsonb, checked_in_at timestamptz, no_account boolean)
language sql stable security definer set search_path = '' as $$
  select * from (
    select r.user_id, p.full_name, p.avatar_url, r.status,
           case when private.is_event_host(p_event_id) then r.additional_details end as additional_details,
           case when private.is_event_host(p_event_id) then r.pledge_cents end as pledge_cents,
           case when private.is_event_host(p_event_id) then r.attended end as attended,
           case when private.is_event_host(p_event_id) then (select to_jsonb(rel) from public.get_reliability(r.user_id) rel) end as reliability,
           case when private.is_event_host(p_event_id) then r.checked_in_at end as checked_in_at,
           false as no_account
    from public.rsvps r
    left join public.profiles p on p.id = r.user_id
    where r.event_id = p_event_id
      and (
        private.is_event_host(p_event_id)
        or (private.is_event_guest(p_event_id) and r.status in ('yes', 'maybe'))
      )
    union all
    select d.id, d.name, null, 'no', d.note, null, null, null, null, true
    from public.link_declines d
    where d.event_id = p_event_id and private.is_event_host(p_event_id)
  ) g
  order by g.full_name nulls last;
$$;
revoke execute on function public.get_guest_list(uuid) from public, anon;
grant execute on function public.get_guest_list(uuid) to authenticated;

-- decline_invite joins the signed-out allowlist; anything else signed out still shows as a gap
create or replace function private.access_gaps()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(gap order by gap), '{}') from (
    select 'no row-level security: ' || c.relname as gap from pg_catalog.pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity
    union all
    select 'signed-out rights on: ' || c.relname from pg_catalog.pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or has_any_column_privilege('anon', c.oid, 'select, insert, update, references'))
    union all
    select 'signed-out can call: ' || p.proname from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
      and p.proname not in ('get_invite_preview', 'get_invite_preview_v2', 'get_collection_preview', 'decline_invite')
  ) gaps;
$$;
revoke execute on function private.access_gaps() from public, anon, authenticated;

notify pgrst, 'reload schema';
