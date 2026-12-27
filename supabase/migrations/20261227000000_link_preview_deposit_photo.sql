-- #432: signed-out people with a working link also see a live deposit on the invite and the event's
-- photo on the money link (owner agreed 2026-12-27, docs/redesign/SIGN-IN-AND-INVITES.md). Safe to re-run.

-- v2 plus the deposit's amount and date. Never its title, note, id, link code, people or PayID.
-- v1 and v2 stay for builds already out. deposit_mode/deposit_cents are the switched-off pledges: not these.
create or replace function public.get_invite_preview_v3(p_code text)
returns table (
  event_id uuid, title text, date timestamptz, host_name text, cover_image text, theme text,
  requires_approval boolean, link_status text, poster_line text, stickers text[], venue_name text,
  kind text, going_count int, maybe_count int, deposit_mode text, deposit_cents int, cutoff_hours int,
  invite_note text, collect_cents int, collect_deadline timestamptz
)
language sql stable security definer set search_path = '' as $$
  select p.*, c.per_person_cents, c.deadline
  from public.get_invite_preview_v2(p_code) p
  join public.events e on e.id = p.event_id
  -- At most one row: collections_one_live allows one open collection per event
  left join public.collections c on p.link_status = 'open'
    and c.event_id = e.id and c.organiser_id = e.host_id  -- the page says "Pay <host>"
    and not c.standalone and c.status = 'open' and c.deadline > now()
    and (c.max_people is null or cardinality(private.collection_members(c.id)) < c.max_people);
$$;
revoke execute on function public.get_invite_preview_v3(text) from public;
grant execute on function public.get_invite_preview_v3(text) to anon, authenticated;

-- The money link gains event_image (not returned when the link is off)
create or replace function public.get_collection_preview(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v public.collections%rowtype;
  v_req text;
  v_ob public.obligations%rowtype;
begin
  select * into v from public.collections where link_code = p_code;
  if v.id is null then return null; end if;
  if not v.link_enabled then
    return jsonb_build_object('link_status', 'off', 'title', v.title,
      'organiser_name', (select full_name from public.profiles where id = v.organiser_id));
  end if;
  insert into private.collection_link_views (collection_id, user_id) values (v.id, v_uid);
  if v_uid is not null then
    select status into v_req from public.collection_requests where collection_id = v.id and user_id = v_uid;
    select * into v_ob from public.obligations where collection_id = v.id and guest_id = v_uid;
  end if;
  return jsonb_build_object(
    'link_status', 'open',
    -- The event's photo and nothing else about it; a standalone collection has no event to show (#432)
    'event_image', case when not v.standalone then (select cover_image from public.events where id = v.event_id) end,
    'id', v.id, 'title', v.title, 'merchant_note', v.merchant_note,
    'per_person_cents', v.per_person_cents, 'min_people', v.min_people, 'max_people', v.max_people,
    'target_cents', private.collection_target(v), 'deadline', v.deadline, 'status', v.status,
    'organiser_name', (select full_name from public.profiles where id = v.organiser_id),
    'organiser_avatar', (select avatar_url from public.profiles where id = v.organiser_id),
    'joined', cardinality(private.collection_members(v.id)),
    'confirmed', (select count(*) from public.obligations o where o.collection_id = v.id and o.status = 'paid'
                  and o.confirmed_at is not null and private.collect_share_active(o)),
    -- Signed in: where the caller stands
    'me', case when v_uid is null then null
               when v.organiser_id = v_uid then 'organiser'
               when v_ob.id is not null then 'member'
               when not v.standalone and private.is_event_guest(v.event_id) then 'guest'
               else coalesce(v_req, 'none') end
  );
end;
$$;

revoke execute on function public.get_collection_preview(text) from public;
grant execute on function public.get_collection_preview(text) to anon, authenticated;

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
      and p.proname not in ('get_invite_preview', 'get_invite_preview_v2', 'get_invite_preview_v3', 'get_collection_preview', 'decline_invite')
  ) gaps;
$$;
revoke execute on function private.access_gaps() from public, anon, authenticated;

notify pgrst, 'reload schema';
