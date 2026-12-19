-- Hosts can write a separate note for the invite preview. Existing links and clients keep v1.
alter table public.events add column if not exists invite_note text;
grant select (invite_note) on public.events to authenticated;

create or replace function public.get_invite_preview_v2(p_code text)
returns table (
  event_id uuid, title text, date timestamptz, host_name text, cover_image text, theme text,
  requires_approval boolean, link_status text, poster_line text, stickers text[], venue_name text,
  kind text, going_count int, maybe_count int, deposit_mode text, deposit_cents int, cutoff_hours int,
  invite_note text
)
language sql stable security definer set search_path = '' as $$
  select p.event_id, p.title, p.date, p.host_name, p.cover_image, p.theme,
         p.requires_approval, p.link_status, p.poster_line, p.stickers, p.venue_name,
         p.kind, p.going_count, p.maybe_count, p.deposit_mode, p.deposit_cents, p.cutoff_hours,
         case when p.link_status = 'open'
              then nullif(regexp_replace(e.invite_note, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '') end
  from public.get_invite_preview(p_code) p
  join public.events e on e.id = p.event_id;
$$;
revoke execute on function public.get_invite_preview_v2(text) from public;
grant execute on function public.get_invite_preview_v2(text) to anon, authenticated;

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
      and p.proname not in ('get_invite_preview', 'get_invite_preview_v2', 'get_collection_preview')
  ) gaps;
$$;
revoke execute on function private.access_gaps() from public, anon, authenticated;

notify pgrst, 'reload schema';
