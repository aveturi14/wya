-- Signed-out visitors hold no rights on any table (#88). Row-level security is no longer the only
-- guard, and a table that forgets it isn't open to the internet. The two previews they need
-- (get_invite_preview, get_collection_preview) are security definer, so they keep working.
--
-- Safe to re-run.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
-- And nothing by default for what later migrations create
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- What's exposed that shouldn't be; empty when all is well. rls_check.py asks through the wrapper.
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
      and p.proname not in ('get_invite_preview', 'get_collection_preview')
  ) gaps;
$$;
revoke execute on function private.access_gaps() from public, anon, authenticated;

create or replace function public.get_access_gaps()
returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce((select u.email from auth.users u where u.id = (select auth.uid())), '') not like '%@wya.test' then
    raise exception 'Only test accounts can do this' using errcode = '42501';
  end if;
  return private.access_gaps();
end;
$$;
revoke execute on function public.get_access_gaps() from public, anon;
grant execute on function public.get_access_gaps() to authenticated;
