-- Block someone from all of wya (#564, part of #400). The wya team only, from the SQL Editor:
--   select private.block_account('<user id>');  /  select private.unblock_account('<user id>');
-- It's Auth's own ban, so sign-in, codes and session refresh are refused. Nothing of theirs is deleted.
--
-- Safe to re-run.

create or replace function private.block_account(p_user uuid)
returns void language plpgsql set search_path = '' as $$
begin
  -- A deleted account is banned already and stays that way
  update auth.users set banned_until = '9999-12-31 00:00:00+00' where id = p_user and coalesce(email, '') not like '%@deleted.invalid';
  if not found then raise exception 'No account to block with that id'; end if;
  delete from auth.sessions where user_id = p_user;
end;
$$;

create or replace function private.unblock_account(p_user uuid)
returns void language plpgsql set search_path = '' as $$
begin
  -- Never lifts the ban that deleting an account sets
  update auth.users set banned_until = null where id = p_user and coalesce(email, '') not like '%@deleted.invalid';
  if not found then raise exception 'No account to unblock with that id'; end if;
end;
$$;

revoke execute on function private.block_account(uuid), private.unblock_account(uuid) from public, anon, authenticated;

-- An access token already handed out lasts up to an hour, and nothing asks Auth about it. So the
-- database, Storage and Realtime check for the ban themselves.
create or replace function private.account_blocked()
returns boolean language sql stable security definer set search_path = '' as $$
  -- A deleted account is banned too, and isn't "blocked"
  select exists (select 1 from auth.users where id = (select auth.uid()) and banned_until > now()
                 and coalesce(email, '') not like '%@deleted.invalid');
$$;
revoke execute on function private.account_blocked() from public, anon;
grant execute on function private.account_blocked() to authenticated;

-- Storage and Realtime only ask row-level security. Restrictive, so it narrows every other policy;
-- (select …) so it runs once a query. A table added to Realtime later needs one too (rls_check.py looks).
do $$
declare t record;
begin
  for t in select 'storage' as schemaname, 'objects' as tablename
           union all select schemaname, tablename from pg_catalog.pg_publication_tables where pubname = 'supabase_realtime'
  loop
    execute format('drop policy if exists "Blocked accounts get nothing" on %I.%I', t.schemaname, t.tablename);
    execute format('create policy "Blocked accounts get nothing" on %I.%I as restrictive for all to authenticated '
      'using (not (select private.account_blocked())) with check (not (select private.account_blocked()))', t.schemaname, t.tablename);
  end loop;
end;
$$;

-- Row-level security doesn't reach security definer functions, so PostgREST also asks before every
-- request. Its own schema: the API's roles need usage to run it, and shouldn't get that on `private`.
create schema if not exists hooks;
grant usage on schema hooks to anon, authenticated, service_role;

create or replace function hooks.refuse_blocked()
returns void language plpgsql security definer set search_path = '' as $$
declare v_blocked boolean := false;
begin
  -- A fault in the check mustn't take the whole API down: it lets the request through and logs
  begin
    v_blocked := private.account_blocked();
  exception when others then
    raise warning 'refuse_blocked could not check: %', sqlstate;
  end;
  if v_blocked then
    raise exception 'This account is blocked' using errcode = '42501', hint = 'account_blocked';
  end if;
end;
$$;
grant execute on function hooks.refuse_blocked() to anon, authenticated, service_role;

-- PostgREST has one pre-request slot: never take it from something else
do $$
declare v_other text;
begin
  select split_part(c, '=', 2) into v_other
  from pg_catalog.pg_db_role_setting s, unnest(s.setconfig) c
  where s.setrole = 'authenticator'::regrole and c like 'pgrst.db_pre_request=%'
    and split_part(c, '=', 2) not in ('', 'hooks.refuse_blocked')
  limit 1;
  if v_other is not null then
    raise exception 'A pre-request function is already set (%). Call hooks.refuse_blocked() from it instead', v_other;
  end if;
  alter role authenticator set pgrst.db_pre_request = 'hooks.refuse_blocked';
end;
$$;
notify pgrst, 'reload config';
